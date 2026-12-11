"""Synthetic-only checks; these are not PTB-XL performance validation."""
import io
import json
import joblib
import numpy as np
import pandas as pd
import pytest
import wfdb
from fastapi.testclient import TestClient
from cardiotwin_ecg import app as service
from cardiotwin_ecg.xgboost_pipeline import (
    CLASSES, LEADS, SignalQualityError, preprocess, extract_features,
    load_metadata, read_ecg, train,
)
from cardiotwin_ecg.xgboost_inference import load_artifact, score_signal


def waveform():
    t = np.arange(1000) / 100
    x = np.zeros(1000)
    for beat in np.arange(0.3, 10, 60 / 72):
        x += np.exp(-((t - beat) / 0.012) ** 2)
    return np.tile(x[:, None], (1, 12))


def test_notebook_features_and_missing_sample_limit():
    raw = waveform()
    raw[:10, 0] = np.nan
    assert np.isfinite(extract_features(preprocess(raw))).all()
    assert extract_features(preprocess(raw)).shape == (156,)
    raw[10, 0] = np.nan
    with pytest.raises(SignalQualityError, match="1%"):
        preprocess(raw)


@pytest.mark.parametrize("raw", [np.zeros((1000, 12)), np.ones((999, 12)), np.ones((1000, 1))])
def test_rejects_flat_or_wrong_shape(raw):
    with pytest.raises(SignalQualityError):
        preprocess(raw)


@pytest.fixture(scope="module")
def dataset(tmp_path_factory):
    root = tmp_path_factory.mktemp("synthetic_ptbxl")
    records = []
    for fold in range(1, 11):
        for example in range(4):
            index = (fold - 1) * 4 + example + 1
            name = f"synthetic_{index}"
            raw = waveform() * (1 + example * 0.1)
            wfdb.wrsamp(name, fs=100, units=["mV"] * 12, sig_name=list(LEADS),
                        p_signal=raw, fmt=["16"] * 12, write_dir=str(root))
            labels = CLASSES[::2] if example % 2 == 0 else CLASSES[1::2]
            records.append({"ecg_id": index, "patient_id": index, "strat_fold": fold,
                            "filename_lr": name, "scp_codes": repr(dict.fromkeys(labels, 100))})
    pd.DataFrame(records).to_csv(root / "ptbxl_database.csv", index=False)
    pd.DataFrame({"diagnostic": [1] * 5, "diagnostic_class": CLASSES}, index=CLASSES).to_csv(root / "scp_statements.csv")
    return root


def test_metadata_prevents_patient_leakage(dataset, tmp_path):
    frame = pd.read_csv(dataset / "ptbxl_database.csv")
    frame.loc[4, "patient_id"] = frame.loc[0, "patient_id"]
    frame.to_csv(tmp_path / "ptbxl_database.csv", index=False)
    (tmp_path / "scp_statements.csv").write_bytes((dataset / "scp_statements.csv").read_bytes())
    with pytest.raises(ValueError, match="leakage"):
        load_metadata(tmp_path)


@pytest.fixture(scope="module")
def artifact(dataset, tmp_path_factory):
    output = tmp_path_factory.mktemp("synthetic_model")
    report = train(dataset, output, search_iterations=1, jobs=1)
    assert report["splits"]["train"]["folds"] == list(range(1, 9))
    assert report["splits"]["validation"]["folds"] == [9]
    assert report["splits"]["test"]["folds"] == [10]
    assert json.loads((output / "metrics.json").read_text())["dataset"] == "PTB-XL v1.0.3"
    return load_artifact(output / "cardiotwin_xgboost.joblib")


def test_training_artifact_scores_wfdb_and_rejects_wrong_rate(dataset, artifact):
    raw = read_ecg(dataset / "synthetic_1")
    clean, features = score_signal(raw, 100, artifact)
    assert clean.shape == (1000, 12)
    assert set(features["superclass_probabilities"]) == set(CLASSES)
    assert all(0 <= value <= 1 for value in features["superclass_probabilities"].values())
    assert features["validated"] is False
    with pytest.raises(SignalQualityError, match="100 Hz"):
        score_signal(raw, 500, artifact)


def test_artifact_rejects_incompatible_labels(tmp_path):
    path = tmp_path / "bad.joblib"
    joblib.dump({"labels": ["other"]}, path)
    with pytest.raises(ValueError, match="labels"):
        load_artifact(path)


def test_service_contract_and_auth(monkeypatch, artifact):
    raw = waveform()
    buffer = io.BytesIO()
    np.save(buffer, raw)
    class Download:
        status_code = 200
        content = buffer.getvalue()
    class MockClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def get(self, url): return Download()
    monkeypatch.setattr(service.httpx, "AsyncClient", MockClient)
    monkeypatch.setattr(service, "BACKEND", "xgboost")
    monkeypatch.setattr(service, "DEFAULT_FS", 100)
    monkeypatch.setattr(service, "TOKEN", "synthetic-test-token")
    monkeypatch.setattr(service, "get_model", lambda: artifact)
    client = TestClient(service.app)
    payload = {"file_url": "https://example.invalid/synthetic.npy", "file_name": "synthetic.npy"}
    assert client.post("/process", json=payload).status_code == 401
    headers = {"authorization": "Bearer synthetic-test-token"}
    response = client.post("/process", json=payload, headers=headers)
    assert response.status_code == 200
    result = response.json()
    assert abs(result["heart_rate"] - 72) < 3
    assert all(result[field] is None for field in ("qt_ms", "qtc_ms", "pr_ms", "qrs_ms"))
    assert result["features"]["validated"] is False
    assert len(result["features"]["superclass_probabilities"]) == 5
    assert client.post("/process", json={**payload, "sampling_rate": 500}, headers=headers).status_code == 422
    monkeypatch.setattr(service, "get_model", lambda: None)
    result = client.post("/process", json=payload, headers=headers).json()
    assert "superclass_probabilities" not in result["features"]
    assert result["heart_rate"] is not None

def test_shipped_morphology_model_scores_378_features():
    from pathlib import Path
    from cardiotwin_ecg.morphology import feature_vector
    assert feature_vector(preprocess(waveform())).shape == (378,)
    model = load_artifact(Path(__file__).parents[1] / "models" / "cardiotwin_morphology.joblib")
    assert np.allclose(model["thresholds"], [0.43, 0.53, 0.425, 0.57, 0.39])
    _, features = score_signal(waveform(), 100, model)
    assert "378" in features["model"] and features["validated"] is False
    assert all(0 <= v <= 1 for v in features["superclass_probabilities"].values())
