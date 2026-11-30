import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCustomer, customerByToken, renewLink, revokeLink, setLinkName, type Customer } from "./customers";
import { customerPath, isLinkName, RESERVED } from "./links";
import { testRuntime, type TestRuntime } from "./testing/runtime";

let rt: TestRuntime;
let c: Customer;
beforeEach(() => {
  rt = testRuntime();
  const made = createCustomer(rt, { name: "Demo" });
  if (!made.ok) throw new Error(made.message);
  c = made.value;
});
afterEach(() => rt.store.close());

describe("a customer's own address", () => {
  it("replaces the link: the name opens the page, the old token doesn't", () => {
    expect(setLinkName(rt, c.id, " Demo ")).toMatchObject({ ok: true, value: { link: "demo" } });
    expect(customerByToken(rt, "demo")?.id).toBe(c.id);
    expect(customerByToken(rt, c.link!)).toBeNull();
    expect(setLinkName(rt, c.id, "demo")).toMatchObject({ ok: true });
  });

  it("goes with a new link and with a revoked one", () => {
    setLinkName(rt, c.id, "demo");
    expect(renewLink(rt, c.id)).toMatchObject({ ok: true, value: { link: expect.stringMatching(/^[\w-]{32}$/) } });
    expect(customerByToken(rt, "demo")).toBeNull();
    setLinkName(rt, c.id, "demo");
    revokeLink(rt, c.id);
    expect(customerByToken(rt, "demo")).toBeNull();
  });

  it("refuses a name that is malformed, the app's own or another customer's, and an unknown customer", () => {
    for (const bad of ["", "ab", "a".repeat(32), "a b", "ä-demo", "-demo", "demo-", "a--b", "a/b", "a.b", ...RESERVED])
      expect(setLinkName(rt, c.id, bad), bad).toMatchObject({ ok: false, reason: "invalid" });
    const other = createCustomer(rt, { name: "B" });
    if (!other.ok) throw new Error(other.message);
    setLinkName(rt, other.value.id, "demo");
    expect(setLinkName(rt, c.id, "demo")).toMatchObject({ ok: false, reason: "conflict" });
    expect(customerByToken(rt, c.link!)?.id).toBe(c.id);
    expect(setLinkName(rt, "nobody", "other")).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("is at /<name>, a token at /k/<token>", () => {
    expect(customerPath("demo")).toBe("/demo");
    expect(customerPath(c.link!)).toBe(`/k/${c.link}`);
  });

  it("can't be an address of the app's own", () => {
    const app = join(import.meta.dirname, "..", "app");
    // A folder in brackets is a group or a parameter: the pages are in what it holds.
    const own = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        !e.isDirectory() || e.name.startsWith("_") ? [] : /^[([]/.test(e.name) ? own(join(dir, e.name)) : [e.name],
      );
    const found = own(app);
    expect(found).toContain("settings");
    for (const name of found) expect(isLinkName(name), name).toBe(false);
  });
});
