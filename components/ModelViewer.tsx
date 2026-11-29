"use client";
import { useEffect, useId, useRef, useState } from "react";
import { type Facts, platesShown } from "@/backend/client";
import { useCopy, useLocale } from "@/components/CopyProvider";
import { formatMm } from "@/components/format";
import { FitIcon, FocusIcon, FullscreenIcon, GridIcon, ProblemIcon, RemoveIcon } from "@/components/icons";
import { useHydrated } from "@/components/useHydrated";
import { ViewCube } from "@/components/ViewCube";
import type { Size, View } from "@/components/viewer/scene";

type State = "loading" | "ready" | "error";

type Props = {
  src: string;
  label: string;
  facts: Facts;
  /** The parts shown alone (none: all), the hidden ones and the one to light up: ModelReview's state. */
  focused?: ReadonlySet<string>;
  /** What the focus bar over the view calls the parts shown alone ("Box + Deckel"), and how it goes back to the whole model. */
  focusLabel?: string | null;
  onWhole?: () => void;
  hidden?: ReadonlySet<string>;
  hovered?: string | null;
  /** The filament colour picked per part (#rrggbb, by part key); a part not in it shows the file's colour. */
  colours?: ReadonlyMap<string, string>;
  /** What is shown, measured (for the chip), and where the view reports it. */
  size?: Size | null;
  onSize?: (size: Size) => void;
  /** Each part's volume, once the 3MF is read (for the Druck card's shares). */
  onVolumes?: (volumes: ReadonlyMap<string, number>) => void;
};

const NONE: ReadonlySet<string> = new Set();
const NO_COLOURS: ReadonlyMap<string, string> = new Map();

/** Paints the parts whose picked colour changed from `before` to `after`, and gives the others back their own. */
function paint(view: View, before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>) {
  for (const key of new Set([...before.keys(), ...after.keys()])) if (before.get(key) !== after.get(key)) view.setColour(key, after.get(key) ?? null);
}
/**
 * A CSS colour as #rrggbb, which three can read: the dark theme's accent is a color-mix(), which three can't. A 1 × 1 canvas paints it
 * and reads the pixel back. Undefined for an empty value or where there is no canvas.
 */
function resolveColour(css: string): string | undefined {
  if (!css) return undefined;
  const g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!g) return undefined;
  g.fillStyle = css;
  g.fillRect(0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
  return `#${[r!, gr!, b!].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
/** What the view takes from the page's theme: the accent for a highlight and the least lightness for a filament. */
function lookOf(el: HTMLElement): { accent?: string; minLightness?: number } {
  const style = getComputedStyle(el);
  return {
    accent: resolveColour(style.getPropertyValue("--accent").trim()),
    minLightness: Number(style.getPropertyValue("--view-min-lightness")) || undefined,
  };
}
const tool =
  "inline-flex h-[30px] items-center justify-center rounded-[4px] text-sm hover:bg-surface aria-pressed:bg-surface aria-pressed:shadow-[inset_0_0_0_1px_var(--border)]";
const bar = "pointer-events-auto inline-flex gap-0.5 rounded-md border border-border bg-paper p-[3px]";

/**
 * The 3D view of a model's 3MF (`src`, the customer's own file route), named `label` for a screen reader, its meshes tagged with the
 * version's parts (`facts`). Turned by touch, mouse or keyboard; over it the view's tools (perspective or orthographic, fit, grid, full
 * screen), the measurements and the view cube. It opens with a short turntable (a partial turn, then still; stopped by any touch, none for a visitor who turned
 * motion off). three loads only once the page runs. `data-state` and `data-rotating` on the view say what it is doing.
 */
export function ModelViewer(props: Props) {
  // A new file is a new view: its state starts over instead of showing the last one's.
  return <Viewer key={props.src} {...props} />;
}

function Viewer({
  src,
  label,
  facts,
  focused = NONE,
  hidden = NONE,
  hovered = null,
  colours = NO_COLOURS,
  size = null,
  onSize,
  onVolumes,
  focusLabel = null,
  onWhole,
}: Props) {
  const t = useCopy().customer;
  const lang = useLocale();
  const hydrated = useHydrated();
  const hint = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const [state, setState] = useState<State>("loading");
  const [progress, setProgress] = useState<number | null>(null);
  const [rotating, setRotating] = useState(false);
  const [orthographic, setOrthographic] = useState(false);
  const cube = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState(true);
  // What the view must show once it opens, when the visitor picked it while the 3MF was still loading.
  const picked = useRef({ focused, hidden, hovered, colours, onSize, onVolumes });
  useEffect(() => {
    picked.current = { focused, hidden, hovered, colours, onSize, onVolumes };
  });
  // The colours the view shows now, to paint only what changed.
  const painted = useRef<ReadonlyMap<string, string>>(NO_COLOURS);

  useEffect(() => {
    const el = mount.current!;
    const abort = new AbortController();
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let opened: View | undefined;
    (async () => {
      try {
        const { fetchModel, openView } = await import("@/components/viewer/scene");
        const data = await fetchModel(src, abort.signal, setProgress);
        if (abort.signal.aborted) return;
        opened = openView(el, data, facts, {
          autoRotate: !motion.matches,
          animate: !motion.matches,
          ...lookOf(el),
          onFirstFrame: () => setState("ready"),
          onRotating: setRotating,
          onError: () => setState("error"),
          onSize: (s) => picked.current.onSize?.(s),
          onVolumes: (v) => picked.current.onVolumes?.(v),
          onOrient: (transform) => {
            if (cube.current) cube.current.style.transform = transform;
          },
        });
        view.current = opened;
        const now = picked.current;
        if (now.hidden.size) opened.setHidden(now.hidden);
        if (now.focused.size) opened.focus(now.focused);
        if (now.hovered) opened.highlight(now.hovered);
        paint(opened, NO_COLOURS, now.colours);
        painted.current = now.colours;
      } catch {
        if (!abort.signal.aborted) setState("error");
      }
    })();
    const onMotion = () => opened?.setAutoRotate(!motion.matches);
    motion.addEventListener("change", onMotion);
    // A theme switch sets data-theme on the page; "system" follows the device's scheme. Either way the view takes the new look.
    const onTheme = () => opened?.setLook(lookOf(el));
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", onTheme);
    const themes = new MutationObserver(onTheme);
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    return () => {
      abort.abort();
      motion.removeEventListener("change", onMotion);
      scheme.removeEventListener("change", onTheme);
      themes.disconnect();
      opened?.dispose();
      view.current = null;
    };
    // The facts come with the file (`src` changes with the version): a new view is made only for a new file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => view.current?.setHidden(hidden), [hidden]);
  useEffect(() => view.current?.focus(focused), [focused]);
  useEffect(() => view.current?.highlight(hovered), [hovered]);
  useEffect(() => {
    if (!view.current) return;
    paint(view.current, painted.current, colours);
    painted.current = colours;
  }, [colours]);

  const ready = state === "ready";
  const project = (on: boolean) => {
    view.current?.setOrthographic(on);
    setOrthographic(on);
  };
  // What lies on several plates has no one size (Dimensions says why).
  const chip =
    size && size.x + size.y + size.z > 0 && platesShown(facts, focused) <= 1 ? [size.x, size.y, size.z].map((v) => formatMm(v, lang)).join(" × ") : null;
  const canFullscreen = hydrated && document.fullscreenEnabled;

  return (
    <div ref={wrapper} className="min-w-0 bg-paper">
      {/* A flat stage with a 32 px grid, as in a slicer; not square, so the side panel fits beside it on a desktop. */}
      <div
        data-stage
        className="relative h-[380px] w-full overflow-hidden rounded-md border border-border bg-surface md:h-[560px] [:fullscreen_&]:h-[calc(100dvh-3rem)]"
        style={{
          backgroundImage: grid ? "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)" : "none",
          backgroundSize: "32px 32px",
          backgroundPosition: "center",
        }}
      >
        {/* The canvas goes in here (components/viewer/scene.ts). */}
        <div
          ref={mount}
          role="img"
          aria-label={label}
          aria-describedby={hint}
          data-threemf={src}
          data-state={state}
          data-rotating={rotating && ready}
          tabIndex={ready ? 0 : -1}
          onKeyDown={(e) => {
            if (!e.altKey && !e.ctrlKey && !e.metaKey && view.current?.key(e.key)) e.preventDefault();
          }}
          className="absolute inset-0 cursor-grab rounded-md outline-offset-[-3px] active:cursor-grabbing"
        />
        {state === "loading" && (
          <div role="status" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted">
            <span>{t.viewerLoading}</span>
            <span aria-hidden="true" className="h-1 w-32 overflow-hidden rounded-full bg-border">
              <span className="block h-full bg-accent transition-[width]" style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
            </span>
          </div>
        )}
        {state === "error" && (
          <div role="alert" className="absolute inset-0 flex items-center justify-center gap-2 bg-surface p-8 text-center text-muted">
            <ProblemIcon aria-hidden="true" className="size-5 shrink-0" />
            <span>{t.viewerError}</span>
          </div>
        )}
        {state !== "error" && focused.size > 0 && focusLabel && (
          <div
            data-focus-bar
            className="pointer-events-auto absolute inset-x-3 bottom-3 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full bg-ink py-1 pr-1 pl-3 text-sm text-paper shadow-md"
          >
            <FocusIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 truncate">
              {t.focusBar.only} <b className="font-semibold">{focusLabel}</b>
            </span>
            <button
              type="button"
              onClick={onWhole}
              className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full bg-paper/15 px-3 font-semibold whitespace-nowrap hover:bg-paper/25"
            >
              {t.focusBar.whole}
              <RemoveIcon aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        )}
        {state !== "error" && (
          <div data-view-tools className="pointer-events-none absolute top-3 right-[104px] left-3 flex flex-wrap items-start gap-2">
            <div role="group" aria-label={t.view.projection} className={bar}>
              {([false, true] as const).map((on) => (
                <button
                  key={String(on)}
                  type="button"
                  disabled={!ready}
                  aria-pressed={orthographic === on}
                  onClick={() => project(on)}
                  className={`${tool} px-2.5 text-muted aria-pressed:font-semibold aria-pressed:text-ink disabled:opacity-50`}
                >
                  {on ? t.view.orthographic : t.view.perspective}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t.view.tools} className={bar}>
              <button
                type="button"
                disabled={!ready}
                aria-label={t.view.fit}
                title={t.view.fit}
                onClick={() => view.current?.fit()}
                className={`${tool} w-8 disabled:opacity-50`}
              >
                <FitIcon aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t.view.grid}
                title={t.view.grid}
                aria-pressed={grid}
                onClick={() => setGrid((g) => !g)}
                className={`${tool} w-8`}
              >
                <GridIcon aria-hidden="true" className="size-4" />
              </button>
              {canFullscreen && (
                <button
                  type="button"
                  aria-label={t.view.fullscreen}
                  title={t.view.fullscreen}
                  onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void wrapper.current?.requestFullscreen())}
                  className={`${tool} w-8`}
                >
                  <FullscreenIcon aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>
            <div
              data-testid="size-chip"
              aria-live="polite"
              className={`ml-auto hidden rounded-md border border-border bg-paper px-2.5 py-1.5 text-[0.8125rem] whitespace-nowrap text-muted tabular md:block ${chip ? "" : "invisible"}`}
            >
              <b className="font-semibold text-ink">{chip}</b> {t.dims.mm}
            </div>
          </div>
        )}
        {state !== "error" && (
          <div data-view-tools className="pointer-events-none absolute top-1 right-1">
            <ViewCube cubeRef={cube} disabled={!ready} onPick={(dir) => view.current?.setCamera(dir)} />
          </div>
        )}
      </div>
      <p id={hint} className="mt-2 text-sm text-muted">
        {t.viewerHint}
      </p>
    </div>
  );
}
