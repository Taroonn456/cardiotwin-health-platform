# CardioTwin clinical model external validation

## Study design

We compared logistic regression, random forest, XGBoost, SVM, and CatBoost on 303 processed UCI Cleveland records using one five-fold stratified split shared across all candidates. The processed files do not expose persistent patient IDs. Identical ten-feature rows were assigned to the same fold, and none were duplicated in Cleveland. Imputation and one-hot encoding were fitted inside each training fold, with numeric scaling for logistic regression and SVM.

The 10 inputs were age, sex, chest pain type, resting blood pressure, cholesterol, fasting blood sugar flag, resting ECG category, maximum exercise heart rate, exercise-induced angina, and exercise-induced ST depression. The recorded target was positive for UCI `num > 0`. ST slope, fluoroscopy vessel count, and thallium imaging were excluded.

Mean Cleveland cross-validation ROC AUC selected logistic regression. Cleveland out-of-fold predictions selected a threshold of 0.435 by maximizing balanced accuracy. The final pipeline fit on all Cleveland records, and the model hash, threshold, and feature list were saved before applying the pipeline to Hungary. Cleveland model-selection scores are development estimates.

## Results

| Cleveland candidate | Mean five-fold ROC AUC |
|---|---:|
| Logistic regression | 0.883 |
| SVM | 0.878 |
| Random forest | 0.870 |
| CatBoost | 0.869 |
| XGBoost | 0.863 |

The external Hungarian cohort contained 294 records, including 106 positives.

| Metric | Estimate | 95% CI |
|---|---:|---:|
| Accuracy | 78.9% | 73.9–83.2% |
| ROC AUC | 0.875 | 0.829–0.915 |
| Precision | 67.5% | 61.7–74.1% |
| Recall | 80.2% | 71.6–86.7% |
| F1 | 0.733 | 0.678–0.788 |
| False-negative rate | 19.8% | 13.3–28.4% |

The confusion counts were 85 true positives, 147 true negatives, 41 false positives, and 21 false negatives. Accuracy, recall and false-negative-rate intervals use the Wilson method. ROC AUC, precision, and F1 intervals use 2,000 stratified bootstrap resamples conditional on the observed class counts. The external accuracy target of 90% was not met. Results describe a historical external cohort and have no present-day clinical validation.

## Explainability and reference result

The included Cleveland example uses exact interventional SHAP across all 1,024 subsets of the 10 inputs, using 32 Cleveland development rows as the reference background. Contributions sum with the base score to recover the model's raw positive-class score.

The older **11-feature** CardioTwin logistic regression artifact was independently rescored on its original stratified 80/20 Cleveland split with seed 42 and cutoff 0.50. It reproduced 55 correct results in 61 test rows (90.2%), with ROC AUC 0.944. The evidence is `reference_model_verification.json` and the archived clinical training output. It is a separate internal result, not the Hungarian estimate.

## Reproduce

Use Python 3.12. Download [processed Cleveland](https://archive.ics.uci.edu/ml/machine-learning-databases/heart-disease/processed.cleveland.data) and [processed Hungarian](https://archive.ics.uci.edu/ml/machine-learning-databases/heart-disease/processed.hungarian.data). Specify a fresh output directory.

```bash
python -m pip install -r requirements.txt
python cardiotwin_external_validation.py develop --cleveland processed.cleveland.data --output new_run
python cardiotwin_external_validation.py external --hungarian processed.hungarian.data --output new_run
python cardiotwin_external_validation.py explain --cleveland processed.cleveland.data --output new_run
```

The CLI uses the frozen checksum and blocks a second evaluation in an already evaluated output directory. Load only trusted model files. It saves fold assignments, model-selection results, the checkpoint and manifest, external metrics and scores, and a 10-feature SHAP example.

Data: Janosi et al., [UCI Heart Disease](https://doi.org/10.24432/C52P4X), CC BY 4.0. Context: [Detrano et al., 1989](https://pubmed.ncbi.nlm.nih.gov/2756873/).
