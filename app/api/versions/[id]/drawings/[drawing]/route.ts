import { diskResponse } from "next-app-kit/files";
import { versionFile } from "@/backend";
import { runtime } from "@/app/_lib/runtime";

// One of a version's drawings for the web app (DrawingsEditor): only for someone signed in, or an API token. Under /api, outside the proxy.
// An SVG may carry script and this is the operator's own origin, so it is sandboxed and may load nothing (next.config.ts leaves this path's
// policy alone).
const CSP = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox";

export async function GET(req: Request, ctx: RouteContext<"/api/versions/[id]/drawings/[drawing]">) {
  const rt = runtime();
  if (!(await rt.person(req.headers)) && !(await rt.apiCaller(req))) return new Response(null, { status: 401 });
  const { id, drawing } = await ctx.params;
  const found = versionFile(rt, id, { drawing });
  const res = found.ok && (await diskResponse(found.value, { inline: true, show: new Set([found.value.type]), cache: "private, max-age=3600", csp: CSP }));
  return res || new Response(null, { status: 404 });
}
