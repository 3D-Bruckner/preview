// A version's drawings, large: opened by a click on one, gone through by arrow keys, swipes, clicks and buttons, round and round.
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { PHONE } from "./app";
import { noViolations } from "./axe";
import { customer, model, version } from "./seed";

test.use({ ...PHONE, hasTouch: true });

const svg = (w: number, h: number, colour: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${colour}"/></svg>`;

/** Opens a model whose newest version has these files as drawings, in this order. */
async function open(page: Page, files: [string, string][]) {
  const c = customer(`Lina ${Math.random().toString(36).slice(2, 6)}`);
  const m = model(c, "Rampe");
  const dir = mkdtempSync(join(process.env.E2E_DATA_DIR!, "seed-"));
  const drawings = files.map(([name, content]) => {
    writeFileSync(join(dir, name), content);
    return join(dir, name);
  });
  await version(m, { drawings });
  await page.goto(`/k/${c.link}/${m.id}?view=drawings`);
  await page.waitForLoadState("networkidle");
}
const PDF = "%PDF-1.4\n%%EOF\n";
const four: [string, string][] = [
  ["a.svg", svg(1200, 800, "#c33")],
  ["b.pdf", PDF],
  ["c.svg", svg(300, 1500, "#3c3")],
  ["d.svg", svg(40, 20, "#33c")],
];
const box = (page: Page) => page.getByRole("dialog", { name: "Zeichnungen" });
const large = (page: Page) => box(page).getByRole("img");
const thumb = (page: Page, n: number) => page.getByRole("button", { name: `Zeichnung ${n} groß ansehen` });
const at = (page: Page, n: number) => expect(large(page)).toHaveAttribute("alt", `Zeichnung ${n}`);

test("the arrow keys and the buttons go round both ways, past the PDF; Escape closes and gives the focus back", async ({ page }) => {
  await open(page, four);
  await thumb(page, 3).click();
  await at(page, 3);
  await expect(box(page).getByRole("status")).toHaveText("Zeichnung 3 von 4");
  await noViolations(page);
  for (const [key, n] of [
    ["ArrowRight", 4],
    ["ArrowRight", 1],
    ["ArrowLeft", 4],
    ["ArrowLeft", 3],
    ["ArrowLeft", 1],
  ] as const) {
    await page.keyboard.press(key);
    await at(page, n);
  }
  await box(page).getByRole("button", { name: "Vorige Zeichnung" }).click();
  await at(page, 4);
  await box(page).getByRole("button", { name: "Nächste Zeichnung" }).click();
  await at(page, 1);
  await page.keyboard.press("Escape");
  await expect(box(page)).toHaveCount(0);
  await expect(thumb(page, 3)).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
});

test("a click on the picture shows the next one, a click beside it and the X close", async ({ page }) => {
  await open(page, four);
  await thumb(page, 4).click();
  await large(page).click();
  await at(page, 1);
  await page.mouse.click(5, 120);
  await expect(box(page)).toHaveCount(0);
  await thumb(page, 1).click();
  await box(page).getByRole("button", { name: "Schließen" }).click();
  await expect(box(page)).toHaveCount(0);
});

test("a swipe by finger goes on or back and round, and is not a click too; a short one stays", async ({ page }) => {
  await open(page, four);
  await thumb(page, 1).click();
  await at(page, 1);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (from: number, to: number) => {
    const point = (x: number) => [{ x, y: 420 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
    for (let i = 1; i <= 5; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(from + ((to - from) * i) / 5) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  for (const [from, to, n] of [
    [300, 100, 3],
    [300, 100, 4],
    [300, 100, 1],
    [100, 300, 4],
    [200, 170, 4],
  ] as const) {
    await swipe(from, to);
    await page.waitForTimeout(400);
    await at(page, n);
  }
  await expect(large(page)).not.toHaveAttribute("style", /translate/);
});

test("the mouse drags too, without the click that follows counting", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, four);
  await thumb(page, 1).click();
  await page.mouse.move(700, 400);
  await page.mouse.down();
  await page.mouse.move(500, 400, { steps: 5 });
  await page.mouse.up();
  await at(page, 3);
  // Too short to go on: the picture stays, so the browser does send a click, which must do nothing.
  await page.mouse.move(700, 400);
  await page.mouse.down();
  await page.mouse.move(670, 400, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  await at(page, 3);
});

test("every drawing fits the window, a tiny one enlarged", async ({ page }) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await open(page, four);
    await thumb(page, 1).click();
    for (const n of [1, 3, 4]) {
      await at(page, n);
      await expect(large(page)).toHaveAttribute("style", /aspect-ratio/);
      const b = (await large(page).boundingBox())!;
      expect(b.x, `${n}`).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(size.width);
      expect(b.y + b.height).toBeLessThanOrEqual(size.height);
      // In its own shape (no bars), filling the window's width or height up to the controls.
      expect(b.width / b.height).toBeCloseTo({ 1: 1.5, 3: 0.2, 4: 2 }[n]!, 1);
      const side = size.width >= 640 ? 80 : 12;
      expect(Math.min(size.width - 2 * side - b.width, size.height - 128 - b.height)).toBeLessThan(2);
      if (process.env.PICS) await page.screenshot({ path: `${process.env.PICS}/lb-${size.width}-${n}.png` });
      await page.keyboard.press("ArrowRight");
    }
  }
});

test("a single picture has nothing to go to", async ({ page }) => {
  await open(page, four.slice(0, 2));
  await thumb(page, 1).click();
  await expect(box(page).getByRole("button")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await large(page).click();
  await at(page, 1);
});
