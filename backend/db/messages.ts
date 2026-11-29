// The queries on message_templates (backend/messages.ts).
import type { Exec } from "./connection";
import type { MessageTemplateRow } from "./schema";

export function messageQueries({ q, all, run }: Exec) {
  return {
    messageTemplates: (): MessageTemplateRow[] => all(q.selectFrom("message_templates").selectAll()),
    putMessageTemplate: (row: MessageTemplateRow) =>
      void run(
        q
          .insertInto("message_templates")
          .values(row)
          .onConflict((c) => c.columns(["language", "channel"]).doUpdateSet({ subject: row.subject, text: row.text })),
      ),
    deleteMessageTemplate: (language: MessageTemplateRow["language"], channel: MessageTemplateRow["channel"]) =>
      void run(q.deleteFrom("message_templates").where("language", "=", language).where("channel", "=", channel)),
  };
}
