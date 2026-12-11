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

## Uploaded Colab notebook: CPU XGBoost pipeline

`cardiotwin_ecg/xgboost_pipeline.py` contains the training code from
`CardioTwin_XGBoost_Colab.ipynb`. It preserves the notebook's 156 amplitude/spectral
features, five independent classifiers, patient-separated folds 1–8 / 9 / 10,
four training-fold CV pairs, and validation-only common threshold selection.
Unlike the ResNet path, it does **not** normalize away amplitude or crop/pad
unsupported recordings. The notebook prose mentions scaling for all models;
the actual code scales only the logistic regression baseline, not XGBoost.

```bash
pip install -r requirements-xgboost.txt
# Download/extract PTB-XL using the uploaded notebook, or the official URL above.
python -m cardiotwin_ecg.xgboost_pipeline train \
  --data-root /path/to/ptb-xl/1.0.3 --output artifacts --jobs 2 --search-iterations 8
python -m cardiotwin_ecg.xgboost_pipeline predict \
  --record /path/to/records100/00000/00001_lr --model artifacts/cardiotwin_xgboost.joblib
ECG_MODEL_BACKEND=xgboost MODEL_PATH=artifacts/cardiotwin_xgboost.joblib \
  ECG_DEFAULT_FS=100 ECG_SERVICE_TOKEN=<your-private-token> \
  uvicorn cardiotwin_ecg.app:app --host 0.0.0.0 --port 8000
```

You can use `cardiotwin_xgboost.joblib` produced by the Colab notebook directly.
Only load a model you trained or otherwise trust: joblib files can execute code.
Use matching scikit-learn/XGBoost versions for training and serving.
The CPU requirements constrain pandas below 3 for WFDB 4.3.0 compatibility.
Training writes metrics, rejected-record counts, CV results, held-out predictions,
a preprocessing plot, and the model artifact. No PTB-XL training is run merely
by starting the service.

### Results reported by the shared Colab run

The shared executed notebook used 17,084 training, 2,146 validation, and 2,158
held-out test records, with no rejected records in those splits. It selected a
common decision threshold of 0.495 on validation fold 9 and reported:

| Held-out test metric | XGBoost | Logistic regression baseline |
| --- | ---: | ---: |
| Macro AUROC | 0.8943 | 0.8684 |
| Macro average precision | 0.7626 | 0.7063 |
| Macro F1 | 0.6826 | 0.6534 |
| Exact-match accuracy | 0.5468 | 0.5009 |
| Label accuracy | 0.8629 | 0.8425 |

These figures are transcribed from the notebook outputs; they were not
independently reproduced by a new PTB-XL training run in this repository. The
notebook contains code and metrics, not the trained `cardiotwin_xgboost.joblib`
artifact required for live inference. These research metrics do not establish
clinical validity or patient-specific diagnostic accuracy.

### CardioTwin upload contract for XGBoost

Export the WFDB physical signal (not integer ADC values) as CSV/TXT or `.npy`:
**1,000 rows × 12 columns, 100 Hz, amplitudes in mV**, ordered
`I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6`.
An optional leading time column is supported for 13-column text files.
Do not upload the `.dat` file alone; training reads WFDB `.hea`/`.dat` pairs,
whereas the website currently accepts single exported waveform files.
Text/NumPy files do not prove units or lead order: the exporter must ensure them.
More than 1% nonfinite samples per lead, all-flat traces, wrong shapes, and
non-100 Hz requests are rejected, not silently converted.

`/process` retains the website's existing response format: measured heart rate,
five superclass scores/threshold flags under `features`, and null QT/QTc/PR/QRS.
If the artifact is absent, it computes heart rate but returns no classifier scores.
These are uncalibrated research classification outputs, **not clinical risk
estimates or diagnoses**. The existing site stores the features; this change
does not add a new clinical-risk display.

Deploy this Python folder and your trained artifact to an external Python host,
then set `ECG_SERVICE_URL` and `ECG_SERVICE_TOKEN` in CardioTwin's secrets.
No public service address, trained PTB-XL artifact, or live app connection is
created by these source changes. Tests use synthetic signals only:
`python -m pytest -q tests`.

## Streamlit ECG demo

The optional Streamlit interface uploads the same supported ECG formats, plots
the filtered lead II trace, measures heart rate, and displays model scores only
when the operator-owned artifact is installed. It never accepts joblib uploads
from visitors.

```bash
pip install -r requirements-streamlit.txt
MODEL_PATH=artifacts/cardiotwin_xgboost.joblib \
  streamlit run streamlit_app.py --server.address 0.0.0.0 --server.port 8501
```

For container hosting, `Dockerfile` runs the FastAPI service used by CardioTwin
and `Dockerfile.streamlit` runs the additional demo. Both expect the trusted
model at `/data/cardiotwin_xgboost.joblib` by default; mount or otherwise supply
the artifact there and override `MODEL_PATH` if needed. The FastAPI service also
requires a strong `ECG_SERVICE_TOKEN` before it is exposed publicly. Neither
container includes a trained model by itself.

## Improved model: beat-shape and rhythm XGBoost (default)

`models/cardiotwin_morphology.joblib` is the operator-supplied retrained model
from `CardioTwin_ECG_Morphology_Training.zip` (feature version
`ptbxl_morphology_v1`). It keeps the 156 original features and adds 222
beat-shape and rhythm features (378 total), scored by `cardiotwin_ecg/morphology.py`,
which reproduces the training code's probabilities exactly. Early stopping and
per-label thresholds (NORM 0.43, MI 0.53, STTC 0.425, CD 0.57, HYP 0.39) were
chosen on validation fold 9. Both containers load it by default; the older
156-feature artifact format is still accepted. Its metrics are in
`models/cardiotwin_morphology_metrics.json`.

| Fold 10 test (2,158 ECGs) | Previous XGBoost | Improved XGBoost |
| --- | ---: | ---: |
| Exact-match accuracy (all five labels correct) | 54.68% | 61.68% |
| Label accuracy (individual decisions) | 86.29% | 88.43% |
| Macro AUROC | 89.43% | 92.37% |
| Macro F1 | 68.26% | 73.54% |
| Hypertrophy F1 (lowest of the five) | 58.22% | 61.38% |

Fold 10 was already used for the previous benchmark, so this is a reused
benchmark; external validation is still pending. Research outputs only.

## ECG report images

The same authenticated `POST /process` accepts PNG and JPEG report images. CardioTwin's **ECG Analysis → Upload → Analyze** flow reads printed heart rate, PR, QRS, QT and QTc when the labels and units are legible. Send an upright photo or scan under 12 megapixels. Empty or ambiguous fields are omitted.

This uses local English Tesseract OCR. The FastAPI Dockerfile installs the engine and language data. For native development install `tesseract-ocr` and `tesseract-ocr-eng` (Debian/Ubuntu) and the Python requirements. OCR results are returned under `features.image_report` and displayed as printed values. The waveform measurement fields stay null. The service stores no raw OCR transcript and never passes report pixels to the waveform XGBoost model.

## Lead-aware residual 2D image CNN

PNG/JPEG requests additionally use the operator-supplied `models/cardiotwin_image_cnn.pt` checkpoint, independently of OCR. Original architecture and preprocessing are preserved in `cardiotwin_ecg/image_cnn/`; the serving adapter is `image_inference.py`. It crops twelve ordered short panels plus long lead II into 13 × 44 × 128 pixel tiles. No printed values are required for classification. Only upright, calibrated SE-3-style sequential 3×4 red-grid reports with a long lead II strip are supported; other layouts return an explanation without invented scores.

Install `torch==2.8.0+cpu` from https://download.pytorch.org/whl/cpu plus `requirements-xgboost.txt`. The FastAPI container does this automatically. Override the trusted checkpoint with `IMAGE_MODEL_PATH`; visitor-uploaded model files are never accepted. Loading uses `weights_only=True`, checks format, label order and cutoffs, and loads weights strictly. `/health` includes `image_model_loaded`.

Image scores use existing `superclass_probabilities`, `decision_thresholds` and `superclass_predictions` fields, with `classification_source: ecg_report_pixels`, `validated: false` and `image_domain_validated: false`. Printed measurements remain in `image_report`; HR/interval waveform fields stay null. Unsupported geometry or missing weights do not block OCR. Missing OCR does not block supported-image scoring. Streamlit remains a digital-waveform XGBoost interface.

| Supplied fold 10 metrics (2,158 rendered PTB-XL images) | Value |
| --- | ---: |
| Macro AUROC | 89.85% |
| Individual label accuracy | 86.73% |
| Macro F1 | 69.47% |
| Exact-match accuracy (all five labels correct) | 58.02% |

These are supplied training-run metrics in `models/cardiotwin_image_cnn_metrics.json`, not a newly reproduced benchmark. The user reported inference on HB(100).jpg; that establishes sample inference only. Accuracy across real scans remains unmeasured. The saved common cutoff is 0.55 for each label, selected using validation fold 9. Image classification is not a diagnosis or calibrated clinical risk estimate.

## Cardiac MRI biomarkers

`POST /mri/biomarkers` `{ed_url, es_url, ed_name, es_name, assume_mm}` returns LV/RV ED/ES volumes, stroke volume, ejection fraction and myocardium volume from paired ACDC-label NIfTI masks (0 bg, 1 RV, 2 myocardium, 3 LV). Tested with synthetic masks only; nnU-Net segmentation of raw scans is a separate milestone.
