# ECG notebook pipeline
- [x] Import the uploaded notebook's XGBoost training pipeline.
- [x] Connect trusted notebook model artifacts to the external ECG service.
- [x] Test preprocessing, model compatibility, and service responses; document deployment limits (12 tests passed; PTB-XL training and public hosting not performed).
- [x] Compare the shared executed Colab notebook with the imported pipeline (training code matches exactly).
- [x] Document the notebook-reported PTB-XL metrics without presenting them as a new local training run.
- [x] Re-run the ECG service tests after reviewing the shared notebook (12 passed).

# Hosted ECG inference
- [x] Select Render as the hosting provider.
- [ ] Add a portable production container and Render deployment configuration for the XGBoost FastAPI service.
- [ ] Obtain the trained `cardiotwin_xgboost.joblib` artifact (the shared notebooks contain code and metrics, not this file).
- [ ] Deploy the trained model to Render (blocked: Render account access and trained model artifact).
- [ ] Connect the deployed service to CardioTwin (blocked: public service URL and shared access token).
- [ ] Upload and analyze the downloaded real PTB-XL ECG through the signed-in app (blocked: completed deployment and connection).