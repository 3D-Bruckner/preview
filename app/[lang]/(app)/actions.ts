"use server";
// The web app's server actions: each checks who is asking, calls the domain through @/backend and answers in the page's language
// (proxy.ts's header). A refusal comes back as words for the person, never the domain's English message; the page is re-rendered after
// a change (refresh), so what it shows is what is stored.
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import * as account from "next-app-kit/account";
import type { ActionResult, NewToken, TokenResult } from "next-app-kit/account";
import {
  createCustomer,
  createMessageTemplate,
  createFilament,
  createModel,
  deleteCustomer,
  deleteFilament,
  deleteMessageTemplate,
  deleteModel,
  deleteVersion,
  listModels,
  orderModels,
  renameCategory,
  renewLink,
  resliceVersion,
  updateMessageTemplate,
  updateFilament,
  revokeLink,
  setLinkName,
  updateCustomer,
  updateDrawings,
  updateModel,
  type Language,
  type Outcome,
} from "@/backend";
import { actionPerson } from "@/app/_lib/signin";
import { runtime } from "@/app/_lib/runtime";
import { copyFor, LANG_HEADER, type Copy } from "@/components/copy";

export type Result = { ok: true; message?: string; token?: string; id?: string } | { ok: false; error: string };

async function words(): Promise<Copy> {
  return copyFor((await headers()).get(LANG_HEADER) ?? "");
}

// ---- the account cards (the kit's, which asks for the session itself; the dev user has none)

export async function createToken(input: NewToken): Promise<TokenResult> {
  const out = await account.createToken(await headers(), await runtime().auth(), input);
  refresh();
  return out;
}

export async function revokeToken(id: string): Promise<ActionResult> {
  const out = await account.revokeToken(await headers(), await runtime().auth(), id);
  refresh();
  return out;
}

export async function endConnection(id: string): Promise<ActionResult> {
  const out = await account.endConnection(await headers(), await runtime().auth(), id);
  refresh();
  return out;
}

/** After Better Auth changed a passkey or a session, which the cards ask for themselves. */
export async function refreshAccount(): Promise<void> {
  refresh();
}

// ---- customers, their links, models (the domain does the work; these only check who asks and put a refusal into words)

const field = (fd: FormData, name: string) => String(fd.get(name) ?? "");
const languageField = (fd: FormData): Language => (fd.get("language") === "en" ? "en" : "de");

/** A refusal in words: the domain's English message is never shown. */
function refused<T>(t: Copy, out: Extract<Outcome<T>, { ok: false }>, invalidText: string): Result {
  return { ok: false, error: out.reason === "not_found" ? t.admin.refused.notFound : out.reason === "invalid" ? invalidText : t.admin.refused.other };
}

export async function addCustomer(_prev: Result | null, fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = createCustomer(runtime(), { name: field(fd, "name"), note: field(fd, "note"), language: languageField(fd) });
  if (!out.ok) return refused(t, out, t.admin.refused.name);
  redirect(`/customers/${out.value.id}`);
}

export async function saveCustomer(_prev: Result | null, fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = updateCustomer(runtime(), field(fd, "id"), { name: field(fd, "name"), note: field(fd, "note"), language: languageField(fd) });
  if (!out.ok) return refused(t, out, t.admin.refused.name);
  refresh();
  return { ok: true, message: t.admin.customer.saved };
}

/** Deletes a customer for good and goes back to the list; only a refusal comes back. */
export async function removeCustomer(id: string): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = deleteCustomer(runtime(), id);
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  redirect("/");
}

export async function renewCustomerLink(id: string): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = renewLink(runtime(), id);
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  refresh();
  return { ok: true, message: t.admin.customer.renewed };
}

export async function nameCustomerLink(_prev: Result | null, fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = setLinkName(runtime(), field(fd, "id"), field(fd, "name"));
  if (!out.ok) return out.reason === "conflict" ? { ok: false, error: t.admin.customer.nameTaken } : refused(t, out, t.admin.customer.nameInvalid);
  refresh();
  return { ok: true, message: t.admin.customer.named };
}

export async function revokeCustomerLink(id: string): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = revokeLink(runtime(), id);
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  refresh();
  return { ok: true, message: t.admin.customer.revoked };
}

/** A new model, answering its id: the form uploads its first version next (NewModel), then opens it. */
export async function addModel(fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = createModel(runtime(), {
    customerId: field(fd, "customerId"),
    title: field(fd, "title"),
    description: field(fd, "description"),
    category: field(fd, "category"),
  });
  if (!out.ok) return refused(t, out, t.admin.refused.title);
  return { ok: true, id: out.value.id };
}

export async function saveModel(_prev: Result | null, fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = updateModel(runtime(), field(fd, "id"), { title: field(fd, "title"), description: field(fd, "description"), category: field(fd, "category") });
  if (!out.ok) return refused(t, out, t.admin.refused.title);
  refresh();
  return { ok: true, message: t.admin.customer.saved };
}

/** The customer's models in the order the dialog left them (ModelOrder). */
export async function saveModelOrder(customerId: string, ids: string[]): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = orderModels(runtime(), customerId, ids);
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  refresh();
  return { ok: true };
}

/** A version's drawings as the editor left them (DrawingsEditor): all of them in their order, each with its text. */
export async function saveDrawings(versionId: string, drawings: { id: string; text: string }[]): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = updateDrawings(runtime(), versionId, { order: drawings.map((d) => d.id), texts: drawings });
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  refresh();
  return { ok: true };
}

/** A category's new name on all the customer's models (ModelCategories): another one's joins the two, an empty one removes it. */
export async function saveCategory(customerId: string, from: string, to: string): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = renameCategory(runtime(), customerId, { from, to });
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  const now = out.value[0]!.category;
  const joined = now !== null && listModels(runtime(), { customerId }).filter((m) => m.category === now).length > out.value.length;
  refresh();
  const c = t.admin.customer;
  return { ok: true, message: now === null ? c.categoryRemoved(from) : joined ? c.categoryJoined(from, now) : c.categoryRenamed(from, now) };
}

/** Deletes a model for good and goes back to its customer; only a refusal comes back. */
export async function removeModel(id: string): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = deleteModel(runtime(), id);
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  redirect(`/customers/${out.value.customerId}`);
}

/** Deletes a version for good; only a refusal comes back as words (its card is gone otherwise). */
export async function removeVersion(id: string): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = deleteVersion(runtime(), id);
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  refresh();
  return { ok: true };
}

export async function reslice(_prev: Result | null, fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = resliceVersion(runtime(), field(fd, "versionId"));
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  refresh();
  return { ok: true, message: t.admin.model.figures.resliced };
}

// ---- message templates (settings)

/** Saves the template with the form's id, or makes a new one (no id); answers its id. */
export async function saveMessage(fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const id = field(fd, "id");
  const input = { name: field(fd, "name"), subject: field(fd, "subject"), text: field(fd, "text") };
  const out = id ? updateMessageTemplate(runtime(), id, input) : createMessageTemplate(runtime(), input);
  if (!out.ok) return out.reason === "conflict" ? { ok: false, error: t.settings.messages.taken } : refused(t, out, t.settings.messages.invalid);
  refresh();
  return { ok: true, message: t.settings.messages.saved, id: out.value.id };
}

export async function removeMessage(id: string): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = deleteMessageTemplate(runtime(), id);
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  refresh();
  return { ok: true, message: t.settings.messages.removed };
}

// ---- filaments (settings)

const filamentFields = (fd: FormData) => ({
  name: field(fd, "name"),
  material: field(fd, "material"),
  color: field(fd, "color"),
  available: fd.get("available") === "on",
});

export async function addFilament(_prev: Result | null, fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = createFilament(runtime(), filamentFields(fd));
  if (!out.ok) return refused(t, out, t.settings.filaments.invalid);
  refresh();
  return { ok: true, message: t.settings.filaments.added };
}

export async function saveFilament(_prev: Result | null, fd: FormData): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const position = Number(field(fd, "position"));
  const out = updateFilament(runtime(), field(fd, "id"), { ...filamentFields(fd), ...(position ? { position } : {}) });
  if (!out.ok) return refused(t, out, t.settings.filaments.invalid);
  refresh();
  return { ok: true, message: t.settings.filaments.saved };
}

export async function removeFilament(id: string): Promise<Result> {
  const t = await words();
  if (!(await actionPerson())) return { ok: false, error: t.common.signedOut };
  const out = deleteFilament(runtime(), id);
  if (!out.ok) return refused(t, out, t.admin.refused.other);
  refresh();
  return { ok: true, message: t.settings.filaments.removed };
}
