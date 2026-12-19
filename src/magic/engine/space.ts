// The experiments a player can run in a ring (used by the bot, the fog-front generator and requests).
import { PROCESSES_BY_RING, PHASES, type Heat } from "../grammar/invariants.ts";
import { vesselById } from "../grammar/vessels.ts";
import { stream, type Rng } from "../rng.ts";
import type { Experiment, Step, World } from "../types.ts";

export const BASE_COND = { phase: "day", weather: "clear", moon: "new", fog: "thin" } as const;

/** Experiments the player can run in a ring: singles (doses 1-3), ordered pairs, a sample of triples. */
export function experimentSpace(world: World, ring: number, rng: Rng = stream(world.seed, `space-${ring}`)): Experiment[] {
  const mats = world.materials.filter((m) => m.ring <= ring).map((m) => m.id);
  const vessels = world.vessels.filter((v) => vesselById(v).ring <= ring);
  const procs = PROCESSES_BY_RING[Math.min(ring, PROCESSES_BY_RING.length - 1)]!;
  const heats: Heat[] = ring === 0 ? ["none"] : ["none", "low", "high"];
  const mixes: Step[][] = [];
  for (const a of mats) for (const d of [1, 2, 3] as const) mixes.push([{ material: a, dose: d, process: "none" }]);
  for (const a of mats) for (const b of mats) if (a !== b) mixes.push([{ material: a, dose: 1, process: "none" }, { material: b, dose: 1, process: "none" }]);
  for (let i = 0; i < 60; i++) mixes.push(rng.shuffle(mats).slice(0, 3).map((material) => ({ material, dose: rng.pick([1, 1, 2] as const), process: "none" as const })));
  const out: Experiment[] = [];
  for (const steps of mixes) for (const vessel of vessels) for (const phase of PHASES) out.push({ steps, vessel, heat: "none", probe: false, cond: { ...BASE_COND, phase } });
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

