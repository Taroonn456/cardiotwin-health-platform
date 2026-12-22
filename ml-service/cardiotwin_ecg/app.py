"""FastAPI service matching CardioTwin's ECG_SERVICE_URL contract.

POST /process {file_url, file_name} -> {heart_rate, qt_ms, qtc_ms, pr_ms, qrs_ms, features}
Run: MODEL_PATH=artifacts/ecg_resnet.pt ECG_SERVICE_TOKEN=... uvicorn cardiotwin_ecg.app:app --port 8000
"""
from __future__ import annotations
import io, os
import subprocess
import httpx
import numpy as np
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from .image_report import ImageReportError, extract_image_report, is_report_image
from .data import CLASSES
from .preprocess import TARGET_FS, heart_rate, preprocess, bandpass

app = FastAPI(title="CardioTwin ECG service")
TOKEN = os.getenv("ECG_SERVICE_TOKEN")
BACKEND = os.getenv("ECG_MODEL_BACKEND", "resnet")
if BACKEND not in ("resnet", "xgboost"):
    raise ValueError("ECG_MODEL_BACKEND must be resnet or xgboost")
DEFAULT_FS = float(os.getenv("ECG_DEFAULT_FS", "100" if BACKEND == "xgboost" else "500"))
MAX_BYTES = 20 * 1024 * 1024
_model = None


def get_model():
    global _model
    path = os.getenv("MODEL_PATH", "models/cardiotwin_morphology.joblib" if BACKEND == "xgboost" else "artifacts/ecg_resnet.pt")
    if _model is None and os.path.exists(path):
        if BACKEND == "xgboost":
            from .xgboost_inference import load_artifact
            _model = load_artifact(path)
            return _model
        import torch
        from .model import ECGResNet
        m = ECGResNet(); m.load_state_dict(torch.load(path, map_location="cpu")); m.eval(); _model = m
    return _model


def parse_signal(raw: bytes, name: str) -> np.ndarray:
    if name.lower().endswith(".npy"):
        return np.load(io.BytesIO(raw), allow_pickle=False)
    rows = []
    for line in raw.decode("utf-8", "ignore").splitlines():
        vals = []
        for c in line.replace(";", ",").replace("\t", ",").split(","):
            try: vals.append(float(c))
            except ValueError: pass
        if vals: rows.append(vals)
    if not rows: raise ValueError("no numeric samples")
    w = max(set(map(len, rows)), key=[len(r) for r in rows].count)
    arr = np.array([r for r in rows if len(r) == w])
    if w in (13, 2): arr = arr[:, 1:]  # drop a leading time/index column
    return arr


class Req(BaseModel):
    file_url: str
    file_name: str = "ecg.csv"
    sampling_rate: float | None = None


class MriReq(BaseModel):
    ed_url: str
    es_url: str
    ed_name: str = "ed.nii.gz"
    es_name: str = "es.nii.gz"
    assume_mm: bool = False


def _nifti_suffix(name: str) -> str:
    n = name.lower()
    if n.endswith(".nii.gz"): return ".nii.gz"
    if n.endswith(".nii"): return ".nii"
    raise HTTPException(422, "MRI masks must be .nii or .nii.gz files")


@app.post("/mri/biomarkers")
async def mri_biomarkers(req: MriReq, authorization: str | None = Header(None)):
    """Structural biomarkers from paired ED/ES ACDC-style segmentation masks."""
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(401, "unauthorized")
    import tempfile, zlib
    from pathlib import Path
    import nibabel as nib
    from nibabel.spatialimages import HeaderDataError
    from .mri_biomarkers import calculate
    suffixes = (_nifti_suffix(req.ed_name), _nifti_suffix(req.es_name))
    async with httpx.AsyncClient(timeout=60) as c:
        files = [await c.get(req.ed_url), await c.get(req.es_url)]
    if any(f.status_code != 200 or len(f.content) > 4 * MAX_BYTES for f in files):
        raise HTTPException(400, "could not fetch mask files")
    with tempfile.TemporaryDirectory() as d:
        paths = []
        for i, (f, suf) in enumerate(zip(files, suffixes)):
            path = Path(d) / f"{'ed' if i == 0 else 'es'}{suf}"
            path.write_bytes(f.content); paths.append(path)
        try:
            result = await run_in_threadpool(calculate, paths[0], paths[1], assume_mm=req.assume_mm)
        except (ValueError, OSError, nib.filebasedimages.ImageFileError, EOFError, zlib.error, HeaderDataError) as error:
            raise HTTPException(422, str(error).replace(d, "")) from error
    return {"biomarkers": result, "validated": False,
            "note": "Computed from the supplied segmentation masks; accuracy depends on the masks."}


@app.get("/health")
def health():
    image_path = os.getenv("IMAGE_MODEL_PATH", "models/cardiotwin_image_cnn.pt")
    from .image_inference import load_image_model
    image_loaded = os.path.isfile(image_path) and load_image_model(image_path) is not None
    return {"ok": True, "backend": BACKEND, "model_loaded": get_model() is not None,
            "image_model_loaded": image_loaded, "validated": False}


@app.post("/process")
async def process(req: Req, authorization: str | None = Header(None)):
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(401, "unauthorized")
    async with httpx.AsyncClient(timeout=30) as c:
        r = await c.get(req.file_url)
    if r.status_code != 200 or len(r.content) > MAX_BYTES:
        raise HTTPException(400, "could not fetch file")
    if is_report_image(req.file_name):
        from .image_inference import score_image
        try:
            image_features = await run_in_threadpool(score_image, r.content)
            try:
                report = await run_in_threadpool(extract_image_report, r.content)
            except (OSError, subprocess.SubprocessError):
                report = {"source": "printed_ecg_report_ocr", "status": "no_readable_measurements", "measurements": {}}
        except ImageReportError as error:
            raise HTTPException(422, str(error)) from error
        except (OSError, subprocess.SubprocessError) as error:
            raise HTTPException(503, "ECG report image processing is unavailable.") from error
        return {
            "heart_rate": None, "qt_ms": None, "qtc_ms": None, "pr_ms": None, "qrs_ms": None,
            "features": {"validated": False, "image_report": report, **image_features},
        }
    try:
        x = parse_signal(r.content, req.file_name)
    except Exception:
        raise HTTPException(422, "unsupported ECG format")
    x = x[:, None] if x.ndim == 1 else x
    fs = req.sampling_rate if req.sampling_rate is not None else DEFAULT_FS
    if not np.isfinite(fs) or fs <= 0 or x.ndim != 2 or x.shape[1] == 0 or len(x) < 32:
        raise HTTPException(422, "Invalid sampling rate or waveform dimensions")
    if BACKEND == "xgboost":
        from .xgboost_inference import score_signal
        from .xgboost_pipeline import preprocess as clean_xgboost, SignalQualityError
        model = get_model()
        try:
            if fs != 100:
                raise SignalQualityError("XGBoost requires a 100 Hz recording")
            clean = clean_xgboost(x)
            features = {"model_note": "No trained XGBoost artifact is loaded; no classification was run.", "validated": False}
            if model is not None:
                clean, features = score_signal(x, fs, model)
        except SignalQualityError as error:
            raise HTTPException(422, str(error)) from error
        features.update({"sampling_rate_hz": fs, "leads": 12, "duration_s": 10.0})
        hr = heart_rate(clean[:, 1], fs)
        return {"heart_rate": hr, "qt_ms": None, "qtc_ms": None, "pr_ms": None, "qrs_ms": None, "features": features}
    lead = x[:, 1] if x.shape[1] >= 2 else x[:, 0]  # lead II when 12-lead
    hr = heart_rate(bandpass(lead[:, None].astype(float), fs)[:, 0], fs)
    features: dict = {"sampling_rate_hz": fs, "leads": int(x.shape[1]), "duration_s": round(len(x) / fs, 2),
                      "preprocessing": "resample 100 Hz, 0.5-40 Hz band-pass, 50 Hz notch, 10 s, z-score", "validated": False}
    model = get_model()
    if model is not None and x.shape[1] == 12:
        import torch
        z = torch.from_numpy(preprocess(x, fs)).T[None]
        with torch.no_grad():
            probs = torch.sigmoid(model(z))[0].numpy()
        features["model"] = "ECGResNet (PTB-XL superclasses)"
        features["superclass_probabilities"] = {c: round(float(p), 4) for c, p in zip(CLASSES, probs)}
    else:
        features["model_note"] = "Classifier needs a 12-lead recording and a trained model; only heart rate was computed."
    # QT/PR/QRS need wave delineation, which this pipeline does not do yet: return null rather than guess.
    return {"heart_rate": hr, "qt_ms": None, "qtc_ms": None, "pr_ms": None, "qrs_ms": None, "features": features}
