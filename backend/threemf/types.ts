// What preview knows about a version's 3MF, read once at upload (backend/threemf/facts.ts). Pure types and constants: the browser gets
// them through @/backend/client.

/** The reader's version: facts read by an older one are read again at start (fillMissingFacts). */
export const READER = 3;

/** Millimetres per unit of a 3MF's `<model unit>`. */
export const UNIT_MM: Record<string, number> = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };

/** A filament slot (Bambu's extruder), 1-based; `color` is `#rrggbb` in lower case. */
export type FactsSlot = { slot: number; type: string | null; color: string | null };

/** A part: an object of the build, or within an object of a Bambu project the components printed in one filament. `key` is
 * `<objectId>:<n>` (n: the filament group within the object, in order of first appearance); `components` are 0-based indices of the root
 * object's `<component>`s, null for an object that is a mesh itself; `slot` is null when the file doesn't say or names a slot it hasn't. */
export type FactsPart = { key: string; name: string | null; object: string; components: number[] | null; slot: number | null };

/** One filament's share of the print: its slot, material and colour as the slicer reports them, and its grams. */
export type FactsFilament = { slot: number; type: string | null; color: string | null; grams: number };

/** What printing the whole model takes, from Bambu Studio's slice (summed over the plates it sliced): seconds, grams, per filament. */
export type FactsFigures = { seconds: number; grams: number; filaments: FactsFilament[] };

/** A plate of a Bambu project: its name in the slicer and the ids of the objects on it. */
export type FactsPlate = { name: string | null; objects: string[] };

/**
 * `plates`: a Bambu project's plates, in order (none for another 3MF);
 * `items`: the `objectid` of each `<build>` item, in order (an object placed twice is two items and one part); `unit`: mm per unit;
 * `figures`: null when the file was not sliced.
 */
export type Facts = {
  reader: typeof READER;
  unit: number;
  items: string[];
  parts: FactsPart[];
  slots: FactsSlot[];
  plates: FactsPlate[];
  figures: FactsFigures | null;
};

/** How many plates the shown parts lie on (no keys: the whole model); plates without a build item don't count. */
export function platesShown(facts: Facts, keys: ReadonlySet<string>): number {
  const shown = new Set(keys.size ? facts.parts.filter((p) => keys.has(p.key)).map((p) => p.object) : facts.items);
  return facts.plates.filter((p) => p.objects.some((o) => shown.has(o))).length;
}

/** The facts of a version whose 3MF hasn't been read yet: no parts, shown as a whole. */
export const emptyFacts = (): Facts => ({ reader: READER, unit: 1, items: [], parts: [], slots: [], plates: [], figures: null });
