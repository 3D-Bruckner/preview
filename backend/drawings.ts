// A version's drawings: their order and what the operator wrote to each (Markdown). Uploading them is backend/files.ts.
import { invalid, notFound, ok, type Outcome } from "next-app-kit/outcome";
import { mutation, type Runtime } from "./runtime";
import type { Drawing } from "./versions";

export const DRAWING_TEXT_MAX = 4000;

/**
 * Changes the given texts (an empty one clears) and puts the drawings in `order` first, in that order; the rest follow as they were. All or
 * nothing. Answers all of the version's drawings in their order.
 */
export function updateDrawings(rt: Runtime, versionId: string, input: { order?: string[]; texts?: { id: string; text: string }[] }): Outcome<Drawing[]> {
  const order = input.order ?? [];
  const texts = (input.texts ?? []).map((t) => ({ id: t.id, text: t.text.replace(/\r\n?/g, "\n").trim() || null }));
  for (const [name, ids] of [
    ["order", order],
    ["texts", texts.map((t) => t.id)],
  ] as const)
    // prettier-ignore
    if (new Set(ids).size !== ids.length) return invalid(`${name}: a drawing is named twice`);
  if (texts.some((t) => t.text !== null && t.text.length > DRAWING_TEXT_MAX)) return invalid(`texts: at most ${DRAWING_TEXT_MAX} characters each`);
  return mutation(rt, () => {
    if (!rt.store.version(versionId)) return notFound(`No version ${versionId}.`);
    const own = rt.store.drawingsOfVersions([versionId]).map((d) => d.id);
    const unknown = [...order, ...texts.map((t) => t.id)].find((id) => !own.includes(id));
    if (unknown !== undefined) return notFound(`The version has no drawing ${unknown}.`);
    for (const { id, text } of texts) rt.store.updateDrawing(id, { text });
    const rest = own.filter((id) => !order.includes(id));
    [...order, ...rest].forEach((id, i) => rt.store.updateDrawing(id, { position: i + 1 }));
    return ok(rt.store.drawingsOfVersions([versionId]).map((d) => ({ id: d.id, kind: d.kind, text: d.text })));
  });
}
