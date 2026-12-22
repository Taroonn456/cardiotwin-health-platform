<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## CardioTwin project rules
- Signed-in pages live under `src/routes/_app/` (pathless layout with client-side auth guard, sidebar, chat widget); data is read client-side with TanStack Query through RLS. Why: Supabase session is browser-held.
- 3D heart: `src/components/heart/HeartScene.tsx` (React Three Fiber, FBX asset + downscaled textures), only loaded via `HeartViewer` (lazy + ClientOnly). Never use drei `<Html>` (it threw unmount/removeChild errors with React 19); use 3D meshes plus DOM overlays. Why: SSR safety and stability. Both 3D viewers gate on WebGL + error boundary and avoid CDN env presets.
- Demo/simulated values must always carry `SampleBadge`; never present them as patient data or real model output. Why: research-prototype honesty.
- ECG processing goes through `requestEcgProcessing` server fn, which calls an external FastAPI service at `ECG_SERVICE_URL` (optional `ECG_SERVICE_TOKEN`); without it, records stay "uploaded". Why: no fabricated analysis.
- AI chat (`/api/chat`, gpt-6-astra via Responses stream) and voice (`/api/transcribe`, gpt-transcribe) verify the Supabase bearer token in the handler. Chat UI is custom (scoped exception to AI Elements) to keep the widget lightweight.
- Signup creates `user_profiles` via an `auth.users` trigger from signup metadata; validation rules live in `src/lib/validation.ts` with tests in `src/test/`. Auto-confirm email is on because signup must land on /dashboard.
- Landing hero background is the user-supplied WebGL2 GlassCube (`src/components/ui/glass-cube.tsx`, vendored as pasted with @ts-nocheck), loaded lazily via `LiquidMetal` (ClientOnly, non-interactive so it doesn't steal page scroll). Why: user replaced the liquid-metal blob with this cube.
- Without WebGL2 or on error, `LiquidMetalFallback` renders. (Old note:) Liquid-metal scene uses plain three.js lights + a CanvasTexture env (no drei Environment/Lightformer); without WebGL or on context loss, `LiquidMetalFallback` (animated Canvas 2D blob) renders. Why: Environment PMREM crashed WebGL in iframes.
- ECG ML pipeline lives in `ml-service/` with selectable ResNet or notebook-compatible XGBoost backends behind FastAPI `/process`; it runs outside Lovable hosting and returns null for unsupported measurements. Load only operator-owned model artifacts and retain the notebook's strict waveform contract for XGBoost. Default model is `ml-service/models/cardiotwin_morphology.joblib` (378 features via `morphology.py`, copied from its training code). Tests: `cd ml-service && pytest`. Why: training and serving must use identical preprocessing, and the web app only calls ECG_SERVICE_URL.
- Report images use the operator-owned pixel CNN through `image_inference.py`, independent of OCR; preserve ordered 13-panel preprocessing and label/threshold checks, reject unsupported geometry, and never feed images to XGBoost. Why: pixel scores and printed measurements have distinct evidence, and real-scan accuracy is unmeasured.
- Clinical validation figures on Insights are static, copied from `ml-service/clinical_validation/results`; the frozen model is not served. Why: it reports research evidence only.
- Cardiac MRI page `/mri` sends paired ED/ES ACDC-label NIfTI masks (stored under `{uid}/mri/` in `ecg-files`) through `requestMriBiomarkers` to the service's `/mri/biomarkers` (`ml-service/cardiotwin_ecg/mri_biomarkers.py`, user's starter code verbatim); results saved as `assessment_history` kind `mri_biomarkers`. Raw-scan segmentation (nnU-Net) is not connected. Why: volumes/EF are only as good as the supplied masks.
- Report review lives in `ChatReportReview` with ephemeral state separate from ordinary chat. `/api/chat` authenticates multipart extraction and explicit bounded-excerpt explanation; never log report text or provider error objects on this path. Why: preserve report privacy and avoid sending explanations in future chat turns.
- `report-ner/` is an independent private FastAPI service with the pinned CardioNER checkpoint; do not replace missing model inference with keyword matching. Why: extraction must be honest and independent of ECG/MRI calculations.
- Report proxy returns 424 for missing configuration and 502 for upstream failure, retaining safe JSON messages; reserve 503 for hosting failures. Why: preview interprets 503 as a dev-server transform failure.
- Calls to the analysis service go through `callAnalysisService` (`src/lib/analysis-service.server.ts`); only a 422 marks a record failed (reason stored in `features.analysis_error`), while timeouts, 5xx and unreadable answers restore the previous status. Why: a sleeping host must never be recorded as a bad file.
