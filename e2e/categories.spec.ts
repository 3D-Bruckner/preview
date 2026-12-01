// Categories and the order of a customer's models: the chips and the order on the customer's page, and what the operator sets.
import { expect, test, type Page } from "@playwright/test";
import { PHONE } from "./app";
import { noViolations } from "./axe";
import { customer, model, version } from "./seed";
import { signIn } from "./signin";

test.use(PHONE);

/** A customer with "Zange", "Haken" (no category), "Apfelschale" and "Topf", shown in this order. */
async function seed() {
  const c = customer(`Katja ${Math.random().toString(36).slice(2, 6)}`);
  for (const [title, category] of [
    ["Topf", "Küche & Bad"],
    ["Apfelschale", "Küche & Bad"],
    ["Haken", undefined],
    ["Zange", "Werkstatt"],
  ] as const)
    await version(model(c, title, undefined, category));
  return c;
}

const tiles = (page: Page) => page.locator("main a:has(img)").locator("span.font-semibold");
const chip = (page: Page, name: string) => page.getByRole("navigation", { name: "Kategorien" }).getByRole("link", { name });

test("the customer filters by category and picks the order; the address carries both", async ({ page }) => {
  const c = await seed();
  await page.goto(`/k/${c.link}`);
  await expect(page.getByRole("navigation", { name: "Kategorien" }).getByRole("link")).toHaveText(["Alle 4", "Werkstatt 1", "Küche & Bad 2", "Sonstiges 1"]);
  await expect(tiles(page)).toHaveText(["Zange", "Haken", "Apfelschale", "Topf"]);
  await noViolations(page);
  await chip(page, "Küche").click();
  await expect(tiles(page)).toHaveText(["Apfelschale", "Topf"]);
  await expect(chip(page, "Küche")).toHaveAttribute("aria-current", "true");
  await page.getByRole("link", { name: "Neueste zuerst" }).click();
  await expect(page).toHaveURL(/category=K%C3%BCche\+%26\+Bad&sort=new$/);
  await chip(page, "Alle").click();
  await expect(page).toHaveURL(/\?sort=new$/);
  await page.getByRole("link", { name: "Nach Name" }).click();
  await expect(tiles(page)).toHaveText(["Apfelschale", "Haken", "Topf", "Zange"]);
  await chip(page, "Sonstiges").click();
  await expect(tiles(page)).toHaveText(["Haken"]);
});

test("a customer whose models have no category sees no chips, and an unknown one in the address shows all", async ({ page }) => {
  const c = customer("Ohne");
  await version(model(c, "Eins"));
  await version(model(c, "Zwei"));
  await page.goto(`/k/${c.link}?category=Nirgends`);
  await expect(tiles(page)).toHaveText(["Zwei", "Eins"]);
  await expect(page.getByRole("navigation", { name: "Kategorien" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Reihenfolge" })).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the chips and the order work", async ({ page }) => {
    const c = await seed();
    await page.goto(`/k/${c.link}`);
    await chip(page, "Küche").click();
    await page.getByRole("link", { name: "Nach Name" }).click();
    await expect(tiles(page)).toHaveText(["Apfelschale", "Topf"]);
  });
});

test("the operator gives a model a category, and the customer's other ones are offered", async ({ page }) => {
  const c = await seed();
  const m = model(c, "Neu");
  await version(m);
  await signIn(page, `/models/${m.id}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Titel und Beschreibung bearbeiten" }).click();
  const dialog = page.getByRole("dialog");
  const field = dialog.getByLabel("Kategorie");
  expect(await dialog.locator("datalist option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))).toEqual(["Werkstatt", "Küche & Bad"]);
  await field.fill("werkstatt");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog).toBeHidden();
  await page.goto(`/customers/${c.id}`);
  await chip(page, "Werkstatt").click();
  await expect(
    page
      .getByRole("region", { name: /^Modelle/ })
      .getByRole("listitem")
      .filter({ has: page.locator('a[href^="/models/"]') }),
  ).toHaveCount(2);
});

test("the operator changes the order with the arrows, the focus staying, and the customer sees it", async ({ page }) => {
  const c = await seed();
  await signIn(page, `/customers/${c.id}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Reihenfolge ändern" }).click();
  const dialog = page.getByRole("dialog");
  await noViolations(page);
  const up = dialog.getByRole("button", { name: "Topf nach oben" });
  await up.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
  await expect(up).toBeFocused();
  await expect(dialog.getByRole("status").filter({ hasText: "Topf: Platz 1 von 4" })).toHaveCount(1);
  await expect(up).toHaveAttribute("aria-disabled", "true");
  // Down and up again: moving a row down takes its element out of the page for a moment.
  const down = dialog.getByRole("button", { name: "Topf nach unten" });
  await down.focus();
  for (let i = 0; i < 2; i++) await page.keyboard.press("Enter");
  await expect(down).toBeFocused();
  await up.focus();
  for (let i = 0; i < 2; i++) await page.keyboard.press("Enter");
  await expect(dialog.getByRole("status").filter({ hasText: "Topf: Platz 1 von 4" })).toHaveCount(1);
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog).toBeHidden();
  await page.goto(`/k/${c.link}`);
  await expect(tiles(page)).toHaveText(["Topf", "Zange", "Haken", "Apfelschale"]);
});

test("the operator drags a model to its place, and Abbrechen forgets it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const c = await seed();
  await signIn(page, `/customers/${c.id}`);
  await page.waitForLoadState("networkidle");
  const dialog = page.getByRole("dialog");
  const rows = dialog.getByRole("listitem");
  for (const button of ["Abbrechen", "Speichern"]) {
    await page.getByRole("button", { name: "Reihenfolge ändern" }).click();
    await expect(rows.first()).toContainText("Zange");
    await rows.nth(3).dragTo(rows.first());
    await expect(rows.first()).toContainText("Topf");
    await dialog.getByRole("button", { name: button }).click();
    await expect(dialog).toBeHidden();
  }
  // Opened again at once, it starts from what was just saved.
  await page.getByRole("button", { name: "Reihenfolge ändern" }).click();
  await expect(rows.first()).toContainText("Topf");
  await page.goto(`/k/${c.link}`);
  await expect(tiles(page)).toHaveText(["Topf", "Zange", "Haken", "Apfelschale"]);
});

test("the operator renames a category, joins two and removes one; the button says which", async ({ page }) => {
  const c = await seed();
  await signIn(page, `/customers/${c.id}?category=Werkstatt`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Kategorien bearbeiten" }).click();
  const dialog = page.getByRole("dialog");
  const field = (name: string) => dialog.getByLabel(`Neuer Name für ${name}`);
  const row = (name: string) => dialog.getByRole("listitem").filter({ has: page.getByLabel(`Neuer Name für ${name}`) });
  await expect(row("Küche & Bad").getByRole("button", { name: "Umbenennen" })).toBeDisabled();
  await noViolations(page);
  await field("Werkstatt").fill("Garten");
  await row("Werkstatt").getByRole("button", { name: "Umbenennen" }).click();
  await expect(dialog.getByText("Werkstatt heißt jetzt Garten.")).toBeVisible();
  await expect(field("Garten")).toBeFocused();
  // The chip that was on went with its old name: the page shows all.
  await expect(page.locator("nav[aria-label=Kategorien] a")).toHaveText(["Alle 4", "Garten 1", "Küche & Bad 2", "Sonstiges 1"]);
  await field("Garten").fill("küche & bad");
  await row("Garten").getByRole("button", { name: "Zusammenlegen" }).click();
  await expect(dialog.getByText("Garten gehört jetzt zu Küche & Bad.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Fertig" })).toBeFocused();
  await expect(dialog.getByRole("listitem")).toHaveCount(1);
  await field("Küche & Bad").fill("");
  await row("Küche & Bad").getByRole("button", { name: "Entfernen" }).click();
  await expect(dialog.getByText("Küche & Bad ist entfernt, die Modelle bleiben.")).toBeVisible();
  await dialog.getByRole("button", { name: "Fertig" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Kategorien bearbeiten" })).toHaveCount(0);
  await page.goto(`/k/${c.link}`);
  await expect(tiles(page)).toHaveText(["Zange", "Haken", "Apfelschale", "Topf"]);
  await expect(page.getByRole("navigation", { name: "Kategorien" })).toHaveCount(0);
});

test("pictures", async ({ page }) => {
  test.skip(!process.env.PICS);
  const c = await seed();
  for (const w of [390, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(`/k/${c.link}`);
    await page.screenshot({ path: `${process.env.PICS}/cust-${w}.png` });
    await signIn(page, `/customers/${c.id}`);
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${process.env.PICS}/admin-${w}.png`, fullPage: true });
    await page.getByRole("button", { name: "Reihenfolge ändern" }).click();
    await page.screenshot({ path: `${process.env.PICS}/order-${w}.png` });
    await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
    await page.getByRole("button", { name: "Kategorien bearbeiten" }).click();
    await page.getByLabel("Neuer Name für Werkstatt").fill("küche & bad");
    await page.screenshot({ path: `${process.env.PICS}/catedit-${w}.png` });
  }
});
