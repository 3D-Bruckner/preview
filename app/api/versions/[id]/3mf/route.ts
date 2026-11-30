import { openAsBlob } from "node:fs";
import { signedFor } from "next-app-kit/files";
import { downloadName, versionDownloadSigner, versionFile } from "@/backend";
import { runtime } from "@/app/_lib/runtime";

// A version's 3MF as a download, as it was uploaded: only for someone signed in, an API token, or a link
// download_version signed (checked before the version is looked up, so a bad one learns nothing). Under /api, outside the proxy. A
// customer's page loads it through app/k/[token]/files and never offers it.
export async function GET(req: Request, ctx: RouteContext<"/api/versions/[id]/3mf">) {
  const rt = runtime();
  const { id } = await ctx.params;
  const query = new URL(req.url).searchParams;
  if (query.has("sig")) {
    if (!signedFor(versionDownloadSigner(rt), id, query)) return new Response(null, { status: 403 });
  } else if (!(await rt.person(req.headers)) && !(await rt.apiCaller(req))) return new Response(null, { status: 401 });
  const found = versionFile(rt, id, "3mf");
  if (!found.ok) return new Response(null, { status: 404 });
  const body = await openAsBlob(found.value.path, { type: found.value.type });
  const name = downloadName(rt, id);
  // filename* carries the umlauts (RFC 6266); what can't read it takes the plain one. encodeURIComponent leaves ' ( ) * alone, which it may not.
  const encoded = encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(body, {
    headers: {
      "content-type": found.value.type,
      "content-length": String(body.size),
      "content-disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encoded}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
