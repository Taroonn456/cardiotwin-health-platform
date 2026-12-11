import { SampleBadge } from "@/components/app/PageHeader";

// Figures from CardioTwin_Clinical_External_Validation (ml-service/clinical_validation/results).
const EXTERNAL = [
  ["Accuracy", "78.9%", "73.9–83.2%"],
  ["ROC AUC", "0.875", "0.829–0.915"],
  ["Precision", "67.5%", "61.7–74.1%"],
  ["Recall", "80.2%", "71.6–86.7%"],
  ["F1", "0.733", "0.678–0.788"],
] as const;

const CANDIDATES = [
  ["Logistic Regression", 0.883],
  ["SVM", 0.878],
  ["Random Forest", 0.87],
  ["CatBoost", 0.869],
  ["XGBoost", 0.863],
] as const;

const LABELS: Record<string, string> = {
  age: "Age", sex: "Sex", cp: "Chest pain type", trestbps: "Resting blood pressure", chol: "Cholesterol",
  fbs: "Fasting blood sugar", restecg: "Resting ECG", thalach: "Max heart rate", exang: "Exercise angina", oldpeak: "ST depression (oldpeak)",
};

export const SHAP_EXAMPLE = Object.entries({
  age: 0.0406, sex: 0.0593, cp: -0.2614, trestbps: 0.0541, chol: -0.0167,
  fbs: 0.0021, restecg: 0.0369, thalach: -0.0009, exang: -0.0349, oldpeak: 0.1342,
}).map(([k, value]) => ({ feature: LABELS[k] ?? k, value })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));

export function ClinicalValidation() {
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:justify-between">
        <p className="min-w-0 font-semibold">Clinical model validation</p>
        <SampleBadge label="Historical cohort" />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Frozen 10-input logistic regression (threshold 0.435, chosen on Cleveland) scored once on 294 Hungarian records. Research results only, not your data.</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {EXTERNAL.map(([k, v, ci]) => (
          <div key={k} className="rounded-lg bg-secondary p-3">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-display text-lg font-bold">{v}</dd>
            <dd className="text-[10px] text-muted-foreground">95% CI {ci}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-warning">
        The 90% external accuracy target was not met. It detected 85 of 106 positive cases and missed 21.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-sm font-medium">Cleveland model selection (mean CV ROC AUC)</p>
          <ul className="mt-2 space-y-1 text-sm">
            {CANDIDATES.map(([m, auc], i) => (
              <li key={m} className="flex justify-between gap-2"><span className={i === 0 ? "font-semibold" : ""}>{m}{i === 0 ? " · selected" : ""}</span><span className="tabular-nums">{auc.toFixed(3)}</span></li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Same 10 inputs and five stratified folds for every model.</p>
        </div>
        <div className="space-y-2 text-xs text-muted-foreground">
          <p><span className="font-medium text-foreground">Internal reference:</span> a separate 11-input model scored 90.2% (55 of 61) on its original Cleveland split. That is an internal result, not external accuracy.</p>
          <p><span className="font-medium text-foreground">Limits:</span> the Cleveland file has no patient IDs, so patient independence couldn't be verified (no identical input rows were found). Hungary is a historical cohort.</p>
        </div>
      </div>
    </div>
  );
}
