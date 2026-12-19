// The brew engine (MAGIC.md 5): one pure function from (world, experiment) to outcome, running the fixed stages
// prepare -> mix -> interact -> environment -> catalyse -> stability -> resolve. Integer math, rounding toward
// zero. Same inputs, same outcome. Observation (manifest) is engine/observe.ts.
import { ARCHETYPES } from "../grammar/archetypes.ts";
import { STAGES, TUNING } from "../grammar/invariants.ts";
import { vesselById, type Form } from "../grammar/vessels.ts";
import { templateOf, type BrewState } from "../templates/index.ts";
import type { EffectSignature, Experiment, Law, Outcome, TraceEntry, World, Cond } from "../types.ts";

export type BrewOptions = {
  /** Current fog ring: laws, axes and effects of later rings are not in play yet. Default: all. */
  readonly ring?: number;
};

const MAX_RING = 9;

/** Laws in play for this experiment: ring-gated, then time gates on laws resolved before stage 1 (22.4). */
export function activeLaws(world: World, exp: Experiment, ring: number): Law[] {
  const inRing = world.laws.filter((l) => l.ring <= ring);
  const off = new Set<string>();
  for (const g of inRing) {
    if (g.template === "timeGate" && g.params.target === "law" && !(g.params.phases as readonly string[]).includes(exp.cond.phase)) off.add(g.params.law as string);
  }
  return inRing.filter((l) => !off.has(l.id)).sort((a, b) => a.priority - b.priority);
}

export const isAwake = (world: World, axis: number, ring: number) => { const a = world.axes[axis]; return !!a && !a.hidden && a.wakesAtRing <= ring; };

export function condHolds(c: Cond, e: readonly number[]): boolean {
  const v = e[c.axis] ?? 0;
  return c.op === ">=" ? v >= c.value : c.op === "<=" ? v <= c.value : Math.abs(v) >= c.value;
}

export function brew(world: World, exp: Experiment, opts: BrewOptions = {}): Outcome {
  const ring = opts.ring ?? MAX_RING;
  if (exp.steps.length < 1) throw new Error("Ein Gebräu braucht mindestens eine Zutat");
  const n = world.axes.length;
  const vessel = vesselById(exp.vessel);
  const parts = exp.steps.map((st) => {
    const m = world.materials.find((x) => x.id === st.material);
    if (!m) throw new Error(`Unbekannte Zutat ${st.material}`);
    return m.vec.map((v) => v * st.dose);
  });
  const state: BrewState = { parts, essence: new Array<number>(n).fill(0), exp, world, aspect: null, aspectRules: false, volatility: 0, signs: [], forcedBackfire: null, fogCall: false };
  const trace: TraceEntry[] = [];
  const laws = activeLaws(world, exp, ring);
  const snapshot = () => (state.essence.some((v) => v !== 0) ? [...state.essence] : state.parts.reduce((s, p) => s.map((v, i) => v + p[i]!), new Array<number>(n).fill(0)));
  for (const stage of STAGES) {
    if (stage === "resolve" || stage === "manifest") break;
    if (stage === "stability") {
      // Probe (4): halve toward zero before stability
      if (exp.probe) state.essence = state.essence.map((v) => Math.trunc(v / 2));
      state.essence = state.essence.map((v) => Math.max(-TUNING.clamp, Math.min(TUNING.clamp, v)));
    }
    for (const law of laws) {
      if (law.stage !== stage) continue;
      const before = snapshot();
      if (templateOf(law).apply(state, law.params)) trace.push({ law: law.id, stage, before, after: snapshot() });
    }
    if (stage === "mix") {
      for (const p of state.parts) for (let a = 0; a < n; a++) state.essence[a]! += p[a]!;
      const first = state.parts[0]!;
      let best = -1;
      for (let a = 0; a < n; a++) if (isAwake(world, a, ring) && first[a] !== 0 && (best < 0 || Math.abs(first[a]!) > Math.abs(first[best]!))) best = a;
      state.aspect = best < 0 ? null : best;
    }
  }
  const essence = state.essence;
  const awakeIdx = essence.map((_, i) => i).filter((i) => isAwake(world, i, ring));
  const magnitude = awakeIdx.reduce((s, i) => s + Math.abs(essence[i]!), 0);
  const capacity = vessel.capacity - state.volatility;
  let backfire: Outcome["backfire"] = null;
  if (state.forcedBackfire || magnitude > capacity) {
    let dom = awakeIdx[0] ?? 0;
    for (const i of awakeIdx) if (Math.abs(essence[i]!) > Math.abs(essence[dom]!)) dom = i;
    const arch = world.axes[dom]!.archetype;
    const severe = !!state.forcedBackfire || magnitude - capacity >= 3;
    backfire = { archetype: arch, severe, text: state.forcedBackfire ?? ARCHETYPES[arch].backfire[severe ? 1 : 0], ...(state.forcedBackfire ? { curse: true } : {}) };
  }
  const warning = !backfire && magnitude >= capacity - TUNING.warningMargin && magnitude > 0;
  // Resolve (8.2): matching signatures, highest precedence wins
  const sigs = world.effects.filter((s) => s.ring <= ring);
  const matching = backfire ? [] : sigs
    .filter((s) => s.conds.every((c) => condHolds(c, essence)))
    .filter((s) => !state.aspectRules || state.aspect === null || s.conds[0]!.axis === state.aspect)
    .sort((a, b) => b.precedence - a.precedence);
  const win: EffectSignature | undefined = matching[0];
  const potency = win ? Math.max(1, Math.min(5, Math.abs(essence[win.conds[0]!.axis]!) - Math.abs(win.conds[0]!.value) + 1)) : 0;
  const last = exp.steps[exp.steps.length - 1]!;
  const form: Form = last.process === "burn" ? "Rauch" : last.process === "grind" ? "Pulver" : vessel.form;
  const inSig = new Set(win?.conds.map((c) => c.axis) ?? []);
  const sideEffects = awakeIdx.filter((i) => Math.abs(essence[i]!) >= TUNING.sideThreshold && !inSig.has(i)).map((i) => [i, (essence[i]! > 0 ? 1 : -1) as 1 | -1] as const);
  return {
    essence,
    aspect: state.aspect,
    magnitude,
    capacity,
    effect: win ? { id: win.effect, potency } : null,
    secondary: matching[1]?.effect ?? null,
    form,
    sideEffects,
    warning,
    backfire,
    signs: state.signs,
    fogCall: state.fogCall,
    trace,
  };
}
