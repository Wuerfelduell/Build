// The fog (MAGIC.md 16, 17): a front vector per ring that lamps must cancel. Generated after the ring's laws, and a
// front is only chosen if a lamp fuel brewable with that ring's materials and vessels holds it on every night it can
// face (all weathers and moons that the ring's laws react to). Solvability is built in, not hoped for.
import { brew } from "../engine/brew.ts";
import { lampHolds, lampNights, lampOK } from "../engine/lamp.ts";
import { experimentSpace } from "../engine/space.ts";
import type { Rng } from "../rng.ts";
import type { Experiment, World } from "../types.ts";

/** Night experiments that could fuel a lamp in this ring (a ward strong enough under clear skies and a new moon). */
export function lampCandidates(world: World, ring: number): Experiment[] {
  const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= ring) };
  return experimentSpace(world, ring).filter((e) => {
    if (e.cond.phase !== "night") return false;
    const o = brew(truth, { ...e, cond: { ...e.cond, weather: "clear", moon: "new" } }, { ring });
    return !!o.effect && o.effect.id === "ward" && o.effect.potency >= ring + 1 && !o.backfire;
  });
}

/** The front for one ring. `world` holds the laws up to this ring. For ring >= the last ring it is the fog's own front. */
export function genFront(rng: Rng, world: World, ring: number, rings = 4): number[] {
  const axes = world.axes;
  const fogAxis = axes.find((a) => a.hidden)!.index;
  const ward = world.effects.find((e) => e.effect === "ward")?.conds[0]!.axis ?? -1;
  const r = Math.min(ring, rings - 1);
  const awake = axes.filter((a) => !a.hidden && a.wakesAtRing <= r).map((a) => a.index).filter((a) => a !== ward);
  const want = ring === 0 ? 1 : ring === 1 ? 2 : 3;
  const late = ring >= rings;
  const fuels = late ? [] : lampCandidates(world, r);
  const nights = lampNights(world, r);
  for (let n = want; n >= 1; n--) {
    for (let tries = 0; tries < 40; tries++) {
      const f = new Array<number>(axes.length).fill(0);
      for (const a of rng.shuffle(awake).slice(0, n)) f[a] = rng.pick([1, -1]) * (ring === 0 ? 2 : rng.int(1, Math.min(3, ring + 1)));
      if (late) { f[fogAxis] = 2; return f; }
      const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= r) };
      if (fuels.some((e) => lampOK(brew(truth, { ...e, cond: { ...e.cond, weather: "clear", moon: "new" } }, { ring: r }), f, r) && lampHolds(world, r, e, f, nights))) return f;
    }
  }
  // No lamp can hold any front here: the empty front makes the ring check fail, and the ring is rerolled
  return new Array<number>(axes.length).fill(0);
}
