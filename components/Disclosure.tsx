"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * A <details> that opens over the page, so it closes again by itself: on a link in it, a press elsewhere, and Escape (the focus goes back to
 * its summary). Without JavaScript it is a plain disclosure.
 */
export function Disclosure({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const d = box.current!;
    const press = (e: PointerEvent) => {
      if (!d.contains(e.target as Node)) d.open = false;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !d.open) return;
      d.open = false;
      d.querySelector("summary")?.focus();
    };
    const click = (e: MouseEvent) => {
      if ((e.target as Element).closest("a")) d.open = false;
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    d.addEventListener("click", click);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
      d.removeEventListener("click", click);
    };
  }, []);
  return (
    <details ref={box} className={className}>
      {children}
    </details>
  );
}
