import { MultipartError, readMultipart, type Multipart } from "next-app-kit/multipart";
import { addVersion, customerPath, getCustomer, getModel, UPLOAD_TYPES, type Runtime } from "@/backend";
import { copyFor, languageOf } from "@/components/copy";

// One version per request: the form's fields are `model` (one 3MF), `preview` (one PNG, optional when the 3MF has a picture of its own), `drawing` (0 to 10 PNG, SVG or PDF) and the text
// `note`. Authenticated by the session cookie (Better Auth's is SameSite=Lax, so a cross-site post acts for nobody) or by an API token that
// may write (Authorization: Bearer), which is how the workshop's script uploads. The files wait in the kit's temporary folder while
// addVersion checks and stores them, and that folder is removed afterwards, whatever happened. A refusal answers { error } in the language
// picked here as proxy.ts picks it for pages: the proxy never runs on this route, since Next would cut a proxied body at 10 MB.

const MAX_DRAWINGS = 10;

export async function uploadVersion(rt: Runtime, req: Request, modelId: string): Promise<Response> {
  const t = copyFor(languageOf(req.headers)).versions;
  const refuse = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
  if (!(await rt.person(req.headers))) {
    const caller = await rt.apiCaller(req);
    if (!caller) return refuse(401, t.signedOut);
    if (caller.scope !== "read+write") return refuse(403, t.readOnly);
  }
  const model = getModel(rt, modelId);
  if (!model.ok) return refuse(404, t.noModel);
  const maxBytes = rt.config.maxUploadMb * 1024 * 1024;
  let upload: Multipart;
  try {
    // The kit caps each file; the request's total is checked below. No single file may exceed the total either.
    const rule = { types: UPLOAD_TYPES, maxFileBytes: maxBytes };
    upload = await readMultipart(req, {
      files: { model: { ...rule, maxFiles: 1 }, preview: { ...rule, maxFiles: 1 }, drawing: { ...rule, maxFiles: MAX_DRAWINGS } },
      strict: true,
    });
  } catch (e) {
    if (!(e instanceof MultipartError)) throw e;
    rt.log.info({ modelId, status: e.status, code: e.code }, "version upload refused");
    return refuse(e.status, e.code === "too_large" ? t.tooLarge : t.incomplete);
  }
  try {
    const [problem] = upload.problems;
    if (problem) {
      rt.log.info({ modelId, code: problem.code, field: problem.field }, "version upload refused");
      if (problem.code === "too_large") return refuse(413, t.tooLarge);
      if (problem.code === "too_many") return refuse(400, { model: t.noModelFile, preview: t.onePreview }[problem.field] ?? t.tooManyDrawings);
      return refuse(400, problem.code === "empty" ? t.incomplete : t.notAccepted);
    }
    if (upload.files.reduce((sum, f) => sum + f.size, 0) > maxBytes) return refuse(413, t.tooLarge);
    const named = (field: string) => upload.files.filter((f) => f.field === field);
    const [threemf] = named("model");
    const [preview] = named("preview");
    const drawings = named("drawing");
    if (!threemf) return refuse(400, t.noModelFile);
    const added = await addVersion(rt, modelId, { threemf, preview, drawings, note: upload.fields.note });
    if (!added.ok)
      return refuse(
        added.reason === "not_found" ? 404 : 400,
        added.reason === "not_found" ? t.noModel : added.message.startsWith("preview: the 3MF") ? t.noPreview : t.unreadable,
      );
    const customer = getCustomer(rt, model.value.customerId);
    const token = customer.ok ? customer.value.link : null;
    const link = token ? `${rt.config.publicUrl}${customerPath(token)}/${modelId}` : null;
    const { id, number, note } = added.value;
    return Response.json({ id, number, note, link }, { status: 201, headers: { "cache-control": "no-store" } });
  } finally {
    await upload.cleanup();
  }
}
