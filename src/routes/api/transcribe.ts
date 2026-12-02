import { createFileRoute } from "@tanstack/react-router";
import { transcribeAudio, GatewayError } from "@lovable.dev/ai-gateway";
import { verifyBearer } from "@/lib/api-auth.server";

export const Route = createFileRoute("/api/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await verifyBearer(request);
        if (auth instanceof Response) return auth;
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: "No audio received" }, { status: 400 });
        if (file.size > 15 * 1024 * 1024) return Response.json({ error: "Recording too long" }, { status: 413 });
        try {
          const r = await transcribeAudio({
            model: "openai/gpt-transcribe",
            file: new File([file], "speech.webm", { type: file.type || "audio/webm" }),
            prompt: "Cardiology terms: ECG, QT, QTc, QRS, arrhythmia, atrial fibrillation, CardioTwin.",
          });
          return Response.json({ text: (r as { text?: string }).text ?? "" });
        } catch (e) {
          console.error("transcribe error", e instanceof GatewayError ? e.code : e);
          return Response.json({ error: "Transcription failed. Please try again." }, { status: 502 });
        }
      },
    },
  },
});
