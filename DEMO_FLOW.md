# EcoTrust – Module Walkthrough & Video Demo Script

This is the end-to-end flow to record for the supervisor. Every module from the
SRS (Chapter 1.2 scope list, Table 3.1 FR1–FR13, use cases UC01–UC13) is shown
in order, with the exact clicks. Total time ≈ 12 minutes.

Demo accounts (password for all: `EcoTrust123`):

| Role | Email |
|------|-------|
| Administrator | `admin@ecotrust.pk` |
| NGO partner (Green Roots Pakistan) | `ngo@ecotrust.pk` |
| Donor | `donor@ecotrust.pk` |
| Donor with a pending NGO application (EcoLife Pakistan) | `ngo2@ecotrust.pk` |

Sample aerial tiles for uploads: `sample-data/plantation-site-1..6.jpg`
(1312×1312 px, 700–1,450 trees each; ground truth: site-1 = 712, site-2 = 1425, site-3 = 1024).

---

## 0. Start the stack (30 s)

```bash
docker compose up --build        # first run ~5 min (downloads images)
# open http://localhost:3000
```
Say: *four containers – React/nginx, Express API, FastAPI AI service, MongoDB
(or MongoDB Atlas when `MONGO_URI` is set in `.env`). The database is seeded
automatically with demo data.*

---

## 1. Landing + Login & Authentication  (FR1, FR2, FR3 · UC01–UC04)

1. Landing page: live stats (trees verified, CO₂, NGOs, donations) come from `/api/stats/public`.
2. **Register** → create an account (name, email, password, confirm). Show the
   "Continue with Google" button (Google Identity Services, client id from `.env`).
3. **Forgot password** → enter `donor@ecotrust.pk` → a real email is sent
   (Gmail SMTP from `.env`; without SMTP an Ethereal preview link is shown) →
   "Continue to Reset Password" → set a new password → sign in.
4. Sign in as each role and point out the **role-based navigation** (Donor: My
   Donations · NGO: My Projects / Start Project · Admin: Admin Panel).
   JWT sessions, blocked accounts are refused at login.

## 2. NGO & Project Onboarding  (FR4 · UC06, UC08)

1. Sign in as `ngo2@ecotrust.pk` → dashboard shows *"NGO application pending"*
   (EcoLife Pakistan). Open **Register your NGO** to show the form with
   document upload (PDF/DOC/JPG/PNG).
2. Sign in as **admin** → *Admin Panel → NGO Approvals* → read the mission, open
   the uploaded document → **Approve**. (The applicant is promoted to the NGO role
   and notified in-app + by email.)
3. Sign in as `ngo@ecotrust.pk` → *Start Project → Create New Project* → title,
   description, category, target funding → **Create Project** (duplicate titles are
   blocked live). Project is *pending*.
4. Admin → *Project Approvals* → **View Details** (full description, trust score,
   evidence map) → **Approve**. The project is now visible to donors.

## 3. Field Data Capture  (FR5, FR6 · UC08)

NGO → *Start Project → Upload Field Data*:
1. Choose the approved project, enter **Total Trees Planted = 1000**.
2. **📍 Auto-Detect via GPS** (or type `26.7301`, `67.7772`) → the **satellite
   map preview** appears instantly (Esri World Imagery layer, toggle to street map).
3. Attach `sample-data/plantation-site-3.jpg` (+ optionally a second photo and an
   `.mp4` site video – up to 10 files).
4. **Offline mode** (show in DevTools → Network → Offline, or just click
   **Save for later**): the capture is stored in IndexedDB; the top bar shows
   *"Offline · 1 queued"*. Go back online → it **syncs automatically** and runs
   the AI; or press **Sync now**.

## 4. AI Verification Engine  (FR7 · UC11)

Click **🤖 Submit & Run AI Verification** and narrate the pipeline while the
spinner shows the four stages:
1. **Relevance classifier** – RandomForest over 64 image tiles trained on the Kaggle
   *Trees in Satellite Imagery* dataset (96.5 % holdout accuracy) rejects fake /
   irrelevant images.
2. **Vegetation segmentation** – Excess-Green index + HSV colour voting.
3. **Adaptive crown detection** – distance transform, typical crown radius is
   measured from the image, one peak per crown, marker-based **watershed** splits
   touching crowns → tight bounding box per tree. Calibrated on the annotated
   Kaggle tiles: **3.1 % mean count error** (v2 engine; v1 was 10 %).
4. **Rule engine** (admin-configurable tolerance, default 25 %).

The **AI Verification Result** panel shows: reported vs AI count, deviation,
confidence meter, vegetation coverage, engine + processing time, the decision
explanation, the **annotated detection image**, the **crown-density heatmap**
(red = dense, blue = gaps), a 3×3 **spatial distribution grid** with planting
uniformity, crown-size statistics and the satellite map of the site.

Then demonstrate the three outcomes:
* reported **1000** with site-3 → *within tolerance → pending admin approval*;
* reported **5000** with the same image → **mismatch** (anomaly alert to admins,
  NGO must re-upload);
* upload any non-plantation photo (a selfie / screenshot) → **rejected** +
  **fraud alert** to admins *and to the donors of that project*.

## 5. Admin review, automated decisions & escalation  (UC09, UC13)

Admin → *Plantation Review*:
1. KPI cards (pending / approved / rejected / mismatch). Click the pending row →
   review panel: NGO, project, GPS on the **satellite map** (120 m site radius),
   evidence gallery (extra photos / videos), full AI result with heatmap.
2. **Approve** (with an optional note), **Reject**, or **Request re-upload**
   (escalation workflow): the NGO gets the note and a *Re-upload* button in *My
   Projects*; the corrected evidence is re-verified by the AI and the previous
   version is kept in the record's revision history.
3. *Verification Rules* tab (UC13): tolerance %, **auto-approve** toggle with a
   minimum confidence, low-survival threshold, CO₂ factor. Turn auto-approve on,
   upload again with a matching count → the record is approved automatically.

## 6. Survival Tracking  (FR9)

NGO → *My Projects* → **Record survival** on an approved plantation → alive count
(e.g. 300 of 1000) → survival 30 % is below the 50 % threshold → **low-survival
alerts** go to the NGO, admins and the project's donors. *Analytics* shows the
seasonal survival trend and the **survival comparison across projects** (red
bars below threshold).

## 7. Trust Scoring  (Fig 5.12)

Open any project → click the **Trust NN/100** badge → NGO profile: score ring
with the breakdown (approved projects 25, AI accuracy 35, verified volume 20,
survival 20, **fraud-risk penalty** for rejected/mismatched submissions), the
**fraud-risk rating** badge, and the **6-month trust-score trend** chart.

## 8. Donor Tracking & Transparency Dashboard  (FR10, FR11 · UC07, UC12)

Sign in as **donor**:
1. Dashboard: search / filter projects, **☆ Save this search** → saved-search chips.
2. Open *Save Dadu Reforestation Drive* → funding progress with **25/50/75/100 %
   milestone markers**, verified evidence (AI detections / heatmap / photo tabs),
   satellite site map, recent donations.
3. **Support this project** → amount → bank transfer details + reference →
   "I have completed the deposit" → receipt. The NGO and donor receive a
   thank-you; crossing a milestone notifies everyone who funded the project.
4. *My Donations*: contribution history, **impact by project** cards (trees,
   survival, CO₂, flagged submissions).

## 9. Notifications & Alerts  (FR13 · UC10)

Bell icon → filters (All / Unread / Alerts / Approvals / Milestones), click a
notification to jump to the related page, "✉️ emailed" marks email copies.
*My Account → Notification preferences*: master email switch + per-category
toggles (approvals, alerts, milestones, updates) – the multi-channel delivery.

## 10. Admin Monitoring & Audit Logs  (FR12)

Admin Panel:
* **Manage Users** – search, filter by role/status, change role, block/unblock, delete.
* **Audit Logs** – timestamped, searchable (user, action, role, date range) and
  **exportable as CSV / JSON** for external audit systems.
* **System Health** – overall status, REST API uptime, MongoDB latency, AI
  engine (version, classifier loaded, latency), email channel (mode, sent/failed),
  memory/CPU, verification queue – auto-refreshing every 10 s.

## 11. Reporting & Analytics  (FR11)

*Analytics*: KPI tiles, **AI trend forecast** (least-squares projection, dashed),
trees per month, donations per month, seasonal survival, **regional comparison**
(with survival per region), survival comparison across projects, and
**Export PDF / Export Excel** of the full impact report + plantation ledger.

---

## Module → implementation map

| Module (SRS 1.2) | Where it lives |
|---|---|
| Login & Authentication (JWT, roles, Google OAuth, reset) | `backend/src/routes/authRoutes.js`, `frontend/src/pages/Login|Register|ForgotPassword|ResetPassword.jsx` |
| NGO & Project Onboarding | `ngoRoutes.js`, `projectRoutes.js`, `NgoRegister.jsx`, `StartProject.jsx`, Admin tabs |
| Field Data Capture (GPS, photo/video, **offline sync**) | `plantationRoutes.js`, `middleware/upload.js`, `frontend/src/offline.js`, `OfflineSync.jsx` |
| AI Verification Engine (counting, fraud detection, heatmap, **satellite overlay**, forecast) | `ai-service/detector.py`, `ai-service/main.py`, `utils/verification.js`, `MapView.jsx`, `AiResultPanel.jsx` |
| Trust Scoring (index, fraud risk, **trend**) | `utils/trustScore.js`, `NgoProfile.jsx` |
| Survival Tracking (alerts, **comparison**, seasonal trend) | `plantationRoutes.js` `/survival`, `statsRoutes.js` `/survival-comparison`, `Analytics.jsx` |
| Transparency Dashboard / Reporting (KPIs, charts, PDF/Excel) | `statsRoutes.js`, `reportRoutes.js`, `Analytics.jsx`, `Dashboard.jsx` |
| Donor Tracking (history, impact mapping, **milestones**, **fraud alerts to donors**) | `donationRoutes.js`, `utils/notify.js`, `Donations.jsx`, `DonateBox.jsx` |
| Notifications (in-app + **email**, **preferences**) | `utils/notify.js`, `utils/mailer.js`, `notificationRoutes.js`, `NotificationsBell.jsx`, `Profile.jsx` |
| Admin Monitoring (users, roles, **system health**, **escalation**) | `adminRoutes.js`, `userRoutes.js`, `Admin.jsx` |
| Audit Logs (searchable, role-based, **CSV/JSON export**) | `middleware/audit.js`, `adminRoutes.js` |
| Saved searches (use-case diagram) | `userRoutes.js` `/me/saved-searches`, `Dashboard.jsx` |

## Tests to show

```bash
cd backend   && npm test                      # 21 unit tests: rule engine, carbon, forecast, trust score
cd ai-service && python -m pytest -q          # 8 tests: detector accuracy, relevance rejection, API
cd e2e       && npx playwright test           # 26 browser scenarios against http://localhost:3000
```
