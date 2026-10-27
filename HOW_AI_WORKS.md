# How the AI Works — EcoTrust Verification Engine

This document explains, end to end, how the EcoTrust Carbon Footprint
Optimizer uses AI to verify that NGO tree-plantation submissions are real,
count the trees, and detect fraud. It is written to be understood without a
machine-learning background and to be defensible in a project viva.

---

## 1. What problem the AI solves

When an NGO uploads a plantation photo and claims *"we planted 700 trees
here,"* the platform must answer three questions automatically:

1. **Is this even a real plantation image?** (or a fake / irrelevant photo)
2. **How many trees are actually visible?**
3. **Does the AI's count roughly match what the NGO reported?**

Two machine-learning / computer-vision models answer these, and a rule engine
in the backend turns their output into an approve / reject / flag decision.

---

## 2. The two models at a glance

| Model | Job | Technique | Trained on |
|-------|-----|-----------|------------|
| **Relevance classifier** | Reject fake/irrelevant images | RandomForest on 12 colour/texture features | Kaggle `mcagriaksoy/trees-in-satellite-imagery` (10,400 chips) |
| **Tree counter** | Count trees + confidence | OpenCV vegetation segmentation + distance-transform peak detection | Calibrated on Kaggle `easzil/training` urban-tree tiles |
| *(optional)* **DeepForest** | Deep-learning crown detection | Pre-trained RetinaNet | NEON aerial imagery (weecology) |

All of this lives in the **`ai-service/`** Python microservice (FastAPI). The
Node backend calls it over HTTP.

---

## 3. Model 1 — Relevance / fake-image classifier

**Goal:** stop someone from "verifying" a plantation by uploading a selfie, a
building, a blank image, or any photo with no vegetation.

### Training data
The Kaggle dataset **[Trees in Satellite Imagery](https://www.kaggle.com/datasets/mcagriaksoy/trees-in-satellite-imagery)**:
- **5,200 "Trees"** image chips + **5,200 "NoTrees"** image chips (64×64 px).

### How it learns
Instead of a heavy neural network, we extract **12 hand-crafted numerical
features** from each image chip (see `ai-service/features.py`) and train a
**RandomForest** classifier (`ai-service/train_classifier.py`). The 12 features:

1–6. **HSV colour statistics** — mean & standard deviation of Hue, Saturation, Value
7–8. **Excess-Green index (ExG)** mean & std — `2·G − R − B` on normalised colours; high for vegetation
9. **Green-pixel fraction** — share of pixels inside a green HSV range
10. **Edge density** — variance of the Laplacian (texture / detail)
11–12. **Grayscale** mean & std (overall brightness/contrast)

The RandomForest (150 trees, depth 14) learns which combinations of these
features mean "vegetation present." **Result: 96.5% accuracy** on a held-out
20% test split. The trained model is saved to
`ai-service/models/vegetation_clf.pkl` (~1.3 MB) and loaded when the service
starts.

### How it's used at prediction time (`ai-service/main.py`)
1. The uploaded image is split into an **8×8 grid (64 tiles)**.
2. Each tile is run through the classifier → "tree" or "no tree."
3. We compute the **fraction of tiles that contain trees** (plus a raw
   green-pixel fraction as a second vote).
4. If that fraction is **below the threshold** (`MIN_TREE_TILE_FRACTION`, ~6%,
   with a green-fraction fallback), the image is declared **irrelevant** and
   the submission is **auto-rejected** — and admins get a fraud alert.

> Tiling matters: it means a photo that is *mostly* sky/road with one potted
> plant in the corner still fails, while a genuine aerial plantation (green
> across most tiles) passes.

---

## 4. Model 2 — Tree counting (OpenCV engine)

**Goal:** estimate how many individual trees are in the image and how
confident we are. Implemented in `ai-service/detector.py` (`OpenCVDetector`).

### Step by step (engine v2)
1. **Vegetation mask.** Combine two signals so we catch both bright and dark
   canopy:
   - **Excess-Green (ExG) index** on normalised colours → highlights green.
   - **HSV green range** mask → a second vote.
   The two are AND-ed together, then cleaned with morphological open/close to
   remove noise and fill small holes.
2. **Distance transform.** For every vegetation pixel, compute its distance to
   the nearest non-vegetation pixel. The **centre of each tree crown becomes a
   local "peak"** (it's the furthest from the crown edge).
3. **Adaptive crown size.** The typical crown radius is *measured* from the
   distance-transform peaks of the image itself (median radius). The
   non-maximum-suppression window used to find one peak per crown is then
   scaled to that radius (`ADAPTIVE_FACTOR = 1.2`). This is what makes the
   count robust to different flight heights / zoom levels: in v1 the window was
   tied to the image resolution and under-counted small crowns.
4. **Peak detection = tree centres.** Smooth the distance map (Gaussian) and
   find local maxima with the adaptive window. **Each peak ≈ one tree crown.**
5. **Watershed separation.** The peaks seed a marker-based watershed on the
   inverted distance map, so touching or overlapping crowns are split along
   their valleys and every crown gets a **tight bounding box** and an area.
   Very small fragments (< 6 px) are discarded.
6. **Calibration.** The raw crown count is multiplied by a **calibration factor
   (0.965)** fitted against the **ground-truth counts** of the Kaggle
   [easzil/training](https://www.kaggle.com/datasets/easzil/training) tiles
   (1312×1312 tiles with 712–1,425 annotated trees each). Mean absolute error on
   the annotated tiles: **3.1 %** (v1 engine: 10.1 %).

   | tile | ground truth | v1 | v2 |
   |---|---|---|---|
   | site-1 | 712 | 592 (−16.9 %) | 661 (−7.2 %) |
   | site-2 | 1425 | 1358 (−4.7 %) | 1436 (+0.8 %) |
   | site-3 | 1024 | 1114 (+8.8 %) | 1037 (+1.3 %) |
7. **Explainable outputs.** Besides the count the engine returns: the
   **annotated preview image** (boxes + result banner), a **crown-density
   heatmap** (Gaussian-smoothed crown centres, red = dense, blue = gaps), a
   **3×3 spatial-distribution grid** with a planting-uniformity score, crown
   diameter statistics (median / p10 / p90), size consistency, trees per
   megapixel, vegetation fraction and processing time. All of it is stored on
   the plantation record (`aiDetails`) and shown to the NGO and the admin.
8. **Confidence score (0–1).** A heuristic from the strength of the vegetation
   signal (fraction + mean ExG) and how consistent the crown sizes are. Dense,
   clearly green scenes with uniform crowns score ~0.9; sparse or ambiguous
   scenes score lower.

### Why not always deep learning?
The classical OpenCV method needs **no GPU, no model download, and runs
anywhere** — so the platform *always* has a working verifier. A deep-learning
option is available when higher accuracy is wanted (next section).

---

## 5. Optional Model 3 — DeepForest (deep learning)

`ai-service/detector.py` also contains a `DeepForestDetector`. When enabled, it
uses **DeepForest** — a pre-trained **RetinaNet** object detector built for
tree-crown detection in aerial imagery — to detect and count trees, returning
the model's own confidence scores.

- It is **off by default** (the deep-learning stack adds ~3 GB).
- Enable it by building the AI image with `--build-arg ENABLE_DEEPFOREST=1`
  (see `ai-service/Dockerfile`) or setting `AI_ENGINE=deepforest`.
- If it fails to load, the service **automatically falls back** to the OpenCV
  engine, so verification never breaks.

The `/health` endpoint reports which engine is active
(`"engine": "opencv"` or `"deepforest"`).

---

## 6. The API the backend calls

The AI service (FastAPI, port 8001) exposes:

- **`GET /health`** → `{ status, version, engine, engineVersion, vegetationClassifier, thresholds, calibration, uptimeSec, requests, rejected }`
- **`POST /detect`** (multipart image upload) → returns:
  ```json
  {
    "relevant": true,
    "treeCount": 1037,
    "rawCount": 1075,
    "confidence": 0.937,
    "vegetationCoverage": 0.42,
    "method": "opencv",
    "engineVersion": "2.0.0",
    "message": "Detected 1037 trees (opencv engine, 94% confidence).",
    "annotatedImage": "<base64 JPEG with crown boxes + result banner>",
    "heatmapImage": "<base64 JPEG crown-density heatmap>",
    "details": {
      "crownRadiusPx": 6.6, "windowPx": 9, "seeds": 1075,
      "crownDiameterPx": { "mean": 9.8, "median": 9.1, "p10": 5.2, "p90": 15.0 },
      "sizeConsistency": 0.86, "uniformity": 0.80,
      "gridCounts": [[150,125,110],[133,144,127],[84,76,126]],
      "treesPerMegapixel": 602.4,
      "relevance": { "treeTileFraction": 0.73, "greenFraction": 0.41, "classifier": "random-forest", "tileVotes": [[1,1,...]] }
    },
    "processingMs": 640
  }
  ```

---

## 7. How the decision is made (backend rule engine)

The AI only *reports*; the **backend decides** (`backend/src/routes/plantationRoutes.js`).
When an NGO uploads plantation data, the backend sends the image to `/detect`
and then applies these rules (thresholds are admin-configurable under
**Admin → Verification Rules**):

| AI result | Outcome | What the user sees |
|-----------|---------|--------------------|
| Not relevant / 0 trees | **Rejected** + fraud alert to admins **and to the donors of the project** | "No trees detected — submission rejected as irrelevant" |
| Corrupt / unsupported file | **Rejected** | "The uploaded file could not be analysed" |
| `|AI − reported| / reported ≤ tolerance` (default **25%**) | **Verified**, marked `aiVerified`, sent to admin for approval (or auto-approved if the admin enabled auto-approve **and** confidence ≥ min) | AI count, deviation, confidence, annotated image, heatmap, grid |
| Deviation **>** tolerance | **Mismatch** — NGO must re-upload corrected evidence (old evidence kept as a revision); anomaly alert to admins | "Reported X but AI detected Y (deviation …)" |
| AI service unreachable | **Pending** manual admin review | "AI service unavailable — queued for review" |

The decision function is pure (`backend/src/utils/verification.js`) and covered
by unit tests, so first uploads and **re-uploads** are judged identically. An
admin can additionally **request a re-upload** with a note (escalation) from the
review panel; the NGO's corrected image goes through the same pipeline.

This is what powers the fraud-prevention and trust story: an NGO cannot inflate
its numbers, because the AI's independent count has to agree within tolerance,
and images with no vegetation are thrown out automatically.

---

## 8. End-to-end data flow

```
NGO uploads photo + GPS + reported count
        │  (multipart POST /api/plantations)
        ▼
Node backend  ──HTTP POST /detect──▶  AI service (FastAPI)
        │                                   │ 1. relevance classifier (RandomForest)
        │                                   │ 2. tree counter (OpenCV / DeepForest)
        │                                   │ 3. annotate image
        │  ◀──── {count, confidence, ───────┘
        │         relevant, annotated}
        ▼
Rule engine → status: approved / verified-pending / mismatch / rejected
        │
        ├── saves plantation + AI fields to MongoDB
        ├── stores the annotated detection image
        └── sends notifications (NGO + admin fraud/anomaly alerts)
```

---

## 9. Where each piece lives

| File | Responsibility |
|------|----------------|
| `ai-service/features.py` | The 12 colour/texture features |
| `ai-service/train_classifier.py` | Trains the RandomForest relevance model |
| `ai-service/models/vegetation_clf.pkl` | The trained model (loaded at startup) |
| `ai-service/detector.py` | Tree-counting engines (OpenCV + DeepForest) |
| `ai-service/main.py` | FastAPI service: relevance check + detect + annotate |
| `backend/src/utils/aiClient.js` | Backend → AI service HTTP client |
| `backend/src/routes/plantationRoutes.js` | The approve/reject/mismatch rule engine |
| `backend/src/models/Setting.js` | Admin-tunable thresholds (tolerance, auto-approve) |

---

## 10. Retraining the relevance model

```bash
cd ai-service
python train_classifier.py <path-to-trees-in-satellite-imagery-dataset>
# → writes models/vegetation_clf.pkl and prints holdout accuracy
```

The tree-counter's calibration factor (`CALIBRATION` in `detector.py`) can be
re-fitted the same way against any dataset that has ground-truth tree counts.

---

## 11. Honest limitations

- The OpenCV counter estimates from **canopy coverage**, so very overlapping
  crowns or unusual species can shift the count; the ~25% tolerance and human
  admin review exist precisely to absorb this.
- The relevance classifier is trained on satellite/aerial-style imagery, so a
  close-up ground photo of a single sapling may score low — by design, the
  system expects site-level evidence.
- For the highest accuracy, enable the DeepForest engine (Section 5).

These trade-offs are deliberate: the goal is a verifier that is **always
available, explainable, and hard to fool**, with a human admin as the final
checkpoint.
