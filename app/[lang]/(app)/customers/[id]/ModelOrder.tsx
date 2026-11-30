"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useCopy } from "@/components/CopyProvider";
import { Dialog } from "@/components/Dialog";
import { DragIcon, MoveDownIcon, MoveUpIcon, OrderIcon } from "@/components/icons";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { saveModelOrder, type Result } from "../../actions";

type Item = { id: string; title: string; category: string | null };

// The order the customer sees their models in: a dialog with all of them, dragged with a mouse or moved with the arrow buttons (which a
// finger and the keyboard reach), saved together.
export function ModelOrder({ customerId, models }: { customerId: string; models: Item[] }) {
  const t = useCopy();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${ui.secondary} min-h-9 px-3 text-sm`}>
        <OrderIcon aria-hidden="true" className={ui.iconSize} />
        {t.admin.customer.order}
      </button>
      <Dialog wide open={open} title={t.admin.customer.order} onClose={() => setOpen(false)}>
        {/* Mounted with the dialog, so it opens on the stored order each time. */}
        {open && <Order customerId={customerId} models={models} onDone={() => setOpen(false)} />}
      </Dialog>
    </>
  );
}

function Order({ customerId, models, onDone }: { customerId: string; models: Item[]; onDone: () => void }) {
  const t = useCopy();
  const [list, setList] = useState(models);
  const [dragged, setDragged] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [saving, start] = useTransition();
  // The button that moved a row: moving its element drops the focus, so it is given back.
  const pressed = useRef<HTMLElement | null>(null);
  useEffect(() => {
    pressed.current?.focus();
    pressed.current = null;
  }, [list]);

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= list.length) return;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    setList(next);
    setSaid(t.admin.customer.moved(item!.title, to + 1, list.length));
  }
  const arrow = (i: number, by: -1 | 1) => {
    const m = list[i]!;
    const Icon = by < 0 ? MoveUpIcon : MoveDownIcon;
    const end = i + by < 0 || i + by >= list.length;
    return (
      <button
        type="button"
        aria-label={by < 0 ? t.admin.customer.moveUp(m.title) : t.admin.customer.moveDown(m.title)}
        aria-disabled={end}
        onClick={(e) => {
          pressed.current = end ? null : e.currentTarget;
          move(i, i + by);
        }}
        className={`${ui.icon} shrink-0 aria-disabled:opacity-40`}
      >
        <Icon aria-hidden="true" className={ui.iconSize} />
      </button>
    );
  };
  return (
    <>
      <p className="text-sm text-muted">{t.admin.customer.orderHint}</p>
      <ol className="mt-3 max-h-[55dvh] divide-y divide-border overflow-y-auto rounded-md border border-border">
        {list.map((m, i) => (
          <li
            key={m.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", m.title);
              setDragged(m.id);
            }}
            onDragOver={(e) => {
              if (dragged === null) return;
              e.preventDefault();
              move(
                list.findIndex((x) => x.id === dragged),
                i,
              );
            }}
            onDrop={(e) => e.preventDefault()}
            onDragEnd={() => setDragged(null)}
            className={`flex cursor-grab items-center gap-2 px-2 py-1.5 ${dragged === m.id ? "bg-surface" : "bg-paper"}`}
          >
            <DragIcon aria-hidden="true" className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{m.title}</span>
              {m.category && <span className="block truncate text-sm text-muted">{m.category}</span>}
            </span>
            {arrow(i, -1)}
            {arrow(i, 1)}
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
              const ids = list.map((m) => m.id);
              const r = await saveModelOrder(customerId, ids).catch((): Result => ({ ok: false, error: t.admin.refused.other }));
              if (r.ok) onDone();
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
