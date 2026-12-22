import json
from pathlib import Path

import nibabel as nib
import numpy as np
import pytest
from fastapi.testclient import TestClient

from cardiotwin_ecg import app as app_module
from cardiotwin_ecg.mri_biomarkers import calculate


def _mask(path, lv, rv, myo, units="mm"):
    data = np.zeros((10, 10, 10), dtype=np.uint8)
    flat = data.reshape(-1)
    flat[:lv] = 3; flat[lv:lv + rv] = 1; flat[lv + rv:lv + rv + myo] = 2
    img = nib.Nifti1Image(data, np.diag([10.0, 10.0, 10.0, 1.0]))  # 1 mL voxels
    img.header.set_xyzt_units(units)
    nib.save(img, path)
    return path


def test_matches_synthetic_example(tmp_path):
    ed = _mask(tmp_path / "ed.nii.gz", 40, 20, 20)
    es = _mask(tmp_path / "es.nii.gz", 20, 10, 20)
    expected = json.loads((Path(__file__).parent / "mri_synthetic_example.json").read_text())["biomarkers"]
    assert calculate(ed, es) == expected


def test_rejects_swapped_phases(tmp_path):
    ed = _mask(tmp_path / "ed.nii.gz", 20, 10, 20)
    es = _mask(tmp_path / "es.nii.gz", 40, 20, 20)
    with pytest.raises(ValueError, match="larger volume at ES"):
        calculate(ed, es)


def test_unknown_units_need_confirmation(tmp_path):
    ed = _mask(tmp_path / "ed.nii", 40, 20, 20, units="unknown")
    es = _mask(tmp_path / "es.nii", 20, 10, 20, units="unknown")
    with pytest.raises(ValueError, match="unspecified spatial units"):
        calculate(ed, es)
    assert calculate(ed, es, assume_mm=True)["left_ventricle"]["ejection_fraction_percent"] == 50.0


def test_api_endpoint(tmp_path, monkeypatch):
    ed = _mask(tmp_path / "ed.nii.gz", 40, 20, 20).read_bytes()
    es = _mask(tmp_path / "es.nii.gz", 20, 10, 20).read_bytes()

    class Resp:
        def __init__(self, c): self.status_code, self.content = 200, c

    class Client:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url): return Resp(ed if "ed" in url else es)

    monkeypatch.setattr(app_module.httpx, "AsyncClient", Client)
    monkeypatch.setattr(app_module, "TOKEN", None)
    c = TestClient(app_module.app)
    r = c.post("/mri/biomarkers", json={"ed_url": "http://x/ed", "es_url": "http://x/es"})
    assert r.status_code == 200 and r.json()["biomarkers"]["left_ventricle"]["ejection_fraction_percent"] == 50.0
    bad = c.post("/mri/biomarkers", json={"ed_url": "http://x/ed", "es_url": "http://x/es", "ed_name": "a.png"})
    assert bad.status_code == 422


# --- Synthetic regression cases: anisotropic grids, mismatches, labels and damaged files ---

SHAPE, SPACING = (64, 64, 12), (1.25, 1.5, 8.0)  # 15 mm3 = 0.015 mL per voxel


def _aniso(path, lv, rv, myo, *, shape=SHAPE, spacing=SPACING, origin=(0, 0, 0), units="mm", dtype=np.uint8):
    data = np.zeros(shape, dtype=dtype)
    flat = data.reshape(-1)
    flat[:lv] = 3; flat[lv:lv + rv] = 1; flat[lv + rv:lv + rv + myo] = 2
    affine = np.diag([*spacing, 1.0]); affine[:3, 3] = origin
    img = nib.Nifti1Image(data, affine)
    img.header.set_xyzt_units(units)
    nib.save(img, path)
    return path


def test_anisotropic_spacing_gives_known_volumes(tmp_path):
    ed = _aniso(tmp_path / "ed.nii.gz", 8000, 10000, 6000)
    es = _aniso(tmp_path / "es.nii.gz", 3200, 6000, 6200)
    out = calculate(ed, es)
    assert out["left_ventricle"] == {"end_diastolic_volume_ml": 120.0, "end_systolic_volume_ml": 48.0,
                                     "stroke_volume_ml": 72.0, "ejection_fraction_percent": 60.0}
    assert out["right_ventricle"] == {"end_diastolic_volume_ml": 150.0, "end_systolic_volume_ml": 90.0,
                                      "stroke_volume_ml": 60.0, "ejection_fraction_percent": 40.0}
    assert out["myocardium_volume_ml"] == {"end_diastole": 90.0, "end_systole": 93.0}


def test_metre_units_and_confirmed_unknown_units_match_millimetres(tmp_path):
    metres = tuple(s / 1000 for s in SPACING)
    ed = _aniso(tmp_path / "ed.nii", 8000, 10000, 6000, spacing=metres, units="meter")
    es = _aniso(tmp_path / "es.nii", 3200, 6000, 6000, spacing=metres, units="meter")
    assert calculate(ed, es)["left_ventricle"]["end_diastolic_volume_ml"] == 120.0
    ed = _aniso(tmp_path / "ed.nii", 8000, 10000, 6000, units="unknown")
    es = _aniso(tmp_path / "es.nii", 3200, 6000, 6000, units="unknown")
    assert calculate(ed, es, assume_mm=True)["right_ventricle"]["ejection_fraction_percent"] == 40.0


@pytest.mark.parametrize("es_kwargs, message", [
    ({"shape": (64, 64, 10)}, "same voxel grid"),
    ({"spacing": (1.25, 1.5, 10.0)}, "same voxel grid"),
    ({"origin": (5, 0, 0)}, "same voxel grid"),
])
def test_rejects_mismatched_grids(tmp_path, es_kwargs, message):
    ed = _aniso(tmp_path / "ed.nii.gz", 8000, 10000, 6000)
    es = _aniso(tmp_path / "es.nii.gz", 3200, 6000, 6000, **es_kwargs)
    with pytest.raises(ValueError, match=message):
        calculate(ed, es)


def test_rejects_bad_labels_and_empty_masks(tmp_path):
    ed = _aniso(tmp_path / "ed.nii.gz", 8000, 10000, 6000)
    empty = _aniso(tmp_path / "empty.nii.gz", 0, 0, 0)
    no_rv = _aniso(tmp_path / "norv.nii.gz", 3200, 0, 6000)
    with pytest.raises(ValueError, match="needs LV, RV and myocardium"):
        calculate(ed, empty)
    with pytest.raises(ValueError, match="needs LV, RV and myocardium"):
        calculate(ed, no_rv)
    for bad_value in (4, 0.5, np.nan):
        data = np.zeros(SHAPE, dtype=np.float32); data.reshape(-1)[:20000] = 3; data.reshape(-1)[-5:] = bad_value
        path = tmp_path / "bad.nii.gz"
        img = nib.Nifti1Image(data, np.diag([*SPACING, 1.0])); img.header.set_xyzt_units("mm")
        nib.save(img, path)
        with pytest.raises(ValueError, match="outside the ACDC label set"):
            calculate(ed, path)
    four_d = tmp_path / "4d.nii.gz"
    nib.save(nib.Nifti1Image(np.zeros((*SHAPE, 2), dtype=np.uint8), np.diag([*SPACING, 1.0])), four_d)
    with pytest.raises(ValueError, match="single 3D"):
        calculate(four_d, ed)


def test_damaged_files_are_refused_not_server_errors(tmp_path, monkeypatch):
    """Any unreadable upload must come back as 422 (bad file), never 500 (service fault)."""
    import gzip
    ed = _aniso(tmp_path / "ed.nii.gz", 8000, 10000, 6000).read_bytes()
    good = _aniso(tmp_path / "es.nii.gz", 3200, 6000, 6000).read_bytes()
    raw = gzip.decompress(good)
    damaged = {"random": np.random.default_rng(0).bytes(4096), "truncated gzip": good[: len(good) // 2],
               "empty": b"", "not gzip": raw, "gzip of text": gzip.compress(b"not a nifti file\n" * 50)}
    for position in range(12, len(good) - 8, 7):  # corrupt the compressed stream at many offsets
        flipped = bytearray(good); flipped[position] ^= 0xFF; flipped[position + 1] ^= 0x55
        damaged[f"flipped@{position}"] = bytes(flipped)
    current = {}

    class Resp:
        def __init__(self, c): self.status_code, self.content = 200, c

    class Client:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url): return Resp(ed if url.endswith("ed") else current["es"])

    monkeypatch.setattr(app_module.httpx, "AsyncClient", Client)
    monkeypatch.setattr(app_module, "TOKEN", None)
    c = TestClient(app_module.app, raise_server_exceptions=False)
    statuses = {}
    for name, content in damaged.items():
        current["es"] = content
        statuses[name] = c.post("/mri/biomarkers", json={"ed_url": "http://x/ed", "es_url": "http://x/es"}).status_code
    assert {n: s for n, s in statuses.items() if s not in (200, 422)} == {}
    assert all(statuses[n] == 422 for n in ("random", "truncated gzip", "empty", "not gzip", "gzip of text"))
