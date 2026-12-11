"""Calculate CardioTwin research biomarkers from paired ACDC-style NIfTI masks."""

import argparse
import json
from pathlib import Path

import nibabel as nib
import numpy as np

LABELS = {"rv": 1, "myocardium": 2, "lv": 3}
MM_PER_UNIT = {"mm": 1.0, "meter": 1000.0, "micron": 0.001}


def load_phase(path: Path, *, assume_mm: bool):
    image = nib.load(path)
    if len(image.shape) != 3 or any(size == 0 for size in image.shape):
        raise ValueError(f"{path.name} must contain a single 3D segmentation mask.")
    space, _ = image.header.get_xyzt_units()
    if space == "unknown" and assume_mm:
        space = "mm"
    if space not in MM_PER_UNIT:
        raise ValueError(f"{path.name} has unspecified spatial units. Verify them before using --assume-mm.")

    scale = MM_PER_UNIT[space]
    affine = np.array(image.affine, dtype=float, copy=True)
    affine[:3] *= scale
    voxel_ml = abs(np.linalg.det(affine[:3, :3])) / 1000.0
    if not np.isfinite(voxel_ml) or voxel_ml <= 0:
        raise ValueError(f"{path.name} has invalid voxel geometry.")
    labels = np.asanyarray(image.dataobj)
    if not set(np.unique(labels)).issubset({0, *LABELS.values()}):
        raise ValueError(f"{path.name} contains labels outside the ACDC label set.")
    volume = {key: float(np.count_nonzero(labels == value) * voxel_ml)
              for key, value in LABELS.items()}
    if min(volume.values()) <= 0:
        raise ValueError(f"{path.name} needs LV, RV and myocardium labels.")
    return image.shape, affine, volume


def calculate(ed_mask: Path, es_mask: Path, *, assume_mm=False):
    ed_shape, ed_affine, ed = load_phase(ed_mask, assume_mm=assume_mm)
    es_shape, es_affine, es = load_phase(es_mask, assume_mm=assume_mm)
    if ed_shape != es_shape or not np.allclose(ed_affine, es_affine, atol=1e-3, rtol=0):
        raise ValueError("ED and ES masks must be on the same voxel grid.")

    ventricles = {}
    for chamber in ("lv", "rv"):
        stroke_volume = ed[chamber] - es[chamber]
        if stroke_volume < 0:
            raise ValueError(f"{chamber.upper()} has larger volume at ES. Check phase order and segmentation.")
        ventricles[chamber] = {
            "end_diastolic_volume_ml": round(ed[chamber], 3),
            "end_systolic_volume_ml": round(es[chamber], 3),
            "stroke_volume_ml": round(stroke_volume, 3),
            "ejection_fraction_percent": round(100 * stroke_volume / ed[chamber], 3),
        }

    return {
        "source": "paired NIfTI segmentation masks",
        "left_ventricle": ventricles["lv"],
        "right_ventricle": ventricles["rv"],
        "myocardium_volume_ml": {
            "end_diastole": round(ed["myocardium"], 3),
            "end_systole": round(es["myocardium"], 3),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ed-mask", type=Path, required=True)
    parser.add_argument("--es-mask", type=Path, required=True)
    parser.add_argument("--assume-mm", action="store_true",
                        help="Use only after confirming millimeter spacing for masks with unspecified units.")
    parser.add_argument("--output", type=Path, help="Write the JSON to a file. Default is standard output.")
    args = parser.parse_args()
    try:
        result = calculate(args.ed_mask, args.es_mask, assume_mm=args.assume_mm)
    except (OSError, ValueError, nib.filebasedimages.ImageFileError) as error:
        parser.exit(2, f"{error}\n")
    content = json.dumps(result, indent=2) + "\n"
    if args.output:
        args.output.write_text(content)
    else:
        print(content, end="")


if __name__ == "__main__":
    main()
