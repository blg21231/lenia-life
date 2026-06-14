// Lenia growth function G: a bell centered at μ, G(μ)=+1, symmetric, → −1 far
// from μ. G(x) = 2·exp(−(x−μ)²/(2σ²)) − 1.

export function growth(x: number, mu: number, sigma: number): number {
  // M3: growth center μ — shifting μ off 0.15 kills the Orbium (AC3).
  const d = x - mu;
  return 2 * Math.exp(-(d * d) / (2 * sigma * sigma)) - 1;
}
