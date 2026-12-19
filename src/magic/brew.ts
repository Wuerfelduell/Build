// The brew engine: one pure function from (world, experiment) to outcome, running fixed stages in order:
// prepare -> mix -> interact -> environment -> stability -> resolve -> manifest. Same inputs, same outcome.
import { templateOf } from "./templates.ts";
import { STAGES, bandOf, type Experiment, type Law, type Observation, type Outcome, type World } from "./types.ts";

export type BrewOptions = {
  /** Axes of the instruments the keeper owns: their exact values show up in the observation. */
  readonly instruments?: readonly number[];
};

const CLAMP = 9;

export function brew(world: World, exp: Experiment, opts: BrewOptions = {}): Outcome {
  if (exp.ingredients.length < 1 || exp.ingredients.length > 3) throw new Error("Ein Gebräu braucht 1 bis 3 Zutaten");
  const n = world.axes.length;
  const parts = exp.ingredients.map((ing) => {
    const m = world.materials.find((x) => x.id === ing.mat);
    if (!m) throw new Error(`Unbekannte Zutat ${ing.mat}`);
    return m.props.map((v) => v * ing.dose);
  });
  const state = { parts, vec: new Array<number>(n).fill(0), exp, world };
  const trace: string[] = [];
  const byStage = new Map<string, Law[]>();
  for (const l of world.laws) byStage.set(l.stage, [...(byStage.get(l.stage) ?? []), l]);
  for (const stage of STAGES) {
    for (const law of byStage.get(stage) ?? []) if (templateOf(law).apply(state, law.params)) trace.push(law.id);
    if (stage === "mix") {
      // End of mix: dose-weighted sum of all prepared parts
      for (const p of state.parts) for (let a = 0; a < n; a++) state.vec[a]! += p[a]!;
    }
  }
  const vector = state.vec.map((v) => Math.max(-CLAMP, Math.min(CLAMP, v)));
  const total = vector.reduce((s, v) => s + Math.abs(v), 0);
  const backfire = total > world.capacity;
  let max = 0;
  for (const v of vector) max = Math.max(max, Math.abs(v));
  const top = vector.map((v, i) => [v, i] as const).filter(([v]) => max > 0 && Math.abs(v) === max);
  const murky = top.length > 1;
  const dom = !murky && top[0] ? ([top[0][1], (top[0][0] > 0 ? 1 : -1) as 1 | -1] as const) : null;
  const sides = vector
    .map((v, i) => [i, v] as const)
    .filter(([i, v]) => Math.abs(v) >= 2 && (!dom || i !== dom[0]))
    .map(([i, v]) => [i, (v > 0 ? 1 : -1) as 1 | -1] as const);
  const readings: Record<number, number> = {};
  for (const a of opts.instruments ?? []) readings[a] = vector[a]!;
  const observation: Observation = { dominant: dom, band: dom ? bandOf(max) : 0, sides, backfire, murky, readings };
  const pole = (a: number, s: 1 | -1) => (s > 0 ? world.axes[a]!.pos : world.axes[a]!.neg);
  return {
    vector,
    effect: dom ? pole(dom[0], dom[1]).effect : null,
    potency: dom ? max : 0,
    sideEffects: sides.map(([a, s]) => pole(a, s).effect),
    backfire,
    observation,
    trace,
  };
}

/** Stable string of an observation, for comparing what two worlds would show. */
export function obsKey(o: Observation): string {
  const r = Object.entries(o.readings).map(([a, v]) => `${a}=${v}`).join(",");
  return `${o.dominant ? o.dominant.join(":") : o.murky ? "M" : "-"}|${o.band}|${o.sides.map((s) => s.join(":")).join(",")}|${o.backfire ? "B" : ""}|${r}`;
}
