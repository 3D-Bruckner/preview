import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCustomer } from "./customers";
import { createModel, getModel, listModels, orderModels, renameCategory, updateModel } from "./models";
import type { Outcome } from "next-app-kit/outcome";
import { testRuntime, type TestRuntime } from "./testing/runtime";

let rt: TestRuntime;
beforeEach(() => {
  rt = testRuntime();
});
afterEach(() => rt.store.close());

function value<T>(o: Outcome<T>): T {
  if (!o.ok) throw new Error(`expected ok, got ${o.reason}: ${o.message}`);
  return o.value;
}

describe("models", () => {
  it("refuses a model for an unknown customer or without a title", () => {
    expect(createModel(rt, { customerId: "nope", title: "Vase" })).toMatchObject({ ok: false, reason: "not_found" });
    const c = value(createCustomer(rt, { name: "A" }));
    expect(createModel(rt, { customerId: c.id, title: " " })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("creates, gets and updates one", () => {
    const c = value(createCustomer(rt, { name: "A" }));
    const m = value(createModel(rt, { customerId: c.id, title: " Vase ", description: "tall" }));
    expect(m).toMatchObject({ customerId: c.id, title: "Vase", description: "tall" });
    expect(value(getModel(rt, m.id))).toEqual(m);
    const u = value(updateModel(rt, m.id, { title: "Bowl" }));
    expect(u).toMatchObject({ title: "Bowl", description: "tall" });
    expect(updateModel(rt, m.id, { title: "" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(updateModel(rt, "nope", {})).toMatchObject({ ok: false, reason: "not_found" });
    expect(getModel(rt, "nope")).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("lists only the given customer's models", () => {
    const a = value(createCustomer(rt, { name: "A" }));
    const b = value(createCustomer(rt, { name: "B" }));
    value(createModel(rt, { customerId: a.id, title: "One" }));
    value(createModel(rt, { customerId: b.id, title: "Two" }));
    expect(listModels(rt, { customerId: a.id }).map((m) => m.title)).toEqual(["One"]);
    expect(
      listModels(rt, {})
        .map((m) => m.title)
        .sort(),
    ).toEqual(["One", "Two"]);
  });
});

describe("a model's category", () => {
  it("is trimmed, cleared by an empty text, and refused over 40 characters", () => {
    const c = value(createCustomer(rt, { name: "A" }));
    const m = value(createModel(rt, { customerId: c.id, title: "Vase", category: "  Haus \n Garten " }));
    expect(m.category).toBe("Haus Garten");
    expect(value(updateModel(rt, m.id, { title: "Bowl" })).category).toBe("Haus Garten");
    expect(value(updateModel(rt, m.id, { category: " " })).category).toBeNull();
    expect(createModel(rt, { customerId: c.id, title: "X", category: "x".repeat(41) })).toMatchObject({ ok: false, reason: "invalid" });
    expect(updateModel(rt, m.id, { category: "x".repeat(41) })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("takes the spelling the customer's other models have, not another customer's, and a model alone in it can change it", () => {
    const a = value(createCustomer(rt, { name: "A" }));
    const b = value(createCustomer(rt, { name: "B" }));
    const one = value(createModel(rt, { customerId: a.id, title: "One", category: "Küche" }));
    expect(value(createModel(rt, { customerId: a.id, title: "Two", category: "KÜCHE" })).category).toBe("Küche");
    expect(value(createModel(rt, { customerId: b.id, title: "Three", category: "küche" })).category).toBe("küche");
    const alone = value(createModel(rt, { customerId: a.id, title: "Four", category: "spiel" }));
    expect(value(updateModel(rt, alone.id, { category: "Spiel" })).category).toBe("Spiel");
    expect(value(updateModel(rt, one.id, { category: "küche" })).category).toBe("Küche");
  });
});

describe("orderModels", () => {
  const titles = (customerId: string) => listModels(rt, { customerId }).map((m) => m.title);
  const three = () => {
    const c = value(createCustomer(rt, { name: "A" }));
    const [a, b, d] = ["A", "B", "C"].map((title) => value(createModel(rt, { customerId: c.id, title })).id) as [string, string, string];
    return { c, a, b, d };
  };

  it("a new model comes first; the given ones first in their order, the rest after them as they were", () => {
    const { c, a, b, d } = three();
    expect(titles(c.id)).toEqual(["C", "B", "A"]);
    value(orderModels(rt, c.id, [a, d, b]));
    expect(titles(c.id)).toEqual(["A", "C", "B"]);
    expect(value(orderModels(rt, c.id, [b])).map((m) => m.title)).toEqual(["B", "A", "C"]);
    value(createModel(rt, { customerId: c.id, title: "D" }));
    expect(titles(c.id)).toEqual(["D", "B", "A", "C"]);
  });

  it("refuses another customer's model, one named twice and an unknown customer, and changes nothing", () => {
    const { c, a, b, d } = three();
    const other = value(createCustomer(rt, { name: "B" }));
    const theirs = value(createModel(rt, { customerId: other.id, title: "X" })).id;
    expect(orderModels(rt, c.id, [a, theirs])).toMatchObject({ ok: false, reason: "not_found" });
    expect(orderModels(rt, c.id, [a, a, b, d])).toMatchObject({ ok: false, reason: "invalid" });
    expect(orderModels(rt, "nope", [])).toMatchObject({ ok: false, reason: "not_found" });
    expect(titles(c.id)).toEqual(["C", "B", "A"]);
  });

  it("is not a change of the models", () => {
    const { c, a } = three();
    const before = value(getModel(rt, a)).updatedAt;
    value(orderModels(rt, c.id, [a]));
    expect(value(getModel(rt, a)).updatedAt).toBe(before);
  });
});

describe("renameCategory", () => {
  const seed = () => {
    const c = value(createCustomer(rt, { name: "A" }));
    for (const [title, category] of [
      ["One", "Küche"],
      ["Two", "Küche"],
      ["Three", "Spiel"],
      ["Four", ""],
    ])
      value(createModel(rt, { customerId: c.id, title: title!, category }));
    return c;
  };
  const shown = (customerId: string) => listModels(rt, { customerId }).map((m) => `${m.title}: ${m.category}`);

  it("renames it on all its models, found in any spelling, and leaves the others, the order and other customers alone", () => {
    const c = seed();
    const other = seed();
    const changed = value(renameCategory(rt, c.id, { from: " küche ", to: "  Bad  und WC " }));
    expect(changed.map((m) => m.title)).toEqual(["Two", "One"]);
    expect(shown(c.id)).toEqual(["Four: null", "Three: Spiel", "Two: Bad und WC", "One: Bad und WC"]);
    expect(shown(other.id)).toEqual(["Four: null", "Three: Spiel", "Two: Küche", "One: Küche"]);
  });

  it("changes only the spelling, joins a category there is in its spelling, and an empty name removes it", () => {
    const c = seed();
    value(renameCategory(rt, c.id, { from: "Küche", to: "KÜCHE" }));
    expect(shown(c.id)[3]).toBe("One: KÜCHE");
    value(renameCategory(rt, c.id, { from: "KÜCHE", to: "spiel" }));
    expect(shown(c.id)).toEqual(["Four: null", "Three: Spiel", "Two: Spiel", "One: Spiel"]);
    value(renameCategory(rt, c.id, { from: "Spiel", to: " " }));
    expect(shown(c.id)).toEqual(["Four: null", "Three: null", "Two: null", "One: null"]);
  });

  it("refuses an unknown customer, a category the customer lacks, none, and a name too long, and changes nothing", () => {
    const c = seed();
    const before = shown(c.id);
    expect(renameCategory(rt, "nope", { from: "Küche", to: "X" })).toMatchObject({ ok: false, reason: "not_found" });
    expect(renameCategory(rt, c.id, { from: "Garten", to: "X" })).toMatchObject({ ok: false, reason: "not_found" });
    expect(renameCategory(rt, c.id, { from: " ", to: "X" })).toMatchObject({ ok: false, reason: "not_found" });
    expect(renameCategory(rt, c.id, { from: "Küche", to: "x".repeat(41) })).toMatchObject({ ok: false, reason: "invalid" });
    expect(shown(c.id)).toEqual(before);
  });
});
