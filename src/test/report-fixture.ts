import type { ReportResult } from "@/lib/report-ner";
export const SYNTHETIC_REPORT = "No chest pain. History of atrial fibrillation. The patient takes metoprolol. Cardiac MRI was performed.";
export const REPORT_FIXTURE: ReportResult = {
  model: "UMCU/CardioNER.eu_XLMR", revision: "synthetic-test-fixture",
  entities: ([
    { type: "SYMPTOM", text: "chest pain", sentence: "No chest pain." },
    { type: "DISEASE", text: "atrial fibrillation", sentence: "History of atrial fibrillation." },
    { type: "MEDICATION", text: "metoprolol", sentence: "The patient takes metoprolol." },
    { type: "PROCEDURE", text: "Cardiac MRI", sentence: "Cardiac MRI was performed." },
  ] as const).map((item) => ({ ...item, start: SYNTHETIC_REPORT.indexOf(item.text), end: SYNTHETIC_REPORT.indexOf(item.text) + item.text.length, score: 0.92 })),
};
