"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useCopy } from "@/components/CopyProvider";

/**
 * A text cut to three lines, with a button that shows the rest. `long`: the server's guess whether there is a rest, so the page doesn't jump
 * when the browser has measured it. Without JavaScript the text is whole.
 */
export function Clamp({ long, children }: { long: boolean; children: ReactNode }) {
  const t = useCopy().customer;
  const id = useId();
  const text = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(long);
  useEffect(() => {
    const box = text.current!;
    const inner = box.firstElementChild!;
    const limit = () => 3 * parseFloat(getComputedStyle(box).lineHeight) + 1;
    const measure = () => setMore(inner.getBoundingClientRect().height > limit());
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  const cut = more && !open;
  return (
    <div>
      <div
        ref={text}
        id={id}
        // A link in the hidden part that takes the focus by the keyboard shows it.
        onFocus={(e) => cut && e.target !== e.currentTarget && setOpen(true)}
        className={
          cut
            ? "max-h-[3lh] overflow-hidden leading-6 [mask-image:linear-gradient(#000_60%,#0003)] noscript:max-h-none noscript:[mask-image:none]"
            : "leading-6"
        }
      >
        {children}
      </div>
      {more && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="min-h-8 text-sm font-medium underline underline-offset-3 noscript:hidden"
        >
          {open ? t.less : t.more}
        </button>
      )}
    </div>
  );
}
