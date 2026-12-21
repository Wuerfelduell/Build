// The fog (MAGIC.md 16, 17): a front vector per ring that lamps must cancel. Generated after the ring's laws, and a
// front is only chosen if a lamp fuel brewable with that ring's materials and vessels holds it on every night it can
// face (all weathers and moons that the ring's laws react to). Solvability is built in, not hoped for.
import { prepareBrewer } from "../engine/brew.ts";
import { lampHolds, lampNights, lampOK } from "../engine/lamp.ts";
import { experimentSpace } from "../engine/space.ts";
import { vesselById } from "../grammar/vessels.ts";
import type { Rng } from "../rng.ts";
import type { Experiment, World } from "../types.ts";

/** Night experiments that could fuel a lamp in this ring (a ward strong enough under clear skies and a new moon). */
export function lampCandidates(world: World, ring: number): Experiment[] {
  const brew = prepareBrewer(world, ring);
  return experimentSpace(world, ring).filter((e) => {
    if (e.cond.phase !== "night") return false;
    const o = brew({ ...e, cond: { ...e.cond, weather: "clear", moon: "new" } });
    return !!o.effect && o.effect.id === "ward" && o.effect.potency >= ring + 1 && !o.backfire;
  });
}

/** The front for one ring. `world` holds the laws up to this ring. For ring >= the last ring it is the fog's own front.
 * The front is read off a fuel that holds on every night: it pushes against `want` of the fuel's own awake axes
 * (never the ward's axis) with at most the strength the fuel brings there. Random fronts first, then built ones. */
export function genFront(rng: Rng, world: World, ring: number, rings = 4): number[] {
  const axes = world.axes;
  const fogAxis = axes.find((a) => a.hidden)!.index;
  const ward = world.effects.find((e) => e.effect === "ward")?.conds[0]!.axis ?? -1;
  const r = Math.min(ring, rings - 1);
  const awake = axes.filter((a) => !a.hidden && a.wakesAtRing <= r).map((a) => a.index).filter((a) => a !== ward);
  const want = ring === 0 ? 1 : ring === 1 ? 2 : 3;
  const cap = ring === 0 ? 2 : Math.min(3, ring + 1);
  if (ring >= rings) {
    const f = new Array<number>(axes.length).fill(0);
    for (const a of rng.shuffle(awake).slice(0, want)) f[a] = rng.pick([1, -1]) * rng.int(1, cap);
    f[fogAxis] = 2;
    return f;
  }
  const brew = prepareBrewer(world, r);
  const nights = lampNights(world, r);
  const fuels = lampCandidates(world, r);
  for (let n = want; n >= 1; n--) {
    for (let tries = 0; tries < 40; tries++) {
      const f = new Array<number>(axes.length).fill(0);
      for (const a of rng.shuffle(awake).slice(0, n)) f[a] = rng.pick([1, -1]) * (ring === 0 ? 2 : rng.int(1, cap));
      if (fuels.some((e) => lampOK(brew({ ...e, cond: { ...e.cond, weather: "clear", moon: "new" } }), f, r) && lampHolds(world, r, e, f, nights))) return f;
    }
    // Built from a fuel: take its essence on n of its awake axes (weakest across all nights, so every night holds)
    for (const e of rng.shuffle(fuels).slice(0, 60)) {
      const seen = nights.map((cond) => brew({ ...e, cond }).essence);
      const usable = awake.filter((a) => seen.every((ess) => ess[a] !== 0 && Math.sign(ess[a]!) === Math.sign(seen[0]![a]!)));
      if (usable.length < n) continue;
      const f = new Array<number>(axes.length).fill(0);
      for (const a of rng.shuffle(usable).slice(0, n)) {
        const weakest = Math.min(...seen.map((ess) => Math.abs(ess[a]!)));
        f[a] = -Math.sign(seen[0]![a]!) * Math.max(1, Math.min(cap, weakest, rng.int(1, cap)));
      }
      if (lampHolds(world, r, e, f, nights)) return f;
    }
  }
  // Last resort: every fuel that holds is a pure ward. Then the fog presses on the ward's own axis (a stronger ward)
  if (ward >= 0) for (const e of rng.shuffle(fuels).slice(0, 60)) {
    const seen = nights.map((cond) => brew({ ...e, cond }).essence[ward]!);
    if (seen.some((v) => v === 0 || Math.sign(v) !== Math.sign(seen[0]!))) continue;
    const f = new Array<number>(axes.length).fill(0);
    f[ward] = -Math.sign(seen[0]!) * Math.max(1, Math.min(cap, ...seen.map(Math.abs)));
    if (lampHolds(world, r, e, f, nights)) return f;
  }
  // No lamp can hold any front here: the empty front makes the ring check fail, and the ring is rerolled
  return new Array<number>(axes.length).fill(0);
}

// Scoped to one solver run. Only generator-created JSON goes into this cache. It includes every
// world input except meta (scores and salts are not read by the rules) and both ring limits.
type Checks = Map<string, "missing-effect" | boolean>;

export function createFeasibilityCheck() {
  const checks: Checks = new Map();
  return (world: World, ring: number) => checkRing(world, ring, 3, checks);
}

/** Can this ring work at all? A lamp fuel that holds every night (genFront builds a front from it),
 * and every effect of the ring brewable. Cheap (one sweep of the experiment space); used while picking laws. */
export function ringFeasible(world: World, ring: number, lastRing = 3): boolean {
  return checkRing(world, ring, lastRing);
}

function checkRing(world: World, ring: number, lastRing: number, checks?: Checks): boolean {
  const key = checks ? JSON.stringify([ring, lastRing, { ...world, meta: undefined }]) : "";
  const previous = checks?.get(key);
  // experimentSpace draws from a named stream. Replay both draws in the original order even on
  // a hit, except when the effect sweep originally failed before the second space was drawn.
  const space = experimentSpace(world, ring);
  if (previous !== undefined) {
    if (previous === "missing-effect") return false;
    experimentSpace(world, ring);
    return previous;
  }
  const brew = prepareBrewer(world, ring);
  const need = new Set(world.effects.filter((s) => s.ring === ring).map((s) => s.effect));
  for (const e of space) { if (!need.size) break; const id = brew(e).effect?.id; if (id) need.delete(id); }
  if (need.size) {
    checks?.set(key, "missing-effect");
    return false;
  }
  // A fuel that holds every night always carries the ward's axis, so genFront can at least build a front there
  const nights = lampNights(world, ring);
  // Keep the separate space stream used by lampCandidates. Stop at the first viable fuel.
  // The nights always include clear/new, so this also tests the original candidate condition.
  const zero = new Array<number>(world.axes.length).fill(0);
  const fuel = experimentSpace(world, ring).some((e) => {
    if (e.cond.phase !== "night") return false;
    const cap = vesselById(e.vessel).capacity;
    return nights.every((cond) => lampOK(brew({ ...e, cond }), zero, ring, cap));
  });
  const result = fuel && (ring < lastRing || borderFeasible(world, ring, brew, space, nights));
  checks?.set(key, result);
  return result;
}

/** The fog border after the last ring (game/nebel.ts grenzFront): some ward fuel must carry the fog's own axis and hold
 * a front on it (strength 1, potency 1) on every night. Checked with the last ring, so that ring rerolls if it can't. */
function borderFeasible(world: World, ring: number, brew: ReturnType<typeof prepareBrewer>, space: readonly Experiment[], nights: ReturnType<typeof lampNights>): boolean {
  const fogAxis = world.fog.axis;
  return space.some((e) => {
    if (e.cond.phase !== "night" || e.probe) return false;
    const o = brew({ ...e, cond: { ...e.cond, weather: "clear", moon: "new" } });
    const v = o.essence[fogAxis]!;
    if (o.effect?.id !== "ward" || o.backfire || v === 0) return false;
    const f = new Array<number>(world.axes.length).fill(0);
    f[fogAxis] = -Math.sign(v);
    const cap = vesselById(e.vessel).capacity;
    return nights.every((cond) => lampOK(brew({ ...e, cond }), f, 0, cap));
  });
}
