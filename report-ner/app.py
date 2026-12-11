"""Private API for extracting mentions from de-identified report content."""
import hmac
import io
import os
import subprocess
from pathlib import Path

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile, Request
from PIL import Image, ImageOps
from starlette.concurrency import run_in_threadpool

from extractor import MODEL_ID, REVISION, extract

app = FastAPI(title="CardioTwin CardioNER")
LIMIT = 5 * 1024 * 1024
TEXT_LIMIT = 12000


def read_report(raw: bytes):
    if raw.startswith(b"%PDF-"):
        command = ["pdftotext", "-f", "1", "-l", "8", "-layout", "-", "-"]
    else:
        with Image.open(io.BytesIO(raw)) as source:
            if source.format not in {"JPEG", "PNG"} or source.width * source.height > 12_000_000:
                raise ValueError("Use a PNG or JPEG up to 12 megapixels.")
            image = ImageOps.exif_transpose(source).convert("L")
            image.thumbnail((2250, 2250))
            buffer = io.BytesIO()
            image.save(buffer, format="PNG")
            raw = buffer.getvalue()
        command = ["tesseract", "stdin", "stdout", "-l", "eng", "--psm", "11"]
    result = subprocess.run(command, input=raw, capture_output=True, check=True, timeout=15)
    return result.stdout.decode(errors="replace").strip()


@app.get("/health")
def health():
    path = Path(os.getenv("CARDIONER_MODEL_DIR", "model"))
    return {"ok": True, "model_files_present": (path / "model.safetensors").is_file()}


@app.post("/extract")
async def analyze(
    request: Request,
    text: str | None = Form(None),
    file: UploadFile | None = File(None),
    authorization: str | None = Header(None),
):
    token = os.getenv("REPORT_NER_TOKEN")
    if not token:
        raise HTTPException(503, "Report extraction is not configured.")
    if not hmac.compare_digest((authorization or "").encode(), f"Bearer {token}".encode()):
        raise HTTPException(401, "Unauthorized.")
    form = await request.form()
    if len(form.getlist("text")) + len(form.getlist("file")) != 1 or (text is None) == (file is None):
        raise HTTPException(422, "Supply report text or one file.")
    if file is not None:
        try:
            raw = await file.read(LIMIT + 1)
        finally:
            await file.close()
        if len(raw) > LIMIT:
            raise HTTPException(413, "The report exceeds 5 MB.")
        try:
            text = await run_in_threadpool(read_report, raw)
        except (OSError, ValueError, subprocess.SubprocessError, Image.DecompressionBombError) as error:
            raise HTTPException(422, "Could not read this report.") from error
    if len(text or "") > TEXT_LIMIT:
        raise HTTPException(422, "The report exceeds 12,000 characters. Send a shorter excerpt.")
    text = (text or "").strip()
    if not text:
        raise HTTPException(422, "No readable text. For an image-only PDF, upload its page as an image.")
    if len(text) > TEXT_LIMIT:
        raise HTTPException(422, "The report exceeds 12,000 characters. Send a shorter excerpt.")
    try:
        entities = await run_in_threadpool(extract, text, Path(os.getenv("CARDIONER_MODEL_DIR", "model")))
    except (ImportError, OSError, RuntimeError, ValueError) as error:
        raise HTTPException(503, "The CardioNER model is unavailable.") from error
    return {"model": MODEL_ID, "revision": REVISION, "entities": entities}
