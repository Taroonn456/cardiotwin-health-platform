"""Read explicitly labeled, printed ECG measurements from an image."""
import io
import re
import subprocess
from pathlib import PurePath

from PIL import Image, ImageOps, UnidentifiedImageError

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg"}
MAX_PIXELS = 12_000_000
OCR_TIMEOUT_S = 25
LABELS = {
    "heart_rate_bpm": r"heart\s+rate|vent\.?\s*(?:ricular\s+)?rate|hr",
    "pr_ms": r"p[\s-]*r\s*interval|p[\s-]*r\s*int\.?|p[\s-]*r",
    "qrs_ms": r"qrs\s+(?:duration|width)|qrs\s*dur\.?|qrs",
    "qt_ms": r"q[\s-]*t\s*interval|q[\s-]*t",
    "qtc_ms": r"q[\s-]*tc(?:\s*(?:b|f))?(?:\s+interval)?",
}


class ImageReportError(ValueError):
    """The input is not a supported still image."""


def is_report_image(filename: str) -> bool:
    return PurePath(filename).suffix.lower() in IMAGE_EXTENSIONS


def parse_report_text(text: str) -> dict[str, int]:
    """Keep explicit labels and units, and omit conflicting values."""
    values: dict[str, set[int]] = {key: set() for key in LABELS}
    for line in text.splitlines():
        for key, label in LABELS.items():
            unit = r"bpm|beats\s*/\s*min" if key == "heart_rate_bpm" else r"ms|msec"
            pattern = rf"\b(?:{label})\b[ \t]*[:=]?[ \t]*(\d{{1,3}})[ \t]*(?:{unit})\b"
            values[key].update(int(match) for match in re.findall(pattern, line, re.I))
        pairs = re.findall(
            r"\bQT\s*/\s*QTc\b\s*[:=]?\s*(\d{1,3})\s*/\s*(\d{1,3})\s*(?:ms|msec)\b",
            line, re.I,
        )
        for qt, qtc in pairs:
            values["qt_ms"].add(int(qt))
            values["qtc_ms"].add(int(qtc))
    return {key: next(iter(found)) for key, found in values.items() if len(found) == 1 and 0 not in found}


def normalize_image(raw: bytes) -> bytes:
    try:
        with Image.open(io.BytesIO(raw)) as source:
            if source.format not in {"PNG", "JPEG"} or getattr(source, "is_animated", False):
                raise ImageReportError("Upload a still PNG or JPEG ECG report.")
            if source.width * source.height > MAX_PIXELS:
                raise ImageReportError("The ECG image exceeds 12 megapixels.")
            oriented = ImageOps.exif_transpose(source)
            oriented.thumbnail((2600, 2600))
            if "A" in oriented.getbands() or "transparency" in oriented.info:
                rgba = oriented.convert("RGBA")
                grayscale = Image.alpha_composite(Image.new("RGBA", rgba.size, "white"), rgba).convert("L")
            else:
                grayscale = oriented.convert("L")
            output = io.BytesIO()
            grayscale.save(output, format="PNG")
            return output.getvalue()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as error:
        raise ImageReportError("The ECG image is unreadable or too large.") from error


def extract_image_report(raw: bytes) -> dict:
    image = normalize_image(raw)
    try:
        result = subprocess.run(
            ["tesseract", "stdin", "stdout", "-l", "eng", "--psm", "11"],
            input=image,
            capture_output=True,
            timeout=OCR_TIMEOUT_S,
            check=True,
        )
        text = result.stdout.decode("utf-8", errors="replace")
    except subprocess.TimeoutExpired:
        # Dense trace grids can exhaust OCR time; nothing legible was read.
        text = ""
    measurements = parse_report_text(text)
    return {
        "source": "printed_ecg_report_ocr",
        "status": "extracted" if measurements else "no_readable_measurements",
        "measurements": measurements,
    }
