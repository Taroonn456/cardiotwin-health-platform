# ECG notebook pipeline
- [x] Import the uploaded notebook's XGBoost training pipeline.
- [x] Connect trusted notebook model artifacts to the external ECG service.
- [x] Test preprocessing, model compatibility, and service responses; document deployment limits (12 tests passed; PTB-XL training and public hosting not performed).
- [x] Compare the shared executed Colab notebook with the imported pipeline (training code matches exactly).
- [x] Document the notebook-reported PTB-XL metrics without presenting them as a new local training run.
- [x] Re-run the ECG service tests after reviewing the shared notebook (12 passed).

# Hosted ECG inference
- [x] Select Render as the hosting provider, then pause Render setup when Streamlit was requested.
- [x] Keep FastAPI for CardioTwin and add Streamlit as an additional demo.
- [x] Add and verify a Streamlit ECG upload and results interface (real PTB-XL record measured 64 bpm; no browser errors; classification correctly stayed empty without the model).
- [x] Add portable production containers for the XGBoost FastAPI and Streamlit services.
- [x] Obtain a trained model: improved 378-feature morphology XGBoost added and served by default (13 tests pass).
- [ ] Deploy the trained model to Render (blocked: Render account access and trained model artifact).
- [ ] Connect the deployed service to CardioTwin (blocked: public service URL and shared access token).
- [ ] Upload and analyze the downloaded real PTB-XL ECG through the signed-in app (blocked: completed deployment and connection).
- [x] ECG service live on Render (https://cardiotwin-ecg.onrender.com, XGBoost morphology model loaded); ECG_SERVICE_URL set.
- [x] Real upload test through CardioTwin's ECG page (test account uploaded a real 12-lead 100 Hz CSV; record reached "processed" with HR 64.2 bpm and the five superclass scores stored).
- [x] Show the five research classification scores on the ECG page for processed records, labelled unvalidated and not a diagnosis.
- [x] Explain failed analyses: images/PDFs are stored for reference only and cannot be analysed; numeric exports that fail point at the 12-lead 100 Hz requirement.
- [ ] Add ECG_SERVICE_TOKEN to both Render and the app to lock the service.
- [ ] Remove leftover test file ecg-files/service-test/ptbxl_00001_lr.csv (still present; the sandbox's backend access is read-only, so it can't be deleted from here).
