import { join } from "node:path";
import type { Outcome } from "next-app-kit/outcome";
import { beforeEach, describe, expect, it } from "vitest";
import { customerModel } from "./customerview";
import { createCustomer } from "./customers";
import { DRAWING_TEXT_MAX, updateDrawings } from "./drawings";
import { addVersion } from "./files";
import { createModel } from "./models";
import type { Runtime } from "./runtime";
import { testRuntime } from "./testing/runtime";
import { listVersions, type Version } from "./versions";

const fixture = (name: string) => ({ path: join(import.meta.dirname, "fixtures", name) });
function value<T>(o: Outcome<T>): T {
  if (!o.ok) throw new Error(o.message);
  return o.value;
}

let rt: Runtime;
let modelId: string;
let link: string;
let v: Version;
let a: string, b: string, c: string;
const add = async (n: number) =>
  value(
    await addVersion(rt, modelId, {
      threemf: fixture("ramp.3mf"),
      preview: fixture("preview.png"),
      drawings: Array.from({ length: n }, () => fixture("preview.png")),
    }),
  );
const now = () => value(listVersions(rt, modelId))[0]!.drawings.map((d) => [d.id, d.text]);

beforeEach(async () => {
  rt = testRuntime();
  const customer = value(createCustomer(rt, { name: "Ada" }));
  link = customer.link!;
  modelId = value(createModel(rt, { customerId: customer.id, title: "Rampe" })).id;
  v = await add(3);
  [a, b, c] = v.drawings.map((d) => d.id) as [string, string, string];
});

describe("updateDrawings", () => {
  it("starts with no texts, in the upload's order", () => {
    expect(now()).toEqual([[a, null], [b, null], [c, null]]); // prettier-ignore
  });

  it("changes the given texts, trimmed, and leaves the others and the order; an empty one clears", () => {
    value(updateDrawings(rt, v.id, { texts: [{ id: b, text: " **Seite**\r\n\nvon links " }, { id: c, text: "x" }] })); // prettier-ignore
    expect(now()).toEqual([[a, null], [b, "**Seite**\n\nvon links"], [c, "x"]]); // prettier-ignore
    expect(value(updateDrawings(rt, v.id, { texts: [{ id: c, text: " " }] })).map((d) => d.text)).toEqual([null, "**Seite**\n\nvon links", null]);
  });

  it("puts the given first, the rest after them as they were; the customer sees order and texts", () => {
    value(updateDrawings(rt, v.id, { order: [c], texts: [{ id: a, text: "A" }] }));
    expect(now()).toEqual([[c, null], [a, "A"], [b, null]]); // prettier-ignore
    expect(customerModel(rt, link, modelId)!.versions[0]!.drawings.map((d) => d.text)).toEqual([null, "A", null]);
  });

  it("refuses wholly: an unknown version, another version's drawing, one named twice, a text too long", async () => {
    const other = (await add(1)).drawings[0]!.id;
    const good = { id: a, text: "A" };
    expect(updateDrawings(rt, "nope", {})).toMatchObject({ ok: false, reason: "not_found" });
    expect(updateDrawings(rt, v.id, { texts: [good, { id: other, text: "x" }] })).toMatchObject({ ok: false, reason: "not_found" });
    expect(updateDrawings(rt, v.id, { texts: [good], order: [other] })).toMatchObject({ ok: false, reason: "not_found" });
    expect(updateDrawings(rt, v.id, { texts: [good], order: [a, a] })).toMatchObject({ ok: false, reason: "invalid" });
    expect(updateDrawings(rt, v.id, { texts: [good, good] })).toMatchObject({ ok: false, reason: "invalid" });
    expect(updateDrawings(rt, v.id, { texts: [good, { id: b, text: "x".repeat(DRAWING_TEXT_MAX + 1) }] })).toMatchObject({ ok: false, reason: "invalid" });
    expect(value(listVersions(rt, modelId))[1]!.drawings.map((d) => [d.id, d.text])).toEqual([[a, null], [b, null], [c, null]]); // prettier-ignore
  });
});
