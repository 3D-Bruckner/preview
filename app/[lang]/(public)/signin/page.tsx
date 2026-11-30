import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signInView } from "next-app-kit/account";
import { SignInPage } from "next-app-kit-ui";
import { runtime } from "@/app/_lib/runtime";
import { SIGN_IN_PAGE } from "@/backend";
import { AccountWords } from "@/components/AccountWords";
import { copyFor } from "@/components/copy";

// The sign-in page, at /signin (openAuth's pages.signIn): the kit's, in preview's words and look.
export async function generateMetadata({ params }: PageProps<"/[lang]/signin">): Promise<Metadata> {
  return { title: copyFor((await params).lang).signIn.title };
}

export default async function Page({ params, searchParams }: PageProps<"/[lang]/signin">) {
  // Headers first: reading them makes the page render per request, so `next build` never opens the app.
  const h = await headers();
  const rt = runtime();
  const r = await signInView(h, await searchParams, { auth: await rt.auth(), signIn: rt.signIn, signInPage: SIGN_IN_PAGE });
  if ("redirect" in r) redirect(r.redirect);
  // The kit also offers passkeys, which preview has no page to add.
  const view = { ...r.view, methods: { ...r.view.methods, passkey: false } };
  return (
    <div className="mx-auto max-w-sm">
      <AccountWords lang={(await params).lang}>
        <SignInPage appName={rt.config.brand.name} view={view} />
      </AccountWords>
    </div>
  );
}
