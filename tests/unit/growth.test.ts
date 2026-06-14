import { describe, it, expect } from "vitest";
import { growth } from "../../src/sim/growth";
import { ORBIUM } from "../../src/sim/types";

// covers AC2 — growth function G: bell at μ, G(μ)=+1, symmetric, → −1 far from μ.

const { mu, sigma } = ORBIUM;

describe("AC2 growth is a bell centered at mu with G(mu)=+1", () => {
  it("peaks at +1 exactly at mu", () => {
    expect(growth(mu, mu, sigma)).toBeCloseTo(1, 12);
  });

  it("is symmetric in its argument about mu", () => {
    for (const d of [0.005, 0.01, 0.03, 0.1]) {
      expect(growth(mu + d, mu, sigma)).toBeCloseTo(growth(mu - d, mu, sigma), 12);
    }
  });

  it("approaches -1 far from mu", () => {
    expect(growth(mu + 1, mu, sigma)).toBeCloseTo(-1, 6);
    expect(growth(mu - 1, mu, sigma)).toBeCloseTo(-1, 6);
  });

  it("is monotone decreasing in |x - mu| on each side", () => {
    expect(growth(mu, mu, sigma)).toBeGreaterThan(growth(mu + 0.01, mu, sigma));
    expect(growth(mu + 0.01, mu, sigma)).toBeGreaterThan(growth(mu + 0.05, mu, sigma));
  });
});
