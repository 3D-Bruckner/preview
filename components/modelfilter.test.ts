import { describe, expect, it } from "vitest";
import { categoriesOf, filterHref, inCategory, readFilter, sorted } from "./modelfilter";

const m = (title: string, category: string | null, createdAt: string) => ({ title, category, createdAt });
const list = [m("Vase", "Deko", "2"), m("Haken", null, "3"), m("äpfel", "Küche", "1"), m("Topf 10", "Deko", "4"), m("Topf 9", "Deko", "4")];

describe("categoriesOf", () => {
  it("counts each category in the list's order, the models without one last", () => {
    expect(categoriesOf(list)).toEqual([
      { category: "Deko", count: 3 },
      { category: "Küche", count: 1 },
      { category: null, count: 1 },
    ]);
  });

  it("is empty when no model has one: there is nothing to pick", () => {
    expect(categoriesOf([m("A", null, "1")])).toEqual([]);
  });
});

describe("readFilter", () => {
  it("takes a category the list has (an empty one: without), and a known sort; anything else is all, in the operator's order", () => {
    expect(readFilter({ category: "Deko", sort: "name" }, list)).toEqual({ category: "Deko", sort: "name" });
    expect(readFilter({ category: "" }, list)).toEqual({ category: null, sort: "own" });
    expect(readFilter({ category: "nope", sort: "nope" }, list)).toEqual({ category: undefined, sort: "own" });
    expect(readFilter({ category: ["Deko", "x"] }, list)).toEqual({ category: undefined, sort: "own" });
    expect(readFilter({ category: "" }, [m("A", null, "1")])).toEqual({ category: undefined, sort: "own" });
  });
});

describe("inCategory and sorted", () => {
  it("keeps all, one category's, or those without", () => {
    expect(inCategory(list, undefined)).toHaveLength(5);
    expect(inCategory(list, "Deko").map((x) => x.title)).toEqual(["Vase", "Topf 10", "Topf 9"]);
    expect(inCategory(list, null).map((x) => x.title)).toEqual(["Haken"]);
  });

  it("sorts by the operator's order, the newest first (a tie as it was) or the name as the language sorts it, and leaves the list alone", () => {
    expect(sorted(list, "own", "de")).toEqual(list);
    expect(sorted(list, "new", "de").map((x) => x.title)).toEqual(["Topf 10", "Topf 9", "Haken", "Vase", "äpfel"]);
    expect(sorted(list, "name", "de").map((x) => x.title)).toEqual(["äpfel", "Haken", "Topf 9", "Topf 10", "Vase"]);
    expect(list[0]!.title).toBe("Vase");
  });
});

it("filterHref names only what differs from the default", () => {
  expect(filterHref("/k/x", { category: undefined, sort: "own" })).toBe("/k/x");
  expect(filterHref("/k/x", { category: "A & B", sort: "new" })).toBe("/k/x?category=A+%26+B&sort=new");
  expect(filterHref("/k/x", { category: null, sort: "own" })).toBe("/k/x?category=");
});
