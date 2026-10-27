"""
EcoTrust AI Verification Service.

Endpoints:
    GET  /               -> service description
    GET  /health         -> engine + model status (used by Docker and the admin panel)
    POST /detect         -> multipart image upload, returns tree count, confidence,
                            vegetation coverage, explainable metrics, an annotated
                            preview image and a crown-density heatmap.

Pipeline (matches SRS FR6/FR7 and report Fig 5.9):
    1. Vegetation-presence classifier (RandomForest trained on the Kaggle
       'Trees in Satellite Imagery' dataset) tiles the upload and rejects
       fake/irrelevant images that contain no vegetation.
    2. Tree crown detection (DeepForest if available, otherwise the adaptive
       OpenCV watershed detector) counts individual trees and reports confidence.
"""

import base64
import os
import time

import cv2
import joblib
import numpy as np
from fastapi import FastAPI, File, UploadFile, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from detector import build_detector, ENGINE_VERSION
from features import chip_features

SERVICE_VERSION = "2.0.0"
GRID = 8                       # relevance check tiles the image into GRID x GRID chips
MIN_TREE_TILE_FRACTION = 0.06  # below this the image is rejected as irrelevant
MIN_GREEN_FRACTION = 0.12      # green-pixel fallback vote
ANNOTATED_MAX_DIM = 1000
ANNOTATED_MAX_BOXES = 2500
MAX_UPLOAD_BYTES = 25 * 1024 * 1024

app = FastAPI(title="EcoTrust AI Verification Service", version=SERVICE_VERSION)
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)

detector = None
veg_clf = None
STATS = {"requests": 0, "relevant": 0, "rejected": 0, "startedAt": time.time()}


@app.on_event("startup")
def startup():
    global detector, veg_clf
    detector = build_detector()
    model_path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "models", "vegetation_clf.pkl")
    if os.path.exists(model_path):
        veg_clf = joblib.load(model_path)
        print("[ai-service] Vegetation classifier loaded")
    else:
        print("[ai-service] WARNING: vegetation_clf.pkl missing - "
              "relevance check will use green-fraction heuristic")


def relevance_check(img_bgr):
    """
    Two-signal relevance vote:
      1. RandomForest tree/no-tree classifier over GRID*GRID tiles
         (trained on the Kaggle 'Trees in Satellite Imagery' dataset).
      2. Raw green-pixel fraction (feature 8) - keeps high-zoom aerial
         tiles whose colour profile differs from the training chips.
    Returns (relevant, tile_fraction, green_fraction, tile_votes).
    """
    h, w = img_bgr.shape[:2]
    th, tw = max(1, h // GRID), max(1, w // GRID)
    feats = []
    for gy in range(GRID):
        for gx in range(GRID):
            tile = img_bgr[gy * th:(gy + 1) * th, gx * tw:(gx + 1) * tw]
            if tile.size == 0:
                continue
            feats.append(chip_features(tile))
    if not feats:
        return False, 0.0, 0.0, []
    arr = np.array(feats, dtype=np.float32)
    green_fraction = float(arr[:, 8].mean())
    if veg_clf is not None:
        votes = veg_clf.predict(arr)
        tile_fraction = float(votes.mean())
    else:
        votes = (arr[:, 8] > 0.15).astype(int)
        tile_fraction = float(votes.mean())
    relevant = (tile_fraction >= MIN_TREE_TILE_FRACTION) or (green_fraction >= MIN_GREEN_FRACTION)
    # GRID x GRID vote map (row-major) for the explainability panel
    vote_map = np.zeros(GRID * GRID, dtype=int)
    vote_map[:len(votes)] = votes
    return relevant, tile_fraction, green_fraction, vote_map.reshape(GRID, GRID).tolist()


def _encode(img):
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 82])
    return base64.b64encode(buf.tobytes()).decode("ascii") if ok else None


def _fit(img):
    h, w = img.shape[:2]
    if max(h, w) > ANNOTATED_MAX_DIM:
        s = ANNOTATED_MAX_DIM / max(h, w)
        return cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA), s
    return img, 1.0


def _banner(img, lines):
    """Draw a translucent label strip with result lines in the top-left corner."""
    pad, lh = 10, 24
    width = max(cv2.getTextSize(t, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)[0][0] for t in lines) + 2 * pad
    height = lh * len(lines) + pad
    overlay = img.copy()
    cv2.rectangle(overlay, (0, 0), (width, height), (20, 60, 20), -1)
    cv2.addWeighted(overlay, 0.72, img, 0.28, 0, img)
    for i, t in enumerate(lines):
        cv2.putText(img, t, (pad, lh * (i + 1)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2, cv2.LINE_AA)
    return img


def annotate(img_bgr, result):
    """Draw crown boxes + a result banner, return base64 JPEG."""
    img, s = _fit(img_bgr.copy())
    for (xmin, ymin, xmax, ymax) in result["boxes"][:ANNOTATED_MAX_BOXES]:
        cv2.rectangle(img, (int(xmin * s), int(ymin * s)), (int(xmax * s), int(ymax * s)), (60, 220, 60), 1)
    lines = [f"AI detected {result['tree_count']} trees",
             f"confidence {round(result['confidence'] * 100)}%  |  engine {result['method']} v{ENGINE_VERSION}"]
    return _encode(_banner(img, lines))


def heatmap(img_bgr, result):
    """Crown-density heatmap (JET colour map blended over the photo)."""
    img, s = _fit(img_bgr.copy())
    h, w = img.shape[:2]
    density = np.zeros((h, w), dtype=np.float32)
    for (x, y) in result["centers"][:ANNOTATED_MAX_BOXES]:
        xi, yi = int(x * s), int(y * s)
        if 0 <= xi < w and 0 <= yi < h:
            density[yi, xi] += 1.0
    if density.max() > 0:
        sigma = max(6.0, max(h, w) / 45.0)
        density = cv2.GaussianBlur(density, (0, 0), sigma)
        density = density / density.max()
    heat = cv2.applyColorMap((density * 255).astype(np.uint8), cv2.COLORMAP_JET)
    blended = cv2.addWeighted(img, 0.45, heat, 0.55, 0)
    return _encode(_banner(blended, ["Crown density heatmap", "red = dense planting, blue = sparse / gaps"]))


@app.get("/")
def root():
    return {"service": "EcoTrust AI Verification Service", "version": SERVICE_VERSION,
            "docs": "/docs", "health": "/health", "detect": "POST /detect (multipart 'image')"}


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": SERVICE_VERSION,
        "engine": detector.method if detector else "not-loaded",
        "engineVersion": ENGINE_VERSION,
        "vegetationClassifier": veg_clf is not None,
        "thresholds": {"minTreeTileFraction": MIN_TREE_TILE_FRACTION, "minGreenFraction": MIN_GREEN_FRACTION,
                       "relevanceGrid": f"{GRID}x{GRID}"},
        "calibration": getattr(detector, "CALIBRATION", None),
        "uptimeSec": int(time.time() - STATS["startedAt"]),
        "requests": STATS["requests"],
        "rejected": STATS["rejected"],
    }


@app.post("/detect")
async def detect(image: UploadFile = File(...), annotateImage: bool = Query(True, alias="annotate")):
    raw = await image.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty upload")
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image larger than 25 MB")
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Unsupported or corrupt image")

    t0 = time.perf_counter()
    STATS["requests"] += 1
    relevant, tile_fraction, green_fraction, vote_map = relevance_check(img)
    coverage = round(max(tile_fraction, green_fraction), 3)
    relevance = {
        "treeTileFraction": round(tile_fraction, 3),
        "greenFraction": round(green_fraction, 3),
        "classifier": "random-forest" if veg_clf is not None else "green-fraction-heuristic",
        "tileVotes": vote_map,
    }

    if not relevant:
        STATS["rejected"] += 1
        return {
            "relevant": False,
            "treeCount": 0,
            "rawCount": 0,
            "confidence": 0.95,
            "vegetationCoverage": coverage,
            "method": detector.method,
            "engineVersion": ENGINE_VERSION,
            "message": "No trees detected in the image. The submission "
                       "appears to be irrelevant to a plantation site.",
            "annotatedImage": None,
            "heatmapImage": None,
            "details": {"relevance": relevance},
            "processingMs": int((time.perf_counter() - t0) * 1000),
        }

    STATS["relevant"] += 1
    result = detector.detect(img)
    details = {**result.get("details", {}), "relevance": relevance, "rawCount": result.get("raw_count")}
    return {
        "relevant": True,
        "treeCount": result["tree_count"],
        "rawCount": result.get("raw_count"),
        "confidence": result["confidence"],
        "vegetationCoverage": coverage,
        "method": result["method"],
        "engineVersion": ENGINE_VERSION,
        "message": f"Detected {result['tree_count']} trees "
                   f"({result['method']} engine, {round(result['confidence'] * 100)}% confidence).",
        "annotatedImage": annotate(img, result) if annotateImage else None,
        "heatmapImage": heatmap(img, result) if annotateImage else None,
        "details": details,
        "processingMs": int((time.perf_counter() - t0) * 1000),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 8001)))
