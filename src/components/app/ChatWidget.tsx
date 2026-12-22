import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouterState } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import { HeartPulse, Loader2, Mic, Send, Square, X, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ChatReportReview } from "@/components/app/ChatReportReview";
import { chatRequestMessages, type ChatMsg as Msg } from "@/lib/chat-history";

async function token() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? "";
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [levels, setLevels] = useState<number[]>(Array(24).fill(0.1));
  const [seconds, setSeconds] = useState(0);
  const [reportAvailable, setReportAvailable] = useState<boolean | null>(null);
  const statusChecked = useRef(false);
  const recRef = useRef<{ mr: MediaRecorder; stream: MediaStream; ctx: AudioContext; raf: number; timer: number } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const page = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);
  useEffect(() => () => stopTracks(), []);
  // Ask once whether report extraction is connected, so the panel can say so before anything is typed.
  useEffect(() => {
    if (!open || statusChecked.current) return;
    statusChecked.current = true;
    void (async () => {
      try {
        const res = await fetch("/api/chat", { headers: { authorization: `Bearer ${await token()}` } });
        const body: unknown = res.ok ? await res.json() : null;
        if (body && typeof body === "object" && "reportReview" in body && typeof body.reportReview === "boolean") setReportAvailable(body.reportReview);
      } catch { /* unknown: the panel reports the state when extraction is tried */ }
    })();
  }, [open]);

  function stopTracks() {
    const r = recRef.current;
    if (!r) return;
    cancelAnimationFrame(r.raf);
    clearInterval(r.timer);
    r.stream.getTracks().forEach((t) => t.stop());
    void r.ctx.close();
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content }];
    setMsgs([...next, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ messages: chatRequestMessages(next), page }),
      });
      if (res.status === 401) { setMsgs([...next, { role: "assistant", content: "_Your sign-in has expired. Please sign in again to keep chatting._", failed: true }]); return; }
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs([...next, { role: "assistant", content: acc }]);
      }
      if (!acc.trim()) setMsgs([...next, { role: "assistant", content: "_Cardi returned no reply. Please try again._", failed: true }]);
    } catch {
      setMsgs([...next, { role: "assistant", content: "_Sorry — I couldn't reach the assistant. Please try again._", failed: true }]);
    } finally {
      setBusy(false);
    }
  }

  async function startRec() {
    if (!navigator.mediaDevices?.getUserMedia) { toast.error("This browser doesn't support microphone input."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 64;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        stopTracks();
        recRef.current = null;
        setRecording(false);
        const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
        if (blob.size < 1000) { toast.message("Recording too short — hold the mic a little longer."); return; }
        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append("file", blob, "speech.webm");
          const res = await fetch("/api/transcribe", { method: "POST", headers: { authorization: `Bearer ${await token()}` }, body: fd });
          const j = (await res.json()) as { text?: string; error?: string };
          if (!res.ok || !j.text) throw new Error(j.error ?? "No speech detected");
          setInput((p) => (p ? p + " " : "") + j.text);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Transcription failed");
        } finally {
          setTranscribing(false);
        }
      };
      const tick = () => {
        an.getByteFrequencyData(buf);
        setLevels(Array.from({ length: 24 }, (_, i) => Math.max(0.08, (buf[i] ?? 0) / 255)));
        if (recRef.current) recRef.current.raf = requestAnimationFrame(tick);
      };
      setSeconds(0);
      const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
      recRef.current = { mr, stream, ctx, raf: requestAnimationFrame(tick), timer };
      mr.start();
      setRecording(true);
    } catch {
      toast.error("Microphone access was blocked. Allow it in your browser to use voice input.");
    }
  }
  function stopRec() {
    recRef.current?.mr.stop();
  }
  function cancelRec() {
    const r = recRef.current;
    if (!r) return;
    r.mr.onstop = null;
    r.mr.stop();
    stopTracks();
    recRef.current = null;
    setRecording(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} aria-label="Open CardioTwin assistant" className="bg-brand shadow-glow fixed bottom-5 right-5 z-40 grid h-14 w-14 place-items-center rounded-full text-primary-foreground transition-transform hover:scale-105">
          <MessageCircle className="h-6 w-6" />
        </button>
      )}
      {open && (
        <section aria-label="CardioTwin assistant" className="glass fixed inset-x-3 bottom-3 z-50 flex h-[min(640px,85vh)] flex-col overflow-hidden rounded-2xl shadow-glow sm:inset-x-auto sm:right-5 sm:w-[420px]">
          <header className="flex items-center gap-3 border-b border-border px-4 py-3">
            <div className="bg-brand grid h-9 w-9 place-items-center rounded-xl"><HeartPulse className="h-5 w-5 text-primary-foreground" /></div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Cardi</p>
              <p className="truncate text-xs text-muted-foreground">Cardiac AI assistant · educational only</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close assistant"><X /></Button>
          </header>
          <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            <ChatReportReview token={token} disabled={busy || recording || transcribing} available={reportAvailable} />
            {msgs.length === 0 && (
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>Hi! I can explain ECG terms, what the simulated twin parameters mean, or help you find your way around. Type or tap the mic to speak.</p>
                {["What is a QTc interval?", "Explain the Digital Twin sliders", "Where do I upload an ECG?"].map((s) => (
                  <button key={s} onClick={() => void send(s)} className="block w-full rounded-lg border border-border px-3 py-2 text-left text-foreground hover:bg-secondary">{s}</button>
                ))}
              </div>
            )}
            {msgs.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm text-primary-foreground">{m.content}</div>
              ) : (
                <div key={i} className="prose prose-sm prose-invert max-w-none text-sm text-foreground [&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5">
                  {m.content ? <ReactMarkdown>{m.content}</ReactMarkdown> : <Loader2 className="h-4 w-4 animate-spin text-accent" />}
                </div>
              ),
            )}
            <div ref={endRef} />
          </div>
          <form onSubmit={submit} className="border-t border-border p-3">
            {recording ? (
              <div className="flex items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-destructive" />
                <div className="flex h-8 flex-1 items-center gap-[3px]" aria-hidden>
                  {levels.map((l, i) => <span key={i} className="w-1 rounded-full bg-accent" style={{ height: `${l * 100}%` }} />)}
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">0:{String(seconds).padStart(2, "0")}</span>
                <Button type="button" size="sm" variant="ghost" onClick={cancelRec}>Cancel</Button>
                <Button type="button" size="icon" onClick={stopRec} aria-label="Stop recording and transcribe"><Square /></Button>
              </div>
            ) : (
              <div className="flex items-end gap-2">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input); } }}
                  placeholder={transcribing ? "Transcribing…" : "Ask about your heart…"}
                  aria-label="Message"
                  rows={1}
                  className="max-h-32 min-h-11 resize-none"
                />
                <Button type="button" size="icon" variant="outline" className="h-11 w-11 shrink-0" onClick={startRec} disabled={transcribing || busy} aria-label="Speak your question">
                  {transcribing ? <Loader2 className="animate-spin" /> : <Mic />}
                </Button>
                <Button type="submit" size="icon" className="bg-brand h-11 w-11 shrink-0" disabled={busy || !input.trim()} aria-label="Send">
                  {busy ? <Loader2 className="animate-spin" /> : <Send />}
                </Button>
              </div>
            )}
            <p className="mt-2 text-[10px] text-muted-foreground">Not medical advice. In an emergency, contact local emergency services.</p>
          </form>
        </section>
      )}
    </>
  );
}
