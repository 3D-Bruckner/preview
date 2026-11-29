"use client";
import Link from "next/link";
import { useState } from "react";
import { useCopy } from "@/components/CopyProvider";
import { ChatIcon, MailIcon } from "@/components/icons";
import { ui } from "@/components/ui";

/** A template with this customer's name and link filled in. */
export type Message = { id: string; name: string; subject: string; text: string };

// What is sent to the customer: a template picked from the dropdown fills the subject and the text, both free to edit for this one message,
// and WhatsApp and Mail open with what stands there. preview sends nothing and keeps nothing of it.
export function SendMessage({ name, messages }: { name: string; messages: Message[] }) {
  const c = useCopy().admin.customer;
  const [picked, setPicked] = useState(messages[0]!.id);
  const [subject, setSubject] = useState(messages[0]!.subject);
  const [text, setText] = useState(messages[0]!.text);
  const small = `${ui.secondary} min-h-9 px-3 text-sm`;

  function pick(id: string) {
    const m = messages.find((x) => x.id === id)!;
    setPicked(id);
    setSubject(m.subject);
    setText(m.text);
  }

  return (
    <div className="mt-4 space-y-3 text-sm">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label className="block min-w-0 flex-1">
          <span className={ui.label}>{c.template}</span>
          <select value={picked} onChange={(e) => pick(e.target.value)} className={ui.input}>
            {messages.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <Link href="/settings#messages" className="py-3 underline underline-offset-3">
          {c.editMessages}
        </Link>
      </div>
      <label className="block">
        <span className={ui.label}>{c.mailSubject}</span>
        <input value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} className={ui.input} />
      </label>
      <label className="block">
        <span className={ui.label}>{c.message}</span>
        <textarea value={text} rows={7} onChange={(e) => setText(e.target.value)} className={ui.input} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{c.sendTo(name)}</span>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={small}>
          <ChatIcon aria-hidden="true" className={ui.iconSize} />
          {c.whatsApp}
        </a>
        <a href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replaceAll("\n", "\r\n"))}`} className={small}>
          <MailIcon aria-hidden="true" className={ui.iconSize} />
          {c.mail}
        </a>
      </div>
    </div>
  );
}
