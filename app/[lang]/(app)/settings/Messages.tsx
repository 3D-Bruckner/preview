"use client";
import { startTransition, useActionState, useId, useState, useTransition, type FormEvent } from "react";
import { useCopy } from "@/components/CopyProvider";
import { ConfirmDialog } from "@/components/Dialog";
import { DeleteIcon, MailIcon } from "@/components/icons";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { removeMessage, saveMessage, type Result } from "../actions";

export type MessageItem = { id: string; name: string; subject: string; text: string };

// The operator's message templates (backend/messages.ts): a dropdown of them and "new template", and the picked one's name, subject and text
// to edit, save or delete.
export function Messages({ messages }: { messages: MessageItem[] }) {
  const t = useCopy().settings.messages;
  const cancel = useCopy().common.cancel;
  const headingId = useId();
  const [picked, setPicked] = useState(messages[0]?.id ?? "");
  const [removing, setRemoving] = useState(false);
  const [notice, setNotice] = useState<Result | null>(null);
  const [busy, start] = useTransition();
  // What was picked may be gone (deleted, also elsewhere): then it is a new one.
  const current = messages.find((m) => m.id === picked) ?? null;
  const [, save, saving] = useActionState(async (_: Result | null, fd: FormData) => {
    const r = await saveMessage(fd);
    if (r.ok && r.id) setPicked(r.id);
    setNotice(r);
    return r;
  }, null);

  // Not the form's action: React empties a form back to its defaults after one, and a refused text would be lost.
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => save(fd));
  }

  return (
    <section aria-labelledby={headingId} className="mt-8 max-w-2xl">
      <h2 id={headingId} className={`${ui.h2} flex items-center gap-2`}>
        <MailIcon aria-hidden="true" className={ui.iconSize} />
        {t.heading}
      </h2>
      <p className="mt-1 text-sm text-muted">{t.intro}</p>
      <label className="mt-4 block">
        <span className={ui.label}>{t.template}</span>
        <select
          value={current?.id ?? ""}
          onChange={(e) => {
            setPicked(e.target.value);
            setNotice(null);
          }}
          className={ui.input}
        >
          {messages.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
          <option value="">{t.add}</option>
        </select>
      </label>
      <form key={current?.id ?? ""} onSubmit={submit} aria-labelledby={headingId} className="mt-3 space-y-3">
        <input type="hidden" name="id" value={current?.id ?? ""} />
        <label className="block">
          <span className={ui.label}>{t.name}</span>
          <input name="name" required maxLength={60} defaultValue={current?.name} className={ui.input} />
        </label>
        <label className="block">
          <span className={ui.label}>{t.subject}</span>
          <input name="subject" maxLength={150} defaultValue={current?.subject} className={ui.input} />
        </label>
        <label className="block">
          <span className={ui.label}>{t.text}</span>
          <textarea name="text" required maxLength={2000} rows={7} defaultValue={current?.text} className={ui.input} />
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={saving} className={ui.button}>
            {t.save}
          </button>
          {current && (
            <button type="button" disabled={busy} onClick={() => setRemoving(true)} className={ui.danger}>
              <DeleteIcon aria-hidden="true" className={ui.iconSize} />
              {t.remove}
            </button>
          )}
        </div>
      </form>
      <div className="mt-3">
        <Notice result={notice} />
      </div>
      <ConfirmDialog
        open={removing && current !== null}
        title={t.remove}
        text={<p>{t.removeConfirm(current?.name ?? "")}</p>}
        confirm={t.remove}
        cancel={cancel}
        busy={busy}
        onClose={() => setRemoving(false)}
        onConfirm={() => {
          const id = current!.id;
          setRemoving(false);
          start(async () => {
            const r = await removeMessage(id);
            if (r.ok) setPicked(messages.find((m) => m.id !== id)?.id ?? "");
            setNotice(r);
          });
        }}
      />
    </section>
  );
}
