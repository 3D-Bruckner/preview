"use client";
import { startTransition, useActionState, useState, useTransition } from "react";
import { useCopy } from "@/components/CopyProvider";
import { ConfirmDialog, Dialog } from "@/components/Dialog";
import { DeleteIcon, EditIcon } from "@/components/icons";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { removeCustomer, saveCustomer, type Result } from "../../actions";
import { CustomerFields } from "../../NewCustomer";

// The pencil by the customer's name: their name, note and the language their page opens in, in a dialog that closes once saved. From it the
// customer is deleted too, after a question that says what goes with them.
export function EditCustomer({ customer, models }: { models: number; customer: { id: string; name: string; note: string; language: string } }) {
  const t = useCopy();
  const c = t.admin.customer;
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [removed, setRemoved] = useState<Result | null>(null);
  const [removing, start] = useTransition();
  const [result, submit, pending] = useActionState(async (prev: Awaited<ReturnType<typeof saveCustomer>> | null, fd: FormData) => {
    const r = await saveCustomer(prev, fd);
    // Together with the refreshed page, so the dialog opens on what is stored (as in ModelOrder).
    if (r.ok) startTransition(() => setOpen(false));
    return r;
  }, null);
  return (
    <>
      <button type="button" aria-label={c.edit} title={c.edit} onClick={() => setOpen(true)} className={`${ui.icon} size-9 shrink-0`}>
        <EditIcon aria-hidden="true" className={ui.iconSize} />
      </button>
      <Dialog open={open} title={c.edit} onClose={() => setOpen(false)}>
        <form action={submit} className="mt-4 space-y-3">
          <input type="hidden" name="id" value={customer.id} />
          <CustomerFields name={customer.name} note={customer.note} language={customer.language} />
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
              {c.remove}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={ui.secondary}>
              {t.common.cancel}
            </button>
            <button type="submit" disabled={pending} className={ui.button}>
              {c.save}
            </button>
          </div>
          {result && !result.ok && <Notice result={result} />}
        </form>
      </Dialog>
      <ConfirmDialog
        open={asking}
        title={c.removeTitle(customer.name)}
        text={
          <>
            <p>{c.removeConfirm(models)}</p>
            <Notice result={removed} />
          </>
        }
        confirm={c.remove}
        cancel={t.common.cancel}
        busy={removing}
        onClose={() => {
          setAsking(false);
          setRemoved(null);
        }}
        onConfirm={() => start(async () => setRemoved(await removeCustomer(customer.id)))}
      />
    </>
  );
}
