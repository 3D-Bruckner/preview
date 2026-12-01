// The customer's model page: the long description cut to three lines, and what the tabs take with them.
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { PHONE } from "./app";
import { noViolations } from "./axe";
import { customer, describeModel, model, version } from "./seed";

test.use(PHONE);

const LONG = `${"Macht aus einer Leine ohne Schlaufe eine mit verstellbarer Schlaufe. ".repeat(4)}\n\n${"So fädeln: Ende von unten durch Schlitz A hoch. ".repeat(6)}\n\n[Anleitung](https://example.com)`;

async function seed(description: string) {
  const c = customer(`Lay ${Math.random().toString(36).slice(2, 6)}`);
  const m = model(c, "Schieber");
  const file = join(mkdtempSync(join(process.env.E2E_DATA_DIR!, "seed-")), "a.svg");
  writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#c33"/></svg>');
  await version(m, { drawings: [file, file, file, file, file] });
  describeModel(m, description);
  return `/k/${c.link}/${m.id}`;
}
const more = (page: Page) => page.getByRole("button", { name: "Mehr anzeigen" });
const less = (page: Page) => page.getByRole("button", { name: "Weniger anzeigen" });
/** The height of the description's box. */
const height = (page: Page) =>
  page
    .locator("main [id]:has(> .space-y-2)")
    .first()
    .evaluate((e) => e.clientHeight);

test("a long description is three lines, and the button shows and hides the rest", async ({ page }) => {
  for (const size of [PHONE.viewport, { width: 1280, height: 900 }]) {
    await page.setViewportSize(size);
    await page.goto(await seed(LONG));
    await page.waitForLoadState("networkidle");
    await expect(more(page)).toHaveAttribute("aria-expanded", "false");
    expect(await height(page)).toBe(72);
    await noViolations(page);
    await more(page).click();
    await expect(less(page)).toBeFocused();
    expect(await height(page)).toBeGreaterThan(120);
    await less(page).click();
    expect(await height(page)).toBe(72);
  }
});

test("three lines or fewer have no button, also when the server guessed otherwise", async ({ page }) => {
  for (const text of ["Kurz.", "Eins\nzwei\ndrei", "a\n\n\n\n\nb"]) {
    await page.goto(await seed(text));
    await page.waitForLoadState("networkidle");
    await expect(more(page)).toHaveCount(0);
    await expect(page.locator("main").getByText(text.split("\n").at(-1)!, { exact: false }).first()).toBeVisible();
  }
});

test("the keyboard reaching a link in the hidden part shows it", async ({ page }) => {
  await page.goto(await seed(LONG));
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "Anleitung" }).focus();
  await expect(less(page)).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the description is whole, with no button", async ({ page }) => {
    await page.goto(await seed(LONG));
    expect(await height(page)).toBeGreaterThan(120);
    await expect(more(page)).toBeHidden();
  });
});

test("the parts belong to the 3D tab, the Rückmeldung to both, and a button leads to it", async ({ page }) => {
  for (const size of [PHONE.viewport, { width: 1280, height: 900 }]) {
    await page.setViewportSize(size);
    const path = await seed(LONG);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const parts = page.getByRole("region", { name: /^Teile/ });
    const feedback = page.getByRole("region", { name: /Rückmeldung/ });
    await expect(parts).toBeVisible();
    const tops = await Promise.all([page.getByRole("link", { name: "Rückmeldung geben" }), page.locator("main summary").first()].map((l) => l.boundingBox()));
    expect(tops[0]!.y).toBe(tops[1]!.y);
    expect(tops[0]!.height).toBe(tops[1]!.height);
    if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/lay-${size.width}m.png`, fullPage: true });
    await page.getByRole("tab", { name: "Zeichnungen 5" }).click();
    await expect(parts).toBeHidden();
    await expect(feedback).toBeVisible();
    await noViolations(page);
    if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/lay-${size.width}d.png`, fullPage: true });
    await page.getByRole("link", { name: "Rückmeldung geben" }).click();
    await expect(feedback.getByRole("textbox")).toBeInViewport();
    await expect(page.getByRole("tab", { name: "Zeichnungen 5" })).toHaveAttribute("aria-selected", "true");
  }
});

test("the version list closes on Escape, on a press elsewhere and once a version is picked", async ({ page }) => {
  const c = customer("Wahl");
  const m = model(c, "Rampe");
  await version(m);
  await version(m);
  await page.goto(`/k/${c.link}/${m.id}`);
  await page.waitForLoadState("networkidle");
  const summary = page.locator("main summary").first();
  const list = page.getByRole("list", { name: "Versionen wählen" });
  await summary.click();
  await expect(list).toBeVisible();
  await list.getByRole("link").first().focus();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(summary).toBeFocused();
  await summary.click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(list).toBeHidden();
  await summary.click();
  await list.getByRole("link", { name: "Version 1" }).click();
  await expect(page).toHaveURL(/v=1$/);
  await expect(list).toBeHidden();
});
