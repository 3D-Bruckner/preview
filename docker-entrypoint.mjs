// Runs preview as the owner of DATA_DIR (default /data), or as PUID/PGID, with everything it creates its user's alone (next-app-kit/entrypoint).
// A Node script, because the distroless image has no shell: the server is loaded into this process once it has given up root.
import { dropRoot } from "next-app-kit/entrypoint";

dropRoot();

await import("./server.js");
