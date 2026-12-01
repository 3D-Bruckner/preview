"use client";
import { startTransition, useState, useTransition } from "react";
import { useCopy } from "@/components/CopyProvider";
import { Dialog } from "@/components/Dialog";
import { DragIcon, EditIcon, MoveDownIcon, MoveUpIcon } from "@/components/icons";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { saveDrawings, type Result } from "../../actions";

type Drawing = { id: string; kind: "png" | "svg" | "pdf"; text: string | null };
type Props = {
  versionId: string;
  number: number;
  drawings: Drawing[];
  /** The version before with texts, whose texts can be taken over: a new version's drawings start without. */
  before: { number: number; texts: (string | null)[] } | null;
};

// A version's drawings in a dialog: a text for each, and their order, dragged by the handle (a text must stay selectable) or moved with the
// arrow buttons; saved together.
export function DrawingsEditor(props: Props) {
  const t = useCopy().admin.model;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`${t.editDrawings}: ${useCopy().admin.customer.version(props.number)}`}
        onClick={() => setOpen(true)}
        className={`${ui.secondary} min-h-9 px-3 text-sm`}
      >
        <EditIcon aria-hidden="true" className={ui.iconSize} />
        {t.editDrawings}
      </button>
      <Dialog wide open={open} title={t.editDrawings} onClose={() => setOpen(false)}>
        {/* Mounted with the dialog, so it opens on what is stored each time. */}
        {open && <Editor {...props} onDone={() => setOpen(false)} />}
      </Dialog>
    </>
  );
}

function Editor({ versionId, number, drawings, before, onDone }: Props & { onDone: () => void }) {
  const t = useCopy();
  const m = t.admin.model;
  // `n`, the number it opened with, names a drawing while it is moved about.
  const [list, setList] = useState(() => drawings.map((d, i) => ({ id: d.id, kind: d.kind, text: d.text ?? "", n: i + 1 })));
  const [dragged, setDragged] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [saving, start] = useTransition();
  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= list.length) return;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    setList(next);
    setSaid(m.drawingMoved(item!.n, to + 1, list.length));
  }
  const arrow = (i: number, by: -1 | 1) => {
    const Icon = by < 0 ? MoveUpIcon : MoveDownIcon;
    return (
      <button
        type="button"
        aria-label={by < 0 ? m.drawingUp(list[i]!.n) : m.drawingDown(list[i]!.n)}
        aria-disabled={i + by < 0 || i + by >= list.length}
        onClick={() => move(i, i + by)}
        className={`${ui.icon} shrink-0 aria-disabled:opacity-40`}
      >
        <Icon aria-hidden="true" className={ui.iconSize} />
      </button>
    );
  };
  // By place, into empty texts only: nothing written here is lost, and nothing is stored before Save.
  const takeable = before !== null && list.some((d, i) => d.text.trim() === "" && before.texts[i]);
  return (
    <>
      <p className="text-sm text-muted">{m.drawingsHint}</p>
      <p className="text-sm text-muted">{m.markdownHint}</p>
      {takeable && (
        <button
          type="button"
          onClick={() => setList(list.map((d, i) => (d.text.trim() === "" ? { ...d, text: before.texts[i] ?? "" } : d)))}
          className={`${ui.secondary} mt-2 min-h-9 px-3 text-sm`}
        >
          {m.takeTexts(before.number)}
        </button>
      )}
      <ol className="mt-3 max-h-[55dvh] divide-y divide-border overflow-y-auto rounded-md border border-border">
        {list.map((d, i) => (
          <li
            key={d.id}
            onDragOver={(e) => {
              if (dragged === null) return;
              e.preventDefault();
              move(
                list.findIndex((x) => x.id === dragged),
                i,
              );
            }}
            onDrop={(e) => e.preventDefault()}
            className={`flex flex-wrap items-start gap-2 p-2 sm:flex-nowrap ${dragged === d.id ? "bg-surface" : "bg-paper"}`}
          >
            <span
              data-handle
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", m.drawingOf(d.n, number));
                setDragged(d.id);
              }}
              onDragEnd={() => setDragged(null)}
              className="flex h-11 shrink-0 cursor-grab items-center text-muted"
            >
              <DragIcon aria-hidden="true" className="size-4" />
            </span>
            {d.kind === "pdf" ? (
              <span className="flex size-24 shrink-0 items-center justify-center rounded-md border border-border text-sm text-muted">
                {t.customer.pdf(d.n)}
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- a private file behind the session; an SVG must stay an <img>
              <img
                src={`/api/versions/${versionId}/drawings/${d.id}`}
                alt={m.drawingOf(d.n, number)}
                draggable={false}
                className="size-24 shrink-0 rounded-md border border-border bg-white object-contain"
              />
            )}
            <label className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
              <span className="sr-only">{m.drawingText(d.n)}</span>
              {/* 4000: the backend's DRAWING_TEXT_MAX. */}
              <textarea
                rows={3}
                maxLength={4000}
                value={d.text}
                onChange={(e) => setList(list.map((x) => (x.id === d.id ? { ...x, text: e.target.value } : x)))}
                className={`${ui.input} mt-0`}
              />
            </label>
            <span className="ml-auto flex gap-1 sm:flex-col">
              {arrow(i, -1)}
              {arrow(i, 1)}
            </span>
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {said}
      </p>
      <div className="mt-4 flex justify-end gap-3">
        <button type="button" onClick={onDone} className={ui.secondary}>
          {t.common.cancel}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            start(async () => {
              const r = await saveDrawings(
                versionId,
                list.map((d) => ({ id: d.id, text: d.text })),
              ).catch((): Result => ({ ok: false, error: t.admin.refused.other }));
              // Together with the refreshed page: opened again before that, the dialog would start from the old one and save over this.
              if (r.ok) startTransition(onDone);
              else setResult(r);
            })
          }
          className={ui.button}
        >
          {t.admin.customer.save}
        </button>
      </div>
      <Notice result={result} />
    </>
  );
}
