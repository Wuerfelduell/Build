// Background check of rings 1-3 (Seb: everything must be solvable). Ring 0 is checked before the run starts;
// the outer rings take up to a minute each, so they are checked here while the player works in ring 0.
// Each ring is rerolled on its own until it passes; earlier rings never change.
import { solveRing } from "./solver/identify.ts";
import type { World } from "./types.ts";

self.onmessage = (e: MessageEvent<{ world: World; rings?: number }>) => {
  let world = e.data.world;
  const rings = e.data.rings ?? 4;
  for (let r = (world.meta.checked ?? 0) + 1; r < rings; r++) {
    const cw = solveRing(world, r);
    world = cw.world;
    (self as unknown as Worker).postMessage({ world, ring: r, ok: cw.report.ok, attempts: cw.attempts, reasons: cw.report.reasons });
    // No passing variant: the ring stays unchecked (closed), and so do the rings after it
    if (!cw.report.ok) break;
  }
};
