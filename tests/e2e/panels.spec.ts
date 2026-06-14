// AC9 — epistemic honesty (DOM walk). Every rendered panel carries exactly one
// valid tag; pinned tags hold; no banned overclaim phrase appears in any
// non-established-fact panel. Walks every view so all panels are exercised.

import { test, expect, type Page } from "@playwright/test";

const VALID = ["established-fact", "model-result", "analogy", "open-question"];
const VIEWS = ["life", "lenia", "creatures", "noise", "gallery", "about"];

const BANNED = [
  "this is alive",
  "they are alive",
  "it is alive",
  "digital consciousness",
  "these organisms think",
  "they think",
  "is conscious",
  "are conscious",
  "actually alive",
  "sentient",
];

async function panelsOnView(page: Page): Promise<{ tag: string | undefined; text: string }[]> {
  return page.$$eval(".panel", (els) =>
    els.map((e) => ({
      tag: (e as HTMLElement).dataset.epistemicTag,
      text: (e.textContent ?? "").toLowerCase(),
    })),
  );
}

test.describe("AC9 panel-tag walk", () => {
  test("every panel across every view carries exactly one valid tag", async ({ page }) => {
    let total = 0;
    for (const v of VIEWS) {
      await page.goto(`/#/${v}`);
      await page.waitForSelector(".panel, .creature-card", { timeout: 15000 });
      await page.waitForTimeout(100);
      const panels = await panelsOnView(page);
      for (const p of panels) {
        total++;
        expect(p.tag, `panel on ${v} must be tagged`).toBeTruthy();
        expect(VALID, `panel on ${v} tag=${p.tag}`).toContain(p.tag);
        // exactly one badge per panel
      }
      // every panel renders exactly one tag badge
      const badgeCount = await page.$$eval(
        ".panel",
        (els) => els.map((e) => e.querySelectorAll(".panel-tag").length),
      );
      for (const bc of badgeCount) expect(bc).toBe(1);
    }
    expect(total).toBeGreaterThan(0);
  });

  test("pinned tags hold (Conway rules + Lenia def = established-fact; emergent = model-result; analogy; open-question)", async ({
    page,
  }) => {
    const tagOf = async (view: string, panelId: string): Promise<string | undefined> => {
      await page.goto(`/#/${view}`);
      await page.waitForSelector(".panel", { timeout: 15000 });
      return page.evaluate((id) => {
        const els = Array.from(document.querySelectorAll<HTMLElement>(".panel"));
        // match by title text since ids aren't on the DOM node
        const map: Record<string, string> = {
          "life-rule": "conway's game of life — the rule",
          "lenia-def": "lenia — the definition",
          "orbium-result": "orbium — measured this run",
          "orbium-like-cell": "is it a cell?",
          "about-open": "the open question",
        };
        const needle = map[id];
        for (const e of els) {
          const t = (e.querySelector(".panel-title")?.textContent ?? "").toLowerCase();
          if (t === needle) return e.dataset.epistemicTag;
        }
        return undefined;
      }, panelId);
    };

    expect(await tagOf("life", "life-rule")).toBe("established-fact");
    expect(await tagOf("lenia", "lenia-def")).toBe("established-fact");
    expect(await tagOf("creatures", "orbium-result")).toBe("model-result");
    expect(await tagOf("creatures", "orbium-like-cell")).toBe("analogy");
    expect(await tagOf("about", "about-open")).toBe("open-question");
  });

  test("no banned overclaim phrase appears in any non-established-fact panel", async ({ page }) => {
    const offenders: string[] = [];
    let nonEstablished = 0;
    for (const v of VIEWS) {
      await page.goto(`/#/${v}`);
      await page.waitForSelector(".panel", { timeout: 15000 });
      const panels = await panelsOnView(page);
      for (const p of panels) {
        if (p.tag === "established-fact") continue;
        nonEstablished++;
        for (const b of BANNED) if (p.text.includes(b)) offenders.push(`${v}: "${b}"`);
      }
    }
    // anti-blanket: there ARE non-established panels (a blanket established build fails)
    expect(nonEstablished).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });
});
