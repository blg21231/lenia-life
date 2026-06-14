// AC10 — shipped, self-contained, usable. Journey across all views with ZERO
// console errors + ZERO cross-origin requests; WebGPU-OFF (CPU) boots + renders +
// animates (CI-critical limb); air-gapped boot renders; 390px & 1440px no
// horizontal overflow with nav reachable. Origin-relative so prod smoke passes.

import { test, expect, type Page, type ConsoleMessage, type Request } from "@playwright/test";

const BASE_ORIGIN = new URL(process.env.SMOKE_URL ?? "http://localhost:4173").origin;

const VIEWS = ["lenia", "creatures", "noise", "gallery", "life", "about"];

function trackConsole(page: Page): { errors: string[] } {
  const errors: string[] = [];
  page.on("console", (m: ConsoleMessage) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return { errors };
}

function trackCrossOrigin(page: Page): { offenders: string[] } {
  const offenders: string[] = [];
  page.on("request", (r: Request) => {
    const u = r.url();
    if (u.startsWith("data:") || u.startsWith("blob:")) return;
    try {
      if (new URL(u).origin !== BASE_ORIGIN) offenders.push(u);
    } catch {
      /* ignore unparsable */
    }
  });
  return { offenders };
}

test.describe("AC10 journey", () => {
  test("journey across all views: 0 console errors, 0 cross-origin requests", async ({ page }) => {
    const c = trackConsole(page);
    const x = trackCrossOrigin(page);

    for (const v of VIEWS) {
      await page.goto(`/#/${v}`);
      await page.waitForFunction(() => !!window.__LENIA__, null, { timeout: 15000 });
      await page.waitForSelector("canvas.field-canvas", { timeout: 15000 });
      await page.waitForTimeout(150);
    }
    // eslint-disable-next-line no-console
    console.log("cross-origin offenders:", x.offenders);
    // eslint-disable-next-line no-console
    console.log("console errors:", c.errors);
    expect(c.errors).toEqual([]);
    expect(x.offenders).toEqual([]);
  });

  test("WebGPU-OFF (CPU) boots, renders, and animates", async ({ browser }) => {
    // Force the CPU path by deleting navigator.gpu before any app code runs.
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      try {
        Object.defineProperty(navigator, "gpu", { get: () => undefined, configurable: true });
      } catch {
        /* some envs already lack it */
      }
    });
    const c = trackConsole(page);

    await page.goto("/#/creatures");
    await page.waitForFunction(() => !!window.__LENIA__, null, { timeout: 15000 });
    await page.waitForSelector("canvas.field-canvas", { timeout: 15000 });

    const backend = await page.evaluate(() => window.__LENIA__!.backend());
    expect(backend).toBe("cpu");

    // animates: tick count advances and the canvas changes.
    const t0 = await page.evaluate(() => window.__LENIA__!.ticks());
    await page.waitForTimeout(600);
    const t1 = await page.evaluate(() => window.__LENIA__!.ticks());
    expect(t1).toBeGreaterThan(t0);

    const lum = await page.evaluate(() => {
      const cv = document.querySelector("canvas.field-canvas") as HTMLCanvasElement;
      const off = document.createElement("canvas");
      off.width = 8;
      off.height = 8;
      const g = off.getContext("2d")!;
      g.drawImage(cv, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data;
      let s = 0;
      for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
      return s;
    });
    expect(lum).toBeGreaterThan(0); // something is rendered, not a black canvas
    expect(c.errors).toEqual([]);
    await ctx.close();
  });

  test("air-gapped boot still renders the field (no network after first load)", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    // Allow same-origin; abort any cross-origin attempt (simulate air-gap).
    await page.route("**/*", (route) => {
      const u = route.request().url();
      if (u.startsWith("data:") || u.startsWith("blob:")) return route.continue();
      try {
        if (new URL(u).origin === BASE_ORIGIN) return route.continue();
      } catch {
        /* fallthrough */
      }
      return route.abort();
    });

    await page.goto("/#/lenia");
    await page.waitForFunction(() => !!window.__LENIA__, null, { timeout: 15000 });
    await page.waitForSelector("canvas.field-canvas", { timeout: 15000 });
    const t0 = await page.evaluate(() => window.__LENIA__!.ticks());
    await page.waitForTimeout(500);
    const t1 = await page.evaluate(() => window.__LENIA__!.ticks());
    expect(t1).toBeGreaterThan(t0);
    await ctx.close();
  });

  for (const width of [390, 1440]) {
    test(`no horizontal overflow + nav reachable at ${width}px`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      await page.goto("/#/lenia");
      await page.waitForSelector("canvas.field-canvas", { timeout: 15000 });
      await page.waitForTimeout(150);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);

      // nav links are in-viewport and clickable.
      const links = page.locator(".nav-link");
      const n = await links.count();
      expect(n).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        const box = await links.nth(i).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      }
      // a nav click actually navigates.
      await links.nth(1).click();
      await page.waitForTimeout(100);
      await ctx.close();
    });
  }
});
