// The settings' account cards (next-app-kit-ui), as the person meets them: passkeys, other sign-ins, assistants. One person of their own,
// one test after the other: signing out everywhere else would end what another test is signed in with.
import { createHash, randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { SECOND, signIn } from "./signin";
import { runtime } from "./seed";

test.describe.configure({ mode: "serial" });
test.use({ locale: "de-DE", extraHTTPHeaders: { "accept-language": "de-DE,de;q=0.9,en;q=0.8" } });

const settings = async (page: Page) => {
  await signIn(page, "/settings", SECOND);
  await page.waitForLoadState("networkidle");
};
const card = (page: Page, name: string) => page.getByRole("region", { name });

async function authenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const options = { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true } as const;
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options });
}

async function age(days: number) {
  const { adapter } = await (await runtime().auth()).$context;
  const user = await adapter.findOne<{ id: string }>({ model: "user", where: [{ field: "email", value: SECOND }] });
  const update = { createdAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000) };
  await adapter.updateMany({ model: "session", where: [{ field: "userId", value: user!.id }], update });
}

test("a passkey is added, signs in, and is removed", async ({ page }) => {
  await authenticator(page);
  await settings(page);
  const passkeys = card(page, "Passkeys");
  const name = `Handy ${Date.now()}`; // a retry may find the last try's
  await passkeys.getByLabel("Name (welches Gerät)").fill(name);
  await passkeys.getByRole("button", { name: "Passkey hinzufügen" }).click();
  await expect(passkeys.getByRole("button", { name: `${name} entfernen` })).toBeVisible();
  await card(page, "Anmeldungen").getByRole("button", { name: "Abmelden", exact: true }).click();
  await expect(page).toHaveURL(/\/signin/);
  await page.goto("/signin?next=%2Fsettings");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /Passkey/ }).click();
  await expect(page).toHaveURL(/\/settings/);
  await page.waitForLoadState("networkidle"); // a click before React is attached is lost
  await page.getByRole("button", { name: `${name} entfernen` }).click();
  await expect(page.getByRole("button", { name: `${name} entfernen` })).toHaveCount(0);
});

test("with a session older than a day the page opens, and adding a passkey says to sign in again", async ({ page }) => {
  await authenticator(page);
  await settings(page);
  await age(3);
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 1, name: "Einstellungen" })).toBeVisible();
  const passkeys = card(page, "Passkeys");
  await passkeys.getByRole("button", { name: "Passkey hinzufügen" }).click();
  await expect(passkeys.getByRole("alert")).toHaveText(/älter als einen Tag/);
});

test("signs out everywhere else, and stays signed in here", async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await settings(other);
  await settings(page);
  const sessions = card(page, "Anmeldungen");
  await sessions.getByRole("button", { name: "Überall sonst abmelden" }).click();
  await expect(sessions.getByText("Du bist nur hier angemeldet.")).toBeVisible();
  await other.goto("/settings");
  expect(new URL(other.url()).pathname).toBe("/signin");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Einstellungen" })).toBeVisible();
  await other.context().close();
});

test("an assistant the person allowed is listed, and disconnecting it refuses its token", async ({ page, request, baseURL }) => {
  await settings(page);
  await expect(card(page, "Assistenten").getByText(`${baseURL}/mcp`)).toBeVisible();
  const redirect = "https://claude.example/cb";
  const reg = await request.post("/api/auth/oauth2/register", {
    data: {
      client_name: "Claude",
      redirect_uris: [redirect],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
  });
  const client_id = ((await reg.json()) as { client_id: string }).client_id;
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    response_type: "code",
    client_id,
    redirect_uri: redirect,
    scope: "openid offline_access",
    state: "s",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    resource: `${baseURL}/mcp`,
  });
  await page.goto(`/api/auth/oauth2/authorize?${query}`);
  await page.waitForLoadState("networkidle");
  // Nobody listens there: what counts is the code the browser carries.
  const [back] = await Promise.all([page.waitForRequest((r) => r.url().startsWith(redirect)), page.getByRole("button", { name: "Erlauben" }).click()]);
  const code = new URL(back.url()).searchParams.get("code")!;
  const form = { grant_type: "authorization_code", code, redirect_uri: redirect, client_id, code_verifier: verifier, resource: `${baseURL}/mcp` };
  const granted = await request.post("/api/auth/oauth2/token", { form });
  expect(granted.status(), await granted.text()).toBe(200);
  const token = ((await granted.json()) as { access_token: string }).access_token;
  const ping = async () =>
    (await request.post("/mcp", { headers: { authorization: `Bearer ${token}` }, data: { jsonrpc: "2.0", id: 1, method: "ping" } })).status();
  expect(await ping()).not.toBe(401);
  await page.goto("/settings");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Claude trennen" }).click();
  await expect(page.getByText("Noch keine verbunden.")).toBeVisible();
  expect(await ping()).toBe(401);
});
