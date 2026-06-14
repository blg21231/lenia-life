// AC8 (render limb) — the gallery shows >=6 creatures; clicking each loads + runs
// it; assert it becomes non-empty (>0.5% of cells >0.1) AND animates (frame-to-
// frame pixel change >=1% over 10 steps). A creature that loads dead/static FAILS.

import { test, expect, type Page } from "@playwright/test";

async function gotoGallery(page: Page): Promise<void> {
  await page.goto("/#/gallery");
  await page.waitForFunction(() => !!window.__LENIA__, null, { timeout: 15000 });
  await page.waitForSelector(".creature-card", { timeout: 15000 });
}

async function steps(page: Page, k: number): Promise<void> {
  const start = await page.evaluate(() => window.__LENIA__!.ticks());
  await page.waitForFunction(
    ({ s, k }) => window.__LENIA__!.ticks() >= s + k,
    { s: start, k },
    { timeout: 20000 },
  );
}

// fraction of VISIBLE-CANVAS cells above 0.1 luminance — measured on what the
// gallery actually shows (Conway creatures render their real B3/S23 sub-sim;
// Lenia creatures render the firewalled driver). Background floor is subtracted.
async function nonEmptyFrac(page: Page): Promise<number> {
  // 128² read so a compact soliton (the Orbium) isn't averaged below the floor.
  const lum = await canvasLum(page, 128);
  let c = 0;
  for (const v of lum) if (v > 0.1) c++;
  return c / lum.length;
}

async function canvasLum(page: Page, n: number): Promise<number[]> {
  return page.evaluate((nn) => {
    const cv = document.querySelector("canvas.field-canvas") as HTMLCanvasElement;
    const off = document.createElement("canvas");
    off.width = nn;
    off.height = nn;
    const ctx = off.getContext("2d")!;
    ctx.drawImage(cv, 0, 0, nn, nn);
    const data = ctx.getImageData(0, 0, nn, nn).data;
    const out: number[] = [];
    for (let i = 0; i < nn * nn; i++)
      out.push((0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255);
    return out;
  }, n);
}

// Fraction of canvas cells whose luminance changed appreciably between frames —
// a moving/pulsing organism flips the cells it enters and vacates, so this is the
// honest "animates" signal (a static field changes ~0% of cells).
function changedFrac(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let c = 0;
  for (let i = 0; i < n; i++) if (Math.abs(a[i] - b[i]) > 0.04) c++;
  return c / n;
}

test.describe("AC8 gallery walk", () => {
  test("the gallery shows >=6 creatures", async ({ page }) => {
    await gotoGallery(page);
    const count = await page.locator(".creature-card").count();
    expect(count).toBeGreaterThanOrEqual(6);
  });

  test("clicking each creature loads it non-empty and animates", async ({ page }) => {
    await gotoGallery(page);
    const ids = await page.$$eval(".creature-card", (els) =>
      els.map((e) => (e as HTMLElement).dataset.creature as string),
    );
    expect(ids.length).toBeGreaterThanOrEqual(6);

    for (const id of ids) {
      await page.evaluate(() => window.__LENIA__!.setPaused(false));
      await page.click(`.creature-card[data-creature="${id}"]`);
      // let it load + settle a couple frames
      await steps(page, 3);

      const frac = await nonEmptyFrac(page);
      expect(frac, `creature ${id} should be non-empty`).toBeGreaterThan(0.005);

      const a = await canvasLum(page, 64);
      await steps(page, 10);
      const b = await canvasLum(page, 64);
      const change = changedFrac(a, b);
      // eslint-disable-next-line no-console
      console.log(`creature ${id}: nonEmpty=${frac.toFixed(4)} animate=${change.toFixed(4)}`);
      expect(change, `creature ${id} should animate`).toBeGreaterThanOrEqual(0.01);
    }
  });
});
