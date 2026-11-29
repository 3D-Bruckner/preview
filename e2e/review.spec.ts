// The model page as a review: the parts of the version's 3MF listed with their filament, shown alone (focus), hidden (the eye) and
// highlighted, the measurements of what is shown, and the view's tools. plates.3mf is a Bambu-style project: Halter (a 20 mm box), Spule
// split into two parts by filament (10 mm boxes; a third box is a modifier, neither listed nor drawn).
import { expect, test, type Page } from "@playwright/test";
import { PHONE } from "./app";
import { apart, look, MOVING } from "./look";
import { customer, model, version } from "./seed";

test.use(PHONE);

async function open(page: Page, threemf: string, title: string) {
  const c = customer(`Prüfer ${Math.random().toString(36).slice(2, 6)}`);
  const m = model(c, title);
  await version(m, { threemf });
  await page.goto(`/k/${c.link}/${m.id}`);
  await expect(page.getByRole("img", { name: `3D-Ansicht von ${title}` })).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
}

const dims = (page: Page) => page.getByRole("region", { name: /Maße/ });
const parts = (page: Page) => page.getByRole("region", { name: /Teile/ });
async function measured(page: Page) {
  return dims(page).locator("dd").allInnerTexts();
}

test("lists the parts with their filament; several parts are shown alone together, with a bar back to the whole model, and measured", async ({ page }) => {
  await open(page, "plates.3mf", "Spulenhalter");
  const rows = parts(page).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Halter");
  await expect(rows.nth(0)).toContainText("PLA · #00ae42");
  await expect(rows.nth(1)).toContainText("Spule 1");
  await expect(rows.nth(1)).toContainText("PETG · #ffffff");
  await expect(rows.nth(2)).toContainText("Spule 2");
  // Two plates: as a whole the parts have no size, and the view lays the plates close together, not a bed apart.
  await expect(dims(page)).toContainText("auf 2 Platten");
  await expect(dims(page)).toContainText("Teile einer Platte");
  expect(await measured(page)).toEqual([]);
  await expect(page.locator("[data-focus-bar]")).toHaveCount(0);

  await page.getByRole("button", { name: "Spule 1 zur Ansicht hinzufügen" }).click();
  const out = page.getByRole("button", { name: "Spule 1 aus der Ansicht nehmen" });
  await expect(out).toHaveAttribute("aria-pressed", "true");
  await expect(dims(page).getByRole("heading")).toContainText("Spule 1");
  await expect(parts(page).getByRole("heading")).toContainText("1 von 3 gezeigt");
  await expect.poll(() => measured(page)).toEqual(["10 mm", "10 mm", "10 mm"]);

  await page.getByRole("button", { name: "Halter zur Ansicht hinzufügen" }).click();
  await expect(page.locator("[data-focus-bar]")).toContainText("Nur Halter + Spule 1");
  await expect(dims(page).getByRole("heading")).toContainText("Halter + Spule 1");
  // On different plates: together they have no size.
  await expect(dims(page)).toContainText("Teile einer Platte");
  expect(await measured(page)).toEqual([]);

  await out.click();
  await expect.poll(() => measured(page)).toEqual(["20 mm", "20 mm", "20 mm"]);
  await page.locator("[data-focus-bar]").getByRole("button", { name: "Ganzes Modell" }).click();
  await expect(page.locator("[data-focus-bar]")).toHaveCount(0);
  await expect(dims(page)).toContainText("auf 2 Platten");
});

test("the view's tools: the view cube, perspective or orthographic, the grid and fit", async ({ page }) => {
  await open(page, "plates.3mf", "Spulenhalter");
  const view = page.getByRole("img", { name: "3D-Ansicht von Spulenhalter" });
  const cube = page.getByRole("group", { name: "Ansicht" });
  const opened = await look(page, view);
  // A side's middle looks straight at it; the cube turns with the camera, so the side clicked faces the viewer.
  await cube.getByRole("button", { name: "Oben" }).click();
  await expect.poll(async () => apart(await look(page, view), opened), MOVING).toBeGreaterThan(0.05);
  const top = cube.locator('[data-face="top"]');
  await expect.poll(() => top.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(60);
  const fromAbove = await look(page, view);

  const projection = page.getByRole("group", { name: "Projektion" });
  await expect(projection.getByRole("button", { name: "Perspektive" })).toHaveAttribute("aria-pressed", "true");
  await projection.getByRole("button", { name: "Orthografisch" }).click();
  await expect(projection.getByRole("button", { name: "Orthografisch" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => apart(await look(page, view), fromAbove), MOVING).toBeGreaterThan(0.01);
  await page.getByRole("button", { name: "Einpassen" }).click();
  await expect(projection.getByRole("button", { name: "Orthografisch" })).toHaveAttribute("aria-pressed", "true");

  const grid = page.getByRole("button", { name: "Raster" });
  const stage = page.locator("[data-stage]");
  await expect(grid).toHaveAttribute("aria-pressed", "true");
  expect(await stage.evaluate((el) => getComputedStyle(el).backgroundImage)).not.toBe("none");
  await grid.click();
  await expect(grid).toHaveAttribute("aria-pressed", "false");
  expect(await stage.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe("none");
});

test("on a desktop, the measurements chip over the view says the whole model's size", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "ramp.3mf", "Rampe");
  await expect(page.getByTestId("size-chip")).toHaveText("20 × 20 × 20 mm");
});

test("another version starts the review over: the whole model, nothing picked", async ({ page }) => {
  const c = customer(`Prüfer ${Math.random().toString(36).slice(2, 6)}`);
  const m = model(c, "Spulenhalter");
  await version(m, { threemf: "ramp.3mf", note: "Rampe" });
  await version(m, { threemf: "plates.3mf", note: "Spule" });
  await page.goto(`/k/${c.link}/${m.id}`);
  const view = page.getByRole("img", { name: "3D-Ansicht von Spulenhalter" });
  await expect(view).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
  await page.getByRole("button", { name: "Spule 1 zur Ansicht hinzufügen" }).click();
  await expect.poll(() => measured(page)).toEqual(["10 mm", "10 mm", "10 mm"]);

  const newest = (await view.getAttribute("data-threemf"))!;
  await page.getByText("Version 2 ·", { exact: false }).first().click();
  await page
    .getByRole("list", { name: "Versionen wählen" })
    .getByRole("link", { name: /Version 1/ })
    .click();
  await expect(view).not.toHaveAttribute("data-threemf", newest);
  await expect(view).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
  await expect(dims(page)).toContainText("ganzes Modell");
  await expect.poll(() => measured(page)).toEqual(["20 mm", "20 mm", "20 mm"]);
});

test("pointing at a part's row, or tabbing into it, lights the part up in the view; leaving puts it back", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Side by side, so screenshotting the view doesn't scroll the row away from under the pointer.
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "plates.3mf", "Spulenhalter");
  const view = page.getByRole("img", { name: "3D-Ansicht von Spulenhalter" });
  // Shown alone, the part fills the view, so its colour weighs in the picture.
  await page.getByRole("button", { name: "Halter zur Ansicht hinzufügen" }).click();
  await page.mouse.move(0, 0);
  await page.getByRole("button", { name: "Halter aus der Ansicht nehmen" }).blur();
  await expect.poll(() => measured(page)).toEqual(["20 mm", "20 mm", "20 mm"]);
  await page.waitForTimeout(500);
  const before = await look(page, view);
  const row = parts(page).getByRole("listitem").filter({ hasText: "Halter" });

  await row.hover();
  await expect.poll(async () => apart(await look(page, view), before), MOVING).toBeGreaterThan(0.05);
  await page.mouse.move(0, 0);
  await expect.poll(async () => apart(await look(page, view), before), MOVING).toBeLessThan(0.01);

  await page.getByRole("button", { name: "Halter aus der Ansicht nehmen" }).focus();
  await expect.poll(async () => apart(await look(page, view), before), MOVING).toBeGreaterThan(0.05);
  await page.getByRole("button", { name: "Halter aus der Ansicht nehmen" }).blur();
  await expect.poll(async () => apart(await look(page, view), before), MOVING).toBeLessThan(0.01);
});

test("Vollbild shows the view across the screen, and again leaves it", async ({ page }) => {
  await open(page, "plates.3mf", "Spulenhalter");
  const full = page.getByRole("button", { name: "Vollbild" });
  const stage = page.locator("[data-stage]");
  const small = (await stage.boundingBox())!.height;
  await full.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect.poll(async () => (await stage.boundingBox())!.height).toBeGreaterThan(small + 100);
  await full.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await expect.poll(async () => (await stage.boundingBox())!.height).toBe(small);
});
