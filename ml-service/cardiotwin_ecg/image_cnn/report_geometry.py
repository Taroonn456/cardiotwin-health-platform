"""Conservative digitizer for upright SE-3 sequential 3×4 ECG scans."""
from __future__ import annotations

import io
import re

import numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import label
from scipy.signal import butter, find_peaks, sosfiltfilt

LAYOUT = (("I", "AVR", "V1", "V4"), ("II", "AVL", "V2", "V5"), ("III", "AVF", "V3", "V6"))
FILTER = butter(3, (0.5, 40), btype="bandpass", fs=100, output="sos")

SPEED_GAIN = r"\b25\s*mm\s*/\s*s\s+10\s*mm\s*/\s*m\s*v\b"
SEQUENTIAL = r"\b4\s*[*x×]\s*2[.,]5\s*s"
DEVICE = r"\bSE\s*-\s*3\b"
FOOTER = re.compile(rf"{SPEED_GAIN}\s+{SEQUENTIAL}[^\r\n]{{0,24}}?([♥❤#])\s*(\d{{2,3}})\s+{DEVICE}", re.I)
LAYOUT_LINE = re.compile(rf"{SPEED_GAIN}\s+{SEQUENTIAL}[^\r\n]*{DEVICE}", re.I)


class DigitizationError(ValueError):
    """The scan does not meet the supported layout or quality checks."""


def footer_rate(text: str) -> int | None:
    # Tesseract reads this device's printed heart glyph as '#' on some scans.
    matches = {int(match[2]) for match in FOOTER.finditer(text)}
    return next(iter(matches)) if len(matches) == 1 else None


def grid_bounds(rgb):
    r, g, b = np.moveaxis(rgb.astype(np.int16), -1, 0)
    red = (r - g > 25) & (r - b > 25)
    rows = np.flatnonzero(red.mean(axis=1) > 0.65)
    columns = np.flatnonzero(red.mean(axis=0) > 0.55)
    if rows.size < 2 or columns.size < 2:
        raise DigitizationError("The rectangular red grid border is not clear.")
    x0, x1, y0, y1 = columns[0], columns[-1], rows[0], rows[-1]
    if x1 - x0 < 1100 or not 1.6 <= (x1 - x0) / max(y1 - y0, 1) <= 1.85:
        raise DigitizationError("The scan resolution or grid proportions differ from the supported format.")
    return x0, x1, y0, y1


def pulse_height(mask, rows, start, end, expected):
    heights = []
    for center in rows:
        region = mask[center - round(expected * 1.3):center + round(expected * 0.25), start:end]
        if not region.size:
            continue
        longest = 0
        for column in region.T:
            components, _ = label(column)
            longest = max(longest, np.bincount(components)[1:].max(initial=0))
        if 0.84 * expected <= longest <= 1.16 * expected:
            heights.append(longest)
    if len(heights) < 3:
        raise DigitizationError("The voltage calibration pulses could not be confirmed.")
    return float(np.median(heights))


def extract_strip(mask, center, half_height, x0, x1, count, px_per_mv):
    width = x1 - x0
    first, last = round(13 * width / count), width - round(5 * width / count)
    region = mask[center - half_height:center + half_height + 1, x0 + first:x0 + last]
    track = np.array([
        np.median(positions) if (positions := np.flatnonzero(column)).size else np.nan
        for column in region.T
    ])
    seen = np.isfinite(track)
    if not seen.size or seen.mean() < 0.93:
        raise DigitizationError("A printed lead could not be traced reliably.")
    columns = np.arange(first, last)
    sample_x = np.arange(count) * width / count
    resampled = np.interp(sample_x, columns[seen], track[seen])
    voltage = (np.median(resampled) - resampled) / px_per_mv
    return sosfiltfilt(FILTER, voltage)


def digitize(raw: bytes, text: str, printed_rate: int | None):
    if not (printed_rate and LAYOUT_LINE.search(text)):
        raise DigitizationError("This scan does not match the supported calibrated SE-3 layout.")
    with Image.open(io.BytesIO(raw)) as source:
        rgb = np.asarray(ImageOps.exif_transpose(source).convert("RGB"))
    left, right, top, bottom = grid_bounds(rgb)
    width, height = right - left, bottom - top
    edges = np.rint(np.linspace(left + 0.040 * width, left + 0.974 * width, 5)).astype(int)
    centers = np.rint(top + height * np.array([0.146, 0.393, 0.640, 0.880])).astype(int)
    mask = rgb.max(axis=2) < 110
    expected = (edges[-1] - edges[0]) / 25
    gain = pulse_height(mask, centers, left + 3, edges[0] - 6, expected)
    half_height = round(height * 0.112)
    segments = {
        lead: extract_strip(mask, centers[row], half_height, edges[col], edges[col + 1], 250, gain)
        for row, group in enumerate(LAYOUT) for col, lead in enumerate(group)
    }
    rhythm = extract_strip(mask, centers[-1], half_height, edges[0], edges[-1], 1000, gain)
    peaks, _ = find_peaks(rhythm, prominence=0.35, distance=30)
    estimated_rate = round(6000 / np.median(np.diff(peaks))) if peaks.size >= 5 else None
    if estimated_rate is None or abs(estimated_rate - printed_rate) > 10:
        raise DigitizationError("The rhythm strip and printed heart rate did not agree.")
    return segments, rhythm, estimated_rate
