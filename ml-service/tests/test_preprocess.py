import numpy as np
from cardiotwin_ecg.preprocess import TARGET_LEN, preprocess, heart_rate, qtc_bazett


def synth(fs=500, secs=10, bpm=72, leads=12):
    t = np.arange(int(fs * secs)) / fs
    beat = np.zeros_like(t)
    for bt in np.arange(0.3, secs, 60 / bpm):
        beat += np.exp(-((t - bt) / 0.012) ** 2) + 0.25 * np.exp(-((t - bt - 0.28) / 0.05) ** 2)
    sig = beat + 0.5 * np.sin(2 * np.pi * 0.2 * t) + 0.05 * np.sin(2 * np.pi * 50 * t)  # wander + mains
    return np.tile(sig[:, None], (1, leads))


def test_shape_and_normalisation():
    y = preprocess(synth(), 500)
    assert y.shape == (TARGET_LEN, 12) and y.dtype == np.float32
    assert np.allclose(y.mean(0), 0, atol=1e-3) and np.allclose(y.std(0), 1, atol=1e-2)


def test_handles_nans_and_short_records():
    x = synth(secs=4); x[100:120] = np.nan
    y = preprocess(x, 500)
    assert y.shape == (TARGET_LEN, 12) and np.isfinite(y).all()


def test_heart_rate_detected():
    assert abs(heart_rate(synth(bpm=72)[:, 0], 500) - 72) < 3
    assert abs(heart_rate(synth(bpm=110)[:, 0], 500) - 110) < 4


def test_qtc_bazett():
    assert round(qtc_bazett(400, 60)) == 400
