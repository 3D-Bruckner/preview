"use client";
import { startTransition, useActionState, useState, useTransition } from "react";
import { CategoryField } from "@/components/CategoryField";
import { useCopy } from "@/components/CopyProvider";
import { ConfirmDialog, Dialog } from "@/components/Dialog";
import { CopyIcon, DeleteIcon, EditIcon } from "@/components/icons";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { removeModel, saveModel, type Result } from "../../actions";

// The pencil by the model's title: the title, the description the customer sees under it and the category, in a dialog that closes once saved. From it
// the model is deleted too, after a question that says what goes with it.
export function EditModel({
  model,
  categories,
  versions,
  feedback,
}: {
  model: { id: string; title: string; description: string; category: string };
  categories: string[];
  versions: number;
  feedback: number;
}) {
  const t = useCopy();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [removed, setRemoved] = useState<Result | null>(null);
  const [removing, start] = useTransition();
  const [result, submit, pending] = useActionState(async (prev: Result | null, fd: FormData) => {
    const r = await saveModel(prev, fd);
    // Together with the refreshed page, so the dialog opens on what is stored (as in ModelOrder).
    if (r.ok) startTransition(() => setOpen(false));
    return r;
  }, null);
  return (
    <>
      <button type="button" aria-label={t.admin.model.edit} title={t.admin.model.edit} onClick={() => setOpen(true)} className={`${ui.icon} size-9 shrink-0`}>
        <EditIcon aria-hidden="true" className={ui.iconSize} />
      </button>
      <Dialog open={open} title={t.admin.model.edit} onClose={() => setOpen(false)}>
        <form action={submit} className="mt-4 space-y-3">
          <input type="hidden" name="id" value={model.id} />
          <label className="block">
            <span className={ui.label}>{t.admin.customer.modelTitle}</span>
            <input name="title" required maxLength={160} defaultValue={model.title} className={ui.input} />
          </label>
          <label className="block">
            <span className={ui.label}>{t.admin.customer.modelDescription}</span>
            <textarea name="description" rows={3} maxLength={4000} defaultValue={model.description} className={ui.input} />
            <span className={ui.hint}>{t.admin.customer.modelDescriptionHint}</span>
          </label>
          <CategoryField categories={categories} value={model.category} />
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setAsking(true);
              }}
              className={`${ui.danger} mr-auto`}
            >
              <DeleteIcon aria-hidden="true" className={ui.iconSize} />
              {t.admin.model.remove}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={ui.secondary}>
              {t.common.cancel}
            </button>
            <button type="submit" disabled={pending} className={ui.button}>
              {t.admin.customer.save}
            </button>
          </div>
          {result && !result.ok && <Notice result={result} />}
        </form>
      </Dialog>
      <ConfirmDialog
        open={asking}
        title={t.admin.model.removeModelTitle(model.title)}
        text={
          <>
            <p>{t.admin.model.removeModelConfirm(versions, feedback)}</p>
            <Notice result={removed} />
          </>
        }
        confirm={t.admin.model.remove}
        cancel={t.common.cancel}
        busy={removing}
        onClose={() => {
          setAsking(false);
          setRemoved(null);
        }}
        onConfirm={() => start(async () => setRemoved(await removeModel(model.id)))}
      />
    </>
  );
}

// Link kopieren for the model's own link (the customer's link, opened at this model).
export function CopyModelLink({ url }: { url: string }) {
  const t = useCopy().admin;
  const [result, setResult] = useState<Result | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(url).then(
            () => setResult({ ok: true, message: t.customer.copied }),
            () => setResult({ ok: false, error: t.customer.copyFailed }),
          )
        }
        className={`${ui.button} min-h-10 px-3 text-sm`}
      >
        <CopyIcon aria-hidden="true" className={ui.iconSize} />
        {t.model.copyLink}
      </button>
      <Notice result={result} />
    </span>
  );
}
