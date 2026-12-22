import { useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { REPORT_CATEGORIES, REPORT_TEXT_LIMIT, reportFileError, reportResult, type ReportResult } from "@/lib/report-ner";

// Ephemeral report state deliberately stays outside ordinary conversation history.
export const REPORT_REVIEW_OFFLINE = "Report review isn't connected yet, so mentions can't be extracted and nothing you enter here is sent. You can still use ordinary chat.";

/** `available` is false only when the server has confirmed the extraction service is not connected. */
export function ChatReportReview({ token, disabled, available = null }: { token: () => Promise<string>; disabled: boolean; available?: boolean | null }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ReportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const locked = busy || explaining || disabled;
  const offline = available === false;

  function invalidate() { setResult(null); setExplanation(""); setError(""); }
  function clear() {
    invalidate(); setText(""); setFile(null);
    if (fileInput.current) fileInput.current.value = "";
  }
  async function review(event: FormEvent) {
    event.preventDefault();
    if (locked || offline || (!file && !text.trim())) return;
    invalidate();
    const invalid = file ? reportFileError(file) : text.length > REPORT_TEXT_LIMIT ? "Use no more than 12,000 characters." : null;
    if (invalid) { setError(invalid); return; }
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.set("file", file);
      else body.set("text", text.trim());
      const response = await fetch("/api/chat", { method: "POST", headers: { authorization: `Bearer ${await token()}` }, body });
      const received: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = received && typeof received === "object" && "error" in received && typeof received.error === "string" ? received.error : "Report review is unavailable. Try again later.";
        setError(message); return;
      }
      const parsed = reportResult.safeParse(received);
      if (!parsed.success) { setError("Report review returned an unreadable result. Try again later."); return; }
      setResult(parsed.data);
    } catch { setError("Report review is temporarily unavailable. Your input has been kept; try again later."); }
    finally { setBusy(false); }
  }
  async function explain() {
    if (locked || !result?.entities.length) return;
    setExplaining(true); setExplanation(""); setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ messages: [{ role: "user", content: "Explain these report excerpts in simple language." }], report: result.entities.slice(0, 8) }),
      });
      if (!response.ok || !response.body) { setError("Cardi cannot explain this report right now. Your extracted mentions are still available."); return; }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let content = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        content += decoder.decode(value, { stream: true });
        setExplanation(content);
      }
      content += decoder.decode();
      setExplanation(content);
      if (!content.trim()) setError("Cardi returned no explanation. Your extracted mentions are still available.");
    } catch { setError("Cardi is temporarily unavailable. Your extracted mentions are still available."); }
    finally { setExplaining(false); }
  }
  return (
    <details className="rounded-lg border border-border px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">Review an ECG or MRI report</summary>
      {offline && <p role="status" className="mt-3 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs">{REPORT_REVIEW_OFFLINE}</p>}
      <form onSubmit={(event) => void review(event)} className="mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">Remove names, dates of birth and other identifying details first. Paste up to 12,000 characters or choose one text PDF (first eight pages), PNG or JPEG up to 5 MB.</p>
        <Textarea aria-label="De-identified report text" value={text} onChange={(event) => { setText(event.target.value); invalidate(); }} disabled={locked || !!file} rows={3} />
        <p className="text-xs text-muted-foreground">{text.length.toLocaleString()} / 12,000 characters</p>
        <input ref={fileInput} type="file" accept=".pdf,.png,.jpg,.jpeg" aria-label="Choose a de-identified report" disabled={locked} onChange={(event) => { setFile(event.target.files?.[0] ?? null); invalidate(); }} className="w-full min-w-0 text-xs" />
        {file && <Button type="button" size="sm" variant="ghost" disabled={locked} onClick={() => { setFile(null); invalidate(); if (fileInput.current) fileInput.current.value = ""; }}>Remove file</Button>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={locked || offline || (!file && !text.trim())}>{busy ? "Extracting mentions…" : "Extract mentions"}</Button>
          <Button type="button" size="sm" variant="ghost" disabled={locked} onClick={clear}>Clear report</Button>
        </div>
        <p className="text-xs text-muted-foreground">Reports and explanations are not saved to chat history. Closing Cardi clears this report. Mentions are not diagnoses.</p>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      {busy && <p role="status" className="mt-2 text-xs">Reading report and extracting mentions…</p>}
      {result && <div className="mt-3 space-y-2" aria-live="polite">
        {!result.entities.length ? <p>No mentions found by CardioNER.</p> : <>
          <h3 className="font-semibold">Extracted mentions and source text</h3>
          <ul className="space-y-2">
            {result.entities.map((entity) => <li key={`${entity.type}-${entity.start}-${entity.end}`} className="rounded-md bg-muted p-2">
              <p className="font-medium">{REPORT_CATEGORIES[entity.type]} · {entity.text}</p>
              <blockquote className="break-words text-xs text-muted-foreground">“{entity.sentence}”</blockquote>
            </li>)}
          </ul>
          <p className="text-xs text-muted-foreground">Explain with Cardi sends up to eight quoted excerpts to the existing AI chat provider. It explains report wording, not a diagnosis, risk verdict or medication advice.</p>
          <Button type="button" size="sm" variant="outline" disabled={locked} onClick={() => void explain()}>{explaining ? "Explaining excerpts…" : "Explain with Cardi"}</Button>
        </>}
      </div>}
      {explanation && <div className="mt-3 space-y-2 text-sm" aria-label="Cardi report explanation"><h3 className="font-semibold">Cardi’s explanation</h3><ReactMarkdown>{explanation}</ReactMarkdown></div>}
    </details>
  );
}
