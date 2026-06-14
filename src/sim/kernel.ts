// Lenia radial kernel — a normalized ring/shell. ∑K = 1, peak at nonzero
// radius, →0 at center and beyond R. Multi-shell via params.beta.

// Smooth bell-shell core used by Bert Chan's Lenia.
function bell(x: number, m: number, s: number): number {
  return Math.exp(-((x - m) * (x - m)) / (2 * s * s));
}

// The radial shell function on normalized radius r ∈ (0,1).
// beta = peak heights of each concentric shell; r is mapped into B equal bands.
export function kernelShell(r: number, beta: number[]): number {
  if (r <= 0 || r >= 1) return 0;
  const B = beta.length;
  const band = Math.min(Math.floor(r * B), B - 1);
  const rIn = (r * B) % 1; // position within the band, in (0,1)
  return beta[band] * bell(rIn, 0.5, 0.15);
}

export interface Kernel {
  /** Square weight grid, size×size, centered, row-major; sums to 1. */
  weights: Float32Array;
  size: number;
  R: number;
}

export function makeKernel(R: number, beta: number[]): Kernel {
  const size = 2 * R + 1;
  const c = R;
  const weights = new Float32Array(size * size);
  let sum = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - c;
      const dy = y - c;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const r = dist / R; // normalized radius
      const v = r < 1 ? kernelShell(r, beta) : 0;
      weights[y * size + x] = v;
      sum += v;
    }
  }
  // M2: kernel normalization — divide by the total so ∑K = 1 (remove → AC2 fails).
  for (let i = 0; i < weights.length; i++) weights[i] /= sum;
  return { weights, size, R };
}
