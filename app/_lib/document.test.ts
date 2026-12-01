import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { testRuntime } from "@/backend/testing/runtime";
import { documentMetadata } from "./document";

const current = vi.hoisted(() => ({ rt: undefined as unknown }));
vi.mock("@/app/_lib/runtime", () => ({ runtime: () => current.rt }));

function icon(dataDir: string, name: string) {
  const rt = testRuntime({ DATA_DIR: dataDir, PREVIEW_ICON: name });
  current.rt = rt;
  try {
    return documentMetadata("de").icons;
  } finally {
    rt.store.close();
  }
}

it("the document's icon is the instance's, or the app's own when that file is not there", () => {
  const dir = mkdtempSync(join(process.env.DATA_DIR!, "icon-"));
  expect(icon(dir, "icon.png")).toMatchObject({ icon: { url: "/icons/icon.svg", type: "image/svg+xml" } });
  writeFileSync(join(dir, "icon.png"), "x");
  expect(icon(dir, "icon.png")).toMatchObject({ icon: { url: "/brand/icon", type: "image/png" }, apple: { url: "/icons/apple-icon.png" } });
});
