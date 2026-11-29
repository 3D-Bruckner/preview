// The operator's texts for sending a customer their link, per language and channel. Only what the operator changed is stored; the default
// wording is the frontend's (components/copy), so a template without a row is null here.
import { invalid, ok, type Outcome } from "./outcome";
import type { Language } from "./customers";
import { mutation, type Runtime } from "./runtime";

export type Channel = "whatsapp" | "mail";
/** `text` null: the app's default wording. `subject` is the mail's; WhatsApp has none. */
export type MessageTemplate = { language: Language; channel: Channel; subject: string | null; text: string | null };

const LANGUAGES: Language[] = ["de", "en"];
const CHANNELS: Channel[] = ["whatsapp", "mail"];
export const MESSAGE_TEXT_MAX = 2000;
export const MESSAGE_SUBJECT_MAX = 150;

function which(language: string, channel: string): Outcome<{ language: Language; channel: Channel }> {
  const l = LANGUAGES.find((x) => x === language);
  if (!l) return invalid(`language: one of ${LANGUAGES.join(", ")}`);
  const c = CHANNELS.find((x) => x === channel);
  return c ? ok({ language: l, channel: c }) : invalid(`channel: one of ${CHANNELS.join(", ")}`);
}

/** Every language's and channel's template, in a fixed order. */
export function listMessageTemplates(rt: Runtime): MessageTemplate[] {
  const rows = rt.store.messageTemplates();
  return LANGUAGES.flatMap((language) =>
    CHANNELS.map((channel) => rows.find((r) => r.language === language && r.channel === channel) ?? { language, channel, subject: null, text: null }),
  );
}

export function setMessageTemplate(rt: Runtime, input: { language: string; channel: string; subject?: string; text: string }): Outcome<MessageTemplate> {
  const w = which(input.language, input.channel);
  if (!w.ok) return w;
  // A form sends its line breaks as CRLF.
  const text = input.text.replace(/\r\n?/g, "\n").trim();
  if (text.length > MESSAGE_TEXT_MAX) return invalid(`text: at most ${MESSAGE_TEXT_MAX} characters`);
  if (!text.includes("{link}")) return invalid("text: must contain {link}, where the customer's link goes");
  let subject: string | null = null;
  if (w.value.channel === "mail") {
    subject = (input.subject ?? "").trim();
    if (subject === "" || subject.length > MESSAGE_SUBJECT_MAX || /[\r\n]/.test(subject))
      return invalid(`subject: one line of 1 to ${MESSAGE_SUBJECT_MAX} characters`);
  }
  const row = { ...w.value, subject, text };
  return mutation(rt, () => {
    rt.store.putMessageTemplate(row);
    return ok(row);
  });
}

/** Back to the app's default wording; one that is at the default already stays there. */
export function resetMessageTemplate(rt: Runtime, language: string, channel: string): Outcome<MessageTemplate> {
  const w = which(language, channel);
  if (!w.ok) return w;
  return mutation(rt, () => {
    rt.store.deleteMessageTemplate(w.value.language, w.value.channel);
    return ok({ ...w.value, subject: null, text: null });
  });
}
