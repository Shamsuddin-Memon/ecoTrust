"""
EcoTrust AI Verification Service.

Endpoints:
    GET  /health          -> engine + model status
    POST /detect          -> multipart image upload, returns tree count,
                             confidence, vegetation coverage and an
                             annotated preview image.

Pipeline (matches SRS FR6/FR7 and report Fig 5.9):
    1. Vegetation-presence classifier (RandomForest trained on the Kaggle
       'Trees in Satellite Imagery' dataset) tiles the upload and rejects
       fake/irrelevant images that contain no vegetation.
    2. Tree crown detection (DeepForest if available, otherwise the OpenCV
       watershed detector) counts individual trees and reports confidence.
"""

import base64
import io
import os

import cv2
import joblib
import numpy as np
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from detector import build_detector
from features import chip_features

GRID = 8                       # relevance check tiles the image into GRID x GRID chips
MIN_TREE_TILE_FRACTION = 0.06  # below this the image is rejected as irrelevant
ANNOTATED_MAX_DIM = 900
ANNOTATED_MAX_BOXES = 800

app = FastAPI(title="EcoTrust AI Verification Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)

detector = None
veg_clf = None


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
         tiles whose color profile differs from the training chips.
    Returns (relevant, tile_fraction, green_fraction).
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
        return False, 0.0, 0.0
    arr = np.array(feats, dtype=np.float32)
    green_fraction = float(arr[:, 8].mean())
    if veg_clf is not None:
        tile_fraction = float(veg_clf.predict(arr).mean())
    else:
        tile_fraction = float(np.mean(arr[:, 8] > 0.15))
    relevant = (tile_fraction >= MIN_TREE_TILE_FRACTION) or (green_fraction >= 0.12)
    return relevant, tile_fraction, green_fraction


def annotate(img_bgr, boxes):
    """Draw detection boxes and return a base64 JPEG preview."""
    img = img_bgr.copy()
    h, w = img.shape[:2]
    for (xmin, ymin, xmax, ymax) in boxes[:ANNOTATED_MAX_BOXES]:
        cv2.rectangle(img, (xmin, ymin), (xmax, ymax), (60, 220, 60), 2)
    if max(h, w) > ANNOTATED_MAX_DIM:
        s = ANNOTATED_MAX_DIM / max(h, w)
        img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80])
    if not ok:
        return None
    return base64.b64encode(buf.tobytes()).decode("ascii")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "engine": detector.method if detector else "not-loaded",
        "vegetationClassifier": veg_clf is not None,
    }


@app.post("/detect")
async def detect(image: UploadFile = File(...)):
    raw = await image.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty upload")
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Unsupported or corrupt image")

    relevant, tile_fraction, green_fraction = relevance_check(img)
    coverage = round(max(tile_fraction, green_fraction), 3)

    if not relevant:
        return {
            "relevant": False,
            "treeCount": 0,
            "confidence": 0.95,
            "vegetationCoverage": coverage,
            "method": detector.method,
            "message": "No trees detected in the image. The submission "
                       "appears to be irrelevant to a plantation site.",
            "annotatedImage": None,
        }

    result = detector.detect(img)
    return {
        "relevant": True,
        "treeCount": result["tree_count"],
        "confidence": result["confidence"],
        "vegetationCoverage": coverage,
        "method": result["method"],
        "message": f"Detected {result['tree_count']} trees "
                   f"({result['method']} engine).",
        "annotatedImage": annotate(img, result["boxes"]),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 8001)))
