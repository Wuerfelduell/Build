// The experiments a player can run in a ring (used by the bot, the fog-front generator and requests).
import { PROCESSES_BY_RING, PHASES, type Heat } from "../grammar/invariants.ts";
import { vesselById } from "../grammar/vessels.ts";
import { stream, type Rng } from "../rng.ts";
import type { Experiment, Step, World } from "../types.ts";

export const BASE_COND = { phase: "day", weather: "clear", moon: "new", fog: "thin" } as const;

/**
 * Experiments the player can run in a ring: singles (doses 1-3), ordered pairs, a sample of triples.
 * Ring 0 is the full cross product. From ring 1 on the space is a fixed sample (pairs with the ring's new materials,
 * a sample of older pairs, every single in every vessel and hour, mixes in a few vessel/hour combinations), so the
 * checks stay fast. A sample is always conservative: what is solvable with it is solvable with the whole space.
 */
export function experimentSpace(world: World, ring: number, rng: Rng = stream(world.seed, `space-${ring}`)): Experiment[] {
  const matsAll = world.materials.filter((m) => m.ring <= ring);
  const mats = matsAll.map((m) => m.id);
  const fresh = matsAll.filter((m) => m.ring === ring).map((m) => m.id);
  const vessels = world.vessels.filter((v) => vesselById(v).ring <= ring);
  const procs = PROCESSES_BY_RING[Math.min(ring, PROCESSES_BY_RING.length - 1)]!;
  const heats: Heat[] = ring === 0 ? ["none"] : ["none", "low", "high"];
  const step = (material: string, dose: 1 | 2 | 3 = 1): Step => ({ material, dose, process: "none" });
  const singles: Step[][] = [];
  for (const a of mats) for (const d of [1, 2, 3] as const) singles.push([step(a, d)]);
  const mixes: Step[][] = [];
  if (ring === 0) {
    for (const a of mats) for (const b of mats) if (a !== b) mixes.push([step(a), step(b)]);
  } else {
    for (const a of fresh) for (const b of mats) if (a !== b) { mixes.push([step(a), step(b)]); mixes.push([step(b), step(a)]); }
    const old = mats.filter((m) => !fresh.includes(m));
    for (let i = 0; i < 150 && old.length > 1; i++) { const [a, b] = rng.shuffle(old); mixes.push([step(a!), step(b!)]); }
    for (let i = 0; i < 60; i++) { const [a, b] = rng.shuffle(mats); mixes.push([step(a!, 2), step(b!)]); }
  }
  for (let i = 0; i < 60; i++) mixes.push(rng.shuffle(mats).slice(0, 3).map((material) => step(material, rng.pick([1, 1, 2] as const))));
  const out: Experiment[] = [];
  const exp = (steps: Step[], vessel: string, phase: (typeof PHASES)[number]): Experiment => ({ steps, vessel, heat: "none", probe: false, cond: { ...BASE_COND, phase } });
  for (const steps of singles) for (const vessel of vessels) for (const phase of PHASES) out.push(exp(steps, vessel, phase));
  for (const steps of mixes) {
    if (ring === 0) { for (const vessel of vessels) for (const phase of PHASES) out.push(exp(steps, vessel, phase)); continue; }
    // Outer rings: every mix by day in clay and at night in every vessel (lamps burn at night), plus one random combination
    out.push(exp(steps, vessels[0]!, "day"));
    for (const vessel of vessels) out.push(exp(steps, vessel, "night"));
    out.push(exp(steps, rng.pick(vessels), rng.pick(PHASES)));
  }
  // Processes and heat: a sample, each varying one thing from a plain brew
  if (ring >= 1) {
    for (let i = 0; i < 400; i++) {
      const base = rng.pick(out);
      out.push({ ...base, heat: rng.pick(heats), steps: base.steps.map((s) => ({ ...s, process: rng.pick(procs) })) });
    }
  }
  for (const m of mats) out.push({ steps: [{ material: m, dose: 3, process: "none" }], vessel: "clay", heat: "none", probe: true, cond: BASE_COND });
  return out;
}
