FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ECG_MODEL_BACKEND=xgboost \
    ECG_DEFAULT_FS=100 \
    MODEL_PATH=/app/models/cardiotwin_morphology.joblib

RUN apt-get update \
    && apt-get install --yes --no-install-recommends libgomp1 tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --create-home appuser

WORKDIR /app
COPY requirements-xgboost.txt ./
RUN pip install --no-cache-dir torch==2.8.0+cpu --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements-xgboost.txt
COPY --chown=appuser:appuser cardiotwin_ecg ./cardiotwin_ecg
COPY --chown=appuser:appuser models ./models

USER appuser
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:' + os.getenv('PORT', '8000') + '/health', timeout=3)"

CMD ["sh", "-c", "uvicorn cardiotwin_ecg.app:app --host 0.0.0.0 --port ${PORT:-8000}"]
