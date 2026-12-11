import io
import shutil

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

from cardiotwin_ecg import app as service
from cardiotwin_ecg.image_report import ImageReportError, normalize_image, parse_report_text


def test_explicit_fields_and_conflicts():
    values = parse_report_text(
        "Heart rate: 76 bpm\nPR interval 158 ms\nQRS duration 90 ms\n"
        "QT/QTc 380/425 ms\nQRS 95 ms\nAge 65 years\n"
    )
    assert values == {"heart_rate_bpm": 76, "pr_ms": 158, "qt_ms": 380, "qtc_ms": 425}
    assert not parse_report_text("25 mm/s 10 mm/mV\nV1\nPR interval 160\n")


def test_invalid_image():
    with pytest.raises(ImageReportError, match="unreadable"):
        normalize_image(b"not a PNG")


@pytest.mark.skipif(shutil.which("tesseract") is None, reason="English Tesseract OCR is not installed")
@pytest.mark.parametrize("printed", [True, False])
def test_image_upload_reads_only_printed_measurements(monkeypatch, printed):
    picture = Image.new("RGB", (1000, 520), "white")
    draw = ImageDraw.Draw(picture)
    draw.line([(30, 415), (60, 415), (72, 370), (80, 450), (90, 415), (200, 415)],
              fill="black", width=2)
    if printed:
        draw.multiline_text(
            (25, 18), "Heart rate: 76 bpm\nPR interval: 158 ms\nQRS duration: 90 ms\nQT/QTc: 380/425 ms",
            font=ImageFont.load_default(size=38), fill="black", spacing=14,
        )
    raw = io.BytesIO()
    picture.save(raw, format="PNG")

    class MockDownload:
        def __init__(self, **kwargs):
            pass
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def get(self, url):
            return service.httpx.Response(200, content=raw.getvalue())

    def reject_model():
        pytest.fail("Report image must not invoke the waveform model.")

    monkeypatch.setattr(service.httpx, "AsyncClient", MockDownload)
    monkeypatch.setattr(service, "get_model", reject_model)
    monkeypatch.setattr(service, "TOKEN", "test-token")
    with TestClient(service.app) as client:
        response = client.post("/process", json={"file_name": "ecg.png", "file_url": "https://example.com/ecg.png"},
                               headers={"Authorization": "Bearer test-token"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["heart_rate"] is None and payload["qtc_ms"] is None
    assert "superclass_probabilities" not in payload["features"]
    report = payload["features"]["image_report"]
    assert report["source"] == "printed_ecg_report_ocr"
    if printed:
        assert report["status"] == "extracted"
        assert report["measurements"] == {
            "heart_rate_bpm": 76, "pr_ms": 158, "qrs_ms": 90, "qt_ms": 380, "qtc_ms": 425,
        }
    else:
        assert report["status"] == "no_readable_measurements"
        assert report["measurements"] == {}


def test_ocr_timeout_reports_no_readable_measurements(monkeypatch):
    import subprocess
    from cardiotwin_ecg import image_report
    def slow(*a, **k):
        raise subprocess.TimeoutExpired("tesseract", 25)
    monkeypatch.setattr(image_report.subprocess, "run", slow)
    picture = Image.new("RGB", (50, 50), "white")
    raw = io.BytesIO(); picture.save(raw, format="JPEG")
    report = image_report.extract_image_report(raw.getvalue())
    assert report["status"] == "no_readable_measurements" and report["measurements"] == {}
