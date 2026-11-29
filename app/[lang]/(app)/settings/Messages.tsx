"use client";
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { useCopy } from "@/components/CopyProvider";
import { MailIcon } from "@/components/icons";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { saveMessage } from "../actions";

/** One template as the form shows it: the operator's own text, or the app's default (`own` false). */
export type MessageItem = { language: "de" | "en"; channel: "whatsapp" | "mail"; subject: string; text: string; own: boolean };

// The texts a customer is sent their link with (backend/messages.ts): one per language and channel, each saved on its own or put back to
// the default.
export function Messages({ messages }: { messages: MessageItem[] }) {
  const t = useCopy().settings.messages;
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="mt-8">
      <h2 id={headingId} className={`${ui.h2} flex items-center gap-2`}>
        <MailIcon aria-hidden="true" className={ui.iconSize} />
        {t.heading}
      </h2>
      <p className="mt-1 text-sm text-muted">{t.intro}</p>
      <div className="mt-4 grid items-start gap-x-10 gap-y-6 lg:grid-cols-2">
        {messages.map((m) => (
          <MessageForm key={`${m.language} ${m.channel}`} message={m} />
        ))}
      </div>
    </section>
  );
}

function MessageForm({ message: m }: { message: MessageItem }) {
  const t = useCopy().settings.messages;
  const title = `${t.channels[m.channel]} · ${t.languages[m.language]}`;
  const [result, save, pending] = useActionState(saveMessage, null);

  // Not the form's action: React empties a form back to its defaults after one, and a refused text would be lost.
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => save(fd));
  }

  return (
    <form onSubmit={submit} aria-label={title} className="space-y-3 rounded-md border border-border p-4">
      <h3 className="font-semibold">{title}</h3>
      <input type="hidden" name="language" value={m.language} />
      <input type="hidden" name="channel" value={m.channel} />
      {/* Keyed by what is stored, so the fields show the default again after a reset. */}
      <div key={[m.own, m.subject, m.text].join("\n")} className="space-y-3">
        {m.channel === "mail" && (
          <label className="block">
            <span className={ui.label}>{t.subject}</span>
            <input name="subject" required maxLength={150} defaultValue={m.subject} className={ui.input} />
          </label>
        )}
        <label className="block">
          <span className={ui.label}>{t.text}</span>
          <textarea name="text" required maxLength={2000} rows={5} defaultValue={m.text} className={ui.input} />
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={ui.secondary}>
          {t.save}
        </button>
        {m.own && (
          <button type="submit" name="reset" value="1" formNoValidate disabled={pending} className={ui.danger}>
            {t.reset}
          </button>
        )}
      </div>
      <Notice result={result} />
    </form>
  );
}
