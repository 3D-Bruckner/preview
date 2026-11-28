import { describe, expect, it } from "vitest";
import type { Facts, NamedFigures } from "@/backend/client";
import { emptyFacts } from "@/backend/client";
import { linesWithPicks } from "./printshare";

const facts: Facts = {
  ...emptyFacts(),
  parts: [
    { key: "1:0", name: "Box", object: "1", components: null, slot: 1 },
    { key: "2:0", name: "Deckel", object: "2", components: null, slot: 1 },
    { key: "3:0", name: "Clip", object: "3", components: null, slot: 2 },
  ],
};
const figures: NamedFigures = {
  seconds: 3600,
  grams: 40,
  source: "slicer",
  filaments: [
    { slot: 1, type: "PLA", color: "#000000", grams: 30, name: "Schwarz" },
    { slot: 2, type: "PLA", color: "#ffffff", grams: 10, name: null },
  ],
};
const volumes = new Map([
  ["1:0", 200],
  ["2:0", 100],
  ["3:0", 50],
]);
const rot = { id: "rot", name: "Signalrot", material: "PETG", color: "#d62828" };
const salbei = { id: "salbei", name: "Salbei", material: "PLA", color: "#9caf88" };

describe("linesWithPicks", () => {
  it("without picks, gives the slicer's lines unchanged", () => {
    const { lines, changed } = linesWithPicks(figures, facts, volumes, new Map(), [rot]);
    expect(changed).toBe(false);
    expect(lines.map((l) => [l.name, l.grams])).toEqual([
      ["Schwarz", 30],
      [null, 10],
    ]);
  });

  it("shares a slot's grams among its parts by volume and moves a picked part's share to its filament", () => {
    const { lines, changed } = linesWithPicks(figures, facts, volumes, new Map([["2:0", "rot"]]), [rot, salbei]);
    expect(changed).toBe(true);
    expect(lines.map((l) => [l.name, l.color, l.grams])).toEqual([
      ["Schwarz", "#000000", 20],
      ["Signalrot", "#d62828", 10],
      [null, "#ffffff", 10],
    ]);
    expect(lines.reduce((s, l) => s + l.grams, 0)).toBe(40);
  });

  it("joins parts picked in the same filament, and drops a slot that is all picked away", () => {
    const picked = new Map([
      ["1:0", "salbei"],
      ["2:0", "salbei"],
      ["3:0", "salbei"],
    ]);
    const { lines } = linesWithPicks(figures, facts, volumes, picked, [rot, salbei]);
    expect(lines.map((l) => [l.name, l.grams])).toEqual([["Salbei", 40]]);
  });

  it("keeps the slicer's lines until the view has measured the parts, and ignores a pick that isn't on offer", () => {
    expect(linesWithPicks(figures, facts, null, new Map([["2:0", "rot"]]), [rot]).changed).toBe(false);
    expect(linesWithPicks(figures, facts, volumes, new Map([["2:0", "gone"]]), [rot]).changed).toBe(false);
  });
});
