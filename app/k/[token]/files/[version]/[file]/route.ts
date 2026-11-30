import { notFound } from "next/navigation";
import { diskResponse } from "next-app-kit/files";
import { customerFile } from "@/backend";
import { runtime } from "@/app/_lib/runtime";

// A file of a customer's version (the 3MF the 3D view loads, the preview, a drawing), by the customer's link token: customerFile lets
// through only the token's customer's own files, and anything else answers the same 404 as a missing page. Outside app/[lang] and the
// proxy, so no language is picked and no cookie set. Shown in the page, never offered as a download (inline); a stored SVG drawing may
// carry script, so every file is sandboxed and may load nothing (the CSP), and it is never indexed or framed. A PDF is the exception to
// the sandbox: Chromium's PDF viewer doesn't open a sandboxed document (it still may load nothing).
const CSP = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";
const csp = (type: string) => (type === "application/pdf" ? CSP : `${CSP}; sandbox`);

export async function GET(_req: Request, ctx: RouteContext<"/k/[token]/files/[version]/[file]">) {
  const { token, version, file } = await ctx.params;
  const found = customerFile(runtime(), token, version, file);
  if (!found) notFound();
  const { type } = found;
  const res = await diskResponse(found, { inline: true, show: new Set([type]), cache: "private, max-age=3600", csp: csp(type) });
  if (!res) notFound();
  res.headers.set("x-robots-tag", "noindex, nofollow");
  return res;
}
