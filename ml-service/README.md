# CardioTwin ECG service (research prototype — not a diagnostic tool)

Preprocessing + deep learning pipeline trained on **PTB-XL 1.0.3** (21,799 12-lead, 10 s ECGs, CC BY 4.0).

## Pipeline
1. Fill gaps → resample to 100 Hz → 0.5–40 Hz band-pass → 50 Hz notch → 10 s crop/pad → per-lead z-score (`cardiotwin_ecg/preprocess.py`)
2. Labels: 5 diagnostic superclasses NORM / MI / STTC / CD / HYP (multi-label), official `strat_fold` split 1–8 / 9 / 10 (`data.py`). Preprocessed arrays are cached to `X.npy` + `ptbxl_labels.pkl`.
3. Model: 1D ResNet, weighted BCE, AdamW + OneCycle, amplitude/noise augmentation; best val macro-AUROC checkpoint; test metrics written to `artifacts/metrics.json` (`model.py`, `train.py`).
4. Serving: FastAPI `POST /process` matching the web app's contract (`app.py`). Heart rate via Pan-Tompkins R-peaks; superclass probabilities for 12-lead files when a model is loaded. QT/PR/QRS are returned as null (no wave delineation yet).

## Run
```bash
pip install -r requirements.txt
wget -r -N -c -np https://physionet.org/files/ptb-xl/1.0.3/       # ~1.7 GB
python -m cardiotwin_ecg.train --data physionet.org/files/ptb-xl/1.0.3 --out artifacts   # GPU recommended
pytest -q tests
MODEL_PATH=artifacts/ecg_resnet.pt ECG_SERVICE_TOKEN=<choose-one> uvicorn cardiotwin_ecg.app:app --host 0.0.0.0 --port 8000
```
Deploy it anywhere public (Render, Railway, Fly, a GPU VM), then set `ECG_SERVICE_URL` and `ECG_SERVICE_TOKEN` in the app's secrets. Upload files: CSV/TXT (one column per lead, optional time column) or `.npy`; default sampling rate 500 Hz (`ECG_DEFAULT_FS`).

Outputs are unvalidated research outputs and are marked `validated: false`.
