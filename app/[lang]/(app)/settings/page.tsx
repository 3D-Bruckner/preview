import type { Metadata } from "next";
import { listApiTokens } from "next-app-kit/tokens";
import { listFilaments, listMessageTemplates } from "@/backend";
import { requirePerson } from "@/app/_lib/signin";
import { runtime } from "@/app/_lib/runtime";
import { copyFor } from "@/components/copy";
import { formatDay, formatWhen } from "@/components/format";
import { ui } from "@/components/ui";
import { Filaments } from "./Filaments";
import { Messages } from "./Messages";
import { SignOut } from "./SignOut";
import { Tokens } from "./Tokens";

export async function generateMetadata({ params }: PageProps<"/[lang]/settings">): Promise<Metadata> {
  return { title: copyFor((await params).lang).settings.title };
}

// The filaments customers can pick (backend/filaments.ts), the texts their link is sent with (backend/messages.ts), and the API tokens (made, listed with their last use, revoked; a new one shown once), the kit's.
export default async function SettingsPage({ params }: PageProps<"/[lang]/settings">) {
  const person = await requirePerson("/settings");
  const lang = (await params).lang;
  const t = copyFor(lang).settings;
  // The dev user is no Better Auth user and has no tokens.
  const tokens = person.id.startsWith("dev:") ? [] : await listApiTokens(await runtime().auth(), person.id);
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
        <Tokens
          tokens={tokens.map((k) => ({
            id: k.id,
            name: k.name,
            scope: k.scope,
            lastUsed: k.last_used_at ? formatWhen(lang, k.last_used_at) : null,
            expires: k.expires_at ? formatDay(lang, k.expires_at) : null,
          }))}
        />
      </div>
      <div id="messages" className="scroll-mt-4">
        <Messages
          messages={listMessageTemplates(runtime()).map((m) => {
            const standard = copyFor(m.language).admin.customer;
            return {
              language: m.language,
              channel: m.channel,
              subject: m.subject ?? standard.shareSubject,
              text: m.text ?? standard.shareText,
              own: m.text !== null,
            };
          })}
        />
      </div>
      {/* The dev user has no session to end. */}
      {!person.id.startsWith("dev:") && <SignOut />}
    </>
  );
}
