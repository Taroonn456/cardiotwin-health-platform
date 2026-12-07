"""Signal preprocessing shared by training and inference.

Pipeline per record (shape: samples x leads):
  1. replace NaN/inf by linear interpolation
  2. resample to TARGET_FS (100 Hz, matching PTB-XL records100)
  3. 0.5-40 Hz zero-phase Butterworth band-pass (removes baseline wander + EMG/HF noise)
  4. 50/60 Hz notch when the sampling rate allows it
  5. fixed length crop / zero-pad to 10 s
  6. per-lead z-score normalisation
"""
from __future__ import annotations
import numpy as np
from scipy import signal

TARGET_FS = 100
TARGET_SECONDS = 10
TARGET_LEN = TARGET_FS * TARGET_SECONDS


def _as_2d(x: np.ndarray) -> np.ndarray:
    x = np.asarray(x, dtype=np.float64)
    return x[:, None] if x.ndim == 1 else x


def fill_nans(x: np.ndarray) -> np.ndarray:
    x = _as_2d(x).copy()
    idx = np.arange(len(x))
    for j in range(x.shape[1]):
        bad = ~np.isfinite(x[:, j])
        if bad.all():
            x[:, j] = 0.0
        elif bad.any():
            x[bad, j] = np.interp(idx[bad], idx[~bad], x[~bad, j])
    return x


def resample(x: np.ndarray, fs: float, target_fs: int = TARGET_FS) -> np.ndarray:
    if fs == target_fs:
        return x
    n = int(round(len(x) * target_fs / fs))
    return signal.resample_poly(x, target_fs, int(fs), axis=0)[:n] if float(fs).is_integer() else signal.resample(x, n, axis=0)


def bandpass(x: np.ndarray, fs: float, lo: float = 0.5, hi: float = 40.0, order: int = 3) -> np.ndarray:
    hi = min(hi, 0.45 * fs)
    sos = signal.butter(order, [lo, hi], btype="band", fs=fs, output="sos")
    return signal.sosfiltfilt(sos, x, axis=0)


def notch(x: np.ndarray, fs: float, freq: float = 50.0, q: float = 30.0) -> np.ndarray:
    if freq >= fs / 2:
        return x
    b, a = signal.iirnotch(freq, q, fs)
    return signal.filtfilt(b, a, x, axis=0)


def fix_length(x: np.ndarray, length: int = TARGET_LEN) -> np.ndarray:
    if len(x) >= length:
        start = (len(x) - length) // 2
        return x[start : start + length]
    pad = np.zeros((length - len(x), x.shape[1]))
    return np.vstack([x, pad])


def zscore(x: np.ndarray, eps: float = 1e-6) -> np.ndarray:
    return (x - x.mean(axis=0, keepdims=True)) / (x.std(axis=0, keepdims=True) + eps)


def preprocess(x: np.ndarray, fs: float, mains_hz: float = 50.0) -> np.ndarray:
    """Return float32 array (TARGET_LEN, leads) ready for the model."""
    x = fill_nans(x)
    x = resample(x, fs)
    x = bandpass(x, TARGET_FS)
    x = notch(x, TARGET_FS, mains_hz)
    x = fix_length(x)
    return zscore(x).astype(np.float32)


def detect_r_peaks(lead: np.ndarray, fs: float) -> np.ndarray:
    """Pan-Tompkins style R-peak detection on one (filtered) lead."""
    y = bandpass(_as_2d(lead), fs, 5.0, 15.0)[:, 0]
    y = np.diff(y, prepend=y[0]) ** 2
    win = max(1, int(0.15 * fs))
    y = np.convolve(y, np.ones(win) / win, mode="same")
    peaks, _ = signal.find_peaks(y, height=0.3 * np.percentile(y, 99), distance=int(0.3 * fs))
    # refine to the max of the raw lead within +-50 ms
    r = int(0.05 * fs)
    raw = np.abs(lead - np.median(lead))
    return np.array([max(0, p - r) + int(np.argmax(raw[max(0, p - r) : p + r + 1])) for p in peaks], dtype=int)


def heart_rate(lead: np.ndarray, fs: float) -> float | None:
    peaks = detect_r_peaks(lead, fs)
    if len(peaks) < 3:
        return None
    rr = np.diff(peaks) / fs
    rr = rr[(rr > 0.3) & (rr < 2.0)]
    return float(round(60.0 / np.median(rr), 1)) if len(rr) else None


def qtc_bazett(qt_ms: float, hr_bpm: float) -> float:
    return qt_ms / np.sqrt(60.0 / hr_bpm)
