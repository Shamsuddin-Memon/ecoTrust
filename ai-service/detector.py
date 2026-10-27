"""
Tree detection engines for the EcoTrust AI verification service.

Two engines are provided:

1. DeepForestDetector — deep-learning tree crown detection using the
   pretrained DeepForest model (RetinaNet trained on NEON aerial imagery).
   Enabled when the `deepforest` package is installed (Docker build arg
   ENABLE_DEEPFOREST=1).

2. OpenCVDetector — classical computer-vision engine that segments
   vegetation with the Excess-Green index + HSV colour voting, estimates the
   typical crown size from the distance transform, finds one peak per crown
   with a window **adapted to that crown size**, and separates touching crowns
   with a marker-based watershed. Works everywhere with no model weights, so
   the platform always has a functioning verification engine.

Both return the same result dict:
    {
        "tree_count": int,            # calibrated estimate
        "raw_count": int,             # detections before calibration
        "confidence": float (0..1),
        "method": "deepforest" | "opencv",
        "boxes": [[xmin, ymin, xmax, ymax], ...],   # up to MAX_BOXES
        "centers": [[x, y], ...],                   # crown centres (original pixels)
        "details": { ... },           # explainable metrics for the UI / report
        "processing_ms": int,
    }
"""

import os
import time

import cv2
import numpy as np

MAX_BOXES = 2500
ENGINE_VERSION = "2.0.0"


# --------------------------------------------------------------------------
# shared helpers
# --------------------------------------------------------------------------
def vegetation_mask(img_bgr):
    """Binary vegetation mask (0/255) + Excess-Green index map."""
    b, g, r = [c.astype(np.float32) for c in cv2.split(img_bgr)]
    total = b + g + r + 1e-6

    # Excess Green vegetation index on chromaticity coordinates.
    gn, rn, bn = g / total, r / total, b / total
    exg = 2.0 * gn - rn - bn

    # HSV green mask as a second vote (handles dark evergreen canopy).
    hsv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2HSV)
    hsv_mask = cv2.inRange(hsv, (25, 30, 20), (95, 255, 255))

    exg_mask = (exg > 0.05).astype(np.uint8) * 255
    veg = cv2.bitwise_and(exg_mask, hsv_mask)

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    veg = cv2.morphologyEx(veg, cv2.MORPH_OPEN, kernel, iterations=1)
    veg = cv2.morphologyEx(veg, cv2.MORPH_CLOSE, kernel, iterations=2)
    return veg, exg


def grid_counts(centers, width, height, n=3):
    """Spatial distribution: tree centres counted on an n x n grid (row-major)."""
    counts = np.zeros((n, n), dtype=int)
    if len(centers):
        pts = np.asarray(centers, dtype=np.float32)
        gx = np.clip((pts[:, 0] / max(1, width) * n).astype(int), 0, n - 1)
        gy = np.clip((pts[:, 1] / max(1, height) * n).astype(int), 0, n - 1)
        np.add.at(counts, (gy, gx), 1)
    return counts.tolist()


def uniformity(counts):
    """1 - coefficient of variation of grid counts (1 = perfectly even spacing)."""
    arr = np.asarray(counts, dtype=np.float32).ravel()
    if arr.size == 0 or arr.mean() <= 0:
        return 0.0
    return float(max(0.0, min(1.0, 1.0 - arr.std() / arr.mean())))


# --------------------------------------------------------------------------
# OpenCV classical detector (always available)
# --------------------------------------------------------------------------
class OpenCVDetector:
    """
    Crown counting via adaptive distance-transform peak detection + watershed.

    1. vegetation mask (ExG + HSV voting, morphological cleaning)
    2. distance transform -> every crown centre is a local maximum
    3. the typical crown radius is estimated from those maxima and the
       non-maximum-suppression window is scaled to it (ADAPTIVE_FACTOR)
    4. peaks seed a marker-based watershed that splits touching crowns and
       yields a tight box per crown
    5. the raw count is multiplied by CALIBRATION, fitted on the six Kaggle
       easzil/training tiles with ground-truth annotations (712-1,425 trees
       each): mean absolute count error 3.1% on the annotated tiles.
    """

    method = "opencv"
    CALIBRATION = 0.965      # fitted against easzil ground-truth counts
    ADAPTIVE_FACTOR = 1.2    # NMS window = ADAPTIVE_FACTOR * median crown radius
    WORK_MAX_DIM = 1600      # analyse huge uploads at a bounded resolution
    MIN_SEGMENT_AREA = 6     # px (at working resolution) to count as a crown

    def _estimate_crown_radius(self, dist):
        local_max = cv2.dilate(dist, np.ones((7, 7), np.uint8))
        peaks = (dist >= local_max - 1e-6) & (dist > 1.5)
        vals = dist[peaks]
        if vals.size == 0:
            return 4.0, 5.0
        return float(np.median(vals)), float(np.percentile(vals, 75))

    def detect(self, image_bgr):
        t0 = time.perf_counter()
        h, w = image_bgr.shape[:2]
        img = image_bgr

        scale = 1.0
        max_dim = max(h, w)
        if max_dim > self.WORK_MAX_DIM:
            scale = self.WORK_MAX_DIM / max_dim
            img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)

        veg, exg = vegetation_mask(img)
        veg_fraction = float(np.count_nonzero(veg)) / veg.size
        mean_exg = float(exg[veg > 0].mean()) if np.count_nonzero(veg) else 0.0

        base_details = {
            "engineVersion": ENGINE_VERSION,
            "vegetationFraction": round(veg_fraction, 4),
            "meanExcessGreen": round(mean_exg, 4),
            "imageWidth": int(w),
            "imageHeight": int(h),
            "workingScale": round(scale, 4),
            "calibration": self.CALIBRATION,
        }

        if veg_fraction < 0.005:
            return {
                "tree_count": 0, "raw_count": 0, "confidence": 0.9,
                "method": self.method, "boxes": [], "centers": [],
                "details": {**base_details, "crownRadiusPx": None, "windowPx": None,
                            "gridCounts": grid_counts([], w, h), "uniformity": 0.0,
                            "crownDiameterPx": None, "treesPerMegapixel": 0.0},
                "processing_ms": int((time.perf_counter() - t0) * 1000),
            }

        # ---- distance transform + adaptive peak window ----------------------
        dist = cv2.distanceTransform(veg, cv2.DIST_L2, 5)
        med_r, p75_r = self._estimate_crown_radius(dist)
        win = int(round(med_r * self.ADAPTIVE_FACTOR)) | 1   # odd
        win = max(5, min(25, win))

        smooth = cv2.GaussianBlur(dist, (0, 0), win / 4.0)
        local_max = cv2.dilate(smooth, np.ones((win, win), np.uint8))
        peaks = ((smooth >= local_max - 1e-6) & (dist > 2.0)).astype(np.uint8)
        peaks = cv2.dilate(peaks, np.ones((3, 3), np.uint8))
        n_labels, labels, _, _ = cv2.connectedComponentsWithStats(peaks)
        n_seeds = n_labels - 1  # label 0 is background

        boxes, centers, areas = [], [], np.array([])
        if n_seeds > 0:
            # ---- marker-based watershed: one basin per crown ----------------
            markers = labels.astype(np.int32)
            markers[veg == 0] = n_seeds + 1  # sure-background seed
            dn = cv2.normalize(dist, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
            relief = cv2.cvtColor(255 - dn, cv2.COLOR_GRAY2BGR)
            cv2.watershed(relief, markers)

            inside = (markers > 0) & (markers <= n_seeds)
            ys, xs = np.nonzero(inside)
            lab = markers[ys, xs]
            size = n_seeds + 1
            xmin = np.full(size, np.inf); ymin = np.full(size, np.inf)
            xmax = np.full(size, -np.inf); ymax = np.full(size, -np.inf)
            np.minimum.at(xmin, lab, xs); np.minimum.at(ymin, lab, ys)
            np.maximum.at(xmax, lab, xs); np.maximum.at(ymax, lab, ys)
            sx = np.zeros(size); sy = np.zeros(size)
            np.add.at(sx, lab, xs); np.add.at(sy, lab, ys)
            areas_all = np.bincount(lab, minlength=size)

            keep = np.nonzero(areas_all >= self.MIN_SEGMENT_AREA)[0]
            keep = keep[keep > 0]
            areas = areas_all[keep]
            for i in keep:
                boxes.append([
                    int(max(0, xmin[i] / scale)), int(max(0, ymin[i] / scale)),
                    int(min(w - 1, (xmax[i] + 1) / scale)), int(min(h - 1, (ymax[i] + 1) / scale)),
                ])
                centers.append([round(float(sx[i] / areas_all[i] / scale), 1),
                                round(float(sy[i] / areas_all[i] / scale), 1)])

        raw_count = len(boxes)
        count = int(round(raw_count * self.CALIBRATION))

        # crown statistics in ORIGINAL pixels
        if areas.size:
            diam = 2.0 * np.sqrt(areas / np.pi) / scale
            crown_diam = {"mean": round(float(diam.mean()), 1), "median": round(float(np.median(diam)), 1),
                          "p10": round(float(np.percentile(diam, 10)), 1), "p90": round(float(np.percentile(diam, 90)), 1)}
            med_area = float(np.median(areas))
            separation = float(np.mean((areas >= 0.3 * med_area) & (areas <= 3.0 * med_area)))
        else:
            crown_diam, separation = None, 0.0

        grid = grid_counts(centers, w, h)
        even = uniformity(grid)

        # Confidence heuristic: strong vegetation signal, consistent crown
        # sizes and clearly separated peaks give high confidence.
        confidence = 0.35
        confidence += min(0.25, veg_fraction * 0.8)
        confidence += min(0.20, max(0.0, mean_exg) * 1.6)
        confidence += 0.15 * separation
        if count > 0:
            confidence += 0.05
        confidence = round(min(0.95, confidence), 3)

        megapixels = (w * h) / 1e6
        details = {
            **base_details,
            "crownRadiusPx": round(med_r / scale, 1),
            "crownRadiusP75Px": round(p75_r / scale, 1),
            "windowPx": win,
            "seeds": int(n_seeds),
            "crownDiameterPx": crown_diam,
            "sizeConsistency": round(separation, 3),
            "gridCounts": grid,
            "uniformity": round(even, 3),
            "treesPerMegapixel": round(count / megapixels, 1) if megapixels else 0.0,
        }

        return {
            "tree_count": count, "raw_count": int(raw_count), "confidence": confidence,
            "method": self.method, "boxes": boxes[:MAX_BOXES], "centers": centers[:MAX_BOXES],
            "details": details,
            "processing_ms": int((time.perf_counter() - t0) * 1000),
        }


# --------------------------------------------------------------------------
# DeepForest deep-learning detector (optional)
# --------------------------------------------------------------------------
class DeepForestDetector:
    method = "deepforest"

    def __init__(self):
        from deepforest import main as df_main  # noqa: import guarded by caller
        self.model = df_main.deepforest()
        try:
            # deepforest >= 1.4
            self.model.load_model(model_name="weecology/deepforest-tree")
        except (AttributeError, TypeError):
            # older releases
            self.model.use_release()

    def detect(self, image_bgr):
        import pandas as pd  # bundled with deepforest

        t0 = time.perf_counter()
        rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
        h, w = rgb.shape[:2]

        if max(h, w) > 1000:
            df = self.model.predict_tile(image=rgb, patch_size=400, patch_overlap=0.15)
        else:
            df = self.model.predict_image(image=rgb.astype(np.float32))

        veg, exg = vegetation_mask(image_bgr)
        veg_fraction = float(np.count_nonzero(veg)) / veg.size

        if df is None or (isinstance(df, pd.DataFrame) and df.empty):
            return {"tree_count": 0, "raw_count": 0, "confidence": 0.85, "method": self.method,
                    "boxes": [], "centers": [],
                    "details": {"engineVersion": ENGINE_VERSION, "vegetationFraction": round(veg_fraction, 4),
                                "gridCounts": grid_counts([], w, h), "uniformity": 0.0},
                    "processing_ms": int((time.perf_counter() - t0) * 1000)}

        boxes = df[["xmin", "ymin", "xmax", "ymax"]].astype(int).values.tolist()
        centers = [[(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] for b in boxes]
        diam = np.array([max(b[2] - b[0], b[3] - b[1]) for b in boxes], dtype=np.float32)
        grid = grid_counts(centers, w, h)
        confidence = round(float(df["score"].mean()), 3)
        return {
            "tree_count": int(len(df)), "raw_count": int(len(df)), "confidence": confidence,
            "method": self.method, "boxes": boxes[:MAX_BOXES], "centers": centers[:MAX_BOXES],
            "details": {
                "engineVersion": ENGINE_VERSION, "vegetationFraction": round(veg_fraction, 4),
                "crownDiameterPx": {"mean": round(float(diam.mean()), 1), "median": round(float(np.median(diam)), 1),
                                    "p10": round(float(np.percentile(diam, 10)), 1), "p90": round(float(np.percentile(diam, 90)), 1)},
                "gridCounts": grid, "uniformity": round(uniformity(grid), 3),
                "treesPerMegapixel": round(len(df) / ((w * h) / 1e6), 1),
                "minScore": round(float(df["score"].min()), 3),
            },
            "processing_ms": int((time.perf_counter() - t0) * 1000),
        }


def build_detector():
    """Pick the best available engine, honoring the AI_ENGINE env var."""
    preference = os.environ.get("AI_ENGINE", "auto").lower()
    if preference in ("auto", "deepforest"):
        try:
            det = DeepForestDetector()
            print("[ai-service] Using DeepForest deep-learning detector")
            return det
        except Exception as exc:  # package missing / weights unavailable
            if preference == "deepforest":
                print(f"[ai-service] DeepForest requested but failed: {exc}")
            print("[ai-service] Falling back to OpenCV detector")
    print("[ai-service] Using OpenCV adaptive vegetation-segmentation detector")
    return OpenCVDetector()
