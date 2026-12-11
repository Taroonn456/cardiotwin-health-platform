"""Beat-shape and rhythm features from CardioTwin_ECG_Morphology_Training (378 total).

Copied from the uploaded cardiotwin_morphology.py; training and serving must match.
Peak finding is a feature heuristic, not clinical interval measurement.
"""
import numpy as np
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, find_peaks, sosfiltfilt
from .xgboost_pipeline import FS, extract_features

QRS_FILTER = butter(2, (8, 22), btype="bandpass", fs=FS, output="sos")
OFFSETS = np.arange(-20, 45)
FEATURE_VERSION = "ptbxl_morphology_v1"


def morphology_features(filtered):
    qrs = sosfiltfilt(QRS_FILTER, filtered, axis=0)
    scale = np.maximum(np.quantile(np.abs(qrs), 0.95, axis=0), 1e-5)
    energy = uniform_filter1d(np.mean(np.minimum((qrs / scale) ** 2, 49), axis=1), size=7)
    prominence = max(0.1, 0.28 * (np.quantile(energy, 0.95) - np.median(energy)))
    peaks, _ = find_peaks(energy, distance=25, prominence=prominence)
    rr = np.diff(peaks) / FS
    rhythm = [float(len(peaks)), *(np.quantile(rr, [0.1, 0.5, 0.9]) if rr.size else [np.nan] * 3),
              float(rr.std()) if rr.size else np.nan,
              float(np.sqrt(np.mean(np.diff(rr) ** 2))) if rr.size > 1 else np.nan]
    centers = peaks[(peaks >= -OFFSETS[0]) & (peaks + OFFSETS[-1] < len(filtered))]
    if centers.size == 0:
        return np.r_[rhythm, np.full((13 + 5) * filtered.shape[1], np.nan)]
    beats = filtered[centers[:, None] + OFFSETS[None, :]]
    template = np.median(beats, axis=0)
    template -= np.mean(template[:5], axis=0)
    pooled = template.reshape(13, 5, filtered.shape[1]).mean(axis=1)
    summaries = np.vstack([
        pooled,
        template[14:27].min(axis=0), template[14:27].max(axis=0),
        np.mean(template[28:37], axis=0),
        template[36:61].min(axis=0), template[36:61].max(axis=0),
    ])
    return np.r_[rhythm, summaries.T.ravel()]


def feature_vector(filtered):
    return np.r_[extract_features(filtered), morphology_features(filtered)].astype(np.float32)
