// Background check of rings 1-3 (Seb: everything must be solvable). Ring 0 is checked before the run starts;
// the outer rings take up to a minute each, so they are checked here while the player works in ring 0.
// Each ring is rerolled on its own until it passes. Rings the keeper has reached never change (`seen`).
import { solveOuterRings } from "./solver/identify.ts";
import type { World } from "./types.ts";

self.onmessage = (e: MessageEvent<{ world: World; seen?: number }>) => {
  // No passing variant: that ring stays unchecked (closed), and so do the rings after it
  solveOuterRings(e.data.world, {
    seen: e.data.seen,
    onRing: (cw, ring) => (self as unknown as Worker).postMessage({ world: cw.world, ring, ok: cw.report.ok, attempts: cw.attempts, reasons: cw.report.reasons }),
  });
};
