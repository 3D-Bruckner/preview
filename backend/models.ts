// Models: what a customer is shown; each has numbered versions (versions.ts).
import { randomUUID } from "node:crypto";
import { removeModelFiles } from "./files";
import type { ModelRow } from "./db";
import { invalid, notFound, ok, type Outcome } from "next-app-kit/outcome";
import { mutation, type Runtime } from "./runtime";

export type Model = {
  id: string;
  customerId: string;
  title: string;
  description: string | null;
  category: string | null;
  createdAt: string;
  updatedAt: string;
};

export const CATEGORY_MAX = 40;

const model = (row: Omit<ModelRow, "position" | "last_version">): Model => ({
  id: row.id,
  customerId: row.customer_id,
  title: row.title,
  description: row.description,
  category: row.category,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

function checkTitle(title: string): Outcome<string> {
  const t = title.trim();
  return t === "" ? invalid("title: a model needs a title") : ok(t);
}

/** A category as stored: one line; an empty one is none. */
function checkCategory(category: string | undefined): Outcome<string | null> {
  const c = category?.trim().replace(/\s+/g, " ") ?? "";
  return c.length > CATEGORY_MAX ? invalid(`category: at most ${CATEGORY_MAX} characters`) : ok(c || null);
}

/** The category in the spelling another model of the customer has, so "küche" and "Küche" stay one. */
function spelled(models: ModelRow[], category: string | null): string | null {
  const key = category?.toLocaleLowerCase();
  return models.find((m) => m.category !== null && m.category.toLocaleLowerCase() === key)?.category ?? category;
}

/** A new model, the first of its customer's. */
export function createModel(rt: Runtime, input: { customerId: string; title: string; description?: string; category?: string }): Outcome<Model> {
  const title = checkTitle(input.title);
  if (!title.ok) return title;
  const category = checkCategory(input.category);
  if (!category.ok) return category;
  return mutation(rt, () => {
    if (!rt.store.customer(input.customerId)) return notFound(`No customer ${input.customerId}.`);
    const others = rt.store.models(input.customerId);
    const now = rt.clock().toISOString();
    const row = {
      id: randomUUID(),
      customer_id: input.customerId,
      title: title.value,
      description: input.description?.trim() || null,
      category: spelled(others, category.value),
      position: (others[0]?.position ?? 1) - 1,
      created_at: now,
      updated_at: now,
    };
    rt.store.insertModel(row);
    return ok(model(row));
  });
}

export function updateModel(rt: Runtime, id: string, input: { title?: string; description?: string; category?: string }): Outcome<Model> {
  const set: { title?: string; description?: string | null; category?: string | null; updated_at: string } = { updated_at: rt.clock().toISOString() };
  if (input.title !== undefined) {
    const title = checkTitle(input.title);
    if (!title.ok) return title;
    set.title = title.value;
  }
  if (input.description !== undefined) set.description = input.description.trim() || null;
  const category = checkCategory(input.category);
  if (!category.ok) return category;
  return mutation(rt, () => {
    const row = rt.store.model(id);
    if (row && input.category !== undefined) {
      const others = rt.store.models(row.customer_id).filter((m) => m.id !== id);
      set.category = spelled(others, category.value);
    }
    if (!rt.store.updateModel(id, set)) return notFound(`No model ${id}.`);
    return ok(model(rt.store.model(id)!));
  });
}

/**
 * Deletes a model for good, with its versions, files and feedback; the customer and their link stay. The files go once the rows are gone.
 */
export function deleteModel(rt: Runtime, id: string): Outcome<{ id: string; customerId: string; versions: number }> {
  const out = mutation(rt, (): Outcome<{ id: string; customerId: string; versions: number }> => {
    const m = rt.store.model(id);
    if (!m) return notFound(`No model ${id}.`);
    const versions = rt.store.versionsOfModel(id).length;
    rt.store.deleteModel(id);
    return ok({ id, customerId: m.customer_id, versions });
  });
  if (out.ok) removeModelFiles(rt, id);
  return out;
}

/** Puts the given models of a customer first, in the given order; the rest follow as they were. Answers all of them in their new order. */
export function orderModels(rt: Runtime, customerId: string, ids: string[]): Outcome<Model[]> {
  return mutation(rt, () => {
    if (!rt.store.customer(customerId)) return notFound(`No customer ${customerId}.`);
    const rows = rt.store.models(customerId);
    if (new Set(ids).size !== ids.length) return invalid("ids: a model is named twice");
    const unknown = ids.find((id) => !rows.some((r) => r.id === id));
    if (unknown !== undefined) return notFound(`The customer has no model ${unknown}.`);
    const rest = rows.filter((r) => !ids.includes(r.id)).map((r) => r.id);
    [...ids, ...rest].forEach((id, i) => rt.store.setModelPosition(id, i + 1));
    return ok(rt.store.models(customerId).map(model));
  });
}

/**
 * Renames a category on all of a customer's models that have it: to another one's name it joins that one, to an empty one it is removed.
 * Answers the models it changed.
 */
export function renameCategory(rt: Runtime, customerId: string, { from, to }: { from: string; to: string }): Outcome<Model[]> {
  const name = checkCategory(to);
  if (!name.ok) return name;
  const key = from.trim().replace(/\s+/g, " ").toLocaleLowerCase();
  return mutation(rt, () => {
    if (!rt.store.customer(customerId)) return notFound(`No customer ${customerId}.`);
    const rows = rt.store.models(customerId);
    const own = rows.filter((m) => m.category !== null && m.category.toLocaleLowerCase() === key);
    if (own.length === 0) return notFound(`The customer has no category "${from}".`);
    // The category's own spelling isn't kept: "küche" can become "Küche".
    const category = spelled(
      rows.filter((m) => !own.includes(m)),
      name.value,
    );
    const updated_at = rt.clock().toISOString();
    for (const m of own) rt.store.updateModel(m.id, { category, updated_at });
    return ok(own.map((m) => model(rt.store.model(m.id)!)));
  });
}

/** Every model, newest first, or one customer's, in the operator's order. */
export function listModels(rt: Runtime, filter: { customerId?: string }): Model[] {
  return rt.store.models(filter.customerId).map(model);
}

export function getModel(rt: Runtime, id: string): Outcome<Model> {
  const row = rt.store.model(id);
  return row ? ok(model(row)) : notFound(`No model ${id}.`);
}
