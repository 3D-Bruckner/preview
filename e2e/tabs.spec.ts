// The tabs of a model page: the 3D model and the drawings.
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { PHONE } from "./app";
import { noViolations } from "./axe";
import { customer, model, version } from "./seed";

test.use(PHONE);

async function seed() {
  const c = customer(`Tab ${Math.random().toString(36).slice(2, 6)}`);
  const m = model(c, "Rampe");
  const file = join(mkdtempSync(join(process.env.E2E_DATA_DIR!, "seed-")), "a.svg");
  writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#c33"/></svg>');
  await version(m); // 1: no drawings
  await version(m, { drawings: [file] });
  await version(m, { drawings: [file, file] });
  return `/k/${c.link}/${m.id}`;
}
const tab = (page: Page, name: string) => page.getByRole("tab", { name });
const viewer = (page: Page) => page.getByRole("img", { name: "3D-Ansicht von Rampe" });
const drawings = (page: Page) => page.getByRole("region", { name: "Zeichnungen" });

test("a click or the arrow keys switch, the address says which, and the rest of the page stays", async ({ page }) => {
  await page.goto(await seed());
  await page.waitForLoadState("networkidle");
  await expect(tab(page, "3D-Modell")).toHaveAttribute("aria-selected", "true");
  await expect(viewer(page)).toBeVisible();
  await expect(drawings(page)).toBeHidden();
  await noViolations(page);
  const canvas = await page.locator("canvas").first().elementHandle();
  await page.getByRole("textbox").first().fill("Bleibt stehen");
  await tab(page, "Zeichnungen 2").click();
  await expect(page).toHaveURL(/\?view=drawings$/);
  await expect(drawings(page)).toBeVisible();
  await expect(viewer(page)).toBeHidden();
  await expect(page.getByRole("textbox").first()).toHaveValue("Bleibt stehen");
  await noViolations(page);
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "3D-Modell")).toBeFocused();
  await expect(viewer(page)).toBeVisible();
  await expect(page).toHaveURL(/[a-f0-9]$/);
  // The same 3D view as before, filling its place.
  expect(await canvas!.evaluate((e: Element) => e.isConnected && e.clientWidth)).toBeGreaterThan(200);
  await page.keyboard.press("End");
  await expect(tab(page, "Zeichnungen 2")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(tab(page, "3D-Modell")).toBeFocused();
});

test("a link opens the drawings, another version keeps the tab, and one without drawings has none", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const path = await seed();
  await page.goto(`${path}?view=drawings`);
  await page.waitForLoadState("networkidle");
  await expect(drawings(page)).toBeVisible();
  const pick = async (n: number) => {
    await page.locator("summary").first().click();
    await page.getByRole("list", { name: "Versionen wählen" }).getByRole("link", { name: `Version ${n}` }).click();
  }; // prettier-ignore
  await pick(2);
  await expect(page).toHaveURL(/\?v=2&view=drawings$/);
  await expect(tab(page, "Zeichnungen 1")).toHaveAttribute("aria-selected", "true");
  await expect(drawings(page)).toBeVisible();
  // Opened hidden: the 3D view shows once its tab does.
  await tab(page, "3D-Modell").click();
  await expect(viewer(page)).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("canvas")
        .first()
        .evaluate((e) => e.clientWidth),
    )
    .toBeGreaterThan(300);
  if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/tab-late.png` });
  await tab(page, "Zeichnungen 1").click();
  await page.goto(`${path}?v=1&view=drawings`);
  await expect(viewer(page)).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("there are no tabs and both are shown", async ({ page }) => {
    await page.goto(await seed());
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(drawings(page)).toBeVisible();
    await expect(viewer(page)).toBeVisible();
    for (const n of [0, 1]) await expect(page.locator("[role=tabpanel]").nth(n)).toBeVisible();
  });
});

test("pictures", async ({ page }) => {
  test.skip(!process.env.PICS);
  const path = await seed();
  for (const w of [390, 1280])
    for (const q of ["", "?view=drawings"]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(path + q);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${process.env.PICS}/tab-${w}${q ? "d" : "m"}.png` });
    }
});
