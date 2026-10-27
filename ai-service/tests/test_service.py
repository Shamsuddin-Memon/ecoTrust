"""
Unit + API tests for the AI verification service.

Run from ai-service/:   python -m pytest -q
"""
import glob
import os
import sys

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from detector import OpenCVDetector, vegetation_mask  # noqa: E402
import main  # noqa: E402

SAMPLE_DIR = os.path.join(os.path.dirname(ROOT), "sample-data")
GROUND_TRUTH = {"plantation-site-1.jpg": 712, "plantation-site-2.jpg": 1425, "plantation-site-3.jpg": 1024}


def synthetic_plantation(n_cols=8, n_rows=7, radius=14, spacing=48, seed=1):
    """Brown soil with a grid of green crowns -> known tree count."""
    rng = np.random.default_rng(seed)
    h, w = n_rows * spacing + 2 * spacing, n_cols * spacing + 2 * spacing
    img = np.zeros((h, w, 3), np.uint8)
    img[:] = (70, 110, 150)  # BGR soil
    img = img + rng.integers(-8, 8, img.shape).astype(np.int16).clip(-8, 8).astype(np.uint8)
    for r in range(n_rows):
        for c in range(n_cols):
            cx = spacing + c * spacing + int(rng.integers(-4, 4))
            cy = spacing + r * spacing + int(rng.integers(-4, 4))
            cv2.circle(img, (cx, cy), radius, (40, 170, 50), -1)
            cv2.circle(img, (cx - 3, cy - 3), radius // 2, (60, 200, 70), -1)
    return img, n_cols * n_rows


def test_vegetation_mask_isolates_green():
    img, n = synthetic_plantation()
    veg, exg = vegetation_mask(img)
    frac = np.count_nonzero(veg) / veg.size
    assert 0.05 < frac < 0.6
    assert exg[veg > 0].mean() > exg[veg == 0].mean()


def test_counts_synthetic_grid_within_tolerance():
    img, n = synthetic_plantation()
    res = OpenCVDetector().detect(img)
    assert res["method"] == "opencv"
    assert abs(res["tree_count"] - n) / n < 0.15, res["tree_count"]
    assert len(res["boxes"]) == res["raw_count"]
    assert len(res["centers"]) == res["raw_count"]
    assert 0 < res["confidence"] <= 0.95
    d = res["details"]
    assert len(d["gridCounts"]) == 3 and len(d["gridCounts"][0]) == 3
    assert sum(map(sum, d["gridCounts"])) == res["raw_count"]
    assert d["crownDiameterPx"]["median"] > 0


def test_blank_image_has_no_trees():
    img = np.full((400, 400, 3), 128, np.uint8)
    res = OpenCVDetector().detect(img)
    assert res["tree_count"] == 0
    assert res["boxes"] == []


@pytest.mark.skipif(not os.path.isdir(SAMPLE_DIR), reason="sample-data not present")
def test_ground_truth_tiles_mean_error_under_10_percent():
    det = OpenCVDetector()
    errs = []
    for name, gt in GROUND_TRUTH.items():
        img = cv2.imread(os.path.join(SAMPLE_DIR, name))
        if img is None:
            pytest.skip("sample tile missing")
        errs.append(abs(det.detect(img)["tree_count"] - gt) / gt)
    assert np.mean(errs) < 0.10, errs


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as c:
        yield c


def test_health(client):
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["engine"] in ("opencv", "deepforest")
    assert body["vegetationClassifier"] is True


def _post(client, img, name="x.png"):
    ok, buf = cv2.imencode(".png", img)
    return client.post("/detect", files={"image": (name, buf.tobytes(), "image/png")})


def test_detect_rejects_irrelevant_image(client):
    img = np.full((512, 512, 3), (200, 200, 200), np.uint8)  # grey wall
    cv2.rectangle(img, (100, 100), (400, 400), (90, 90, 90), -1)
    body = _post(client, img).json()
    assert body["relevant"] is False
    assert body["treeCount"] == 0
    assert body["annotatedImage"] is None
    assert "relevance" in body["details"]


def test_detect_returns_rich_output_for_plantation(client):
    img, n = synthetic_plantation()
    body = _post(client, img).json()
    assert body["relevant"] is True
    assert abs(body["treeCount"] - n) / n < 0.15
    assert body["annotatedImage"] and body["heatmapImage"]
    assert body["details"]["gridCounts"]
    assert body["processingMs"] >= 0
    assert body["engineVersion"]


def test_detect_rejects_corrupt_upload(client):
    r = client.post("/detect", files={"image": ("bad.jpg", b"not-an-image", "image/jpeg")})
    assert r.status_code == 400
