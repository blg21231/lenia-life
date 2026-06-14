// Ambient type for the in-page testability hook used by the e2e specs.
// Mirrors the LeniaHook seam (src/sim/types.ts) WITHOUT importing /src (those
// paths 404 under vite preview). Kept minimal — only what the specs touch.

export {};

declare global {
  interface Window {
    __LENIA__?: {
      setPaused(p: boolean): void;
      isPaused(): boolean;
      mass(): number;
      com(): [number, number];
      coreField(n: number): number[];
      setParam(name: "mu" | "sigma" | "dt" | "kernelRadius", value: number): void;
      brush(x: number, y: number, radius: number, amp: number): void;
      load(id: string): void;
      ticks(): number;
      backend(): "webgpu" | "cpu";
    };
  }
}
