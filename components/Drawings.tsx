"use client";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useCopy } from "@/components/CopyProvider";
import { NextIcon, PreviousIcon, RemoveIcon } from "@/components/icons";

/** `text`: what the operator wrote to it, rendered on the server; null: nothing. */
type Drawing = { url: string; kind: "png" | "svg" | "pdf"; text: ReactNode };
/** A drawing with its number among all of them: a PDF has one too. */
type Picture = { url: string; n: number; text: ReactNode };

/** How far a swipe has to go, in pixels, and up to where a press still counts as a click. */
const SWIPE = 50;
const STILL = 8;

// A version's drawings: the pictures as thumbnails that open large (Lightbox), a PDF as a link, which the browser opens in its own viewer.
// Shown with <img> only, never inlined into the page: a stored SVG may carry script.
export function Drawings({ drawings }: { drawings: readonly Drawing[] }) {
  const t = useCopy().customer;
  const [shown, setShown] = useState<number | null>(null);
  const pictures: Picture[] = drawings.flatMap((d, i) => (d.kind === "pdf" ? [] : [{ url: d.url, n: i + 1, text: d.text }]));
  // Texts need room: one column on a phone then.
  const texts = drawings.some((d) => d.text);
  return (
    <>
      <ul className={`grid gap-3 p-4 ${texts ? "sm:grid-cols-2" : "grid-cols-2"} md:grid-cols-3 xl:grid-cols-4`}>
        {drawings.map((d, i) => (
          <li key={d.url} className={d.kind === "pdf" ? "col-span-full" : ""}>
            {d.kind === "pdf" ? (
              <a href={d.url} target="_blank" rel="noopener" className="text-sm underline">
                {t.pdf(i + 1)}
              </a>
            ) : (
              <button
                type="button"
                aria-label={t.lightbox.open(i + 1)}
                aria-haspopup="dialog"
                onClick={() => setShown(pictures.findIndex((p) => p.n === i + 1))}
                className="block min-h-24 w-full cursor-zoom-in overflow-hidden rounded-md border border-border bg-white hover:border-line"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- the customer's own file route, private; an SVG must stay an <img> */}
                <img src={d.url} alt={t.drawing(i + 1)} loading="lazy" className="w-full" />
              </button>
            )}
            {d.text && <div className="mt-2 text-sm">{d.text}</div>}
          </li>
        ))}
      </ul>
      {shown !== null && <Lightbox pictures={pictures} start={shown} total={drawings.length} onClose={() => setShown(null)} />}
    </>
  );
}

// One picture over the whole window; the next and the previous by the arrow keys, a swipe, the buttons or a click on the picture, round and
// round. Escape, the X and a click beside the picture close it, and the focus goes back to the thumbnail (the browser's own <dialog>).
function Lightbox({ pictures, start, total, onClose }: { pictures: Picture[]; start: number; total: number; onClose: () => void }) {
  const t = useCopy().customer;
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(start);
  // Width by height of each picture, known once loaded: it fills the window in its own shape, with no bars.
  const [ratios, setRatios] = useState<Readonly<Record<string, number>>>({});
  const [pull, setPull] = useState(0);
  const press = useRef<{ id: number; x: number } | null>(null);
  // A press that moved is no click: the browser sends one after it all the same.
  const moved = useRef(false);
  const several = pictures.length > 1;
  // Through the dialog, so the browser gives the focus back; its close event then takes it away.
  const close = () => dialog.current?.close();
  const go = (by: number) => setAt((i) => (i + by + pictures.length) % pictures.length);

  useEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, []);

  const down = (e: PointerEvent) => {
    if (!e.isPrimary) {
      // A second finger: a pinch, not a swipe.
      press.current = null;
      setPull(0);
      moved.current = true;
      return;
    }
    moved.current = false;
    if (several && e.button === 0) press.current = { id: e.pointerId, x: e.clientX };
  };
  const drag = (e: PointerEvent) => {
    if (press.current?.id !== e.pointerId) return;
    const by = e.clientX - press.current.x;
    if (Math.abs(by) <= STILL && !moved.current) return;
    moved.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPull(by);
  };
  const up = (e: PointerEvent) => {
    if (press.current?.id !== e.pointerId) return;
    const by = e.clientX - press.current.x;
    press.current = null;
    setPull(0);
    if (Math.abs(by) >= SWIPE) go(by < 0 ? 1 : -1);
  };
  const cancel = () => {
    press.current = null;
    setPull(0);
  };

  const picture = pictures[at]!;
  const ratio = ratios[picture.url];
  const button = "absolute z-10 inline-flex size-11 items-center justify-center rounded-full bg-black/60 text-white outline-white hover:bg-black/80";
  return (
    <dialog
      ref={dialog}
      aria-label={t.drawings}
      onClose={onClose}
      onKeyDown={(e) => {
        if (!several || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === "ArrowRight") go(1);
        else if (e.key === "ArrowLeft") go(-1);
        else return;
        e.preventDefault();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-white backdrop:bg-black/90"
    >
      <div className="flex size-full flex-col pt-16 pb-12">
        <div
          onPointerDown={down}
          onPointerMove={drag}
          onPointerUp={up}
          onPointerCancel={cancel}
          onClick={(e) => {
            if (moved.current) return;
            if (!(e.target instanceof HTMLImageElement)) close();
            else if (several) go(1);
          }}
          className="relative min-h-0 w-full flex-1 touch-pinch-zoom px-3 select-none sm:px-20"
        >
          <div className="[container-type:size] flex size-full items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- as the thumbnail */}
            <img
              key={picture.url}
              src={picture.url}
              alt={t.drawing(picture.n)}
              draggable={false}
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                if (w > 0 && h > 0) setRatios((r) => ({ ...r, [picture.url]: w / h }));
              }}
              style={{
                ...(ratio ? { width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: ratio } : {}),
                ...(pull ? { transform: `translateX(${pull}px)` } : {}),
              }}
              className={`max-h-full max-w-full rounded-md bg-white ${several ? "cursor-pointer" : ""}`}
            />
          </div>
        </div>
        {picture.text && (
          // Scrolls by itself when long, and by the keyboard, so it takes the focus; each picture's starts at its top.
          <div
            key={picture.url}
            role="region"
            aria-label={t.lightbox.text}
            tabIndex={0}
            className="mx-auto mt-3 max-h-[30dvh] w-full max-w-[42rem] shrink-0 overflow-y-auto px-4 text-sm text-white [&_*]:text-white"
          >
            {picture.text}
          </div>
        )}
      </div>
      <button type="button" aria-label={t.lightbox.close} onClick={close} className={`${button} top-[max(0.625rem,env(safe-area-inset-top))] right-3`}>
        <RemoveIcon aria-hidden="true" className="size-5" />
      </button>
      {several && (
        <>
          <button type="button" aria-label={t.lightbox.previous} onClick={() => go(-1)} className={`${button} top-1/2 left-3 -translate-y-1/2`}>
            <PreviousIcon aria-hidden="true" className="size-6" />
          </button>
          <button type="button" aria-label={t.lightbox.next} onClick={() => go(1)} className={`${button} top-1/2 right-3 -translate-y-1/2`}>
            <NextIcon aria-hidden="true" className="size-6" />
          </button>
        </>
      )}
      <p role="status" className="pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] text-center text-sm tabular">
        {t.lightbox.position(picture.n, total)}
      </p>
    </dialog>
  );
}
