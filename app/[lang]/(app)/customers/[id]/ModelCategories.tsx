"use client";
import { useEffect, useRef, useState, useTransition, type RefObject } from "react";
import { useCopy } from "@/components/CopyProvider";
import { Dialog } from "@/components/Dialog";
import { CategoriesIcon } from "@/components/icons";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { saveCategory, type Result } from "../../actions";

type Category = { category: string; count: number };
const key = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase();

// The customer's categories: a new name for one on all its models at once. Another one's name joins the two and none removes it, which the
// button says before it is pressed.
export function ModelCategories({ customerId, categories }: { customerId: string; categories: Category[] }) {
  const t = useCopy().admin.customer;
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  // A changed row is gone, and the focus with it: the field of this category takes it when it appears, else the Done button.
  const focusNextRef = useRef<string | null>(null);
  const done = useRef<HTMLButtonElement>(null);
  // Stays while its dialog is open, also once the last category is gone.
  if (categories.length === 0 && !open) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setResult(null);
          setOpen(true);
        }}
        className={`${ui.secondary} min-h-9 px-3 text-sm`}
      >
        <CategoriesIcon aria-hidden="true" className={ui.iconSize} />
        {t.categories}
      </button>
      <Dialog wide open={open} title={t.categories} onClose={() => setOpen(false)}>
        {open && (
          <>
            <p className="text-sm text-muted">{t.categoriesHint}</p>
            <ul className="mt-3 space-y-3">
              {categories.map((c) => (
                <Row
                  key={c.category}
                  customerId={customerId}
                  own={c}
                  all={categories}
                  focusNextRef={focusNextRef}
                  onResult={(r) => {
                    setResult(r);
                    if (r.ok && focusNextRef.current === null) done.current?.focus();
                  }}
                />
              ))}
            </ul>
            <Notice result={result} />
            <div className="mt-4 flex justify-end">
              <button ref={done} type="button" onClick={() => setOpen(false)} className={ui.secondary}>
                {t.done}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}

type RowProps = { customerId: string; own: Category; all: Category[]; focusNextRef: RefObject<string | null>; onResult: (r: Result) => void };

function Row({ customerId, own, all, focusNextRef, onResult }: RowProps) {
  const t = useCopy();
  const c = t.admin.customer;
  const [name, setName] = useState(own.category);
  const [saving, start] = useTransition();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusNextRef.current !== own.category) return;
    focusNextRef.current = null;
    field.current?.focus();
  }, [own.category, focusNextRef]);
  const to = name.trim().replace(/\s+/g, " ");
  const joins = all.find((x) => x.category !== own.category && key(x.category) === key(to));
  return (
    <li>
      <form
        className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (saving || to === own.category) return;
          start(async () => {
            focusNextRef.current = to !== "" && !joins ? to : null;
            const r = await saveCategory(customerId, own.category, to).catch((): Result => ({ ok: false, error: t.admin.refused.other }));
            if (!r.ok) focusNextRef.current = null;
            onResult(r);
          });
        }}
      >
        <label className="w-full min-w-0 sm:w-auto sm:flex-1">
          <span className="sr-only">{c.newName(own.category)}</span>
          {/* 40: the backend's CATEGORY_MAX. */}
          <input ref={field} value={name} maxLength={40} autoComplete="off" onChange={(e) => setName(e.target.value)} className={ui.input} />
        </label>
        <span className="flex-1 whitespace-nowrap text-sm sm:min-w-20 sm:flex-none sm:text-right text-muted tabular">
          {t.admin.customers.models(own.count)}
        </span>
        <button type="submit" disabled={saving || to === own.category} className={`${ui.secondary} w-36 shrink-0 justify-center disabled:opacity-50`}>
          {to === "" ? c.removeCategory : joins ? c.join : c.rename}
        </button>
      </form>
    </li>
  );
}
