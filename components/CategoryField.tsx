"use client";
import { useId } from "react";
import { useCopy } from "@/components/CopyProvider";
import { ui } from "@/components/ui";

/** A model's category: free text, with the customer's other categories offered. */
export function CategoryField({ categories, value }: { categories: string[]; value?: string }) {
  const t = useCopy().admin.customer;
  const id = useId();
  return (
    <label className="block">
      <span className={ui.label}>{t.category}</span>
      {/* 40: the backend's CATEGORY_MAX. */}
      <input name="category" maxLength={40} list={id} autoComplete="off" defaultValue={value} className={ui.input} />
      <datalist id={id}>
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <span className={ui.hint}>{t.categoryHint}</span>
    </label>
  );
}
