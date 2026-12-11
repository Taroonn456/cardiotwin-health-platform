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
