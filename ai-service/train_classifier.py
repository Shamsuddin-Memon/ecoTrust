"""
Train the vegetation-presence classifier used by the EcoTrust AI service to
reject fake or irrelevant plantation submissions.

Training data: Kaggle dataset `mcagriaksoy/trees-in-satellite-imagery`
(5,200 'Trees' + 5,200 'NoTrees' 64x64 RGB satellite chips).

The classifier is a RandomForest over 12 hand-crafted color/texture features
(HSV statistics, Excess-Green index, green-pixel fraction, edge density), so
it needs no GPU and the saved model is a few hundred KB.

Usage:
    uv run --with scikit-learn --with opencv-python-headless --with joblib \
        python train_classifier.py <dataset_dir>

Outputs models/vegetation_clf.pkl
"""

import os
import sys
import glob

import cv2
import numpy as np
import joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, classification_report

from features import chip_features  # shared with the runtime service


def load_split(dataset_dir):
    X, y = [], []
    for label, folder in ((1, "Trees"), (0, "NoTrees")):
        paths = glob.glob(os.path.join(dataset_dir, "**", folder, "*.jpg"),
                          recursive=True)
        print(f"{folder}: {len(paths)} images")
        for p in paths:
            img = cv2.imread(p)
            if img is None:
                continue
            X.append(chip_features(img))
            y.append(label)
    return np.array(X, dtype=np.float32), np.array(y, dtype=np.int32)


def main():
    dataset_dir = sys.argv[1]
    X, y = load_split(dataset_dir)
    print("feature matrix:", X.shape)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y)

    clf = RandomForestClassifier(
        n_estimators=150, max_depth=14, n_jobs=-1, random_state=42)
    clf.fit(X_train, y_train)

    pred = clf.predict(X_test)
    print("holdout accuracy:", round(accuracy_score(y_test, pred), 4))
    print(classification_report(y_test, pred, target_names=["NoTrees", "Trees"]))

    out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "vegetation_clf.pkl")
    joblib.dump(clf, out_path, compress=3)
    print("saved", out_path)


if __name__ == "__main__":
    main()
