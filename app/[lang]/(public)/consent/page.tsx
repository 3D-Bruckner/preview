import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { consentView } from "next-app-kit/account";
import { ConsentPage } from "next-app-kit-ui";
import { runtime } from "@/app/_lib/runtime";
import { SIGN_IN_PAGE } from "@/backend";
import { AccountWords } from "@/components/AccountWords";
import { copyFor } from "@/components/copy";

// The consent page (openAuth's pages.consent), where an MCP client's or a script's OAuth sign-in asks the person: the kit's, in preview's
// words and look.
export async function generateMetadata({ params }: PageProps<"/[lang]/consent">): Promise<Metadata> {
  return { title: copyFor((await params).lang).consent.title };
}

export default async function Page({ params, searchParams }: PageProps<"/[lang]/consent">) {
  // Headers first: reading them makes the page render per request, so `next build` never opens the app.
  const h = await headers();
  const rt = runtime();
  const r = await consentView(h, await searchParams, { auth: await rt.auth(), signInPage: SIGN_IN_PAGE });
  if ("redirect" in r) redirect(r.redirect);
  return (
    <div className="mx-auto max-w-sm">
      <AccountWords lang={(await params).lang}>
        <ConsentPage appName={rt.config.brand.name} view={r.view} />
      </AccountWords>
    </div>
  );
}
