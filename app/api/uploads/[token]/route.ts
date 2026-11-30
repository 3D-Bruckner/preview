import { uploadHandler } from "next-app-kit/next";
import { runtime } from "@/app/_lib/runtime";

// Where a file of create_upload (backend/mcp.ts) is PUT, its token the only credential (next-app-kit). Under /api, outside the proxy.
export const { PUT } = uploadHandler(() => runtime().uploads());
