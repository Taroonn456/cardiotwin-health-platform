"""Streamlit interface for the operator-owned CardioTwin XGBoost artifact."""
from __future__ import annotations

import os
from pathlib import Path

import numpy as np
import pandas as pd
import streamlit as st

from cardiotwin_ecg.app import parse_signal
from cardiotwin_ecg.preprocess import heart_rate
from cardiotwin_ecg.xgboost_inference import load_artifact, score_signal
from cardiotwin_ecg.xgboost_pipeline import SignalQualityError, preprocess

MAX_BYTES = 20 * 1024 * 1024
MODEL_PATH = Path(os.getenv("MODEL_PATH", "artifacts/cardiotwin_xgboost.joblib"))

st.set_page_config(page_title="CardioTwin ECG Research", page_icon="🫀", layout="wide")
st.title("CardioTwin ECG Research")
st.caption("PTB-XL XGBoost research prototype — not a diagnostic tool")
st.warning(
    "Outputs are unvalidated research classifications, not diagnoses or clinical risk estimates. "
    "Do not use them to start, stop, or change medication."
)


@st.cache_resource
def get_artifact(path: str):
    """Load only an operator-provided artifact; never load user-uploaded joblib files."""
    return load_artifact(path)


with st.sidebar:
    st.header("Model status")
    artifact = None
    if not MODEL_PATH.is_file():
        st.warning("No trained model is installed. Heart rate can be measured, but classification is unavailable.")
    else:
        try:
            artifact = get_artifact(str(MODEL_PATH))
            st.success("Trained XGBoost model loaded")
        except Exception as error:
            st.error(f"The configured model could not be loaded: {error}")
    st.markdown(
        "**Supported ECG:** 1,000 rows × 12 leads, 100 Hz, mV, in canonical PTB-XL order. "
        "CSV/TXT files may include a leading time column; NumPy `.npy` files are also supported."
    )

uploaded = st.file_uploader("Upload a 12-lead ECG", type=["csv", "txt", "npy"])
analyze = st.button("Analyze ECG", type="primary", disabled=uploaded is None)

if analyze and uploaded is not None:
    raw = uploaded.getvalue()
    if len(raw) > MAX_BYTES:
        st.error("The file exceeds the 20 MB limit.")
        st.stop()
    try:
        signal = parse_signal(raw, uploaded.name)
        if signal.ndim == 1:
            signal = signal[:, None]
        clean = preprocess(signal)
        measured_hr = heart_rate(clean[:, 1], 100)
        features = None
        if artifact is not None:
            clean, features = score_signal(signal, 100, artifact)
    except (SignalQualityError, ValueError, OSError) as error:
        st.error(f"This ECG cannot be analyzed: {error}")
        st.stop()

    st.subheader("Measured signal")
    heart_rate_col, sampling_col, duration_col = st.columns(3)
    heart_rate_col.metric("Heart rate", f"{measured_hr:.0f} bpm" if measured_hr is not None else "Unavailable")
    sampling_col.metric("Sampling rate", "100 Hz")
    duration_col.metric("Duration", "10 seconds")
    st.line_chart(
        pd.DataFrame({"Lead II (mV)": clean[:, 1]}, index=np.arange(len(clean)) / 100),
        x_label="Time (seconds)",
        y_label="Amplitude (mV)",
    )

    st.subheader("Research classification")
    if features is None:
        st.info("Install the trained model to enable the five superclass classifications. No scores were generated.")
    else:
        probabilities = features["superclass_probabilities"]
        thresholds = features["decision_thresholds"]
        predictions = features["superclass_predictions"]
        results = pd.DataFrame(
            {
                "Superclass": list(probabilities),
                "Score": [probabilities[label] for label in probabilities],
                "Threshold": [thresholds[label] for label in probabilities],
                "Above threshold": [predictions[label] for label in probabilities],
            }
        ).set_index("Superclass")
        st.bar_chart(results[["Score", "Threshold"]], horizontal=True)
        st.dataframe(
            results.style.format({"Score": "{:.3f}", "Threshold": "{:.3f}"}),
            width="stretch",
        )
        st.download_button(
            "Download research scores",
            results.to_csv(),
            file_name=f"{Path(uploaded.name).stem}_research_scores.csv",
            mime="text/csv",
        )
