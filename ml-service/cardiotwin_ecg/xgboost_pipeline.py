"""CardioTwin XGBoost research pipeline for the PTB-XL v1.0.3 records100 waveforms."""

import argparse
import ast
import json
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import wfdb
from scipy.signal import butter, sosfiltfilt, welch
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score, f1_score, precision_recall_curve, roc_auc_score,
)
from sklearn.multiclass import OneVsRestClassifier
from sklearn.model_selection import PredefinedSplit, RandomizedSearchCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

FS = 100
SAMPLES = 1000
LEADS = ("I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6")
CLASSES = ("NORM", "MI", "STTC", "CD", "HYP")
SPLITS = {"train": range(1, 9), "validation": [9], "test": [10]}
FILTER = butter(3, (0.5, 40), btype="bandpass", fs=FS, output="sos")
BANDS = ((0.5, 3), (3, 8), (8, 15), (15, 25), (25, 40))
SEARCH_FOLDS = ((1, 2), (3, 4), (5, 6), (7, 8))
SEED = 42


class SignalQualityError(ValueError):
    """Waveform falls outside the supported input or quality limits."""


def read_ecg(record_path):
    record = wfdb.rdrecord(str(record_path), return_res=32)
    names = [name.upper() for name in record.sig_name]
    if sorted(names) != sorted(LEADS) or record.fs != FS or record.sig_len != SAMPLES:
        raise SignalQualityError("Expected 12 standard leads, 100 Hz, and 1,000 samples.")
    order = [names.index(lead) for lead in LEADS]
    if any(record.units[index].lower() != "mv" for index in order):
        raise SignalQualityError("Expected waveform amplitudes in mV.")
    return record.p_signal[:, order]


def preprocess(raw):
    """Repair limited missing samples and apply an offline zero-phase filter."""
    signal = np.array(raw, dtype=np.float64, copy=True)
    if signal.shape != (SAMPLES, len(LEADS)):
        raise SignalQualityError(f"Unexpected waveform shape {signal.shape}.")
    valid = np.isfinite(signal)
    if np.any((~valid).sum(axis=0) > 10):
        raise SignalQualityError("More than 1% nonfinite samples in at least one lead.")
    time_index = np.arange(SAMPLES)
    for index in np.flatnonzero((~valid).any(axis=0)):
        lead_valid = valid[:, index]
        signal[~lead_valid, index] = np.interp(
            time_index[~lead_valid], time_index[lead_valid], signal[lead_valid, index]
        )
    if np.all(np.ptp(signal, axis=0) == 0):
        raise SignalQualityError("All leads are flat.")
    return sosfiltfilt(FILTER, signal, axis=0)


def extract_features(filtered):
    """Extract 13 time and frequency features per lead, retaining mV information."""
    frequencies, power = welch(filtered, fs=FS, nperseg=256, axis=0)
    total_power = power.sum(axis=0)
    fractions = [
        power[(frequencies >= low) & (frequencies < high)].sum(axis=0)
        / np.maximum(total_power, 1e-12)
        for low, high in BANDS
    ]
    sample_quantiles = np.quantile(filtered, [0.01, 0.05, 0.50, 0.95, 0.99], axis=0)
    summary = np.vstack([
        sample_quantiles,
        filtered.std(axis=0),
        np.sqrt(np.mean(filtered ** 2, axis=0)),
        np.mean(np.abs(np.diff(filtered, axis=0)), axis=0),
        *fractions,
    ])
    return summary.T.ravel()


def load_metadata(root):
    metadata = pd.read_csv(root / "ptbxl_database.csv")
    statements = pd.read_csv(root / "scp_statements.csv", index_col=0)
    diagnostic_map = statements.loc[statements["diagnostic"].eq(1), "diagnostic_class"]
    code_to_class = diagnostic_map[diagnostic_map.isin(CLASSES)].to_dict()

    def targets(scp_codes):
        classes = {code_to_class.get(code) for code in ast.literal_eval(scp_codes)}
        return [int(label in classes) for label in CLASSES]

    metadata[list(CLASSES)] = pd.DataFrame(
        metadata["scp_codes"].map(targets).tolist(), index=metadata.index
    )
    if not metadata["ecg_id"].is_unique or metadata["patient_id"].isna().any():
        raise ValueError("Expected unique ECG IDs and a patient ID for every record.")
    if not metadata["strat_fold"].isin(range(1, 11)).all():
        raise ValueError("Unexpected or missing stratification fold.")
    patients_by_fold = metadata.groupby("patient_id")["strat_fold"].nunique()
    if patients_by_fold.gt(1).any():
        raise ValueError("Patient leakage detected across folds.")
    labeled = metadata.loc[metadata[list(CLASSES)].any(axis=1)].copy()
    return labeled, len(metadata) - len(labeled)


def build_split(rows, root):
    vectors, kept, rejected = [], [], []
    example = None
    for row in rows.itertuples():
        try:
            raw = read_ecg(root / row.filename_lr)
            clean = preprocess(raw)
        except SignalQualityError as error:
            rejected.append({"ecg_id": int(row.ecg_id), "reason": str(error)})
            continue
        except (OSError, EOFError) as error:
            raise RuntimeError(f"Cannot read {row.filename_lr} under {root}.") from error
        kept.append(row.Index)
        vectors.append(extract_features(clean))
        if example is None:
            example = raw, clean
    if not kept:
        raise ValueError("No usable waveforms in split.")
    accepted = rows.loc[kept]
    y = accepted[list(CLASSES)].to_numpy(dtype=int)
    return np.stack(vectors), y, accepted, rejected, example


def choose_thresholds(y, scores):
    thresholds = []
    for target, score in zip(y.T, scores.T):
        if np.unique(target).size != 2:
            raise ValueError("Each validation class needs both positive and negative records.")
        precision, recall, candidates = precision_recall_curve(target, score)
        numerator = 2 * precision[:-1] * recall[:-1]
        denominator = precision[:-1] + recall[:-1]
        f1 = np.divide(numerator, denominator, out=np.zeros_like(numerator), where=denominator > 0)
        thresholds.append(float(candidates[np.argmax(f1)]))
    return np.array(thresholds)


def choose_accuracy_threshold(y, scores):
    """Select one common cutoff by exact-match accuracy on the validation fold."""
    candidates = np.linspace(0.25, 0.75, 101)
    accuracy = [np.all((scores >= cutoff) == y, axis=1).mean() for cutoff in candidates]
    best = min(
        np.flatnonzero(accuracy == np.max(accuracy)),
        key=lambda index: abs(candidates[index] - 0.5),
    )
    return np.full(len(CLASSES), candidates[best])


def evaluate(y, scores, thresholds):
    predicted = scores >= thresholds
    by_class = {}
    for index, label in enumerate(CLASSES):
        target = y[:, index]
        score = scores[:, index]
        has_both_classes = np.unique(target).size == 2
        by_class[label] = {
            "positives": int(target.sum()),
            "auroc": float(roc_auc_score(target, score)) if has_both_classes else None,
            "average_precision": float(average_precision_score(target, score))
            if has_both_classes else None,
            "f1": float(f1_score(target, predicted[:, index], zero_division=0)),
            "threshold": float(thresholds[index]),
        }

    def macro(metric):
        values = [entry[metric] for entry in by_class.values() if entry[metric] is not None]
        return float(np.mean(values)) if values else None

    return {
        "macro_auroc": macro("auroc"),
        "macro_average_precision": macro("average_precision"),
        "macro_f1": macro("f1"),
        "exact_match_accuracy": float(np.mean(np.all(predicted == y, axis=1))),
        "label_accuracy": float(np.mean(predicted == y)),
        "per_class": by_class,
    }


def plot_example(raw, filtered, output):
    seconds = np.arange(SAMPLES) / FS
    fig, axes = plt.subplots(2, 1, figsize=(11, 5), sharex=True, layout="constrained")
    for axis, trace, title in zip(axes, (raw, filtered), ("Raw lead II", "Filtered lead II")):
        axis.plot(seconds, trace[:, LEADS.index("II")], linewidth=0.9)
        axis.set(title=title, ylabel="mV")
        axis.grid(alpha=0.25)
    axes[-1].set_xlabel("Time (seconds)")
    fig.savefig(output, dpi=150)
    plt.close(fig)


def tune_classifier(x, y, folds, n_iter, jobs):
    validation_fold = np.full(len(folds), -1)
    for index, group in enumerate(SEARCH_FOLDS):
        validation_fold[np.isin(folds, group)] = index
    if np.any(validation_fold < 0) or len(np.unique(validation_fold)) != len(SEARCH_FOLDS):
        raise ValueError("Randomized search requires records from the four training fold pairs.")

    model = OneVsRestClassifier(XGBClassifier(
        objective="binary:logistic", tree_method="hist", max_bin=64,
        eval_metric="logloss", random_state=SEED, n_jobs=1,
    ))
    candidates = {
        "estimator__n_estimators": [80, 120, 160],
        "estimator__max_depth": [2, 3, 4],
        "estimator__learning_rate": [0.04, 0.08, 0.15],
        "estimator__min_child_weight": [1, 4, 8],
        "estimator__subsample": [0.8, 1.0],
        "estimator__colsample_bytree": [0.65, 0.85, 1.0],
        "estimator__reg_lambda": [1.0, 3.0, 8.0],
    }
    search = RandomizedSearchCV(
        model, candidates, n_iter=n_iter,
        scoring={"exact_match_accuracy": "accuracy", "macro_auroc": "roc_auc"},
        cv=PredefinedSplit(validation_fold), random_state=SEED,
        n_jobs=jobs, refit="exact_match_accuracy", error_score="raise",
    )
    print(f"Tuning {n_iter} XGBoost configurations across {len(SEARCH_FOLDS)} CV splits.", flush=True)
    with joblib.parallel_config(backend="loky", inner_max_num_threads=1):
        search.fit(x, y)
    return search


def train(root, output, *, search_iterations=8, jobs=4):
    output.mkdir(parents=True, exist_ok=True)
    rows, unlabeled = load_metadata(root)
    report = {
        "dataset": "PTB-XL v1.0.3",
        "model": "One-vs-rest XGBoost",
        "sampling_rate_hz": FS,
        "unmapped_records_excluded": unlabeled,
        "splits": {},
    }
    splits = {}
    for name, folds in SPLITS.items():
        selected = rows.loc[rows["strat_fold"].isin(folds)]
        x, y, accepted, rejected, example = build_split(selected, root)
        splits[name] = (x, y, accepted)
        report["splits"][name] = {
            "folds": list(folds),
            "records": len(accepted),
            "patients": int(accepted["patient_id"].nunique()),
            "positive_counts": dict(zip(CLASSES, y.sum(axis=0).astype(int).tolist())),
            "rejected": rejected,
        }
        print(f"{name}: {len(accepted):,} records, {len(rejected):,} rejected", flush=True)
        if name == "train":
            plot_example(*example, output / "ecg_preprocessing.png")

    x_train, y_train, train_rows = splits["train"]
    if np.any(y_train.sum(axis=0) == 0) or np.any(y_train.sum(axis=0) == len(y_train)):
        raise ValueError("Each training class needs both positive and negative records.")
    baseline = make_pipeline(
        StandardScaler(), OneVsRestClassifier(LogisticRegression(max_iter=1000))
    )
    baseline.fit(x_train, y_train)
    search = tune_classifier(
        x_train, y_train, train_rows["strat_fold"].to_numpy(), search_iterations, jobs
    )
    model = search.best_estimator_
    x_validation, y_validation, _ = splits["validation"]
    thresholds = choose_accuracy_threshold(y_validation, model.predict_proba(x_validation))
    baseline_validation_scores = baseline.predict_proba(x_validation)
    baseline_thresholds = choose_thresholds(y_validation, baseline_validation_scores)
    baseline_accuracy_thresholds = choose_accuracy_threshold(y_validation, baseline_validation_scores)
    x_test, y_test, test_rows = splits["test"]
    scores = model.predict_proba(x_test)
    report["test"] = evaluate(y_test, scores, thresholds)
    baseline_scores = baseline.predict_proba(x_test)
    report["baseline_test"] = evaluate(y_test, baseline_scores, baseline_thresholds)
    report["accuracy_calibrated_baseline_test"] = evaluate(
        y_test, baseline_scores, baseline_accuracy_thresholds
    )
    best = search.best_params_
    report["search"] = {
        "method": "RandomizedSearchCV",
        "selection_metric": "exact-match accuracy at the classifier default cutoff",
        "threshold_selection": "common cutoff maximizing exact-match accuracy on fold 9",
        "seed": SEED,
        "iterations": search_iterations,
        "cv_validation_fold_pairs": [list(pair) for pair in SEARCH_FOLDS],
        "best_mean_cv_exact_match_accuracy": float(search.best_score_),
        "selected_mean_cv_macro_auroc": float(
            search.cv_results_["mean_test_macro_auroc"][search.best_index_]
        ),
        "selected_validation_threshold": float(thresholds[0]),
        "best_parameters": {
            name.removeprefix("estimator__"): value for name, value in best.items()
        },
    }
    pd.DataFrame(search.cv_results_).to_csv(output / "cv_search_results.csv", index=False)
    (output / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")

    predictions = pd.DataFrame({"ecg_id": test_rows["ecg_id"].to_numpy()})
    for index, label in enumerate(CLASSES):
        predictions[f"{label}_target"] = y_test[:, index]
        predictions[f"{label}_score"] = scores[:, index]
        predictions[f"{label}_prediction"] = (scores[:, index] >= thresholds[index]).astype(int)
    predictions.to_csv(output / "test_predictions.csv", index=False)
    joblib.dump(
        {"model": model, "labels": CLASSES, "thresholds": thresholds},
        output / "cardiotwin_xgboost.joblib",
    )
    print(json.dumps(report["test"], indent=2))
    return report


def predict(record_path, model_path):
    """Score one supported WFDB record using a trusted saved model."""
    artifact = joblib.load(model_path)
    features = extract_features(preprocess(read_ecg(record_path)))
    scores = artifact["model"].predict_proba(features[None, :])[0]
    return {
        label: {"score": float(score), "predicted": bool(score >= threshold)}
        for label, score, threshold in zip(artifact["labels"], scores, artifact["thresholds"])
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    training = commands.add_parser("train")
    training.add_argument("--data-root", type=Path, required=True)
    training.add_argument("--output", type=Path, default=Path("cardiotwin_xgboost_results"))
    training.add_argument("--search-iterations", type=int, default=8)
    training.add_argument("--jobs", type=int, default=4)
    scoring = commands.add_parser("predict")
    scoring.add_argument("--record", type=Path, required=True, help="WFDB path without extension")
    scoring.add_argument("--model", type=Path, required=True)
    args = parser.parse_args()
    if args.command == "train":
        train(args.data_root, args.output, search_iterations=args.search_iterations, jobs=args.jobs)
    else:
        print(json.dumps(predict(args.record, args.model), indent=2))


if __name__ == "__main__":
    main()
