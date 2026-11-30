"use client";
// The kit's sign-in form, consent page and account cards (next-app-kit-ui) in preview's words and look.
import { AccountLook, type AccountTexts } from "next-app-kit-ui";
import type { ReactNode } from "react";
import { useCopy } from "./CopyProvider";
import type { Copy } from "./copy";
import { ui } from "./ui";

const LOOK = {
  heading: "mb-2 text-xl font-semibold",
  panel: "mt-8",
  title: ui.h2,
  intro: "mt-1 text-sm text-muted",
  list: "mt-4 divide-y divide-border rounded-md border border-border empty:hidden",
  row: "flex items-center justify-between gap-3 p-3",
  detail: "block text-sm text-muted",
  fields: "mt-4 flex flex-wrap items-end gap-3",
  label: "block text-sm font-medium",
  field: ui.input,
  button: ui.secondary,
  primary: ui.button,
  link: "text-sm underline",
  note: "mt-2 text-muted",
  error: "mt-4 rounded-md border border-danger p-3 text-danger",
  token: "mt-4 rounded-md border-2 border-accent p-3 [&_code]:mt-2 [&_code]:block [&_code]:font-mono [&_code]:text-sm [&_code]:break-all",
  stack: "mt-4 flex flex-col gap-3",
  dialog: "m-auto w-[calc(100%-2rem)] max-w-md rounded-md border border-border bg-paper p-5 text-ink",
  body: "mt-3",
  actions: "mt-5 flex justify-end gap-3",
  cancel: ui.secondary,
  confirm: ui.danger,
};

function texts(t: Copy): Partial<AccountTexts> {
  const { signIn: s, consent: c, common } = t;
  const k = t.settings.tokens;
  return {
    failed: common.failed,
    signedOut: common.signedOut,
    signIn: s.title,
    signInIntro: () => s.intro,
    signInForAssistant: () => s.intro,
    email: s.email,
    sendCode: s.sendCode,
    codeSent: s.sent,
    code: s.code,
    checkCode: s.checkCode,
    wrongCode: s.wrongCode,
    otherAddress: s.otherAddress,
    withProvider: s.viaProvider,
    fallback: () => s.or,
    mailNotSent: s.mailNotSent,
    refused: (provider, code) =>
      code === "email_not_allowed" || code === "email_not_verified"
        ? s.refused[code]
        : code === "INVALID_TOKEN"
          ? s.refused.link
          : provider
            ? s.refused.byProvider(provider)
            : s.refused.other,
    consentTitle: c.title,
    consentUnknown: c.unknownClient,
    consentWants: (client, email) => `${c.asks(client, email)} ${c.recorded}`,
    allow: c.allow,
    deny: c.deny,
    consentFailed: c.failed,
    cancel: common.cancel,
    tokensTitle: k.heading,
    tokensIntro: () => k.intro,
    tokensNone: k.none,
    tokenName: k.name,
    tokenScope: k.scope,
    tokenScopes: k.scopes,
    tokenDays: k.expiry,
    tokenDaysOf: (d) => k.expiries[String(d) as keyof typeof k.expiries],
    tokenForever: k.expiries.never,
    tokenUsed: (at) => k.lastUsed(at),
    tokenUnused: k.lastUsed(null),
    tokenEnds: (at) => k.expires(at),
    tokenCreate: k.create,
    tokenOnce: k.copyHint,
    revoke: k.revokeShort,
    revokeOf: k.revoke,
    revokeConfirm: k.revokeConfirm,
  };
}

/** `timeZone` is the instance's (TZ), handed down by the page: the browser's may differ. */
export function AccountWords({ lang, timeZone, children }: { lang: string; timeZone?: string; children: ReactNode }) {
  return (
    <AccountLook lang={lang} timeZone={timeZone} look={LOOK} texts={texts(useCopy())}>
      {children}
    </AccountLook>
  );
}
