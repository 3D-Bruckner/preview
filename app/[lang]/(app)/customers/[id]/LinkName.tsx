"use client";
import { startTransition, startTransition, useActionState, useState, type FormEvent } from "react";
import { useCopy } from "@/components/CopyProvider";
import { Dialog } from "@/components/Dialog";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { nameCustomerLink, type Result } from "../../actions";

// Adresse ändern: a name of the operator's choice in place of the customer's link, in a dialog that says what that means (the old link
// stops working, anyone can guess the new one) and closes once saved.
export function LinkName({ customerId, base, name, onSaved }: { customerId: string; base: string; name: string | null; onSaved: (r: Result) => void }) {
  const t = useCopy();
  const c = t.admin.customer;
  const [open, setOpen] = useState(false);
  const [result, save, pending] = useActionState(async (prev: Result | null, fd: FormData) => {
    const r = await nameCustomerLink(prev, fd);
    if (r.ok) {
      startTransition(() => {
        setOpen(false);
        onSaved(r);
      });
      return null;
    }
    return r;
  }, null);

  // Not the form's action: React empties a form back to its defaults after one, and a refused name would be lost.
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => save(fd));
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-sm underline underline-offset-3">
        {c.changeName}
      </button>
      <Dialog open={open} title={c.changeName} onClose={() => setOpen(false)}>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <input type="hidden" name="id" value={customerId} />
          <label className="block">
            <span className={ui.label}>{c.linkName}</span>
            <span className="block text-sm break-all text-muted">{base}</span>
            <input
              name="name"
              required
              minLength={3}
              maxLength={31}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              defaultValue={name ?? ""}
              className={ui.input}
            />
            <span className={ui.hint}>{c.nameHint}</span>
          </label>
          <p>{c.nameWarning}</p>
          <div className="flex flex-wrap justify-end gap-3 pt-2">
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
    </>
  );
}
