// The admin pages: the person who runs the instance manages customers, their links, models and versions. Signed out, none opens.
import { signedFileUrl } from "next-app-kit/files";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { PHONE } from "./app";
import { customer, FIXTURE, model, version } from "./seed";
import { signIn } from "./signin";

test.use({ ...PHONE, permissions: ["clipboard-read", "clipboard-write"] });

const unique = (name: string) => `${name} ${Math.random().toString(36).slice(2, 6)}`;

test("signed out, every admin page goes to the sign-in page", async ({ page }) => {
  const c = customer(unique("Verschlossen"));
  const m = model(c, "Rampe");
  for (const path of ["/", `/customers/${c.id}`, `/models/${m.id}`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/signin\?next=/);
  }
});

test("create a customer, copy its link, add a model with its first 3MF, upload a version, renew and revoke the link", async ({ page, request }) => {
  const name = unique("Anna");
  await signIn(page, "/");
  await page.getByRole("button", { name: "Neuer Kunde" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByLabel("Notiz").fill("Stammkundin");
  await dialog.getByRole("button", { name: "Kunde anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("Stammkundin")).toBeVisible();

  // The link is shown in full and the copy button puts it on the clipboard and says so.
  const link = page.getByRole("textbox", { name: "Link", exact: true });
  const first = await link.inputValue();
  expect(first).toMatch(/^http:\/\/localhost:3310\/k\/[A-Za-z0-9_-]{32}$/);
  await page.getByRole("button", { name: "Link kopieren" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Link kopiert" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(first);
  // Öffnen opens it in a new tab; WhatsApp and Mail carry a prepared text with the link.
  await expect(page.getByRole("link", { name: "Öffnen" })).toHaveAttribute("href", first);
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
    "href",
    `https://wa.me/?text=${encodeURIComponent(`Hallo ${name.split(" ")[0]}, hier kannst du dir deine Modelle ansehen: ${first}`)}`,
  );
  await expect(page.getByRole("link", { name: "Mail" })).toHaveAttribute("href", /^mailto:\?subject=Deine%20Modelle&body=/);

  // The customer's language is editable, behind the pencil.
  await page.getByRole("button", { name: "Kunde bearbeiten" }).click();
  await page.getByRole("dialog").getByLabel("Sprache der Kundenseite").selectOption("en");
  await page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await page.getByRole("button", { name: "Kunde bearbeiten" }).click();
  await expect(page.getByRole("dialog").getByLabel("Sprache der Kundenseite")).toHaveValue("en");
  await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
  // In their language now: the prepared text is English.
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /Hello/);

  // A model with its first version in one go: a Bambu project brings its own picture, and its file name proposes the title.
  await page.getByLabel("3MF-Datei").setInputFiles(FIXTURE("plates.3mf").path);
  await expect(page.getByLabel("Titel", { exact: true })).toHaveValue("plates");
  await page.getByLabel("Titel", { exact: true }).fill("Rampe");
  await page.getByLabel("Beschreibung").fill("Für die Stufe");
  await page.getByRole("button", { name: "Modell anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rampe" })).toBeVisible();
  const versions = page
    .getByRole("region", { name: /Versionen/ })
    .getByRole("list")
    .first()
    .locator("> li");
  await expect(versions).toHaveCount(1);
  await expect(versions.first().getByRole("img", { name: "Bild von Version 1" })).toBeVisible();
  await expect(versions.first()).toContainText("noch nicht angesehen");

  // The next version uploaded by hand, with its own picture and a note.
  await page.getByLabel("3MF-Datei").setInputFiles(FIXTURE("ramp.3mf").path);
  await page.getByLabel("Eigenes Bild (PNG, optional)").setInputFiles(FIXTURE("preview.png").path);
  await page.getByLabel("Was hat sich geändert").fill("2 cm breiter");
  await page.getByRole("button", { name: "Hochladen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Version 2 hochgeladen" })).toBeVisible();
  await expect(versions).toHaveCount(2);
  await expect(versions.first()).toContainText("2 cm breiter");

  // A 3MF without a picture of its own and no PNG: the browser draws one from the 3D view.
  await page.getByLabel("3MF-Datei").setInputFiles(FIXTURE("ramp.3mf").path);
  await page.getByRole("button", { name: "Hochladen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Version 3 hochgeladen" })).toBeVisible();
  const drawn = versions.first().getByRole("img", { name: "Bild von Version 3" });
  await expect.poll(() => drawn.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(960);

  // A refused upload says why, in words.
  await page.getByLabel("3MF-Datei").setInputFiles(FIXTURE("not-a-3mf.3mf").path);
  await page.getByRole("button", { name: "Hochladen" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("3MF");

  // The title and description are edited behind the pencil.
  await page.getByRole("button", { name: "Titel und Beschreibung bearbeiten" }).click();
  await page.getByRole("dialog").getByLabel("Titel", { exact: true }).fill("Rampe groß");
  await page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rampe groß" })).toBeVisible();

  // The customer page lists the model with its newest version, and the customer's own page shows it.
  await page.getByRole("navigation", { name: "Brotkrumen" }).getByRole("link", { name }).click();
  await expect(page.getByRole("link", { name: /Rampe groß/ })).toContainText("Version 3");
  expect((await request.get(first)).status()).toBe(200);

  // Renewing asks first, and the old link then answers 404.
  await page.getByRole("button", { name: "Neuer Link" }).click();
  await expect(page.getByRole("dialog")).toContainText("Der alte Link funktioniert sofort nicht mehr");
  await page.getByRole("dialog").getByRole("button", { name: "Link erneuern" }).click();
  await expect(link).not.toHaveValue(first);
  const second = await link.inputValue();
  expect((await request.get(first)).status()).toBe(404);
  expect((await request.get(second)).status()).toBe(200);

  // Revoking asks first; then there is no link, and the link that was shown answers 404.
  await page.getByRole("button", { name: "Link widerrufen" }).click();
  await expect(page.getByRole("dialog")).toContainText("funktioniert sofort nicht mehr");
  await page.getByRole("dialog").getByRole("button", { name: "Link widerrufen" }).click();
  await expect(page.getByText(/^Kein Link\./)).toBeVisible();
  expect((await request.get(second)).status()).toBe(404);
  await page.goto("/");
  await expect(page.getByRole("link", { name })).toContainText("Kein Link");
});

test("the customer's look is recorded, the operator's own is not", async ({ page, browser }) => {
  const c = customer(unique("Schauer"));
  const m = model(c, "Rampe");
  await version(m, { note: "Erster Entwurf" });
  // The operator opens the customer's page and the model, signed in: nothing is recorded.
  await signIn(page, `/k/${c.link}/${m.id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Rampe" })).toBeVisible();
  await page.goto(`/customers/${c.id}`);
  await expect(page.getByText(/hat den Link noch nicht geöffnet/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Rampe/ })).toContainText("noch nicht angesehen");

  // The customer, in a browser of their own.
  const theirs = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  await theirs.goto(`/k/${c.link}/${m.id}`);
  await expect(theirs.getByRole("heading", { level: 1, name: "Rampe" })).toBeVisible();
  await theirs.close();

  await page.reload();
  await expect(page.getByText(/hat zuletzt heute, .* reingeschaut/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Rampe/ })).toContainText("angesehen heute");
  await page.goto(`/models/${m.id}`);
  await expect(page.getByText(/: heute, \d/).first()).toBeVisible();
});

test("an empty drawing file is left out of an upload and the others are kept", async ({ page }) => {
  const c = customer(unique("Leer"));
  const m = model(c, "Rampe");
  const empty = join(mkdtempSync(join(process.env.E2E_DATA_DIR!, "seed-")), "empty.png");
  writeFileSync(empty, "");
  await signIn(page, `/models/${m.id}`);
  await page.getByLabel("3MF-Datei").setInputFiles(FIXTURE("ramp.3mf").path);
  await page.getByLabel("Eigenes Bild (PNG, optional)").setInputFiles(FIXTURE("preview.png").path);
  await page.getByLabel(/^Zeichnungen/).setInputFiles([empty, FIXTURE("preview.png").path]);
  await page.getByRole("button", { name: "Hochladen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Version 1 hochgeladen" })).toBeVisible();
  await expect(page.getByRole("region", { name: /Versionen/ })).toContainText("1 Zeichnung");
});

test("signed out, an admin page's redirect does not carry the customer's name or the model's title", async ({ request }) => {
  const c = customer(unique("Geheimkunde"));
  const m = model(c, unique("Geheimmodell"));
  const pages: [string, string][] = [
    [`/customers/${c.id}`, c.name],
    [`/models/${m.id}`, m.title],
  ];
  for (const [path, secret] of pages) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(await res.text()).not.toContain(secret);
  }
});

test("delete a customer after being asked; their link and models are gone", async ({ page }) => {
  const c = customer(unique("Weg"));
  const m = model(c, "Rampe");
  await signIn(page, `/customers/${c.id}`);
  const ask = async () => {
    await page.getByRole("button", { name: "Kunde bearbeiten" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Kunde löschen" }).click();
    await expect(page.getByRole("dialog")).toContainText("1 Modell wird");
  };
  await ask();
  await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: c.name })).toBeVisible();
  await ask();
  await page.getByRole("dialog").getByRole("button", { name: "Kunde löschen" }).click();
  await expect(page).toHaveURL(/:3310\/$/);
  await expect(page.getByText(c.name)).toHaveCount(0);
  for (const path of [`/models/${m.id}`, `/k/${c.link}`]) expect((await page.goto(path))?.status()).toBe(404);
});

test("delete a model after being asked; the customer and their other models stay", async ({ page }) => {
  const c = customer(unique("Mia"));
  const gone = model(c, "Falsch");
  const kept = model(c, "Richtig");
  await version(gone);
  await signIn(page, `/models/${gone.id}`);
  const ask = async () => {
    await page.getByRole("button", { name: "Titel und Beschreibung bearbeiten" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Modell löschen" }).click();
    await expect(page.getByRole("dialog")).toContainText("seine Version mit allen Dateien werden endgültig gelöscht");
  };
  await ask();
  await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Falsch" })).toBeVisible();
  await ask();
  await page.getByRole("dialog").getByRole("button", { name: "Modell löschen" }).click();
  await expect(page).toHaveURL(new RegExp(`/customers/${c.id}$`));
  await expect(page.getByText("Richtig")).toBeVisible();
  await expect(page.getByText("Falsch")).toHaveCount(0);
  for (const path of [`/models/${gone.id}`, `/k/${c.link}/${gone.id}`]) expect((await page.goto(path))?.status()).toBe(404);
  expect((await page.goto(`/models/${kept.id}`))?.status()).toBe(200);
});

test("a signed link downloads the 3MF without signing in; a changed one, or another version's, does not", async ({ request, baseURL }) => {
  const m = model(customer(unique("Lena")), "Rampe");
  const [a, b] = [await version(m), await version(m)];
  // The server's secret (playwright.config.ts) and the purpose versionDownloadSigner uses.
  const signer = { secret: "e2e-secret-".padEnd(48, "x"), purpose: "preview version 3mf", now: () => new Date() };
  const at = (id: string, minutes: number) => signedFileUrl(signer, `${baseURL}/api/versions/${id}/3mf`, id, minutes).url;
  const ok = await request.get(at(a.id, 10));
  expect(ok.status()).toBe(200);
  expect((await ok.body()).equals(readFileSync(FIXTURE("ramp.3mf").path))).toBe(true);
  expect(ok.headers()["content-disposition"]).toContain("attachment");
  for (const bad of [at(a.id, 10).replace(a.id, b.id), at(a.id, -1), `${at(a.id, 10)}x`, at("nope", 10).replace("nope", "nope2")])
    expect((await request.get(bad)).status()).toBe(403);
  expect((await request.get(at("nope", 10))).status()).toBe(404);
  // The link is the 3MF's only: nothing else opens with it.
  expect((await request.get(at(a.id, 10).replace("/3mf", "/preview"))).status()).toBe(401);
});

test("templates of one's own are picked on the customer's page and edited for one message", async ({ page }) => {
  const c = customer(unique("Emma"));
  const names = [unique("Erster Link"), unique("Abholung")];
  const mail = page.getByRole("link", { name: "Mail" });
  const name = page.getByLabel("Name der Vorlage");
  const text = page.getByRole("textbox", { name: "Text", exact: true });
  const subject = page.getByLabel("Betreff (nur Mail)");
  const pick = page.getByRole("combobox", { name: "Vorlage", exact: true });
  const save = page.getByRole("button", { name: "Speichern" }).last();
  await signIn(page, "/settings");
  await name.fill(names[0]!);
  await subject.fill("Für {name}");
  await text.fill("Servus {name},\nschau: {link}");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Gespeichert" })).toBeVisible();
  await expect(pick.locator("option:checked")).toHaveText(names[0]!);
  await pick.selectOption({ label: "Neue Vorlage" });
  await expect(text).toHaveValue("");
  // A refused template stays in the fields.
  await name.fill(names[0]!);
  await text.fill("Kannst du abholen.");
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "gibt es schon" })).toBeVisible();
  await expect(text).toHaveValue("Kannst du abholen.");
  await name.fill(names[1]!);
  await save.click();
  await expect(pick.locator("option:checked")).toHaveText(names[1]!);

  await page.goto(`/customers/${c.id}`);
  const message = page.getByRole("textbox", { name: "Nachricht", exact: true });
  await expect(mail).toHaveAttribute("href", new RegExp(`^mailto:\\?subject=F%C3%BCr%20Emma&body=Servus%20Emma%2C%0D%0Aschau%3A%20.*${c.link}$`));
  await pick.selectOption({ label: names[1]! });
  await expect(message).toHaveValue("Kannst du abholen.");
  await message.fill("Kannst du morgen abholen.");
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/?text=Kannst%20du%20morgen%20abholen.");
  // The edit was for this message only.
  // Another name is in the text at once.
  await page.getByRole("button", { name: "Kunde bearbeiten" }).click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Emilia");
  await page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(message).toHaveValue(/^Servus Emilia,/);
  await page.getByRole("link", { name: "Vorlagen bearbeiten" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Einstellungen" })).toBeVisible();
  await pick.selectOption({ label: names[1]! });
  await expect(text).toHaveValue("Kannst du abholen.");
  for (const n of names) {
    await pick.selectOption({ label: n });
    await page.getByRole("button", { name: "Vorlage löschen" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Vorlage löschen" }).click();
    await expect(pick.locator("option", { hasText: n })).toHaveCount(0);
  }
  await page.goto(`/customers/${c.id}`);
  await expect(pick.locator("option")).toHaveText(["Standard"]);
});

test("a customer's own address shows their pages, replaces the link, and goes with a new one", async ({ page, browser }) => {
  const c = customer(unique("Demo"));
  const m = model(c, "Rampe");
  await version(m);
  const name = `demo-${Math.random().toString(36).slice(2, 8)}`;
  await signIn(page, `/customers/${c.id}`);
  const open = () => page.getByRole("button", { name: "Adresse ändern" }).click();
  const field = page.getByRole("dialog").getByRole("textbox", { name: /^Adresse/ });
  const save = page.getByRole("dialog").getByRole("button", { name: "Speichern" });
  await open();
  await field.fill("settings");
  await save.click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("preview selbst");
  await expect(field).toHaveValue("settings");
  await field.fill(name);
  await save.click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Link", exact: true })).toHaveValue(`http://localhost:3310/${name}`);

  const visitor = await (await browser.newContext({ locale: "de-DE" })).newPage();
  await visitor.goto(`/${name}`);
  const card = visitor.getByRole("link", { name: /Rampe/ });
  await expect(card.locator("img")).toHaveJSProperty("complete", true);
  expect(await card.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await card.click();
  await expect(visitor).toHaveURL(new RegExp(`/${name}/${m.id}$`));
  await expect(visitor.getByRole("heading", { level: 1, name: "Rampe" })).toBeVisible();
  // The feedback form's server action, posted to the address itself.
  await visitor.getByLabel("Kommentar").fill("Passt");
  await visitor.getByRole("button", { name: "Rückmeldung senden" }).click();
  await expect(visitor.getByRole("region", { name: "Rückmeldung" }).getByRole("status")).toContainText("Danke");
  expect((await visitor.goto(`/k/${c.link}`))?.status()).toBe(404);

  await page.getByRole("button", { name: "Neuer Link" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Link erneuern" }).click();
  await expect(page.getByText("Neuer Link angelegt")).toBeVisible();
  expect((await visitor.goto(`/${name}`))?.status()).toBe(404);
  await visitor.context().close();
});

test("download a version's 3MF, and delete a version after being asked", async ({ page, request }) => {
  const c = customer(unique("Karla"));
  const m = model(c, "Schöne Rampe");
  const v1 = await version(m);
  await version(m, { threemf: "keychain.3mf" });
  expect((await request.get(`/api/versions/${v1.id}/3mf`)).status()).toBe(401);
  await signIn(page, `/models/${m.id}`);
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "3MF herunterladen (Version 1)" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("Schöne Rampe v1.3mf");
  expect(readFileSync(await download.path()).equals(readFileSync(FIXTURE("ramp.3mf").path))).toBe(true);

  const remove = page.getByRole("button", { name: "Version 2 löschen" });
  await remove.click();
  await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
  await remove.click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByRole("heading", { name: /^Version 2/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /^Version 1/ })).toBeVisible();
  await page.getByRole("button", { name: "Version 1 löschen" }).click();
  await expect(page.getByRole("dialog")).toContainText("einzige Version");
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText("Noch keine Version")).toBeVisible();
  expect((await page.request.get(`/api/versions/${v1.id}/3mf`)).status()).toBe(404);
});
