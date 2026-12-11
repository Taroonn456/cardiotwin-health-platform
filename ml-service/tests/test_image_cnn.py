import io
from pathlib import Path
import numpy as np
import pytest
import torch
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from cardiotwin_ecg import app as service, image_inference
from cardiotwin_ecg.image_cnn.image_inputs import render_record, scan_tiles

MODEL = Path(__file__).resolve().parents[1] / 'models/cardiotwin_image_cnn.pt'


def supported_report():
    image = Image.new('RGB', (1500, 950), 'white')
    draw = ImageDraw.Draw(image)
    draw.rectangle((50, 75, 1450, 875), outline='red', width=3)
    edges = np.rint(np.linspace(50 + .040 * 1400, 50 + .974 * 1400, 5)).astype(int)
    centers = np.rint(75 + 800 * np.array([.146, .393, .640, .880])).astype(int)
    gain = round((edges[-1] - edges[0]) / 25)
    for center in centers:
        draw.line([(int(edges[0])+3, int(center)), (int(edges[-1])-3, int(center))], fill='black', width=2)
        draw.line([(70, int(center)), (70, int(center)-gain+1)], fill='black', width=2)
    raw = io.BytesIO(); image.save(raw, format='PNG')
    return raw.getvalue()


def test_trace_only_image_scores_match_original_model(monkeypatch):
    monkeypatch.setenv('IMAGE_MODEL_PATH', str(MODEL))
    raw = supported_report(); tiles = scan_tiles(io.BytesIO(raw))
    assert tiles.shape == (13, 44, 128)
    out = image_inference.score_image(raw)
    assert out['image_classification']['status'] == 'scored'
    assert list(out['superclass_probabilities']) == ['NORM', 'MI', 'STTC', 'CD', 'HYP']
    model, thresholds = image_inference.load_image_model(str(MODEL))
    with torch.inference_mode():
        expected = model(torch.from_numpy(tiles[None].copy()).float() / 255).sigmoid()[0].numpy()
    np.testing.assert_allclose(list(out['superclass_probabilities'].values()), expected, atol=1e-7)
    assert list(out['superclass_predictions'].values()) == (expected >= thresholds).tolist()
    assert out['classification_source'] == 'ecg_report_pixels'
    assert out['image_domain_validated'] is False and out['validated'] is False


def test_checkpoint_contract_rejected(tmp_path):
    state = torch.load(MODEL, weights_only=True, map_location='cpu')
    state['labels'] = ['MI', 'NORM', 'STTC', 'CD', 'HYP']
    path = tmp_path / 'wrong.pt'; torch.save(state, path)
    with pytest.raises(ValueError, match='contract'):
        image_inference.load_image_model(str(path))


def test_unsupported_layout_and_missing_model_do_not_invent_scores(monkeypatch):
    raw = io.BytesIO(); Image.new('RGB', (100, 100), 'white').save(raw, format='JPEG')
    monkeypatch.setenv('IMAGE_MODEL_PATH', str(MODEL))
    out = image_inference.score_image(raw.getvalue())
    assert out['image_classification']['status'] == 'unsupported_layout'
    assert 'superclass_probabilities' not in out
    monkeypatch.setenv('IMAGE_MODEL_PATH', '/missing/operator.pt')
    assert image_inference.score_image(raw.getvalue())['image_classification']['status'] == 'unavailable'


def test_image_api_scores_without_ocr_or_xgboost(monkeypatch):
    raw = supported_report()
    monkeypatch.setenv('IMAGE_MODEL_PATH', str(MODEL))
    class Download:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def get(self, url): return service.httpx.Response(200, content=raw)
    monkeypatch.setattr(service.httpx, 'AsyncClient', Download)
    def no_ocr(raw): raise FileNotFoundError('no OCR engine')
    def no_waveform(): pytest.fail('Image path must not call XGBoost')
    monkeypatch.setattr(service, 'extract_image_report', no_ocr)
    monkeypatch.setattr(service, 'get_model', no_waveform)
    monkeypatch.setattr(service, 'TOKEN', 'test-token')
    with TestClient(service.app) as client:
        denied = client.post('/process', json={'file_name': 'trace.png', 'file_url': 'https://example.com/report'})
        assert denied.status_code == 401
        response = client.post('/process', json={'file_name': 'trace.png', 'file_url': 'https://example.com/report'}, headers={'Authorization': 'Bearer test-token'})
    assert response.status_code == 200
    result = response.json()
    assert all(result[k] is None for k in ('heart_rate', 'pr_ms', 'qrs_ms', 'qt_ms', 'qtc_ms'))
    assert result['features']['image_report']['status'] == 'no_readable_measurements'
    assert len(result['features']['superclass_probabilities']) == 5


def test_rendered_training_panel_shape():
    assert render_record(np.zeros((1000, 12))).shape == (13, 44, 128)
