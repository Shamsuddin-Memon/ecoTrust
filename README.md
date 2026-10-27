# 🌳 EcoTrust Carbon Footprint Optimizer

A web platform for **transparent, AI-verified carbon reporting** in Pakistan.
NGOs register and run tree-plantation projects, field teams upload geo-tagged
photo/video evidence (online or offline), an **AI verification engine counts the
trees** and flags fraud, administrators review, escalate and approve, and donors
fund projects while tracking their verified impact — trees planted, survival
rates and CO₂ offset.

Built as the Final Year Project implementation for
*"EcoTrust Carbon Footprint Optimizer"* (SZABIST University, Islamabad —
Shamsuddin Memon, Hifza Shafqat, Aleena Akhtar, supervised by Mr. Safi Ullah).

> **Demo script for the video / viva:** [DEMO_FLOW.md](DEMO_FLOW.md)
> **How the AI works (plain language):** [HOW_AI_WORKS.md](HOW_AI_WORKS.md)

---

## Architecture

```
┌────────────┐     /api, /uploads      ┌─────────────┐        ┌──────────────┐
│  React SPA │ ──────────────────────► │ Express API │ ─────► │   MongoDB    │
│ Vite+Chart │   nginx reverse proxy   │  (Node 18)  │        │ local / Atlas│
│ .js+Leaflet│                         └──────┬──────┘        └──────────────┘
└────────────┘                                │ POST /detect        │ SMTP (Gmail / Ethereal)
                                       ┌──────▼──────┐              ▼
                                       │ AI Service  │  FastAPI + OpenCV watershed
                                       │ (Python)    │  + RandomForest classifier
                                       └─────────────┘
```

| Component    | Stack                                                       | Port |
|--------------|-------------------------------------------------------------|------|
| `frontend/`  | React 18, Vite, Chart.js, Leaflet (satellite + OSM layers)  | 3000 (Docker) / 5173 (dev) |
| `backend/`   | Node 18, Express, Mongoose, JWT, Multer, Nodemailer, PDFKit, ExcelJS | 5000 |
| `ai-service/`| Python 3.11, FastAPI, OpenCV, scikit-learn                  | 8001 |
| database     | MongoDB 7 container **or** MongoDB Atlas (`MONGO_URI`)      | 27017 |

---

## Quick start with Docker (recommended)

Requires Docker Desktop (with Compose).

```bash
git clone -b full-implementation https://github.com/Shamsuddin-Memon/ecoTrust.git
cd ecoTrust
cp .env.example .env          # optional – see "Configuration"
docker compose up --build     # first build ≈ 5 minutes
```

Then open **http://localhost:3000**. The database is seeded automatically with
demo accounts and data on first boot (idempotent).

| Account | Email | Password |
|---|---|---|
| Administrator | `admin@ecotrust.pk` | `EcoTrust123` |
| NGO Partner (Green Roots Pakistan) | `ngo@ecotrust.pk` | `EcoTrust123` |
| Donor | `donor@ecotrust.pk` | `EcoTrust123` |
| Donor with pending NGO application | `ngo2@ecotrust.pk` | `EcoTrust123` |

Sample aerial images for testing uploads are in `sample-data/`
(real 1312×1312 aerial tiles with 700–1,450 trees each).

Useful commands:

```bash
docker compose ps                 # all four containers should be "healthy"
docker compose logs -f backend    # API log (AI calls, emails, seed)
docker compose down -v            # stop and wipe the local DB + uploads
```

To enable the optional DeepForest deep-learning engine (adds ~3 GB):

```bash
docker compose build --build-arg ENABLE_DEEPFOREST=1 ai-service && docker compose up
```

## Configuration (`.env` next to `docker-compose.yml`)

Everything is optional — without a `.env` the stack is self-contained.

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB Atlas connection string. Leave empty to use the bundled `mongo` container. |
| `JWT_SECRET`, `JWT_EXPIRE` | Session token signing |
| `GOOGLE_CLIENT_ID` (+ `GOOGLE_CLIENT_SECRET`) | Enables **Continue with Google** (Google Identity Services). Add `http://localhost:3000` and `http://localhost:5173` as *Authorized JavaScript origins* for the client id in Google Cloud Console. |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `MAIL_FROM` | Real email delivery (Gmail SMTP with an App Password works out of the box; `SMTP_*` names are accepted too). Empty = an **Ethereal** test inbox is provisioned automatically and every email gets a preview link in the backend log / UI. |
| `CLIENT_URL` | Public URL used inside emailed links (default `http://localhost:3000`) |
| `AUTO_VERIFY` | `true` = accounts usable immediately; `false` = email verification link required |
| `SEED_ON_START` | Seed demo data on boot (default `true`, idempotent) |
| `AI_ENGINE` | `auto` (default), `opencv` or `deepforest` |

## Manual setup (no Docker)

Prerequisites: Node.js 18+, Python 3.10–3.12, MongoDB (local or Atlas).

```bash
# 1. AI service
cd ai-service
python -m venv .venv && .venv\Scripts\activate     # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8001

# 2. Backend (new terminal)
cd backend
npm install
copy .env.example .env        # set MONGO_URI (+ EMAIL_* / GOOGLE_CLIENT_ID if wanted)
npm run seed                  # demo data (idempotent)
npm start                     # http://localhost:5000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                   # http://localhost:5173 (proxies /api to :5000)
```

---

## The AI verification engine (v2)

Two models, trained / calibrated on real Kaggle datasets, plus an explainable rule engine:

1. **Fake / irrelevant image detection** — RandomForest over 12 colour/texture
   features per image tile, trained on
   [Trees in Satellite Imagery](https://www.kaggle.com/datasets/mcagriaksoy/trees-in-satellite-imagery)
   (10,400 chips) — **96.5 % holdout accuracy**. Uploads with no detectable
   vegetation are auto-rejected and a fraud alert goes to admins **and to the
   project's donors**.
2. **Tree counting** — vegetation segmentation (Excess-Green + HSV voting), a
   distance transform whose peaks mark crown centres, a **non-maximum-suppression
   window adapted to the measured crown radius**, and a marker-based
   **watershed** that separates touching crowns into one tight box per tree.
   Calibrated against the annotated
   [urban tree tiles](https://www.kaggle.com/datasets/easzil/training):

   | tile | ground truth | v1 engine | **v2 engine** |
   |---|---|---|---|
   | site-1 | 712 | 592 (−16.9 %) | **661 (−7.2 %)** |
   | site-2 | 1425 | 1358 (−4.7 %) | **1436 (+0.8 %)** |
   | site-3 | 1024 | 1114 (+8.8 %) | **1037 (+1.3 %)** |
   | mean abs. error | | 10.1 % | **3.1 %** |

   Each result also returns an **annotated detection image**, a **crown-density
   heatmap**, a 3×3 spatial-distribution grid with planting uniformity, crown
   size statistics, tree density, vegetation coverage, confidence and processing
   time — all stored on the plantation record and shown in the UI.
3. **Rule engine** (`backend/src/utils/verification.js`, admin-configurable in
   *Admin → Verification Rules*):
   - no vegetation → **rejected** (fraud alert)
   - |AI − reported| ≤ tolerance (default 25 %) → **verified**, pending admin
     approval, or **auto-approved** when the automation rule is on and confidence ≥ minimum
   - large deviation → **mismatch**; the NGO re-uploads corrected evidence
     (previous versions are kept as revisions); admins can also **request a
     re-upload** with a note (escalation workflow)
   - AI service unreachable → pending manual review

Optionally the deep-learning **DeepForest** (RetinaNet) engine can be enabled; the
service falls back to OpenCV automatically if it cannot load.

---

## Feature → requirement mapping

| FR / scope item | Feature | Where |
|----|---------|-------|
| FR1 | Authentication (JWT + Google OAuth), role-based navigation | `authRoutes.js`, `middleware/auth.js` |
| FR2 | Password recovery by email | Forgot / Reset password flow, `utils/mailer.js` |
| FR3 | Role-based access (donor / NGO / admin) | `middleware/auth.js`, `App.jsx` |
| FR4 | NGO registration + document upload, project creation, admin approval | `ngoRoutes.js`, `projectRoutes.js` |
| FR5 | Plantation data upload: GPS, up to 10 photos **and videos**, **offline capture & sync** | `plantationRoutes.js`, `frontend/src/offline.js` |
| FR6 | Field data validation (server + relevance classifier) | `plantationRoutes.js`, `ai-service/main.py` |
| FR7 | AI image verification: count, confidence, annotated overlay, **heatmap**, metrics | `ai-service/`, `AiResultPanel.jsx` |
| FR8 | Carbon offset (survival-adjusted, configurable kg CO₂/tree/yr) | `utils/carbon.js` |
| FR9 | Survival tracking, low-survival alerts, **comparison across projects**, seasonal trend | `plantationRoutes.js`, `statsRoutes.js` |
| FR10 | Donor impact reporting, **per-project impact**, **milestone** + thank-you notifications, **fraud alerts to donors** | `donationRoutes.js`, `Donations.jsx` |
| FR11 | Dashboard analytics, AI forecast, regional comparison, PDF / Excel export | `statsRoutes.js`, `reportRoutes.js`, `Analytics.jsx` |
| FR12 | Admin monitoring: users & roles, audit logs, **system health & uptime**, **escalation workflow** | `adminRoutes.js`, `userRoutes.js`, `Admin.jsx` |
| FR13 | Notifications: in-app + **email channel**, **customizable preferences**, filters, deep links | `utils/notify.js`, `notificationRoutes.js` |
| scope | **Satellite imagery overlay** on every map | `MapView.jsx` (Esri World Imagery) |
| scope | **Trust scoring** with fraud-risk rating and **trend over time** | `utils/trustScore.js`, `NgoProfile.jsx` |
| scope | **Audit log export** (CSV / JSON) for external audit systems | `adminRoutes.js` |
| use case | **Saved searches** | `userRoutes.js`, `Dashboard.jsx`, `Profile.jsx` |

---

## Testing

```bash
cd backend   && npm test                 # node:test unit tests (rule engine, carbon, forecast, trust score)
cd ai-service && python -m pytest -q     # detector accuracy on ground-truth tiles, relevance rejection, API
cd e2e       && npm install && npx playwright install chromium
               npx playwright test       # browser scenarios (expects the stack on http://localhost:3000)
               BASE_URL=http://localhost:5173 npx playwright test    # against the Vite dev server
```

## Retraining / recalibrating the AI

```bash
cd ai-service
python train_classifier.py <path-to-trees-in-satellite-imagery>   # writes models/vegetation_clf.pkl
```
The tree counter's `CALIBRATION` and `ADAPTIVE_FACTOR` constants in
`detector.py` were fitted on the annotated Kaggle tiles in `sample-data/`.

## Troubleshooting

- **Atlas connection fails** → add your machine's IP (or `0.0.0.0/0` for the demo)
  to the Atlas Network Access list; the legacy non-SRV URI format in `.env.example` avoids DNS SRV issues.
- **"Continue with Google" button missing** → `GOOGLE_CLIENT_ID` must be set in
  `.env` *before* `docker compose build` (it is baked into the frontend build).
- **Emails not arriving** → check `docker compose logs backend` for `[mailer:smtp]` lines;
  Gmail needs an App Password (2-step verification on). Without SMTP settings the
  Ethereal preview link is printed instead.
- **AI service marked down in System Health** → `docker compose logs ai-service`;
  the backend keeps working (uploads are queued for manual review).
