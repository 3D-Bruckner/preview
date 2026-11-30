import { brandImage } from "@/app/_lib/brandImage";
import { runtime } from "@/app/_lib/runtime";
import { iconFile } from "@/backend";

// The browser tab's icon (PREVIEW_ICON); without one app/_lib/document.ts names the app's own.
export const GET = () => brandImage(iconFile(runtime().config));

// Read per request: the settings and the file are not there when the image is built.
export const dynamic = "force-dynamic";
