// The category chips and the sort choice of a list of models: what the address asks for (?category=, ?sort=) and what it shows. Plain links,
// so it works without JavaScript and an address can be sent on.

export const SORTS = ["own", "new", "name"] as const;
/** own: the operator's order; new: the newest version first; name: by title. */
export type Sort = (typeof SORTS)[number];
/** `category` undefined: all; null: those without one. */
export type ModelFilter = { category: string | null | undefined; sort: Sort };
type Listed = { title: string; category: string | null; createdAt: string };
type Category = { category: string | null; count: number };

/** The list's categories in its order, the models without one last; none when no model has one. */
export function categoriesOf(list: readonly Pick<Listed, "category">[]): Category[] {
  const counts = new Map<string, number>();
  for (const { category } of list) if (category !== null) counts.set(category, (counts.get(category) ?? 0) + 1);
  if (counts.size === 0) return [];
  const without = list.filter((m) => m.category === null).length;
  const named: Category[] = [...counts].map(([category, count]) => ({ category, count }));
  return without > 0 ? [...named, { category: null, count: without }] : named;
}

export function readFilter(search: Record<string, string | string[] | undefined>, list: readonly Pick<Listed, "category">[]): ModelFilter {
  const asked = search.category === "" ? null : search.category;
  const category = categoriesOf(list).find((c) => c.category === asked)?.category;
  return { category, sort: SORTS.find((s) => s === search.sort) ?? "own" };
}

export const inCategory = <T extends Pick<Listed, "category">>(list: readonly T[], category: ModelFilter["category"]): T[] =>
  list.filter((m) => category === undefined || m.category === category);

export function sorted<T extends Listed>(list: readonly T[], sort: Sort, lang: string): T[] {
  if (sort === "new") return [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  if (sort === "name") return [...list].sort((a, b) => a.title.localeCompare(b.title, lang, { numeric: true, sensitivity: "base" }));
  return [...list];
}

export function filterHref(path: string, { category, sort }: ModelFilter): string {
  const q = new URLSearchParams();
  if (category !== undefined) q.set("category", category ?? "");
  if (sort !== "own") q.set("sort", sort);
  return q.size > 0 ? `${path}?${q}` : path;
}
