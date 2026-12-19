// The fog (MAGIC.md 16, 17): a front vector per ring that lamps must cancel. Generated after the laws, so a
// front is only chosen if at least one lamp fuel can beat it with that ring's materials (validated per ring).
import { brew } from "../engine/brew.ts";
import { lampOK } from "../engine/lamp.ts";
import { experimentSpace } from "../engine/space.ts";
import type { Rng } from "../rng.ts";
import type { FogData, World } from "../types.ts";

export function genFog(rng: Rng, world: World, rings: number): FogData {
  const axes = world.axes;
  const fogAxis = axes.find((a) => a.hidden)!.index;
  const ward = world.effects.find((e) => e.effect === "ward")?.conds[0]!.axis ?? -1;
  const fronts: number[][] = [];
  for (let ring = 0; ring < Math.max(rings, 5); ring++) {
    const r = Math.min(ring, rings - 1);
    const awake = axes.filter((a) => !a.hidden && a.wakesAtRing <= r).map((a) => a.index).filter((a) => a !== ward);
    const want = ring === 0 ? 1 : ring === 1 ? 2 : 3;
    const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= r) };
    const night = ring < rings ? experimentSpace(world, r).filter((e) => e.cond.phase === "night") : [];
    const outcomes = night.map((e) => brew(truth, e, { ring: r }));
    let chosen: number[] | null = null;
    for (let n = want; n >= 1 && !chosen; n--) {
      for (let tries = 0; tries < 30 && !chosen; tries++) {
        const f = new Array<number>(axes.length).fill(0);
        for (const a of rng.shuffle(awake).slice(0, n)) f[a] = rng.pick([1, -1]) * (ring === 0 ? 2 : rng.int(1, Math.min(3, ring + 1)));
        if (ring >= 4) f[fogAxis] = 2;
        if (ring >= rings || outcomes.some((o) => lampOK(o, f, ring))) chosen = f;
      }
    }
    // No lamp can be built for this ring: the bot will reject the world (front left empty on purpose)
    fronts.push(chosen ?? new Array<number>(axes.length).fill(0));
  }
  return { axis: fogAxis, fronts };
}
