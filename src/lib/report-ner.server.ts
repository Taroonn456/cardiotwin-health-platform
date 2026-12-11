import { REPORT_LIMIT, REPORT_TEXT_LIMIT, reportFileError, reportResult } from "@/lib/report-ner";

export async function analyzeReport(request: Request): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
  if (Number(request.headers.get("content-length")) > REPORT_LIMIT + 32768) {
    return fail("Use a report smaller than 5 MB.", 413);
  }
  // Bound multipart parsing even when Content-Length is absent.
  let form: FormData;
  try {
    const reader = request.body?.getReader();
    if (!reader) return fail("Paste report text or choose one file.", 422);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > REPORT_LIMIT + 32768) {
        await reader.cancel();
        return fail("Use a report no larger than 5 MB.", 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    form = await new Response(bytes, { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData();
  } catch { return fail("Could not read this upload. Choose a text PDF, PNG or JPEG.", 422); }
  const text = form?.get("text");
  const file = form?.get("file");
  if (form.getAll("text").length + form.getAll("file").length !== 1 || (typeof text === "string") === (file instanceof File)) {
    return fail("Paste report text or choose one file.", 422);
  }
  const payload = new FormData();
  if (typeof text === "string") {
    if (!text.trim() || text.length > REPORT_TEXT_LIMIT) return fail("Use 1–12,000 characters of report text.", 422);
    payload.set("text", text.trim());
  } else if (file instanceof File) {
    const error = reportFileError(file);
    if (error) return fail(error, file.size > REPORT_LIMIT ? 413 : 422);
    // Do not send user-supplied filenames, which may contain identifiers.
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "pdf";
    payload.set("file", file, `report.${extension}`);
  }

  const endpoint = process.env["REPORT_NER_URL"];
  const token = process.env["REPORT_NER_TOKEN"];
  // A missing dependency is not a dev-server failure. Reserve 503 for the host.
  if (!endpoint || !token) return fail("Report review service is not connected. You can still use ordinary chat.", 424);

  try {
    const response = await fetch(`${endpoint.replace(/\/$/, "")}/extract`, {
      method: "POST", headers: { authorization: `Bearer ${token}` }, body: payload,
      signal: AbortSignal.timeout(120000),
      redirect: "error",
    });
    if (response.status === 422) {
      const error = await response.json().catch(() => null);
      const detail = typeof error?.detail === "string" ? error.detail : "";
      if (detail.startsWith("No readable text")) return fail("No readable text found. If the PDF has no text layer, upload the relevant page as a PNG or JPEG.", 422);
      if (detail.startsWith("The report exceeds")) return fail("The report exceeds 12,000 characters. Send a shorter excerpt.", 422);
      return fail("Could not read the report. Paste its text or upload a clear PNG or JPEG page.", 422);
    }
    if (!response.ok) return fail("Report review is temporarily unavailable.", 502);
    return Response.json(reportResult.parse(await response.json()), { headers });
  } catch {
    return fail("Report review is temporarily unavailable.", 502);
  }
}
