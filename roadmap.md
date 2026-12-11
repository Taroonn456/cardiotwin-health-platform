# ECG image CNN integration
- [x] Import the operator-supplied checkpoint and preserve the trained lead-aware image preprocessing and architecture.
- [x] Add five pixel-based label scores to PNG/JPEG analysis, independently of printed-measurement OCR and waveform XGBoost.
- [x] Explain unsupported image layouts without inventing scores; display image scores as unvalidated research classifications.
- [x] Document supplied rendered-image benchmark metrics and unmeasured real-scan accuracy.
- [x] Verify CNN inference, checkpoint compatibility, API authorization, no-OCR scoring and unsupported-layout behavior (23 ECG tests; 18 frontend tests passed; app build OK).
- [ ] Verify the new image CNN on live Render after GitHub sync and its automatic rebuild. Render currently serves the older image-OCR version; automatic deployment on main-branch commits is enabled.
- [ ] Re-test HB(100).jpg through the signed-in app after that deployment. The supplied archive does not include the report image and no live preview viewer was available for this check.

# Earlier outstanding service tasks (outside this request)
- [ ] Set a shared ECG service access token on Render and CardioTwin.
- [ ] Remove the earlier leftover storage test file: ecg-files/service-test/ptbxl_00001_lr.csv.
