// A version's files: the 3MF, its preview picture and its drawings, kept as uploaded under DATA_DIR/files/<modelId>/<versionId>/
// (model.3mf, preview.png, <drawingId>.<png|svg|pdf>); the rows hold those names. What a file is goes by what is inside it, not by its
// name or the type its sender declared. An upload is all or nothing: a refusal before anything is written leaves no folder, and a failure
// after the files moved removes the version's folder, so neither a row nor a file stays.
import { randomUUID } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { signedFileUrl, type LinkSigner } from "next-app-kit/files";
import { invalid, notFound, ok, type Outcome } from "next-app-kit/outcome";
import { FactsError, readFacts, readThumbnail, type Facts } from "./threemf";
import { mutation, type Runtime } from "./runtime";
import type { Version } from "./versions";
import { figuresOf } from "./figures";

/** A file of an upload, waiting where `readMultipart` put it (next-app-kit's ReceivedFile has more, and fits). */
export type UploadedFile = { path: string };

/** What `readMultipart` accepts for a version: the 3MF, the preview and the drawings. The OpenSCAD source is never one of them. */
export const UPLOAD_TYPES = [".3mf", ".png", ".svg", ".pdf"];

const TYPES = { "3mf": "model/3mf", png: "image/png", svg: "image/svg+xml", pdf: "application/pdf" } as const;
type DrawingKind = "png" | "svg" | "pdf";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isPng = (b: Buffer) => b.length > PNG.length && b.subarray(0, PNG.length).equals(PNG);
const isPdf = (b: Buffer) => b.subarray(0, 5).toString("latin1") === "%PDF-";
/** An SVG's root element: after an optional BOM, XML declaration, comments and doctype, the first element is <svg. */
const isSvg = (b: Buffer) => /^﻿?\s*(<\?xml[^>]*\?>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(b.subarray(0, 4096).toString("utf8"));

/** A 3MF is a zip with 3D/3dmodel.model. Decided from the central directory alone: the filter sees the entry's name and returns false, so
 * nothing is ever inflated (an entry's declared size is the sender's, and a few KB can inflate to gigabytes). */
function isThreeMf(b: Buffer): boolean {
  let found = false;
  try {
    unzipSync(b, {
      filter: (f) => {
        if (f.name === "3D/3dmodel.model") found = true;
        return false;
      },
    });
  } catch {
    return false;
  }
  return found;
}

function drawingKind(b: Buffer): DrawingKind | null {
  return isPng(b) ? "png" : isPdf(b) ? "pdf" : isSvg(b) ? "svg" : null;
}

/** A copy that only its owner can read: copyFile keeps the source's mode, and a sender's temporary file or a fixture may be wider. */
function store(from: string, to: string): void {
  copyFileSync(from, to);
  chmodSync(to, 0o600);
}

const versionDir = (rt: Runtime, modelId: string, versionId: string): string => join(rt.config.dataDir, "files", modelId, versionId);

/**
 * Adds the next version of a model (a deleted one's number is not given again) with its files; refused wholly when any file is not what it should be. Without a `preview`
 * the 3MF's own picture is used (readThumbnail); a 3MF without one then needs a preview.
 */
export async function addVersion(
  rt: Runtime,
  modelId: string,
  input: { threemf: UploadedFile; preview?: UploadedFile; drawings: UploadedFile[]; note?: string },
): Promise<Outcome<Version>> {
  if (!rt.store.model(modelId)) return notFound(`No model ${modelId}.`);
  const threemf = readFileSync(input.threemf.path);
  if (!isThreeMf(threemf)) return invalid("threemf: not a 3MF (a zip with 3D/3dmodel.model)");
  let facts: Facts;
  try {
    facts = readFacts(threemf);
  } catch (e) {
    if (e instanceof FactsError) return invalid(e.message);
    throw e;
  }
  let ownPreview: Uint8Array | null = null;
  if (input.preview) {
    if (!isPng(readFileSync(input.preview.path))) return invalid("preview: not a PNG");
  } else {
    try {
      ownPreview = readThumbnail(threemf);
    } catch (e) {
      if (e instanceof FactsError) return invalid(e.message);
      throw e;
    }
    if (!ownPreview) return invalid("preview: the 3MF has no picture of its own (Metadata/plate_1.png or thumbnail.png), so the upload needs one");
  }
  const drawings: { id: string; kind: DrawingKind; path: string }[] = [];
  for (const [i, d] of input.drawings.entries()) {
    const bytes = readFileSync(d.path);
    const kind = drawingKind(bytes);
    if (!kind) return invalid(`drawings[${i}]: not a PNG, SVG or PDF`);
    drawings.push({ id: randomUUID(), kind, path: d.path });
  }

  const id = randomUUID();
  const dir = versionDir(rt, modelId, id);
  let stored = false;
  try {
    mkdirSync(dir, { recursive: true });
    store(input.threemf.path, join(dir, "model.3mf"));
    if (input.preview) store(input.preview.path, join(dir, "preview.png"));
    else writeFileSync(join(dir, "preview.png"), ownPreview!, { mode: 0o600 });
    for (const d of drawings) store(d.path, join(dir, `${d.id}.${d.kind}`));
    const out = mutation(rt, (): Outcome<Version> => {
      const model = rt.store.model(modelId);
      if (!model) return notFound(`No model ${modelId}.`);
      const number = model.last_version + 1;
      rt.store.setLastVersion(modelId, number);
      const now = rt.clock().toISOString();
      const note = input.note?.trim() || null;
      rt.store.insertVersion({
        id,
        model_id: modelId,
        number,
        note,
        threemf_file: "model.3mf",
        preview_file: "preview.png",
        created_at: now,
        facts: JSON.stringify(facts),
      });
      drawings.forEach((d, position) =>
        rt.store.insertDrawing({ id: d.id, version_id: id, file: `${d.id}.${d.kind}`, kind: d.kind, position: position + 1, text: null }),
      );
      return ok({
        id,
        modelId,
        number,
        note,
        createdAt: now,
        parts: facts.parts.length,
        drawings: drawings.map((d) => ({ id: d.id, kind: d.kind, text: null })),
        seenAt: null,
        ...figuresOf(rt, { facts: JSON.stringify(facts) }, undefined),
      });
    });
    stored = out.ok;
    // A 3MF without figures of its own is the slicer's to answer (backend/slicer.ts); its worker, where one runs, looks now.
    if (out.ok && !facts.figures) rt.wakeSlicer();
    return out;
  } finally {
    if (!stored) rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Deletes a version for good, with its drawings, figures, feedback and files; the customer then sees the newest of the rest. The files go
 * once the rows are gone; a folder that can't be removed is logged, by its version's id, and no longer reachable.
 */
export function deleteVersion(rt: Runtime, id: string): Outcome<{ id: string; modelId: string; number: number }> {
  const out = mutation(rt, (): Outcome<{ id: string; modelId: string; number: number }> => {
    const v = rt.store.version(id);
    if (!v) return notFound(`No version ${id}.`);
    rt.store.deleteVersion(id);
    return ok({ id, modelId: v.model_id, number: v.number });
  });
  if (!out.ok) return out;
  try {
    rmSync(versionDir(rt, out.value.modelId, id), { recursive: true, force: true });
  } catch (e) {
    rt.log.error({ version: id, code: (e as NodeJS.ErrnoException).code }, "a deleted version's files could not be removed");
  }
  return out;
}

/** Removes a deleted model's files; a folder that can't be removed is logged, by its model's id, and no longer reachable. */
export function removeModelFiles(rt: Runtime, model: string): void {
  try {
    rmSync(join(rt.config.dataDir, "files", model), { recursive: true, force: true });
  } catch (e) {
    rt.log.error({ model, code: (e as NodeJS.ErrnoException).code }, "a deleted model's files could not be removed");
  }
}

/** What a version's 3MF is called when it is downloaded: its model's title and its number, without what a file name can't hold. */
export function downloadName(rt: Runtime, versionId: string): string {
  const v = rt.store.version(versionId);
  const title = (v && rt.store.model(v.model_id)?.title) ?? "";
  const safe =
    title
      .replace(/[\x00-\x1f\x7f/\\:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^\.+/, "") || "model";
  return `${safe} v${v?.number ?? 0}.3mf`;
}

/** Where a version's file is stored and its content type; not_found when the version, the drawing or the file is not there. */
export function versionFile(rt: Runtime, versionId: string, kind: "3mf" | "preview" | { drawing: string }): Outcome<{ path: string; type: string }> {
  const version = rt.store.version(versionId);
  if (!version) return notFound(`No version ${versionId}.`);
  let name: string;
  let type: string;
  if (kind === "3mf") [name, type] = [version.threemf_file, TYPES["3mf"]];
  else if (kind === "preview") [name, type] = [version.preview_file, TYPES.png];
  else {
    const d = rt.store.drawing(versionId, kind.drawing);
    if (!d) return notFound(`No drawing ${kind.drawing} on version ${versionId}.`);
    [name, type] = [d.file, TYPES[d.kind]];
  }
  const path = join(versionDir(rt, version.model_id, version.id), name);
  return existsSync(path) ? ok({ path, type }) : notFound("The file is not on disk.");
}

/** How long a link to a version's 3MF works, in minutes. */
const DOWNLOAD_MINUTES = 10;

/** Signs and checks the links to a version's 3MF (the kit's signed links); the purpose keeps them apart from any other link of the app's. */
export const versionDownloadSigner = (rt: Runtime): LinkSigner => ({ secret: rt.config.secret, purpose: "preview version 3mf", now: rt.clock });

/** A link that downloads a version's 3MF for a few minutes without signing in: how a tool gives the file out without its bytes in the conversation. */
export function versionDownload(rt: Runtime, id: string): Outcome<{ url: string; expiresAt: string; filename: string; size: number }> {
  const file = versionFile(rt, id, "3mf");
  if (!file.ok) return file;
  const link = signedFileUrl(versionDownloadSigner(rt), `${rt.config.publicUrl}/api/versions/${id}/3mf`, id, DOWNLOAD_MINUTES);
  return ok({ url: link.url, expiresAt: link.expires_at, filename: downloadName(rt, id), size: statSync(file.value.path).size });
}
