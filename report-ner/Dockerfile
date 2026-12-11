FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/* && useradd --create-home appuser
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir 'torch==2.8.0+cpu' --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt
COPY --chown=appuser:appuser app.py extractor.py model_runtime.py download_model.py ./
RUN mkdir -p /app/model && chown appuser:appuser /app/model
USER appuser
RUN python download_model.py /app/model
ENV CARDIONER_MODEL_DIR=/app/model HF_HUB_OFFLINE=1
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8000}"]
