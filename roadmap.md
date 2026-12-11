# ECG image CNN integration
- [x] Import the operator-supplied checkpoint and preserve the trained lead-aware image preprocessing and architecture.
- [x] Add five pixel-based label scores to PNG/JPEG analysis, independently of printed-measurement OCR and waveform XGBoost.
- [x] Explain unsupported image layouts without inventing scores; display image scores as unvalidated research classifications.
- [x] Document supplied rendered-image benchmark metrics and unmeasured real-scan accuracy.
- [x] Verify CNN inference, checkpoint compatibility, API authorization, no-OCR scoring and unsupported-layout behavior (23 ECG tests; 18 frontend tests passed; app build OK).
- [x] Verify the new image CNN on live Render: deployment is live and health reports image_model_loaded true.
- [x] Upload the supplied MI_100.jpg through the signed-in app and analyze on Render: processed with NORM 2%, MI 89%, STTC 2%, CD 73%, HYP 4%; temporary test upload removed.
- [x] Clarify that missing printed measurements do not mean image classification failed.
- [ ] Re-test HB(100).jpg when the report is supplied; that image is not in the uploaded model archive.

# Earlier outstanding service tasks (outside this request)
- [ ] Set a shared ECG service access token on Render and CardioTwin.
- [ ] Remove the earlier leftover storage test file: ecg-files/service-test/ptbxl_00001_lr.csv.

# Cardi report review
- [x] Integrate supplied CardioNER service and authenticated report review in the existing widget.
- [x] Verify synthetic mention categories, context preservation, limits, isolated explanations, errors and authorization (fixture extraction; real authenticated Cardi explanation).
- [x] Run frontend tests (41 passed), service tests (15 passed), signed-in desktop/mobile browser checks and production build (passed).
- [ ] Connect and verify real CardioNER inference; user confirmed not deployed; waits on private service deployment and matching REPORT_NER_URL / REPORT_NER_TOKEN.
