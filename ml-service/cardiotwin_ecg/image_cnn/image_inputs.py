"""Raster training images and pixel-only preparation for ECG report scans."""
from pathlib import Path
from tempfile import NamedTemporaryFile

import numpy as np
from PIL import Image, ImageDraw, ImageOps

from .ptbxl_reference import CLASSES, LEADS, SignalQualityError, load_metadata, preprocess, read_ecg
from .report_geometry import LAYOUT, grid_bounds, pulse_height

H, W = 44, 128
TILES = 13
VOLTAGE_HALF_RANGE = 1.75
FORMAT = "sequential-3x4-rhythm-II-pixels-v1"


def render_tile(wave):
    samples = np.asarray(wave)
    height, width = H * 2, max(W * 2, len(samples))
    centered = samples - np.median(samples)
    y = np.rint((height - 1) * (0.5 - centered / (2 * VOLTAGE_HALF_RANGE)))
    y = np.clip(y, 0, height - 1).astype(int)
    x = np.rint(np.linspace(0, width - 1, len(y))).astype(int)
    canvas = Image.new("L", (width, height))
    ImageDraw.Draw(canvas).line(list(zip(x.tolist(), y.tolist())), fill=255, width=2)
    return np.asarray(canvas.resize((W, H), Image.Resampling.LANCZOS))


def render_record(wave):
    short = [
        render_tile(wave[col * 250 + 13:(col + 1) * 250 - 5, LEADS.index(lead)])
        for row in LAYOUT for col, lead in enumerate(row)
    ]
    return np.stack([*short, render_tile(wave[13:-5, LEADS.index("II")])])


def scan_tiles(path: Path):
    with Image.open(path) as source:
        if source.format not in {"PNG", "JPEG"} or source.width * source.height > 12_000_000:
            raise ValueError("Use an upright PNG or JPEG report under 12 megapixels.")
        rgb = np.asarray(ImageOps.exif_transpose(source).convert("RGB"))
    left, right, top, bottom = grid_bounds(rgb)
    width, height = right - left, bottom - top
    edges = np.rint(np.linspace(left + 0.040 * width, left + 0.974 * width, 5)).astype(int)
    centers = np.rint(top + height * np.array([0.146, 0.393, 0.640, 0.880])).astype(int)
    brightness = rgb.max(axis=2)
    ink = brightness < 110
    gain = pulse_height(ink, centers, left + 3, edges[0] - 6, (edges[-1] - edges[0]) / 25)
    half = round(VOLTAGE_HALF_RANGE * gain)
    panels = [(center, edges[col], edges[col + 1], 250) for center in centers[:3] for col in range(4)]
    panels.append((centers[-1], edges[0], edges[-1], 1000))
    tiles = []
    for center, start, end, samples in panels:
        span = end - start
        start += round(13 * span / samples)
        end -= round(5 * span / samples)
        scan = brightness[center - half:center + half + 1, start:end]
        black = scan < 110
        if not scan.size or black.any(axis=0).mean() < 0.80:
            raise ValueError("One or more lead panels could not be located reliably.")
        shift = round(np.median(np.flatnonzero(black) // scan.shape[1])) - half
        # Match the centered training panels using pixel positions only.
        center += int(np.clip(shift, -half // 6, half // 6))
        scan = brightness[center - half:center + half + 1, start:end]
        intensity = np.clip((145 - scan.astype(np.float32)) * (255 / 145), 0, 255).astype(np.uint8)
        tiles.append(np.asarray(Image.fromarray(intensity).resize((W, H), Image.Resampling.LANCZOS)))
    return np.stack(tiles)


def build_cache(root: Path, output: Path):
    metadata, _ = load_metadata(root)
    output.parent.mkdir(parents=True, exist_ok=True)
    images, labels, folds, ids = [], [], [], []
    for row in metadata.itertuples(index=False):
        try:
            wave = preprocess(read_ecg(root / row.filename_lr))
        except SignalQualityError:
            continue
        images.append(render_record(wave))
        labels.append([getattr(row, label) for label in CLASSES])
        folds.append(row.strat_fold)
        ids.append(row.ecg_id)
        if len(ids) % 4000 == 0:
            print(f"Rendered {len(ids):,} ECG images.", flush=True)
    with NamedTemporaryFile(dir=output.parent, delete=False) as tmp:
        np.savez_compressed(tmp, images=np.stack(images), labels=labels, folds=folds, ids=ids,
                            format=FORMAT)
    Path(tmp.name).replace(output)
    print(f"Rendered {len(ids):,} ECG images to {output}.", flush=True)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data_root", type=Path)
    parser.add_argument("cache", type=Path)
    args = parser.parse_args()
    build_cache(args.data_root, args.cache)
