import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { verifyBearer } from "@/lib/api-auth.server";

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) })).min(1).max(60),
  page: z.string().max(100).optional(),
});

const SYSTEM = `You are Cardi, the CardioTwin assistant inside a cardiac digital-twin research prototype.
- Explain cardiac concepts (ECG waves, intervals like PR, QRS, QT/QTc, heart rate, chambers, arrhythmia basics, QT-prolonging drug classes, SHAP/explainable AI) in clear, friendly plain language. Use short markdown.
- Explain that dashboard values marked "sample" or "simulated" are demonstration data, not the user's real measurements.
- Guide navigation: Overview (/dashboard), Digital Twin (/digital-twin), ECG Analysis (/ecg), Clinical Insights (/insights), Medication Safety (/medication-safety), Reports (/reports), Profile (/profile), Settings (/settings).
- Never diagnose, never give a risk verdict for the user, and never recommend starting, stopping or changing any medicine or dose. For personal medical questions advise speaking with a qualified clinician. For chest pain, fainting or other emergencies, tell them to contact emergency services immediately.`;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await verifyBearer(request);
        if (auth instanceof Response) return auth;
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Invalid request", { status: 400 });
        const { messages, page } = parsed.data;
        const encoder = new TextEncoder();
        const body = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              const stream = await streamResponse({
                model: "openai/gpt-6-astra",
                instructions: SYSTEM + (page ? `\nThe user is currently on page: ${page}.` : ""),
                input: messages.map((m) => ({ role: m.role, content: m.content })),
              });
              for await (const ev of stream) {
                if (ev.type === "response.output_text.delta") controller.enqueue(encoder.encode(ev.delta));
              }
            } catch (e) {
              console.error("chat error", e instanceof GatewayError ? e.code : e);
              const msg = e instanceof GatewayError && e.code === "payment_required" ? "AI credits are exhausted for this workspace." : "Sorry — the assistant is unavailable right now. Please try again.";
              controller.enqueue(encoder.encode(`\n\n_${msg}_`));
            }
            controller.close();
          },
        });
        return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
      },
    },
  },
});
