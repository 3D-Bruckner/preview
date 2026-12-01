// The texts and the order of a version's drawings: what the operator sets, and what the customer sees; Markdown there and in descriptions.
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { PHONE } from "./app";
import { noViolations } from "./axe";
import { customer, describeModel, drawingTexts, model, version } from "./seed";
import { signIn } from "./signin";

test.use(PHONE);

const svg = (w: number, colour: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="80"><script>parent.svgRan = true</script><rect width="${w}" height="80" fill="${colour}"/></svg>`;
function files(): string[] {
  const dir = mkdtempSync(join(process.env.E2E_DATA_DIR!, "seed-"));
  return [["a.svg", svg(120, "#c33")], ["b.svg", svg(80, "#3c3")], ["c.pdf", "%PDF-1.4\n%%EOF\n"]].map(([name, content]) => {
    writeFileSync(join(dir, name!), content!);
    return join(dir, name!);
  }); // prettier-ignore
}
async function seed(texts: string[] = []) {
  const c = customer(`Tina ${Math.random().toString(36).slice(2, 6)}`);
  const m = model(c, "Rampe");
  const v = await version(m, { drawings: files() });
  drawingTexts(v, texts);
  return { c, m, v };
}
const edit = (page: Page, n = 1) => page.getByRole("button", { name: `Zeichnungen bearbeiten: Version ${n}` });
const text = (page: Page, n: number) => page.getByRole("dialog").getByLabel(`Text zu Zeichnung ${n}`);
const save = async (page: Page) => {
  await page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
};

test("the operator writes texts and moves a drawing; the customer reads them as Markdown, in that order", async ({ page }) => {
  const { c, m, v } = await seed();
  await signIn(page, `/models/${m.id}`);
  await page.waitForLoadState("networkidle");
  await edit(page).click();
  const img = page.getByRole("dialog").getByRole("img", { name: "Zeichnung 2 von Version 1" });
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(80);
  await noViolations(page);
  await text(page, 1).fill("Von **vorn**");
  await text(page, 3).fill("- eins\n- zwei");
  const up = page.getByRole("dialog").getByRole("button", { name: "Zeichnung 2 nach oben" });
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(up).toBeFocused();
  await expect(page.getByRole("dialog").getByRole("status").filter({ hasText: "Zeichnung 2: Platz 1 von 3" })).toHaveCount(1);
  await save(page);
  await page.goto(`/k/${c.link}/${m.id}?view=drawings`);
  const items = page.getByRole("region", { name: "Zeichnungen" }).locator("ul").first().locator("> li");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0).locator("img")).toHaveAttribute("src", new RegExp(v.drawings[1]!.id));
  await expect(items.nth(1).locator("strong")).toHaveText("vorn");
  await expect(items.nth(2).getByRole("listitem")).toHaveText(["eins", "zwei"]);
  await noViolations(page);
});

test("the operator drags by the handle, and Abbrechen forgets it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { m } = await seed(["Eins", "Zwei", "Drei"]);
  await signIn(page, `/models/${m.id}`);
  await page.waitForLoadState("networkidle");
  const rows = page.getByRole("dialog").getByRole("listitem");
  for (const button of ["Abbrechen", "Speichern"]) {
    await edit(page).click();
    await expect(rows.first().locator("textarea")).toHaveValue("Eins");
    await rows.nth(2).locator("[data-handle]").dragTo(rows.first());
    await expect(rows.first().locator("textarea")).toHaveValue("Drei");
    await page.getByRole("dialog").getByRole("button", { name: button }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  await edit(page).click();
  await expect(rows.first().locator("textarea")).toHaveValue("Drei");
});

test("a new version takes the texts of the one before, into the empty ones only", async ({ page }) => {
  const { m } = await seed(["Eins", "Zwei"]);
  await version(m, { drawings: files() });
  await signIn(page, `/models/${m.id}`);
  await page.waitForLoadState("networkidle");
  await edit(page, 2).click();
  await text(page, 2).fill("Neu");
  const take = page.getByRole("dialog").getByRole("button", { name: "Texte aus Version 1 übernehmen" });
  await take.click();
  await expect(text(page, 1)).toHaveValue("Eins");
  await expect(text(page, 2)).toHaveValue("Neu");
  await expect(text(page, 3)).toHaveValue("");
  await expect(take).toHaveCount(0);
  await save(page);
  await edit(page, 2).click();
  await expect(text(page, 1)).toHaveValue("Eins");
});

test("enlarged, the text stands under the picture, changes with it and scrolls when long", async ({ page }) => {
  const { c, m } = await seed(["Lang [Link](https://example.com)\n\n".repeat(60), "Kurz"]);
  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.goto(`/k/${c.link}/${m.id}?view=drawings`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Zeichnung 1 groß ansehen" }).click();
    const dialog = page.getByRole("dialog", { name: "Zeichnungen" });
    const region = dialog.getByRole("region", { name: "Text zur Zeichnung" });
    const img = dialog.getByRole("img");
    await expect(img).toHaveAttribute("style", /aspect-ratio/);
    const [i, r] = [(await img.boundingBox())!, (await region.boundingBox())!];
    expect(i.height).toBeGreaterThan(40);
    expect(i.y + i.height).toBeLessThanOrEqual(r.y);
    expect(r.y + r.height).toBeLessThanOrEqual((await dialog.getByRole("status").boundingBox())!.y);
    await noViolations(page);
    if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/dt-${size.width}.png` });
    await region.evaluate((e) => (e.scrollTop = 200));
    expect(await region.evaluate((e) => e.scrollTop)).toBe(200);
    // A click on the text neither closes nor goes on.
    await region.click({ position: { x: 200, y: 3 } });
    await expect(img).toHaveAttribute("alt", "Zeichnung 1");
    await page.keyboard.press("ArrowRight");
    await expect(region).toHaveText("Kurz");
    await page.keyboard.press("Escape");
  }
});

test("a description is Markdown for the customer and the operator", async ({ page }) => {
  const { c, m } = await seed(["**Vorderseite** mit Maßen", "Schnitt *A–A*\n\n- Wand 3 mm\n- Boden 4 mm", "Alle Maße"]);
  describeModel(m, "Für die **Stufe**\nzweite Zeile\n\n- PETG\n\n| Maß | mm |\n|---|---|\n| Breite | 200 |\n\n<b onclick=alert(1)>x</b>");
  const look = async () => {
    await expect(page.locator("strong", { hasText: "Stufe" })).toBeVisible();
    await expect(page.locator("td", { hasText: "Breite" })).toBeVisible();
    await expect(page.locator("b[onclick]")).toHaveCount(0);
    await noViolations(page);
  };
  await page.goto(`/k/${c.link}/${m.id}?view=drawings`);
  await look();
  if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/dt-page.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/dt-pagew.png`, fullPage: true });
  await page.setViewportSize(PHONE.viewport);
  await signIn(page, `/models/${m.id}`);
  await look();
  await page.waitForLoadState("networkidle");
  await edit(page).click();
  if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/dt-edit.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/dt-editw.png` });
});

test("a drawing in the web app is for someone signed in, and sandboxed", async ({ page, request }) => {
  const { m, v } = await seed();
  const url = (version: string, id: string) => `/api/versions/${version}/drawings/${id}`;
  const own = url(v.id, v.drawings[0]!.id);
  expect((await request.get(own)).status()).toBe(401);
  const other = (await version(m, { drawings: files() })).id;
  await signIn(page, "/");
  const r = await page.request.get(own);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-security-policy"]).toBe("default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox");
  expect(r.headers()["content-type"]).toContain("image/svg+xml");
  expect((await page.request.get(url(other, v.drawings[0]!.id))).status()).toBe(404);
});
