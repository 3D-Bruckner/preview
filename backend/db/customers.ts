// The queries on customers.
import type { Exec } from "./connection";
import type { CustomerRow } from "./schema";

export function customerQueries({ q, all, first, run }: Exec) {
  return {
    insertCustomer: (row: Omit<CustomerRow, "seen_at">) => void run(q.insertInto("customers").values(row)),
    customer: (id: string): CustomerRow | undefined => first(q.selectFrom("customers").selectAll().where("id", "=", id)),
    /** The customer whose link has this token: a lookup by the unique index, never a scan. */
    customerByLinkToken: (token: string): CustomerRow | undefined => first(q.selectFrom("customers").selectAll().where("link_token", "=", token)),
    customersByName: (): CustomerRow[] => all(q.selectFrom("customers").selectAll().orderBy("name").orderBy("created_at")),
    updateCustomer: (id: string, set: { name?: string; note?: string | null; language?: "de" | "en" }): boolean =>
      Object.keys(set).length === 0 || run(q.updateTable("customers").set(set).where("id", "=", id)) > 0,
    /** Deletes a customer and, with them, their models; versions, drawings, slicing, views and feedback go by the foreign keys. */
    deleteCustomer: (id: string): void => {
      run(q.deleteFrom("models").where("customer_id", "=", id));
      run(q.deleteFrom("customers").where("id", "=", id));
    },
    setCustomerSeen: (id: string, at: string) => void run(q.updateTable("customers").set({ seen_at: at }).where("id", "=", id)),
    setLinkToken: (id: string, token: string | null): boolean => run(q.updateTable("customers").set({ link_token: token }).where("id", "=", id)) > 0,
  };
}
