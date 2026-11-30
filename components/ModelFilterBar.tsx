import Link from "next/link";
import { copyFor } from "@/components/copy";
import { categoriesOf, filterHref, SORTS, type ModelFilter } from "@/components/modelfilter";

/** The category chips over a list of models (none when no model has a category) and, with `sorts`, the choice of order. */
export function ModelFilterBar({
  lang,
  path,
  list,
  filter,
  sorts = false,
  className = "",
}: {
  lang: string;
  path: string;
  list: readonly { category: string | null }[];
  filter: ModelFilter;
  sorts?: boolean;
  className?: string;
}) {
  const t = copyFor(lang).filter;
  const categories = categoriesOf(list);
  if (categories.length === 0 && !(sorts && list.length > 1)) return null;
  const chips = [{ category: undefined, count: list.length }, ...categories];
  return (
    <div className={`grid gap-3 ${className}`}>
      {categories.length > 0 && (
        <nav aria-label={t.categories}>
          <ul className="flex flex-wrap gap-2">
            {chips.map(({ category, count }) => {
              const on = category === filter.category;
              return (
                <li key={category === undefined ? "all" : `c:${category ?? ""}`} className="max-w-full">
                  <Link
                    href={filterHref(path, { ...filter, category })}
                    prefetch={false}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border px-4 ${on ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:bg-surface"}`}
                  >
                    <span className="min-w-0 break-words">{category === undefined ? t.all : (category ?? t.other)}</span>{" "}
                    <span className={`text-sm tabular ${on ? "" : "text-muted"}`}>{count}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      {sorts && list.length > 1 && (
        <nav aria-label={t.sort}>
          <ul className="flex flex-wrap items-center gap-x-4 text-sm">
            {SORTS.map((sort) => {
              const on = sort === filter.sort;
              return (
                <li key={sort}>
                  <Link
                    href={filterHref(path, { ...filter, sort })}
                    prefetch={false}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={`inline-flex min-h-9 items-center ${on ? "font-bold underline decoration-2 underline-offset-[5px]" : "text-muted hover:text-ink"}`}
                  >
                    {t.sorts[sort]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
