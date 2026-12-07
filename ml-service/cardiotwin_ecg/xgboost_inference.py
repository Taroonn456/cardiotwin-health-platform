"""Serve trusted artifacts produced by the uploaded Colab notebook."""
from pathlib import Path
import joblib
import numpy as np
from .xgboost_pipeline import CLASSES, FS, preprocess, extract_features, SignalQualityError


def load_artifact(path):
    # Joblib is executable pickle: load only operator-owned artifacts, never uploads.
    artifact = joblib.load(Path(path))
    if tuple(artifact.get("labels", ())) != CLASSES:
        raise ValueError("Model labels do not match the PTB-XL superclass order.")
    thresholds = np.asarray(artifact.get("thresholds"), dtype=float)
    if thresholds.shape != (5,) or not np.isfinite(thresholds).all() or np.any((thresholds < 0) | (thresholds > 1)):
        raise ValueError("Expected five finite decision thresholds between zero and one.")
    if not callable(getattr(artifact.get("model"), "predict_proba", None)):
        raise ValueError("Artifact has no probability classifier.")
    return artifact


def score_signal(raw, fs, artifact):
    if fs != FS:
        raise SignalQualityError("XGBoost requires 100 Hz recordings in mV, with 1,000 samples and 12 canonical leads.")
    clean = preprocess(raw)
    features = extract_features(clean)
    scores = np.asarray(artifact["model"].predict_proba(features[None, :]), dtype=float)
    if scores.shape != (1, 5) or not np.isfinite(scores).all() or np.any((scores < 0) | (scores > 1)):
        raise ValueError("Classifier returned invalid probabilities.")
    return clean, {
        "model": "One-vs-rest XGBoost (PTB-XL superclasses)",
        "superclass_probabilities": dict(zip(CLASSES, map(float, scores[0]))),
        "decision_thresholds": dict(zip(CLASSES, map(float, artifact["thresholds"]))),
        "superclass_predictions": dict(zip(CLASSES, map(bool, scores[0] >= artifact["thresholds"]))),
        "validated": False,
        "output_note": "Independent, uncalibrated research classification scores; not a diagnosis or clinical risk estimate.",
        "preprocessing": "100 Hz, 12 leads in mV, 10 s; up to 1% missing samples interpolated; 0.5–40 Hz band-pass; 156 features",
    }