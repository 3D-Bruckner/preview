import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fillMessage } from "./messagefill";
import { createMessageTemplate, deleteMessageTemplate, listMessageTemplates, MESSAGE_TEXT_MAX, updateMessageTemplate } from "./messages";
import { testRuntime, type TestRuntime } from "./testing/runtime";

let rt: TestRuntime;
beforeEach(() => {
  rt = testRuntime();
});
afterEach(() => rt.store.close());

const make = (name: string, text = "{link}") => {
  const m = createMessageTemplate(rt, { name, text });
  if (!m.ok) throw new Error(m.message);
  return m.value;
};

describe("message templates", () => {
  it("keeps any number in the order they were made, trimmed, with or without placeholders and a subject", () => {
    expect(listMessageTemplates(rt)).toEqual([]);
    make("Zweite Version", " Servus {name}\r\n{link} ");
    make("Abholung", "Kannst du abholen.");
    expect(listMessageTemplates(rt).map((m) => [m.name, m.subject, m.text])).toEqual([
      ["Zweite Version", "", "Servus {name}\n{link}"],
      ["Abholung", "", "Kannst du abholen."],
    ]);
  });

  it("changes only what is given, and deletes", () => {
    const m = make("A");
    expect(updateMessageTemplate(rt, m.id, { subject: " Neu " })).toMatchObject({ ok: true, value: { name: "A", subject: "Neu", text: "{link}" } });
    expect(updateMessageTemplate(rt, m.id, { name: "A", subject: "" })).toMatchObject({ ok: true, value: { subject: "" } });
    expect(deleteMessageTemplate(rt, m.id)).toMatchObject({ ok: true });
    expect(deleteMessageTemplate(rt, m.id)).toMatchObject({ ok: false, reason: "not_found" });
    expect(updateMessageTemplate(rt, m.id, {})).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("refuses a missing name or text, an over-long text, a subject of two lines, and a name that is taken", () => {
    const m = make("A");
    make("B");
    for (const bad of [{ name: " " }, { name: "x".repeat(61) }, { text: " " }, { text: "x".repeat(MESSAGE_TEXT_MAX + 1) }, { subject: "a\nb" }]) {
      expect(createMessageTemplate(rt, { name: "C", text: "t", ...bad })).toMatchObject({ ok: false, reason: "invalid" });
      expect(updateMessageTemplate(rt, m.id, bad)).toMatchObject({ ok: false, reason: "invalid" });
    }
    expect(createMessageTemplate(rt, { name: "B", text: "t" })).toMatchObject({ ok: false, reason: "conflict" });
    expect(updateMessageTemplate(rt, m.id, { name: "B" })).toMatchObject({ ok: false, reason: "conflict" });
    expect(listMessageTemplates(rt).map((x) => x.name)).toEqual(["A", "B"]);
  });

  it("fills every placeholder once, leaving what a name brings along as it is", () => {
    expect(fillMessage("{name}: {link} {link} {x}", { name: "$& {link}", link: "L" })).toBe("$& {link}: L L {x}");
  });
});
