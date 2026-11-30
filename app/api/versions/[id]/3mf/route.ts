import { diskResponse, fileRoute } from "next-app-kit/files";
import { downloadName, versionDownloadSigner, versionFile } from "@/backend";
import { runtime } from "@/app/_lib/runtime";

// A version's 3MF as a download, as it was uploaded: only for someone signed in, an API token, or a link download_version signed (the kit
// checks it before the version is looked up, so a bad one learns nothing). Under /api, outside the proxy. A customer's page loads it
// through app/k/[token]/files and never offers it.
export async function GET(req: Request, ctx: RouteContext<"/api/versions/[id]/3mf">) {
  const rt = runtime();
  return fileRoute(req, (await ctx.params).id, {
    signer: versionDownloadSigner(rt),
    allow: async () => Boolean((await rt.person(req.headers)) ?? (await rt.apiCaller(req))),
    store: (id) => {
      const found = versionFile(rt, id, "3mf");
      return found.ok ? diskResponse({ ...found.value, name: downloadName(rt, id) }, { downloadType: found.value.type }) : null;
    },
  });
}
