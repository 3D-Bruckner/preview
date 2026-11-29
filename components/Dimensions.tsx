"use client";
import { Card } from "@/components/Card";
import { useCopy, useLocale } from "@/components/CopyProvider";
import { formatMm } from "@/components/format";
import type { Size } from "@/components/viewer/scene";

/**
 * The Maße card: width, depth and height of what the view shows; `scope` names the focused part (null: the whole model). What lies on
 * several `plates` has no one size (they lie side by side only in the view): the card asks to pick parts of one plate instead.
 */
export function Dimensions({ size, scope, plates = 0 }: { size: Size | null; scope: string | null; plates?: number }) {
  const t = useCopy().customer.dims;
  const lang = useLocale();
  const rows = [
    [t.width, size?.x],
    [t.depth, size?.y],
    [t.height, size?.z],
  ] as const;
  return (
    <Card id="dims" title={t.title} aside={scope ?? (plates > 1 ? t.plates(plates) : t.whole)}>
      {plates > 1 ? (
        <p className="px-4 py-3 text-sm text-muted">{t.pick}</p>
      ) : (
        <dl className="grid grid-cols-3 tabular">
          {rows.map(([label, mm]) => (
            <div key={label} className="border-l border-border px-4 py-3 first:border-l-0">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tracking-tight">
                {mm === undefined ? "–" : formatMm(mm, lang)} <small className="text-xs font-normal text-muted">{t.mm}</small>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
