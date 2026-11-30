"use client";
// The kit's account cards (next-app-kit-ui), over preview's server actions.
import { Assistants, Passkeys, Sessions, Tokens } from "next-app-kit-ui";
import type { AccountData } from "next-app-kit/account";
import { AccountWords } from "@/components/AccountWords";
import { createToken, endConnection, refreshAccount, revokeToken } from "../actions";

type Place = { lang: string; timeZone: string };

export function ApiTokens({ tokens, endpoint, ...place }: Place & { tokens: AccountData["tokens"]; endpoint: string }) {
  return (
    <AccountWords {...place}>
      <Tokens account={{ tokens }} actions={{ createToken, revokeToken }} endpoint={endpoint} />
    </AccountWords>
  );
}

/** How the person signs in, where they are signed in (and the way out), and which assistants act in their name. */
export function Account({ account, endpoint, signInPage, ...place }: Place & { account: AccountData; endpoint: string; signInPage: string }) {
  const actions = { endConnection, refresh: refreshAccount };
  return (
    <AccountWords {...place}>
      <div className="grid items-start gap-x-10 lg:grid-cols-2">
        <Passkeys account={account} actions={actions} />
        <Assistants account={account} actions={actions} endpoint={endpoint} />
        <Sessions account={account} actions={actions} signInPage={signInPage} />
      </div>
    </AccountWords>
  );
}
