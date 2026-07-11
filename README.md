# 🌳 EcoTrust Carbon Footprint Optimizer

A web platform for **transparent, AI-verified carbon reporting** in Pakistan.
NGOs register and run tree-plantation projects, field teams upload geo-tagged
photo evidence, an **AI verification engine counts the trees** and flags fraud,
administrators review and approve, and donors fund projects while tracking
their verified impact — trees planted, survival rates and CO₂ offset.

Built as the Final Year Project implementation for
*"EcoTrust Carbon Footprint Optimizer"* (SZABIST University, Islamabad —
Shamsuddin Memon, Hifza Shafqat, Aleena Akhtar, supervised by Mr. Safi Ullah).

---

## Architecture

```
┌────────────┐     /api, /uploads      ┌─────────────┐        ┌──────────────┐
│  React SPA │ ──────────────────────► │ Express API │ ─────► │   MongoDB    │
│ Vite+Chart │                         │  (Node 18)  │        │  (Mongoose)  │
│ .js+Leaflet│                         └──────┬──────┘        └──────────────┘
└────────────┘                                │ POST /detect
                                       ┌──────▼──────┐
                                       │ AI Service  │  FastAPI + OpenCV +
                                       │ (Python)    │  RandomForest classifier
                                       └─────────────┘
```

| Component    | Stack                                       | Port |
|--------------|---------------------------------------------|------|
| `frontend/`  | React 18, Vite, Chart.js, Leaflet (OSM)     | 3000 (Docker) / 5173 (dev) |
| `backend/`   | Node 18, Express, Mongoose, JWT, Multer, PDFKit, ExcelJS | 5000 |
| `ai-service/`| Python 3.11, FastAPI, OpenCV, scikit-learn  | 8001 |
| database     | MongoDB 7                                   | 27017 |

> **Deep dive:** a full plain-language explanation of the AI is in
> [HOW_AI_WORKS.md](HOW_AI_WORKS.md).

### The AI verification engine

Two models, trained/calibrated on real Kaggle datasets:

1. **Fake/irrelevant image detection** — a RandomForest classifier over 12
   color/texture features, trained on the
   [Trees in Satellite Imagery](https://www.kaggle.com/datasets/mcagriaksoy/trees-in-satellite-imagery)
   dataset (10,400 chips) — **96.5% holdout accuracy**. Uploads with no
   detectable vegetation are auto-rejected and a fraud alert is sent to admins.
2. **Tree counting** — crown detection via vegetation segmentation
   (Excess-Green index + HSV) and distance-transform peak detection,
   calibrated against the
   [urban tree annotations](https://www.kaggle.com/datasets/easzil/training)
   dataset used by the
   [Urban Tree Detection from Aerial Images](https://www.kaggle.com/code/easzil/urban-tree-detection-from-aerial-images)
   notebook — **~7% mean count error** on its ground-truth tiles.
   Optionally, the deep-learning **DeepForest** model can be enabled
   (see below) for RetinaNet-based crown detection.

Verification decision (configurable in Admin → Verification Rules):
- no vegetation → **auto-rejected** (fraud alert)
- |AI count − reported| ≤ tolerance (default 25%) → **verified**, pending admin
  approval (or auto-approved if the admin enables the automation rule)
- large mismatch → **flagged**, NGO must re-upload corrected evidence

---

## Quick start with Docker (recommended)

Requires Docker Desktop (with Compose).

```bash
cd ecotrust
docker compose up --build
```

Then open **http://localhost:3000**. The database is seeded automatically with
demo accounts and data on first boot.

| Account | Email | Password |
|---|---|---|
| Administrator | `admin@ecotrust.pk` | `EcoTrust123` |
| NGO Partner (Green Roots Pakistan) | `ngo@ecotrust.pk` | `EcoTrust123` |
| Donor | `donor@ecotrust.pk` | `EcoTrust123` |

Sample aerial images for testing uploads are in `sample-data/`
(real 1312×1312 aerial tiles with 700–1,400 trees each).

To enable the DeepForest deep-learning engine (adds ~3 GB to the image):

```bash
docker compose build --build-arg ENABLE_DEEPFOREST=1 ai-service
docker compose up
```

## Manual setup (no Docker)

Prerequisites: Node.js 18+, Python 3.10+, MongoDB running on
`mongodb://localhost:27017` (local install or Atlas — set `MONGO_URI`).

```bash
# 1. AI service (use a virtual environment)
cd ai-service
python -m venv .venv
# Windows PowerShell:  .\.venv\Scripts\Activate.ps1
# Windows cmd:         .venv\Scripts\activate.bat
# macOS/Linux:         source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8001

# 2. Backend (new terminal)
cd backend
npm install
copy .env.example .env        # adjust if needed
npm run seed                  # demo data (idempotent)
npm start                     # http://localhost:5000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                   # http://localhost:5173
```

## Demo walkthrough (5 minutes)

1. **Donor**: log in as `donor@ecotrust.pk` → browse projects → open
   *Save Dadu Reforestation Drive* → see verified evidence, map, impact →
   donate → check *My Donations* for contribution history + CO₂ impact.
2. **NGO**: log in as `ngo@ecotrust.pk` → *Start Project* → create a project →
   (as admin, approve it) → upload field data: pick a `sample-data/*.jpg`,
   enter GPS + tree count (~1,000) → watch the **AI verification result**
   with the annotated detection image.
   - Enter a wildly inflated count (e.g. 5,000) → flagged as **mismatch**.
   - Upload a non-plantation photo → **auto-rejected**, admins get a fraud alert.
3. **Admin**: log in as `admin@ecotrust.pk` → *Admin Panel* →
   - **NGO Approvals**: approve "EcoLife Pakistan" (pending seed application)
   - **Plantation Review**: click the pending submission → AI metrics + GPS map
     → approve
   - **Manage Users / Audit Logs / Verification Rules** tabs
4. **Survival tracking**: as NGO → *My Projects* → *Record survival* on an
   approved plantation → a low count triggers **low-survival alerts**.
5. **Analytics**: charts (trees/month, donations, survival trend, regions) and
   **Export PDF / Excel** reports.

## Feature → requirement mapping (SRS Table 3.1)

| FR | Feature | Where |
|----|---------|-------|
| FR1 | User authentication (JWT + Google OAuth) | `backend/src/routes/authRoutes.js` |
| FR2 | Password recovery | Forgot/Reset password flow |
| FR3 | Role-based access (donor / NGO / admin) | `middleware/auth.js` |
| FR4 | NGO project registration + document upload | `ngoRoutes.js`, `projectRoutes.js` |
| FR5 | Plantation data upload (GPS + up to 10 photos) | `plantationRoutes.js` |
| FR6 | Field data validation | server-side validation + relevance check |
| FR7 | AI image verification (count + confidence + annotated overlay) | `ai-service/` |
| FR8 | Carbon offset calculation (survival-adjusted, 21 kg CO₂/tree/yr) | `utils/carbon.js` |
| FR9 | Survival rate tracking + low-survival alerts | `plantationRoutes.js` survival endpoints |
| FR10 | Donor impact reporting | `donationRoutes.js`, Donations page |
| FR11 | Dashboard analytics + PDF/Excel export | `statsRoutes.js`, `reportRoutes.js` |
| FR12 | Admin activity monitoring (audit logs) | `middleware/audit.js`, `adminRoutes.js` |
| FR13 | Notifications and alerts (incl. fraud channel) | `utils/notify.js`, notification bell |

Also implemented: trust scoring (0–100 per NGO from approved projects, AI
accuracy, verified volume, survival), automated decision rules (UC13),
regional comparative analytics, NGO public profiles.

## Configuration

Backend env vars (see `backend/.env.example`): `PORT`, `MONGO_URI`,
`JWT_SECRET`, `AI_SERVICE_URL`, `CLIENT_URL`, `AUTO_VERIFY`, `SEED_ON_START`,
`GOOGLE_CLIENT_ID`.

**Google OAuth** (optional): create an OAuth Web Client ID in Google Cloud
Console, set `GOOGLE_CLIENT_ID` for the backend and `VITE_GOOGLE_CLIENT_ID`
for the frontend build — the "Continue with Google" button appears
automatically. Without it, email/password auth works fully.

**Emails**: real SMTP via nodemailer.
- **Out of the box (no setup)**: if no `SMTP_*` env vars are set, the app
  auto-provisions an **Ethereal** test inbox (no registration). Every email
  is really sent over SMTP and gets a **preview URL** — printed in the backend
  log (`docker compose logs backend`) and shown in the UI on the
  forgot-password screen ("View the email here").
- **Deliver to real inboxes (free, ~2 min)**: create a free
  [Brevo](https://www.brevo.com) account → *SMTP & API* → generate an SMTP key,
  then set in `backend/.env` (or the compose `backend` environment):
  ```
  SMTP_HOST=smtp-relay.brevo.com
  SMTP_PORT=587
  SMTP_USER=<your brevo login email>
  SMTP_PASS=<your brevo SMTP key>
  MAIL_FROM=EcoTrust <your-verified-sender@example.com>
  ```
  (Gmail also works: host `smtp.gmail.com`, port `587`, user = your Gmail,
  pass = a Google **App Password**.) Set `AUTO_VERIFY=false` to require email
  verification on sign-up.

**AI trend forecast**: `/api/stats/forecast` fits a least-squares linear
trend (blended with the recent average) over the monthly history and projects
it forward — surfaced as the dashed "AI forecast" line on the Analytics page.

## Retraining the AI models

```bash
# vegetation classifier (needs the Kaggle dataset)
cd ai-service
python train_classifier.py <path-to-trees-in-satellite-imagery>
```
