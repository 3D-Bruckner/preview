// The Druck card's filament lines with the customer's picks: the slicer gives grams per filament slot, not per part, so a slot's grams
// are shared among its parts by their volume (as the view measures it), and each part's share goes to the filament picked for it.
// Pure, for the browser and for tests.
import type { CustomerFilament, Facts, NamedFigures } from "@/backend/client";

export type PrintLine = { key: string; name: string | null; type: string | null; color: string | null; grams: number };

/**
 * The lines for `figures` with `picked` (part key → filament id) applied, and whether a pick changed them. Without the parts' volumes,
 * or where no part of a slot is picked, a slot's line stays as the slicer gave it.
 */
export function linesWithPicks(
  figures: NamedFigures,
  facts: Facts,
  volumes: ReadonlyMap<string, number> | null,
  picked: ReadonlyMap<string, string>,
  filaments: readonly CustomerFilament[],
): { lines: PrintLine[]; changed: boolean } {
  const byId = new Map(filaments.map((f) => [f.id, f]));
  const lines = new Map<string, PrintLine>();
  const add = (line: PrintLine) => {
    const had = lines.get(line.key);
    if (had) had.grams += line.grams;
    else lines.set(line.key, { ...line });
  };
  let changed = false;
  for (const f of figures.filaments) {
    const own: PrintLine = { key: `slot:${f.slot}`, name: f.name, type: f.type, color: f.color, grams: f.grams };
    const parts = facts.parts.filter((p) => p.slot === f.slot);
    const total = parts.reduce((s, p) => s + (volumes?.get(p.key) ?? 0), 0);
    if (!volumes || !(total > 0) || !parts.some((p) => byId.has(picked.get(p.key) ?? ""))) {
      add(own);
      continue;
    }
    changed = true;
    for (const p of parts) {
      const share = (f.grams * (volumes.get(p.key) ?? 0)) / total;
      const pick = byId.get(picked.get(p.key) ?? "");
      add(pick ? { key: `filament:${pick.id}`, name: pick.name, type: pick.material, color: pick.color, grams: share } : { ...own, grams: share });
    }
  }
  return { lines: [...lines.values()].filter((l) => l.grams > 0.005), changed };
}
