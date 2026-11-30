"use client";
// The kit's token card (next-app-kit-ui), over preview's server actions.
import { Tokens as KitTokens } from "next-app-kit-ui";
import type { AccountData } from "next-app-kit/account";
import { AccountWords } from "@/components/AccountWords";
import { createToken, revokeToken } from "../actions";

export function Tokens({ tokens, endpoint, lang, timeZone }: { tokens: AccountData["tokens"]; endpoint: string; lang: string; timeZone: string }) {
  return (
    <AccountWords lang={lang} timeZone={timeZone}>
      <KitTokens account={{ tokens }} actions={{ createToken, revokeToken }} endpoint={endpoint} />
    </AccountWords>
  );
}
