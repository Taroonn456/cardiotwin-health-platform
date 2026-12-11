"""Frozen Cleveland-to-Hungary evaluation for five CardioTwin clinical classifiers."""

import argparse
import hashlib
import json
import math
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from catboost import CatBoostClassifier
from scipy.stats import norm
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC
from xgboost import XGBClassifier

SEED = 42
FIELDS = ("age", "sex", "cp", "trestbps", "chol", "fbs", "restecg", "thalach", "exang", "oldpeak")
COLUMNS = (*FIELDS, "slope", "ca", "thal", "num")
CATEGORICAL = ("sex", "cp", "fbs", "restecg", "exang")
NUMERIC = tuple(name for name in FIELDS if name not in CATEGORICAL)
POLICY = "Compare by mean Cleveland CV AUROC. Choose OOF cutoff maximizing balanced accuracy; ties closest to 0.5."


def load_data(path, rows):
    frame = pd.read_csv(path, names=COLUMNS, na_values=["?", "-9", "-9.0"], dtype=float)
    if len(frame) != rows or not frame["num"].isin(range(5)).all():
        raise ValueError(f"Expected {rows} records with UCI outcome codes 0–4.")
    return frame[list(FIELDS)], frame["num"].gt(0).to_numpy(dtype=int)


def candidates():
    return [
        ("Logistic Regression", LogisticRegression(max_iter=2000), True,
         {"C": [.01, .1, 1, 10, 100]}),
        ("Random Forest", RandomForestClassifier(n_estimators=200, random_state=SEED, n_jobs=1), False,
         {"max_depth": [3, 6, None], "min_samples_leaf": [2, 6]}),
        ("XGBoost", XGBClassifier(n_estimators=150, learning_rate=.05, eval_metric="logloss",
                                  random_state=SEED, n_jobs=1), False,
         {"max_depth": [2, 3, 4], "reg_lambda": [1, 5]}),
        ("SVM", SVC(probability=True, random_state=SEED), True,
         [{"kernel": ["linear"], "C": [.1, 1, 10]},
          {"kernel": ["rbf"], "C": [.1, 1, 10], "gamma": ["scale"]}]),
        ("CatBoost", CatBoostClassifier(iterations=150, learning_rate=.05, verbose=False,
                                       thread_count=1, random_seed=SEED, allow_writing_files=False), False,
         {"depth": [2, 4, 6], "l2_leaf_reg": [1, 5]}),
    ]


def preprocessing(scale):
    numeric = Pipeline([("impute", SimpleImputer(strategy="median")),
                        ("scale", StandardScaler() if scale else "passthrough")])
    categorical = Pipeline([("impute", SimpleImputer(strategy="most_frequent")),
                            ("encode", OneHotEncoder(handle_unknown="ignore", sparse_output=False))])
    return ColumnTransformer([("numeric", numeric, list(NUMERIC)),
                              ("categorical", categorical, list(CATEGORICAL))])


def threshold_for(y, score):
    grid = np.linspace(0.0, 1.0, 201)
    predicted = score[:, None] >= grid
    balanced = (predicted[y == 1].mean(0) + (~predicted[y == 0]).mean(0)) / 2
    tied = np.flatnonzero(np.isclose(balanced, balanced.max(), atol=1e-12, rtol=0))
    return float(grid[tied[np.argmin(np.abs(grid[tied] - .5))]])


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def develop(cleveland, destination):
    destination.mkdir(parents=True, exist_ok=False)
    x, y = load_data(cleveland, 303)
    # The processed file lacks persistent patient IDs. Keep identical predictor
    # records in the same fold and disclose the limitation in the report.
    groups = pd.util.hash_pandas_object(x, index=False).to_numpy()
    cv = list(StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=SEED).split(x, y, groups))
    searches, comparisons = [], []
    for name, estimator, scale, parameters in candidates():
        blocks = parameters if isinstance(parameters, list) else [parameters]
        grid = [{f"model__{key}": values for key, values in block.items()} for block in blocks]
        pipeline = Pipeline([("prepare", preprocessing(scale)), ("model", estimator)])
        fit = GridSearchCV(pipeline, grid, scoring="roc_auc", cv=cv, n_jobs=1, error_score="raise")
        fit.fit(x, y)
        comparisons.append({"model": name, "mean_cv_roc_auc": float(fit.best_score_),
                            "cv_std_roc_auc": float(fit.cv_results_["std_test_score"][fit.best_index_]),
                            "best_parameters": fit.best_params_})
        searches.append(fit)
        print(f"{name}: Cleveland CV AUROC {fit.best_score_:.4f}", flush=True)
    index = int(np.argmax([fit.best_score_ for fit in searches]))
    name, winner = comparisons[index]["model"], searches[index].best_estimator_
    oof = cross_val_predict(winner, x, y, cv=cv, method="predict_proba", n_jobs=1)[:, 1]
    threshold = threshold_for(y, oof)
    model_file = destination / "frozen_model.joblib"
    joblib.dump({"pipeline": winner, "threshold": threshold, "features": FIELDS,
                 "model_name": name}, model_file, compress=3)
    pd.DataFrame(comparisons).to_csv(destination / "cleveland_comparison.csv", index=False)
    fold_assignment = np.empty(len(x), dtype=int)
    for index, (_, validation) in enumerate(cv, 1):
        fold_assignment[validation] = index
    pd.DataFrame({"source_row": np.arange(len(x)), "fold": fold_assignment}).to_csv(
        destination / "cleveland_folds.csv", index=False
    )
    write_json(destination / "freeze.json", {
        "selection_policy": POLICY,
        "features": FIELDS,
        "cleveland_file_sha256": sha256(cleveland),
        "model_sha256": sha256(model_file),
        "selected_model": name,
        "threshold": threshold,
        "cleveland_records": len(x),
        "duplicates_in_ten_features": int(len(x) - len(np.unique(groups))),
        "processed_file_has_patient_ids": False,
        "candidates": comparisons,
    })
    print(f"Frozen model: {name}, threshold {threshold:.3f}.", flush=True)


def metrics(y, score, threshold):
    p = score >= threshold
    tp = int(((y == 1) & p).sum())
    tn = int(((y == 0) & ~p).sum())
    fp, fn = int(p.sum()) - tp, int((~p).sum()) - tn
    return {
        "accuracy": (tp + tn) / len(y),
        "roc_auc": float(roc_auc_score(y, score)),
        "precision": tp / (tp + fp) if tp + fp else 0.0,
        "recall": tp / (tp + fn),
        "f1": 2 * tp / (2 * tp + fp + fn) if tp else 0.0,
        "false_negative_rate": fn / (tp + fn),
        "false_negatives": fn,
        "true_positives": tp, "true_negatives": tn, "false_positives": fp,
    }


def wilson(correct, count):
    z = norm.ppf(.975)
    p = correct / count
    scale = 1 + z * z / count
    mean = (p + z * z / (2 * count)) / scale
    margin = z * math.sqrt(p * (1 - p) / count + z * z / (4 * count**2)) / scale
    return [max(0.0, mean - margin), min(1.0, mean + margin)]


def intervals(y, score, threshold, point):
    rng = np.random.default_rng(SEED)
    negatives, positives = np.flatnonzero(y == 0), np.flatnonzero(y == 1)
    boot = []
    for _ in range(2000):
        idx = np.r_[rng.choice(negatives, len(negatives)), rng.choice(positives, len(positives))]
        boot.append(metrics(y[idx], score[idx], threshold))
    limits = {
        key: np.quantile([row[key] for row in boot], [.025, .975]).tolist()
        for key in ("roc_auc", "precision", "f1")
    }
    limits["accuracy"] = wilson(point["true_positives"] + point["true_negatives"], len(y))
    limits["recall"] = wilson(point["true_positives"], len(positives))
    limits["false_negative_rate"] = wilson(point["false_negatives"], len(positives))
    return limits


def external(hungarian, destination):
    receipt = json.loads((destination / "freeze.json").read_text())
    model_file = destination / "frozen_model.joblib"
    if sha256(model_file) != receipt["model_sha256"]:
        raise ValueError("The frozen model does not match its manifest.")
    output = destination / "hungarian_metrics.json"
    if output.exists():
        raise FileExistsError("This frozen run already has external results.")
    artifact = joblib.load(model_file)
    if tuple(artifact["features"]) != FIELDS or artifact["threshold"] != receipt["threshold"]:
        raise ValueError("The frozen feature or threshold contract does not match.")
    x, y = load_data(hungarian, 294)
    score = artifact["pipeline"].predict_proba(x)[:, 1]
    point = metrics(y, score, artifact["threshold"])
    report = {"site": "UCI Hungarian cohort", "records": len(x), "positive_records": int(y.sum()),
              "frozen_model": receipt["selected_model"], "threshold": artifact["threshold"],
              "model_sha256": receipt["model_sha256"], "cohort_file_sha256": sha256(hungarian),
              "missing_per_input": x.isna().sum().to_dict(),
              "metrics": point, "ci_95": intervals(y, score, artifact["threshold"], point)}
    write_json(output, report)
    pd.DataFrame({"source_row": np.arange(len(y)), "target": y, "research_score": score,
                  "classification": (score >= artifact["threshold"]).astype(int)}).to_csv(
         destination / "hungarian_predictions.csv", index=False
    )
    print(json.dumps(report, indent=2), flush=True)


def explain(cleveland, destination):
    manifest = json.loads((destination / "freeze.json").read_text())
    model_file = destination / "frozen_model.joblib"
    if sha256(model_file) != manifest["model_sha256"] or sha256(cleveland) != manifest["cleveland_file_sha256"]:
        raise ValueError("Expected the frozen model and the original Cleveland development cohort.")
    model = joblib.load(model_file)["pipeline"]
    x, _ = load_data(cleveland, 303)
    row = x.iloc[0].to_numpy()
    background = x.sample(n=32, random_state=SEED).to_numpy()
    n = len(FIELDS)
    masks = np.arange(1 << n)
    included = (masks[:, None] & (1 << np.arange(n))) != 0
    samples = np.where(included[:, None, :], row[None, None, :], background[None, :, :])
    game = model.predict_proba(pd.DataFrame(samples.reshape(-1, n), columns=list(FIELDS)))[:, 1]
    values = game.reshape(len(masks), len(background)).mean(axis=1)
    weights = np.array([1 / (n * math.comb(n - 1, k)) for k in range(n)])
    contributions = []
    for j, name in enumerate(FIELDS):
        missing = masks[~included[:, j]]
        effect = np.sum(weights[included[missing].sum(axis=1)] *
                        (values[missing | (1 << j)] - values[missing]))
        contributions.append({"feature": name, "shap_score_units": float(effect)})
    np.testing.assert_allclose(values[0] + sum(r["shap_score_units"] for r in contributions), values[-1], atol=1e-9)
    write_json(destination / "cleveland_shap_example.json", {
        "source": "Cleveland development row 0",
        "method": "Exact interventional Shapley values over all 1,024 subsets",
        "background": "32 Cleveland training rows selected with seed 42",
        "units": "raw model score",
        "base_score": float(values[0]), "model_score": float(values[-1]),
        "contributions": contributions,
    })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for name, file in (("develop", "cleveland"), ("external", "hungarian"), ("explain", "cleveland")):
        command = sub.add_parser(name)
        command.add_argument(f"--{file}", type=Path, required=True)
        command.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.command == "develop":
        develop(args.cleveland, args.output)
    elif args.command == "external":
        external(args.hungarian, args.output)
    else:
        explain(args.cleveland, args.output)


if __name__ == "__main__":
    main()
