# ECG image CNN integration
- [x] Import the operator-supplied checkpoint and preserve the trained lead-aware image preprocessing and architecture.
- [x] Add five pixel-based label scores to PNG/JPEG analysis, independently of printed-measurement OCR and waveform XGBoost.
- [x] Explain unsupported image layouts without inventing scores; display image scores as unvalidated research classifications.
- [x] Document supplied rendered-image benchmark metrics and unmeasured real-scan accuracy.
- [x] Verify CNN inference, checkpoint compatibility, API authorization, no-OCR scoring and unsupported-layout behavior (23 ECG tests; 18 frontend tests passed; app build OK).
- [x] Verify the new image CNN on live Render: deployment is live and health reports image_model_loaded true.
- [x] Upload the supplied MI_100.jpg through the signed-in app and analyze on Render: processed with NORM 2%, MI 89%, STTC 2%, CD 73%, HYP 4%; temporary test upload removed.
- [x] Clarify that missing printed measurements do not mean image classification failed.
- [x] HB(100).jpg re-analysed by the user on 24 Dec: processed with image-based research scores.

# Earlier outstanding service tasks (outside this request)
- [ ] Set a shared ECG service access token on Render and CardioTwin.
- [ ] Remove the earlier leftover storage test file: ecg-files/service-test/ptbxl_00001_lr.csv.

# Cardi report review
- [x] Integrate supplied CardioNER service and authenticated report review in the existing widget.
- [x] Verify synthetic mention categories, context preservation, limits, isolated explanations, errors and authorization (fixture extraction; real authenticated Cardi explanation).
- [x] Run frontend tests (41 passed), service tests (15 passed), signed-in desktop/mobile browser checks and production build (passed).
- [ ] Connect and verify real CardioNER inference; user confirmed not deployed; waits on private service deployment and matching REPORT_NER_URL / REPORT_NER_TOKEN.

# Reliability audit (synthetic data only)
- [x] ECG: an unreachable or sleeping analysis service no longer marks a file failed; refused files keep the service's reason; interrupted runs can be retried; orphaned uploads are removed.
- [x] MRI: same service handling; masks that produce no result are removed; unsaved results are flagged; first live check passed with synthetic masks (LV EF 50.0%, RV EF 40.0%).
- [x] Reports: page and PDF list stored measurements, labelled research scores and failure reasons; load errors are shown.
- [x] Cardi: long or failed conversations no longer break later questions; report review states up front when it is not connected.
- [x] Medication Safety: states that the list is a fixed 15-medicine reference set.
- [x] 79 frontend tests pass; signed-in preview check passed; build OK.
- [ ] Clinical Insights "Clinical parameters" and the risk-score panel have no way to enter or produce data yet (no clinical-data form, no per-user clinical model service).
- [ ] Medication Safety does not check a person's own medicines against their ECG; it is a lookup list only.
- [ ] Digital Twin heart and ECG are simulated and not driven by uploaded data.

## MRI mask workflow check (synthetic masks only)
- Done: 27 synthetic mask pairs run through the real upload path (anisotropic, oblique, metre and unit-less grids; mismatched grids; bad labels; empty masks; damaged files); all volumes and EF matched the expected values, all bad inputs were refused, no refused upload stayed in storage.
- Done: refusals are reworded in the app (`src/lib/mri.ts`), identical ED/ES masks carry a caution, unexpected client failures show a plain message.
- Waiting on the analysis service rebuilding from the repository: a damaged compressed mask that breaks decompression is refused as a bad file (422) instead of a server error. Until then such a file shows the "service didn't respond" message.

## ECG analyze error, 24 Dec
- Done: cause found. The free Render service went to sleep at 05:03 UTC and did not wake for the 05:10-05:18 attempts; after a manual restart it answers, and a synthetic 12-lead CSV uploaded through the app was processed (HR 72.3 bpm, five research scores), then deleted.
- [ ] Waits on the user: decide whether to move the Render service to a paid always-on instance, or keep the free one and accept a wake-up delay after idle periods.
