import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { pagePerson } from "next-app-kit/next";
import { SIGN_IN_PAGE } from "@/backend";
import { runtime } from "./runtime";

// Who a page's request is from, or a redirect to the sign-in page, and who a server action's is (every action checks it itself): the kit's.
export const { requirePerson, actionPerson } = pagePerson({ person: (h) => runtime().person(h), signInPage: SIGN_IN_PAGE, headers, redirect });
