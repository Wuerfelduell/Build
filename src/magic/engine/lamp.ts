// Fog lamps (MAGIC.md 17): a lamp's fuel must resolve as a ward and cancel the ring's fog front at night.
import type { Outcome } from "../types.ts";

export function lampOK(o: Outcome, front: readonly number[], ring: number, frameCapacity?: number): boolean {
  if (!o.effect || o.effect.id !== "ward" || o.effect.potency < ring + 1 || o.backfire) return false;
  if (frameCapacity !== undefined && o.magnitude > frameCapacity) return false;
  return front.every((f, a) => f === 0 || (Math.sign(o.essence[a]!) === -Math.sign(f) && Math.abs(o.essence[a]!) >= Math.abs(f)));
}

