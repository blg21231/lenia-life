// AC7 — sim-driven, visible-canvas firewall. Proves the PIXELS the user sees are
// the computed core field (mutation M6) and that the controls actually drive the
// rule (mutation M5). All measurements go through window.__LENIA__ + canvas
// pixel readback (real GPU via the ANGLE flags in playwright.config.ts).

import { test, expect, type Page } from "@playwright/test";

const N = 32; // downsample grid for the correlation

async function gotoApp(page: Page, view = "creatures"): Promise<void> {
  await page.goto(`/#/${view}`);
  await page.waitForFunction(() => !!window.__LENIA__, null, { timeout: 15000 });
  await page.waitForSelector("canvas.field-canvas", { timeout: 15000 });
}

// Read the visible canvas, downsample to n×n mean luminance (0..1).
async function canvasLum(page: Page, n: number): Promise<number[]> {
  return page.evaluate((nn) => {
    const cv = document.querySelector("canvas.field-canvas") as HTMLCanvasElement;
    const off = document.createElement("canvas");
    off.width = nn;
    off.height = nn;
    const ctx = off.getContext("2d")!;
    // drawImage downsamples the live WebGL canvas into nn×nn.
    ctx.drawImage(cv, 0, 0, nn, nn);
    const data = ctx.getImageData(0, 0, nn, nn).data;
    const out: number[] = [];
    for (let i = 0; i < nn * nn; i++) {
      const r = data[i * 4],
        g = data[i * 4 + 1],
        b = data[i * 4 + 2];
      out.push((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    }
    return out;
  }, n);
}

function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let ma = 0,
    mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let num = 0,
    da = 0,
    db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma,
      xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  const den = Math.sqrt(da * db);
  return den === 0 ? 0 : num / den;
}

async function steps(page: Page, k: number): Promise<void> {
  // The render loop steps on rAF; wait by tick count via the hook.
  const start = await page.evaluate(() => window.__LENIA__!.ticks());
  await page.waitForFunction(
    ({ s, k }) => window.__LENIA__!.ticks() >= s + k,
    { s: start, k },
    { timeout: 20000 },
  );
}

test.describe("AC7 firewall — rendered pixels ARE the core field", () => {
  test("firewall: brushing raises the corresponding visible-canvas region luminance", async ({
    page,
  }) => {
    await gotoApp(page, "lenia");
    await page.evaluate(() => window.__LENIA__!.setPaused(true));
    await page.waitForTimeout(150);

    // Brush a large bright blob in the TOP-LEFT region of the grid (well away from
    // the centered boot creature), then assert the max luminance in the top-left
    // quadrant of the visible canvas rises. Quadrant-scoped so it's robust to the
    // canvas aspect ratio / texture flip while still proving the PIXELS the user
    // sees track the brushed core region (mutation M6). Grid coords (24,24) sit in
    // the top-left quadrant for any simulated grid size >= 64.
    const GX = 24,
      GY = 24;
    const M = 64;
    const quadMax = (lum: number[]): number => {
      let mx = 0;
      for (let r = 0; r < M / 2; r++)
        for (let c = 0; c < M / 2; c++) mx = Math.max(mx, lum[r * M + c]);
      return mx;
    };

    const before = quadMax(await canvasLum(page, M));
    await page.evaluate(
      ({ gx, gy }) => window.__LENIA__!.brush(gx, gy, 22, 1.0),
      { gx: GX, gy: GY },
    );
    await page.waitForTimeout(250);
    const after = quadMax(await canvasLum(page, M));
    // eslint-disable-next-line no-console
    console.log("firewall brush quadrant max lum before", before.toFixed(3), "after", after.toFixed(3));

    expect(after).toBeGreaterThan(before + 0.05);
  });

  test("firewall: rendered canvas correlates >=0.9 (Pearson) with coreField on a fixed seed/step", async ({
    page,
  }) => {
    // The canonical Orbium gives a deterministic, high-contrast field: where the
    // core is bright the canvas must be bright and vice-versa. The visible
    // luminance is monotonic in the field value, so the structure tracks ≥0.9.
    await gotoApp(page, "creatures");
    await page.evaluate(() => window.__LENIA__!.load("orbium"));
    await steps(page, 20);
    await page.evaluate(() => window.__LENIA__!.setPaused(true));
    await page.waitForTimeout(200);

    const core = await page.evaluate((n) => window.__LENIA__!.coreField(n), N);
    const lum = await canvasLum(page, N);
    const r = pearson(core, lum);
    // eslint-disable-next-line no-console
    console.log("rendered<->core Pearson r =", r.toFixed(4));
    expect(r).toBeGreaterThanOrEqual(0.9);
  });

  test("freeze/resume: pause holds the canvas (<=0.1%), resume changes it (>=1%)", async ({
    page,
  }) => {
    // Use the noise view: a vigorously-churning field makes the freeze (held) vs
    // resume (changed) contrast unambiguous, still driven entirely by the core.
    await gotoApp(page, "noise");
    await steps(page, 10);
    await page.evaluate(() => window.__LENIA__!.setPaused(true));
    await page.waitForTimeout(150);

    const a = await canvasLum(page, 48);
    await page.waitForTimeout(450);
    const b = await canvasLum(page, 48);
    const frozenChange = meanAbsDiff(a, b);
    // eslint-disable-next-line no-console
    console.log("freeze change", frozenChange.toFixed(5));
    expect(frozenChange).toBeLessThanOrEqual(0.001);

    await page.evaluate(() => window.__LENIA__!.setPaused(false));
    await steps(page, 25);
    await page.evaluate(() => window.__LENIA__!.setPaused(true));
    await page.waitForTimeout(100);
    const c = await canvasLum(page, 48);
    const resumedChange = meanAbsDiff(a, c);
    // eslint-disable-next-line no-console
    console.log("resume change", resumedChange.toFixed(5));
    expect(resumedChange).toBeGreaterThanOrEqual(0.01);
  });
});

test.describe("AC7 mu causality", () => {
  test("mu: outside the viable band the Orbium dies; viable keeps it alive", async ({ page }) => {
    await gotoApp(page, "creatures");

    // viable band: load Orbium (mu=0.15), run, mass stays up.
    await page.evaluate(() => {
      window.__LENIA__!.load("orbium");
      window.__LENIA__!.setParam("mu", 0.15);
    });
    const m0 = await page.evaluate(() => window.__LENIA__!.mass());
    await steps(page, 120);
    const mViable = await page.evaluate(() => window.__LENIA__!.mass());
    expect(mViable).toBeGreaterThan(m0 * 0.5);

    // lethal mu: reload, push mu far outside the band → mass collapses.
    await page.evaluate(() => {
      window.__LENIA__!.load("orbium");
      window.__LENIA__!.setParam("mu", 0.35);
    });
    const m1 = await page.evaluate(() => window.__LENIA__!.mass());
    await steps(page, 120);
    const mDead = await page.evaluate(() => window.__LENIA__!.mass());
    // eslint-disable-next-line no-console
    console.log("mu viable mass", mViable.toFixed(1), "lethal mass", mDead.toFixed(1));
    expect(mDead).toBeLessThan(m1 * 0.1);
  });
});

test.describe("AC7 sigma/kernel + dt causality", () => {
  test("sigma: outside the viable band kills/transforms the creature; viable keeps it", async ({
    page,
  }) => {
    await gotoApp(page, "creatures");
    await page.evaluate(() => {
      window.__LENIA__!.load("orbium");
      window.__LENIA__!.setParam("sigma", 0.017);
    });
    const m0 = await page.evaluate(() => window.__LENIA__!.mass());
    await steps(page, 120);
    const viable = await page.evaluate(() => window.__LENIA__!.mass());
    expect(viable).toBeGreaterThan(m0 * 0.5);

    await page.evaluate(() => {
      window.__LENIA__!.load("orbium");
      window.__LENIA__!.setParam("sigma", 0.08);
    });
    const m1 = await page.evaluate(() => window.__LENIA__!.mass());
    await steps(page, 120);
    const dead = await page.evaluate(() => window.__LENIA__!.mass());
    // eslint-disable-next-line no-console
    console.log("sigma viable", viable.toFixed(1), "lethal", dead.toFixed(1));
    // either dies or saturates/transforms — assert it left the band.
    expect(Math.abs(dead - m1) / m1).toBeGreaterThan(0.5);
  });

  test("dt: |dA| per step is strictly increasing across dt in {0.05, 0.1, 0.2}", async ({
    page,
  }) => {
    await gotoApp(page, "creatures");

    // Measure |ΔA| PER STEP, normalized by the exact tick count elapsed (so it is
    // robust to how many frames the rAF loop advances between samples).
    const n = 36;
    const measureDelta = async (dt: number): Promise<number> => {
      await page.evaluate((d) => {
        window.__LENIA__!.load("orbium");
        window.__LENIA__!.setParam("dt", d);
        window.__LENIA__!.setPaused(false);
      }, dt);
      // Atomically pause + snapshot {tick, field} so before/after map to exact ticks.
      const snap = async (): Promise<{ t: number; f: number[] }> =>
        page.evaluate((nn) => {
          window.__LENIA__!.setPaused(true);
          return { t: window.__LENIA__!.ticks(), f: window.__LENIA__!.coreField(nn) };
        }, n);
      const a = await snap();
      await page.evaluate(() => window.__LENIA__!.setPaused(false));
      await steps(page, 4);
      const b = await snap();
      const dticks = Math.max(1, b.t - a.t);
      let s = 0;
      for (let i = 0; i < a.f.length; i++) s += Math.abs(b.f[i] - a.f[i]);
      return s / dticks;
    };

    const d05 = await measureDelta(0.05);
    const d10 = await measureDelta(0.1);
    const d20 = await measureDelta(0.2);
    // eslint-disable-next-line no-console
    console.log("dt |dA|:", d05.toFixed(3), d10.toFixed(3), d20.toFixed(3));
    expect(d10).toBeGreaterThan(d05);
    expect(d20).toBeGreaterThan(d10);
  });
});

function meanAbsDiff(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]);
  return s / n;
}
