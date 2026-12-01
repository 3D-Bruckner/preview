"use client";
import { useSearchParams } from "next/navigation";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useCopy } from "@/components/CopyProvider";
import { DRAWINGS, withTab } from "@/components/reviewtab";

/**
 * A model page's 3D model and its drawings, as tabs. Both stay in the page, so the 3D view keeps its angle and what was picked; without
 * JavaScript there are no tabs and one stands under the other.
 */
export function ReviewTabs({ model, drawings, count }: { model: ReactNode; drawings: ReactNode; count: number }) {
  const t = useCopy().customer;
  const id = useId();
  const search = useSearchParams();
  const second = search.get("view") === DRAWINGS;
  const list = useRef<HTMLDivElement>(null);
  const show = (to: boolean) => window.history.replaceState(null, "", window.location.pathname + withTab(window.location.search, to));
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: !second, ArrowRight: !second, Home: false, End: true }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    show(to);
    list.current?.querySelectorAll("button")[to ? 1 : 0]?.focus();
  };
  const tab = (n: 0 | 1, name: ReactNode) => {
    const on = second === (n === 1);
    return (
      <button
        type="button"
        role="tab"
        id={`${id}t${n}`}
        aria-selected={on}
        aria-controls={`${id}p${n}`}
        tabIndex={on ? 0 : -1}
        onClick={() => show(n === 1)}
        className={`-mb-px min-h-11 flex-1 border-b-2 px-4 font-medium sm:flex-none ${on ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}
      >
        {name}
      </button>
    );
  };
  const panel = (n: 0 | 1, children: ReactNode) => (
    <div role="tabpanel" id={`${id}p${n}`} aria-labelledby={`${id}t${n}`} className={second === (n === 1) ? "" : "hidden noscript:block"}>
      {children}
    </div>
  );
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <div ref={list} role="tablist" aria-label={t.tabs.label} onKeyDown={keys} className="flex border-b border-border noscript:hidden">
        {tab(0, t.tabs.model)}
        {tab(
          1,
          <>
            {t.drawings} <span className="font-normal text-muted tabular">{count}</span>
          </>,
        )}
      </div>
      {panel(0, model)}
      {panel(1, drawings)}
    </div>
  );
}
