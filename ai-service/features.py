"""Shared feature extraction for the vegetation-presence classifier."""

import cv2
import numpy as np

CHIP_SIZE = 64


def chip_features(img_bgr):
    """12 color/texture features from a BGR image chip (any size)."""
    img = cv2.resize(img_bgr, (CHIP_SIZE, CHIP_SIZE),
                     interpolation=cv2.INTER_AREA)

    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    h, s, v = [c.astype(np.float32) for c in cv2.split(hsv)]

    b, g, r = [c.astype(np.float32) for c in cv2.split(img)]
    total = b + g + r + 1e-6
    exg = 2.0 * (g / total) - (r / total) - (b / total)

    green_mask = cv2.inRange(hsv, (25, 30, 20), (95, 255, 255))
    green_fraction = float(np.count_nonzero(green_mask)) / green_mask.size

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    edge_density = float(cv2.Laplacian(gray, cv2.CV_32F).var())

    return [
        float(h.mean()), float(h.std()),
        float(s.mean()), float(s.std()),
        float(v.mean()), float(v.std()),
        float(exg.mean()), float(exg.std()),
        green_fraction,
        edge_density,
        float(gray.mean()), float(gray.std()),
    ]
