"""PTB-XL loader (https://physionet.org/content/ptb-xl/1.0.3/, CC BY 4.0).

Download:  wget -r -N -c -np https://physionet.org/files/ptb-xl/1.0.3/
Labels: 5 diagnostic superclasses (NORM, MI, STTC, CD, HYP), multi-label.
Splits: the dataset's recommended strat_fold — 1-8 train, 9 val, 10 test.
"""
from __future__ import annotations
import ast
import os
import numpy as np
import pandas as pd
import wfdb
from .preprocess import preprocess

CLASSES = ["NORM", "MI", "STTC", "CD", "HYP"]


def load_labels(root: str) -> pd.DataFrame:
    df = pd.read_csv(os.path.join(root, "ptbxl_database.csv"), index_col="ecg_id")
    df.scp_codes = df.scp_codes.apply(ast.literal_eval)
    scp = pd.read_csv(os.path.join(root, "scp_statements.csv"), index_col=0)
    scp = scp[scp.diagnostic == 1]

    def superclasses(codes: dict) -> list[str]:
        return sorted({scp.loc[c, "diagnostic_class"] for c in codes if c in scp.index})

    df["superclass"] = df.scp_codes.apply(superclasses)
    for c in CLASSES:
        df[c] = df.superclass.apply(lambda s, c=c: int(c in s))
    return df


def load_dataset(root: str, cache_dir: str | None = None, sampling_rate: int = 100):
    """Returns X (N, 1000, 12) float32 preprocessed, df labels, Y (N, 5). Cached as .npy/.pkl."""
    cache_dir = cache_dir or root
    x_path = os.path.join(cache_dir, "X.npy")
    df_path = os.path.join(cache_dir, "ptbxl_labels.pkl")
    if os.path.exists(x_path) and os.path.exists(df_path):
        X = np.load(x_path)
        df = pd.read_pickle(df_path)
    else:
        df = load_labels(root)
        df = df[df.superclass.map(len) > 0]  # keep records with a diagnostic label
        col = "filename_lr" if sampling_rate == 100 else "filename_hr"
        X = np.stack([preprocess(wfdb.rdsamp(os.path.join(root, f))[0], sampling_rate) for f in df[col]])
        os.makedirs(cache_dir, exist_ok=True)
        np.save(x_path, X)
        df.to_pickle(df_path)
    Y = df[CLASSES].to_numpy(dtype=np.float32)
    return X, df, Y


def split(X, df, Y):
    f = df.strat_fold.to_numpy()
    tr, va, te = f <= 8, f == 9, f == 10
    return (X[tr], Y[tr]), (X[va], Y[va]), (X[te], Y[te])
