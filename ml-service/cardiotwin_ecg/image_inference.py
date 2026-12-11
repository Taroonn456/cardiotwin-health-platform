"""Serve the operator-owned pixel CNN independently of OCR and XGBoost."""
from functools import lru_cache
import io
import os

import numpy as np

from .image_report import normalize_image, ImageReportError

LABELS = ("NORM", "MI", "STTC", "CD", "HYP")


@lru_cache(maxsize=2)
def load_image_model(path):
    import torch
    from .image_cnn.cardiotwin_image_cnn import CardioTwinImageCNN
    from .image_cnn.image_inputs import FORMAT
    torch.set_num_threads(2)
    state = torch.load(path, map_location="cpu", weights_only=True)
    thresholds = np.asarray(state.get("thresholds"), dtype=float)
    if (state.get("format") != FORMAT or tuple(state.get("labels", ())) != LABELS
            or thresholds.shape != (5,) or not np.isfinite(thresholds).all()
            or ((thresholds < 0) | (thresholds > 1)).any()):
        raise ValueError("Image checkpoint does not match the trained input contract.")
    model = CardioTwinImageCNN()
    model.load_state_dict(state["state_dict"], strict=True)
    model.eval()
    return model, thresholds


def score_image(raw: bytes) -> dict:
    # Validate format, dimensions and orientation before allocating image arrays.
    normalize_image(raw)
    path = os.getenv("IMAGE_MODEL_PATH", "models/cardiotwin_image_cnn.pt")
    if not os.path.isfile(path):
        return {"image_classification": {"status": "unavailable", "note": "The image CNN is not installed; no image scores were generated."}}
    from .image_cnn.image_inputs import scan_tiles, H, W, TILES
    from .image_cnn.report_geometry import DigitizationError
    try:
        tiles = scan_tiles(io.BytesIO(raw))
    except (ValueError, DigitizationError) as error:
        return {"image_classification": {"status": "unsupported_layout", "note": str(error)}}
    if tiles.shape != (TILES, H, W):
        raise ImageReportError("The image panels do not match the trained layout.")
    import torch
    model, thresholds = load_image_model(path)
    with torch.inference_mode():
        scores = model(torch.from_numpy(tiles[None].copy()).float() / 255.0).sigmoid()[0].numpy()
    if scores.shape != (5,) or not np.isfinite(scores).all():
        raise ValueError("The image model returned invalid scores.")
    return {
        "model": "CardioTwin lead-aware residual 2D image CNN",
        "classification_source": "ecg_report_pixels",
        "image_classification": {"status": "scored"},
        "superclass_probabilities": {label: float(value) for label, value in zip(LABELS, scores)},
        "decision_thresholds": {label: float(value) for label, value in zip(LABELS, thresholds)},
        "superclass_predictions": {label: bool(value >= cutoff) for label, value, cutoff in zip(LABELS, scores, thresholds)},
        "validated": False,
        "image_domain_validated": False,
        "output_note": "Pixel-based research scores. Evaluated on rendered PTB-XL images; accuracy on real scans is unmeasured. Not a diagnosis or clinical risk estimate.",
    }