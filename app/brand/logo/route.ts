import { brandImage } from "@/app/_lib/brandImage";
import { runtime } from "@/app/_lib/runtime";
import { logoFile } from "@/backend";

// The brand's logo (PREVIEW_LOGO), for the header.
export const GET = () => brandImage(logoFile(runtime().config));

// Read per request: the settings and the file are not there when the image is built.
export const dynamic = "force-dynamic";
