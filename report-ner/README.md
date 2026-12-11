# CardioNER report review for CardioTwin

This service reads de-identified pasted text, text-layer PDF files (first eight pages), and PNG/JPEG images (English OCR). It extracts disease, medication, procedure, and symptom mentions and returns their source sentences and character offsets. It does not assign a clinical diagnosis or infer anything from ECG traces or MRI pixels. For an image-only PDF, export the relevant page to PNG/JPEG or paste its text.

The chat widget shows the extraction first. Selecting **Explain with Cardi** sends up to eight extracted mentions and their surrounding excerpts to the existing chat provider. Use de-identified reports. The extraction service runs the checkpoint locally and does not store the uploads.

## Run the Python service

On Python 3.12, install Poppler and Tesseract with English language data. The Dockerfile installs these automatically.

```sh
python -m pip install torch==2.8.0+cpu --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
python download_model.py
uvicorn app:app --host 0.0.0.0 --port 8000
```

Set `REPORT_NER_TOKEN` securely in the service environment before running it. Use the default local model directory or set `CARDIONER_MODEL_DIR`. Start a single worker so each instance loads one copy of the weights. The Docker build downloads approximately 2.1 GiB of weights and this float32 checkpoint needs a multi-gigabyte RAM budget. Test on your planned host before deploying.

## Connect CardioTwin

Deploy the Dockerfile with `report-ner` as the build context. In the website's server-side secrets set `REPORT_NER_URL` to the service base URL and `REPORT_NER_TOKEN` to the matching token. Keep the token out of browser-visible configuration. The existing authenticated `/api/chat` forwards the multipart report to the new /extract endpoint. Ordinary chat and the ECG service continue to use their existing configuration.

Sign in, open **Cardi → Review an ECG or MRI report**, and paste a synthetic example:

> No chest pain. History of atrial fibrillation. The patient takes metoprolol. Cardiac MRI was performed.

Review the extraction and original wording before asking Cardi to explain. An extracted entity is a mention and may be negated, uncertain, or historical.

## Checkpoint and implementation

[UMCU/CardioNER.eu_XLMR](https://huggingface.co/UMCU/CardioNER.eu_XLMR) is tagged GPL-3.0. The download script pins the published revision and fetches weights and configuration without downloading custom executable model code. The local loader recreates the published XLM-R and multilabel head and checks the tensors and labels. The adapter merges overlapping token windows and combines the independent BIO scores into mentions, so its results can differ from the authors' CardioNER inference pipeline. The model weighs mentions in research data and has no CardioTwin clinical validation.

Upstream [CardioNER project](https://github.com/DataTools4Heart/CardioNER).

## Verification and privacy

Run `python -m pytest tests` in this directory. Adapter and HTTP tests use synthetic token scores and a mocked extractor, not the downloaded checkpoint. Live synthetic-report inference remains pending until deployment; do not report fixture output as a real CardioNER result.

The website bounds multipart requests, validates one input, strips user filenames, checks the signed-in bearer token and keeps replies `no-store`. Report explanations stay separate from future ordinary chat turns and clear when Cardi closes. Neither service logs report text or model error objects. Disable hosting request-body capture for this private service. No application records or uploaded reports are persisted.

The private service is not deployed yet. Deploy this directory on a host with a multi-gigabyte RAM budget; set a matching bearer token securely on the host and in CardioTwin. This is a separate deployment from the existing ECG/MRI service. Do not set a placeholder URL or token.
