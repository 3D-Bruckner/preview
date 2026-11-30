// The operator's message templates: texts they named and wrote, to send a customer their link with. Free text: {name} and {link} are filled
// in where they stand (messagefill.ts), neither is required. Without any, the customer's page offers the app's own wording (components/copy).
import { randomUUID } from "node:crypto";
import type { MessageTemplateRow } from "./db";
import { conflict, invalid, notFound, ok, type Outcome } from "next-app-kit/outcome";
import { mutation, type Runtime } from "./runtime";

/** `subject` is the mail's; WhatsApp has none. */
export type MessageTemplate = { id: string; name: string; subject: string; text: string; createdAt: string };
export type MessageInput = { name: string; subject?: string; text: string };

export const MESSAGE_NAME_MAX = 60;
export const MESSAGE_SUBJECT_MAX = 150;
export const MESSAGE_TEXT_MAX = 2000;

const template = (r: MessageTemplateRow): MessageTemplate => ({ id: r.id, name: r.name, subject: r.subject, text: r.text, createdAt: r.created_at });

/** The patch as columns, checked; what is not given stays. */
function columns(input: Partial<MessageInput>): Outcome<{ name?: string; subject?: string; text?: string }> {
  const set: { name?: string; subject?: string; text?: string } = {};
  if (input.name !== undefined) {
    set.name = input.name.trim();
    if (set.name === "" || set.name.length > MESSAGE_NAME_MAX) return invalid(`name: 1 to ${MESSAGE_NAME_MAX} characters`);
  }
  if (input.subject !== undefined) {
    set.subject = input.subject.trim();
    if (set.subject.length > MESSAGE_SUBJECT_MAX || /[\r\n]/.test(set.subject))
      return invalid(`subject: one line of at most ${MESSAGE_SUBJECT_MAX} characters`);
  }
  if (input.text !== undefined) {
    // A form sends its line breaks as CRLF.
    set.text = input.text.replace(/\r\n?/g, "\n").trim();
    if (set.text === "" || set.text.length > MESSAGE_TEXT_MAX) return invalid(`text: 1 to ${MESSAGE_TEXT_MAX} characters`);
  }
  return ok(set);
}

/** Every template in the order they were made; the first is the one a customer's page starts with. */
export const listMessageTemplates = (rt: Runtime): MessageTemplate[] => rt.store.messageTemplates().map(template);

/** Names tell templates apart in the dropdown, so no two share one. */
const taken = (rt: Runtime, name: string | undefined, except?: string) => rt.store.messageTemplates().some((m) => m.name === name && m.id !== except);

export function createMessageTemplate(rt: Runtime, input: MessageInput): Outcome<MessageTemplate> {
  const set = columns(input);
  if (!set.ok) return set;
  return mutation(rt, () => {
    if (taken(rt, set.value.name)) return conflict(`name: there is a template "${set.value.name}" already`);
    const row = { id: randomUUID(), name: set.value.name!, subject: set.value.subject ?? "", text: set.value.text!, created_at: rt.clock().toISOString() };
    rt.store.insertMessageTemplate(row);
    return ok(template(row));
  });
}

export function updateMessageTemplate(rt: Runtime, id: string, patch: Partial<MessageInput>): Outcome<MessageTemplate> {
  const set = columns(patch);
  if (!set.ok) return set;
  return mutation(rt, () => {
    if (!rt.store.messageTemplate(id)) return notFound(`No message template ${id}.`);
    if (taken(rt, set.value.name, id)) return conflict(`name: there is a template "${set.value.name}" already`);
    rt.store.updateMessageTemplate(id, set.value);
    return ok(template(rt.store.messageTemplate(id)!));
  });
}

export function deleteMessageTemplate(rt: Runtime, id: string): Outcome<{ id: string }> {
  return mutation(rt, () => (rt.store.deleteMessageTemplate(id) ? ok({ id }) : notFound(`No message template ${id}.`)));
}
