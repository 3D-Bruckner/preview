import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fillMessage } from "./messagefill";
import { listMessageTemplates, MESSAGE_TEXT_MAX, resetMessageTemplate, setMessageTemplate } from "./messages";
import { testRuntime, type TestRuntime } from "./testing/runtime";

let rt: TestRuntime;
beforeEach(() => {
  rt = testRuntime();
});
afterEach(() => rt.store.close());

describe("message templates", () => {
  it("lists all four, null until one is set, and sets one in place", () => {
    expect(listMessageTemplates(rt).map((m) => [m.language, m.channel, m.text])).toEqual([
      ["de", "whatsapp", null],
      ["de", "mail", null],
      ["en", "whatsapp", null],
      ["en", "mail", null],
    ]);
    for (const text of ["Alt {link}", " Servus {name}\r\n{link} "])
      expect(setMessageTemplate(rt, { language: "de", channel: "mail", subject: " Neu ", text })).toMatchObject({ ok: true });
    expect(listMessageTemplates(rt)[1]).toMatchObject({ subject: "Neu", text: "Servus {name}\n{link}" });
    expect(listMessageTemplates(rt)[3]).toMatchObject({ subject: null, text: null });
  });

  it("refuses a text without the link, an over-long one, a mail without a one-line subject, and an unknown language or channel", () => {
    const good = { language: "de", channel: "mail", subject: "S", text: "{link}" };
    for (const bad of [
      { text: "Hallo {name}" },
      { text: `{link}${"x".repeat(MESSAGE_TEXT_MAX)}` },
      { subject: " " },
      { subject: undefined },
      { subject: "a\nb" },
      { language: "fr" },
      { channel: "sms" },
    ])
      expect(setMessageTemplate(rt, { ...good, ...bad })).toMatchObject({ ok: false, reason: "invalid" });
    expect(listMessageTemplates(rt).every((m) => m.text === null)).toBe(true);
  });

  it("keeps no subject for WhatsApp, and goes back to the default", () => {
    expect(setMessageTemplate(rt, { language: "en", channel: "whatsapp", subject: "S", text: "{link}" })).toMatchObject({ ok: true, value: { subject: null } });
    expect(resetMessageTemplate(rt, "en", "whatsapp")).toMatchObject({ ok: true, value: { text: null } });
    expect(resetMessageTemplate(rt, "en", "whatsapp")).toMatchObject({ ok: true });
    expect(resetMessageTemplate(rt, "en", "sms")).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("fills every placeholder once, leaving what a name brings along as it is", () => {
    expect(fillMessage("{name}: {link} {link} {x}", { name: "$& {link}", link: "L" })).toBe("$& {link}: L L {x}");
  });
});
