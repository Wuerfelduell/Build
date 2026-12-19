// Fog lamps (MAGIC.md 17): a lamp's fuel must resolve as a ward and cancel the ring's fog front at night.
import { MOONS, WEATHERS, type Moon, type Weather } from "../grammar/invariants.ts";
import { vesselById } from "../grammar/vessels.ts";
import type { Conditions, Experiment, Outcome, World } from "../types.ts";
import { brew } from "./brew.ts";

export function lampOK(o: Outcome, front: readonly number[], ring: number, frameCapacity?: number): boolean {
  if (!o.effect || o.effect.id !== "ward" || o.effect.potency < ring + 1 || o.backfire) return false;
  if (frameCapacity !== undefined && o.magnitude > frameCapacity) return false;
  return front.every((f, a) => f === 0 || (Math.sign(o.essence[a]!) === -Math.sign(f) && Math.abs(o.essence[a]!) >= Math.abs(f)));
}

/**
 * Every night a lamp can face in a ring: all weathers if a weather law is in play, all moons if a moon law is.
 * (No law reads fog density, so it stays thin.)
 */
export function lampNights(world: World, ring: number): Conditions[] {
  const laws = world.laws.filter((l) => l.ring <= ring);
  const weathers: readonly Weather[] = laws.some((l) => l.template === "weatherLaw") ? WEATHERS : ["clear"];
  const moons: readonly Moon[] = laws.some((l) => l.template === "moonLaw") ? MOONS : ["new"];
  return weathers.flatMap((weather) => moons.map((moon) => ({ phase: "night", weather, moon, fog: "thin" }) as Conditions));
}

/** Does this fuel (brewed in its own vessel as the lamp frame) hold the front on every night it can face? */
export function lampHolds(world: World, ring: number, exp: Experiment, front: readonly number[], nights = lampNights(world, ring)): boolean {
  const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= ring) };
  const cap = vesselById(exp.vessel).capacity;
  return nights.every((cond) => lampOK(brew(truth, { ...exp, cond }, { ring }), front, ring, cap));
}
