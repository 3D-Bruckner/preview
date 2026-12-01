import { diskResponse } from "next-app-kit/files";

// An image of the brand's (PREVIEW_LOGO, PREVIEW_ICON) as app/brand/ answers it: pages get that address, never the file's path. logoFile
// and iconFile check the real file (symbolic links followed) is an .svg or .png inside DATA_DIR. An SVG may carry script, so it is
// sandboxed, may load nothing and is never framed.
const csp = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox";

export async function brandImage(file: { path: string; type: string } | null): Promise<Response> {
  const res = file && (await diskResponse(file, { inline: true, show: new Set([file.type]), cache: "public, max-age=3600", csp }));
  return res ?? new Response(null, { status: 404 });
}
