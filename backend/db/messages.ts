// The queries on message_templates (backend/messages.ts).
import { sql } from "kysely";
import type { Exec } from "./connection";
import type { MessageTemplateRow } from "./schema";

export function messageQueries({ q, all, first, run }: Exec) {
  return {
    /** Every template in the order they were made. */
    messageTemplates: (): MessageTemplateRow[] =>
      all(
        q
          .selectFrom("message_templates")
          .selectAll()
          .orderBy("created_at")
          .orderBy(sql`rowid`),
      ),
    messageTemplate: (id: string): MessageTemplateRow | undefined => first(q.selectFrom("message_templates").selectAll().where("id", "=", id)),
    insertMessageTemplate: (row: MessageTemplateRow) => void run(q.insertInto("message_templates").values(row)),
    updateMessageTemplate: (id: string, set: Partial<Omit<MessageTemplateRow, "id" | "created_at">>): boolean =>
      Object.keys(set).length === 0 || run(q.updateTable("message_templates").set(set).where("id", "=", id)) > 0,
    deleteMessageTemplate: (id: string): boolean => run(q.deleteFrom("message_templates").where("id", "=", id)) > 0,
  };
}
