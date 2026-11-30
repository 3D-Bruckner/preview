import type { Metadata } from "next";
import { headers } from "next/headers";
import { accountData } from "next-app-kit/account";
import { listFilaments, listMessageTemplates, SIGN_IN_PAGE } from "@/backend";
import { requirePerson } from "@/app/_lib/signin";
import { runtime } from "@/app/_lib/runtime";
import { copyFor } from "@/components/copy";
import { ui } from "@/components/ui";
import { Account, ApiTokens } from "./Account";
import { Filaments } from "./Filaments";
import { Messages } from "./Messages";

export async function generateMetadata({ params }: PageProps<"/[lang]/settings">): Promise<Metadata> {
  return { title: copyFor((await params).lang).settings.title };
}

// The filaments customers can pick (backend/filaments.ts), the message templates (backend/messages.ts), the API tokens (made, listed with their last use, revoked; a new one shown once) and the
// person's passkeys, assistants and sign-ins, the kit's.
export default async function SettingsPage({ params }: PageProps<"/[lang]/settings">) {
  await requirePerson("/settings");
  const lang = (await params).lang;
  const t = copyFor(lang).settings;
  // Null for the dev user: no Better Auth user, so no tokens, passkeys or sessions. It opens with a session of any age.
  const account = await accountData(await headers(), await runtime().auth());
  const { publicUrl } = runtime().config;
  const place = { lang, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  return (
    <>
      <h1 className={ui.h1}>{t.title}</h1>
      {/* Side by side on a desktop, the filaments first: they are what changes. */}
      <div className="grid items-start gap-x-10 lg:grid-cols-2">
        <Filaments
          filaments={listFilaments(runtime()).map((f) => ({
            id: f.id,
            name: f.name,
            material: f.material,
            color: f.color,
            available: f.available,
            position: f.position,
          }))}
        />
        <ApiTokens tokens={account?.tokens ?? []} endpoint={`${publicUrl}/api/v1`} {...place} />
      </div>
      <div id="messages" className="scroll-mt-4">
        <Messages messages={listMessageTemplates(runtime()).map(({ id, name, subject, text }) => ({ id, name, subject, text }))} />
      </div>
      {account && <Account account={account} endpoint={`${publicUrl}/mcp`} signInPage={SIGN_IN_PAGE} {...place} />}
    </>
  );
}
