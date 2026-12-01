"use client";
import { useMemo, useState, type ReactNode } from "react";
import { type CustomerFilament, type Facts, type NamedFigures, platesShown } from "@/backend/client";
import { useCopy } from "@/components/CopyProvider";
import { Dimensions } from "@/components/Dimensions";
import { ModelViewer } from "@/components/ModelViewer";
import { PartsList, usePartLabels } from "@/components/PartsList";
import { PrintFigures } from "@/components/PrintFigures";
import { ReviewTabs } from "@/components/ReviewTabs";
import type { Size } from "@/components/viewer/scene";
import { WishesProvider } from "@/components/Wishes";

const NONE: ReadonlySet<string> = new Set();

/**
 * A model page's review: the 3D view large, with Maße and Druck side by side under it and, from 1024 px, the parts beside it; the drawings
 * in a tab of their own (ReviewTabs); under both, whichever is shown, `children` (the Rückmeldung card). Below 1024 px it all stacks. The
 * one place that holds what the visitor picked: the parts shown alone (several at once), the one under the pointer, the shown size, and a
 * filament per part (the view shows it; `children` read it through useWishes, the Rückmeldung card to send it).
 */
export function ModelReview({
  src,
  label,
  facts,
  figures = null,
  printPending = false,
  drawings,
  drawingCount = 0,
  filaments = [],
  children,
}: {
  src: string;
  label: string;
  facts: Facts;
  /** The Druck card's figures (beside Maße), and whether the slicer is still working them out. */
  figures?: NamedFigures | null;
  printPending?: boolean;
  /** The drawings, in a tab beside the 3D model (none: no tabs), and how many. */
  drawings?: ReactNode;
  drawingCount?: number;
  /** The operator's filaments on offer: a picker per part when there are any. */
  filaments?: readonly CustomerFilament[];
  children: ReactNode;
}) {
  const t = useCopy().customer;
  const [focused, setFocused] = useState<ReadonlySet<string>>(NONE);
  const [hovered, setHovered] = useState<string | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [picked, setPicked] = useState<ReadonlyMap<string, string>>(new Map());
  const [volumes, setVolumes] = useState<ReadonlyMap<string, number> | null>(null);
  const labels = usePartLabels(facts);
  const colours = useMemo(() => {
    const byId = new Map(filaments.map((f) => [f.id, f.color]));
    return new Map([...picked].flatMap(([part, id]) => (byId.has(id) ? [[part, byId.get(id)!] as const] : [])));
  }, [picked, filaments]);
  const wishes = useMemo(
    () => ({
      filaments,
      picked,
      labels,
      pick: (part: string, id: string | null) =>
        setPicked((p) => {
          const next = new Map(p);
          if (id) next.set(part, id);
          else next.delete(part);
          return next;
        }),
    }),
    [filaments, picked, labels],
  );
  // What is shown alone, in the list's order: "Box + Deckel", or "4 Teile" past three.
  const shown = facts.parts.filter((p) => focused.has(p.key)).map((p) => labels.get(p.key) ?? p.key);
  const scope = shown.length === 0 ? null : shown.length <= 3 ? shown.join(" + ") : t.focusBar.several(shown.length);
  const stage = (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <ModelViewer
        key={src}
        src={src}
        label={label}
        facts={facts}
        focused={focused}
        hovered={hovered}
        colours={colours}
        size={size}
        onSize={setSize}
        onVolumes={setVolumes}
        focusLabel={scope}
        onWhole={() => setFocused(NONE)}
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Dimensions size={size} scope={scope} plates={platesShown(facts, focused)} />
        <PrintFigures figures={figures} pending={printPending} facts={facts} volumes={volumes} />
      </div>
    </div>
  );
  // The parts stand beside the view they act on, from its top edge; they stay in sight while Maße and Druck scroll.
  const view =
    facts.parts.length > 0 ? (
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
        {stage}
        <aside className="min-w-0 lg:sticky lg:top-4">
          <PartsList
            facts={facts}
            labels={labels}
            focused={focused}
            onFocus={(key) =>
              setFocused((f) => {
                const next = new Set(f);
                if (!next.delete(key)) next.add(key);
                return next;
              })
            }
            onHover={setHovered}
          />
        </aside>
      </div>
    ) : (
      stage
    );
  return (
    <WishesProvider value={wishes}>
      <div className="grid grid-cols-1 gap-5">
        {drawings ? <ReviewTabs model={view} drawings={drawings} count={drawingCount} /> : view}
        {children}
      </div>
    </WishesProvider>
  );
}
