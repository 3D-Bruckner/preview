import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCustomer, customerByToken, deleteCustomer } from "./customers";
import { addVersion, deleteVersion, downloadName, versionDownload, versionDownloadSigner, versionFile } from "./files";
import { signedFor } from "next-app-kit/files";
import { sendFeedback } from "./feedback";
import { createModel, deleteModel, getModel } from "./models";
import type { Outcome } from "next-app-kit/outcome";
import { testRuntime, type TestRuntime } from "./testing/runtime";
import { listVersions } from "./versions";

const fixture = (name: string) => ({ path: join(import.meta.dirname, "fixtures", name) });
/** A file made for one test: an upload is a file of the kit's temporary folder, which a copy of a fixture stands in for. */
function upload(rt: TestRuntime, name: string, content: Buffer | string) {
  const path = join(mkdtempSync(join(rt.config.dataDir, "up-")), name);
  writeFileSync(path, content);
  return { path };
}

let rt: TestRuntime;
let modelId: string;
beforeEach(() => {
  rt = testRuntime();
  const c = value(createCustomer(rt, { name: "A" }));
  modelId = value(createModel(rt, { customerId: c.id, title: "Vase" })).id;
});
afterEach(() => rt.store.close());

function value<T>(o: Outcome<T>): T {
  if (!o.ok) throw new Error(`expected ok, got ${o.reason}: ${o.message}`);
  return o.value;
}

const filesDir = () => join(rt.config.dataDir, "files");
const stored = () => (existsSync(filesDir()) ? readdirSync(filesDir(), { recursive: true }) : []);

describe("deleteVersion", () => {
  const add = async () =>
    value(await addVersion(rt, modelId, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [fixture("preview.png")] }));
  it("takes its rows, files and feedback, keeps the others', and never gives its number again", async () => {
    const [v1, v2] = [await add(), await add()];
    const link = rt.store.customer(rt.store.model(modelId)!.customer_id)!.link_token!;
    const say = async (n: number) => value(await sendFeedback(rt, link, { modelId, versionNumber: n, comment: "Schön", wishes: [] }));
    await say(1);
    await say(2);
    expect(value(deleteVersion(rt, v2.id))).toEqual({ id: v2.id, modelId, number: 2 });
    expect(value(listVersions(rt, modelId)).map((v) => v.id)).toEqual([v1.id]);
    expect(readdirSync(join(filesDir(), modelId))).toEqual([v1.id]);
    expect(rt.store.drawing(v2.id, v2.drawings[0]!.id)).toBeUndefined();
    expect(rt.store.feedback({ versionIds: [v1.id, v2.id] }).map((f) => f.version_id)).toEqual([v1.id]);
    expect(deleteVersion(rt, v2.id)).toMatchObject({ ok: false, reason: "not_found" });
    expect((await add()).number).toBe(3);
  });

  it("names a download after the model and the version, without what a file name can't hold", async () => {
    const v = await add();
    expect(downloadName(rt, v.id)).toBe("Vase v1.3mf");
    for (const [title, name] of [
      ['Größe: 5/6 "neu"\n', "Größe 5 6 neu v1.3mf"],
      ["..//", "model v1.3mf"],
    ]) {
      rt.store.updateModel(modelId, { title: title!, updated_at: "2026-11-29T00:00:00.000Z" });
      expect(downloadName(rt, v.id)).toBe(name);
    }
  });
});

describe("deleteModel", () => {
  it("takes its versions, feedback and files, and leaves the customer, their link and their other models alone", async () => {
    const add = (m: string) => addVersion(rt, m, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [fixture("preview.png")] });
    const customerId = value(getModel(rt, modelId)).customerId;
    const link = rt.store.customer(customerId)!.link_token!;
    const gone = value(createModel(rt, { customerId, title: "Weg" }));
    const v = value(await add(gone.id));
    rt.store.putSliceJob(v.id, "2026-11-29T00:00:00.000Z");
    rt.store.setVersionSeen(v.id, "2026-11-29T00:00:00.000Z");
    value(await sendFeedback(rt, link, { modelId: gone.id, versionNumber: 1, comment: "Schön", wishes: [] }));
    const kept = value(await add(modelId));
    value(await sendFeedback(rt, link, { modelId, versionNumber: 1, comment: "Auch", wishes: [] }));
    expect(value(deleteModel(rt, gone.id))).toEqual({ id: gone.id, customerId, versions: 1 });
    expect(getModel(rt, gone.id)).toMatchObject({ ok: false, reason: "not_found" });
    expect(rt.store.version(v.id)).toBeUndefined();
    expect(rt.store.sliceJobIds()).not.toContain(v.id);
    expect(rt.store.feedback({ versionIds: [v.id, kept.id] }).map((f) => f.version_id)).toEqual([kept.id]);
    expect(readdirSync(filesDir())).toEqual([modelId]);
    expect(customerByToken(rt, link)?.id).toBe(customerId);
    expect(deleteModel(rt, gone.id)).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("deletes a model without versions, and never anything for an id that is no model's", () => {
    expect(deleteModel(rt, "..")).toMatchObject({ ok: false, reason: "not_found" });
    expect(value(deleteModel(rt, modelId))).toMatchObject({ versions: 0 });
  });
});

describe("versionDownload", () => {
  it("signs a link to this version's 3MF that runs out", async () => {
    const at = new Date("2026-11-30T10:00:00Z");
    rt.clock = () => at;
    const v = value(await addVersion(rt, modelId, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [] }));
    const d = value(versionDownload(rt, v.id));
    expect(d).toMatchObject({ filename: "Vase v1.3mf", size: readFileSync(fixture("ramp.3mf").path).length, expiresAt: "2026-11-30T10:10:00.000Z" });
    const u = new URL(d.url);
    expect(u.origin + u.pathname).toBe(`https://preview.example.com/api/versions/${v.id}/3mf`);
    expect(signedFor(versionDownloadSigner(rt), v.id, u.searchParams)).toBe(true);
    expect(signedFor(versionDownloadSigner(rt), "another", u.searchParams)).toBe(false);
    rt.clock = () => new Date("2026-11-30T10:10:02Z");
    expect(signedFor(versionDownloadSigner(rt), v.id, u.searchParams)).toBe(false);
    expect(versionDownload(rt, "nope")).toMatchObject({ ok: false, reason: "not_found" });
  });
});

describe("deleteCustomer", () => {
  it("takes the link, models, versions, feedback and files, and leaves another customer's alone", async () => {
    const add = (m: string) => addVersion(rt, m, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [] });
    const c = value(createCustomer(rt, { name: "Weg" }));
    const m = value(createModel(rt, { customerId: c.id, title: "Rampe" }));
    const v = value(await add(m.id));
    rt.store.putSliceJob(v.id, "2026-11-29T00:00:00.000Z");
    rt.store.setVersionSeen(v.id, "2026-11-29T00:00:00.000Z");
    value(await sendFeedback(rt, c.link!, { modelId: m.id, versionNumber: v.number, comment: "Schön", wishes: [] }));
    const kept = value(await add(modelId));
    expect(value(deleteCustomer(rt, c.id))).toEqual({ id: c.id, models: 1 });
    expect(customerByToken(rt, c.link!)).toBeNull();
    expect(getModel(rt, m.id)).toMatchObject({ ok: false, reason: "not_found" });
    expect(rt.store.version(v.id)).toBeUndefined();
    expect(rt.store.sliceJobIds()).not.toContain(v.id);
    expect(readdirSync(filesDir())).toEqual([modelId]);
    expect(versionFile(rt, kept.id, "3mf")).toMatchObject({ ok: true });
    expect(deleteCustomer(rt, c.id)).toMatchObject({ ok: false, reason: "not_found" });
  });
});

describe("addVersion", () => {
  it("stores version 1, then version 2, with their files on disk", async () => {
    const v1 = value(await addVersion(rt, modelId, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [], note: " first " }));
    expect(v1).toMatchObject({ modelId, number: 1, note: "first", drawings: [] });
    const f1 = value(versionFile(rt, v1.id, "3mf"));
    expect(f1.type).toBe("model/3mf");
    expect(f1.path.startsWith(join(filesDir(), modelId, v1.id))).toBe(true);
    expect(existsSync(f1.path)).toBe(true);
    expect(value(versionFile(rt, v1.id, "preview"))).toMatchObject({ type: "image/png" });

    const v2 = value(await addVersion(rt, modelId, { threemf: fixture("keychain.3mf"), preview: fixture("preview.png"), drawings: [] }));
    expect(v2.number).toBe(2);
    expect(value(listVersions(rt, modelId)).map((v) => v.number)).toEqual([2, 1]);
  });

  it("stores drawings by their content, in order, and serves them", async () => {
    const svg = upload(rt, "d.svg", `<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>`);
    const pdf = upload(rt, "d.pdf", "%PDF-1.4\n");
    const v = value(
      await addVersion(rt, modelId, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [svg, fixture("preview.png"), pdf] }),
    );
    expect(v.drawings.map((d) => d.kind)).toEqual(["svg", "png", "pdf"]);
    expect(value(versionFile(rt, v.id, { drawing: v.drawings[2]!.id }))).toMatchObject({ type: "application/pdf" });
    expect(versionFile(rt, v.id, { drawing: "nope" })).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("refuses a file that is no 3MF, leaving no row and no folder", async () => {
    const r = await addVersion(rt, modelId, { threemf: fixture("not-a-3mf.3mf"), preview: fixture("preview.png"), drawings: [] });
    expect(r).toMatchObject({ ok: false, reason: "invalid", message: expect.stringContaining("not a 3MF") });
    expect(value(listVersions(rt, modelId))).toEqual([]);
    expect(stored()).toEqual([]);
  });

  it("accepts a 3MF whose model entry is huge, without inflating it", async () => {
    // 300 MB of zeros is a few hundred KB zipped; inflating it is what a bomb needs. Only the central directory is read.
    const bomb = Buffer.from(zipSync({ "3D/3dmodel.model": new Uint8Array(300 * 1024 * 1024) }, { level: 9 }));
    expect(bomb.length).toBeLessThan(1024 * 1024);
    const before = process.memoryUsage().arrayBuffers;
    const r = await addVersion(rt, modelId, { threemf: upload(rt, "bomb.3mf", bomb), preview: fixture("preview.png"), drawings: [] });
    expect(r.ok).toBe(true);
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(100 * 1024 * 1024);
    // Zipping 300 MB and scanning it as a stream (the facts) takes 3 to 7 s on a CI runner while the other files' tests run.
  }, 30_000);

  it("refuses bytes that are no zip at all", async () => {
    expect(await addVersion(rt, modelId, { threemf: upload(rt, "x.3mf", "plain"), preview: fixture("preview.png"), drawings: [] })).toMatchObject({
      reason: "invalid",
    });
  });

  it("takes the 3MF's own picture when the upload brings no preview", async () => {
    const v = value(await addVersion(rt, modelId, { threemf: fixture("plates.3mf"), drawings: [] }));
    const file = value(versionFile(rt, v.id, "preview"));
    const own = (await import("fflate")).unzipSync(readFileSync(fixture("plates.3mf").path))["Metadata/plate_1.png"]!;
    expect(new Uint8Array(readFileSync(file.path))).toEqual(own);
  });

  it("refuses a 3MF without a picture of its own when the upload brings no preview", async () => {
    const r = await addVersion(rt, modelId, { threemf: fixture("ramp.3mf"), drawings: [] });
    expect(r).toMatchObject({ ok: false, reason: "invalid", message: expect.stringContaining("preview") });
    expect(stored()).toEqual([]);
  });

  it("refuses a preview that is no PNG", async () => {
    const r = await addVersion(rt, modelId, { threemf: fixture("ramp.3mf"), preview: upload(rt, "p.png", "GIF89a"), drawings: [] });
    expect(r).toMatchObject({ ok: false, reason: "invalid", message: expect.stringContaining("preview") });
    expect(stored()).toEqual([]);
  });

  it("refuses a drawing that is an executable, whatever its name says", async () => {
    const r = await addVersion(rt, modelId, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [upload(rt, "evil.exe", "MZ\u0090")] });
    expect(r).toMatchObject({ ok: false, reason: "invalid", message: expect.stringContaining("drawings[0]") });
    expect(value(listVersions(rt, modelId))).toEqual([]);
    expect(stored()).toEqual([]);
  });

  it("says not_found for an unknown model", async () => {
    expect(await addVersion(rt, "nope", { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [] })).toMatchObject({
      ok: false,
      reason: "not_found",
    });
  });

  it("removes the version's folder when a failure comes after the files moved", async () => {
    // The files are in place when the second insert fails: the version's folder (not the model's, which other versions use) must go.
    const orig = rt.store.insertDrawing;
    rt.store.insertDrawing = () => {
      throw new Error("disk full");
    };
    const png = fixture("preview.png");
    await expect(addVersion(rt, modelId, { threemf: fixture("ramp.3mf"), preview: png, drawings: [png] })).rejects.toThrow("disk full");
    rt.store.insertDrawing = orig;
    expect(value(listVersions(rt, modelId))).toEqual([]);
    expect(stored().filter((p) => String(p).includes("."))).toEqual([]);
    expect(readdirSync(join(filesDir(), modelId))).toEqual([]);
  });
});

describe("versionFile", () => {
  it("says not_found for an unknown version", () => {
    expect(versionFile(rt, "nope", "3mf")).toMatchObject({ ok: false, reason: "not_found" });
  });
});
