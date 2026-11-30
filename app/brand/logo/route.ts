import { diskResponse } from "next-app-kit/files";
import { logoFile } from "@/backend";
import { runtime } from "@/app/_lib/runtime";

// The brand's logo (PREVIEW_LOGO), for the customer pages' header: pages get this address, never the file's path. logoFile checks the
// real file (symbolic links followed) is an .svg or .png inside DATA_DIR. An SVG may carry script, so it is sandboxed, may load nothing and is never framed.
const csp = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox";

export async function GET() {
  const logo = logoFile(runtime().config);
  const res = logo && (await diskResponse(logo, { inline: true, show: new Set([logo.type]), cache: "public, max-age=3600", csp }));
  return res ?? new Response(null, { status: 404 });
}
