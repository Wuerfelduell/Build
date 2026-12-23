// The brew engine (MAGIC.md 5): one pure function from (world, experiment) to outcome, running the fixed stages
// prepare -> mix -> interact -> environment -> catalyse -> stability -> resolve. Integer math, rounding toward
// zero. Same inputs, same outcome. Observation (manifest) is engine/observe.ts.
import { ARCHETYPES } from "../grammar/archetypes.ts";
import { STAGES, TUNING } from "../grammar/invariants.ts";
import { vesselById, type Form } from "../grammar/vessels.ts";
import { templateOf, type BrewState, type Template } from "../templates/index.ts";
import type { EffectSignature, Experiment, Law, Outcome, TraceEntry, World, Cond, Material, Phase, Stage } from "../types.ts";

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

type Rule = { law: Law; template: Template };
type Plan = {
  materials: Map<string, Material>;
  awake: number[];
  effects: EffectSignature[];
  phases: Map<Phase, Map<Stage, Rule[]>>;
};

/** Optional snapshot for comparing an extra rule that runs last in the interact stage. */
export type BrewPrefix = { interacted?: readonly number[] };

/** For a batch of checks against one immutable world and ring. Only the diagnostic trace is omitted. */
export function prepareBrewer(world: World, ring: number): (exp: Experiment, prefix?: BrewPrefix) => Outcome {
  const materials = new Map<string, Material>();
  for (const m of world.materials) if (!materials.has(m.id)) materials.set(m.id, m);
  const plan: Plan = {
    materials,
    awake: world.axes.map((_, i) => i).filter((i) => isAwake(world, i, ring)),
    effects: world.effects.filter((s) => s.ring <= ring).sort((a, b) => b.precedence - a.precedence),
    phases: new Map(),
  };
  return (exp, prefix) => evaluate(world, exp, ring, plan, prefix);
}

// Time gates depend only on phase. Partition the stable priority order once for each phase used.
function rules(world: World, exp: Experiment, ring: number, plan?: Plan) {
  const cached = plan?.phases.get(exp.cond.phase);
  if (cached) return cached;
  const stages = new Map<Stage, Rule[]>();
  for (const law of activeLaws(world, exp, ring)) {
    if (law.stage === "resolve" || law.stage === "manifest") continue;
    let group = stages.get(law.stage);
    if (!group) stages.set(law.stage, group = []);
    group.push({ law, template: templateOf(law) });
  }
  plan?.phases.set(exp.cond.phase, stages);
  return stages;
}

export function brew(world: World, exp: Experiment, opts: BrewOptions = {}): Outcome {
  return evaluate(world, exp, opts.ring ?? MAX_RING);
}

function evaluate(world: World, exp: Experiment, ring: number, plan?: Plan, prefix?: BrewPrefix): Outcome {
  if (exp.steps.length < 1) throw new Error("Ein Gebräu braucht mindestens eine Zutat");
  const n = world.axes.length;
  const vessel = vesselById(exp.vessel);
  const parts = exp.steps.map((st) => {
    const m = plan ? plan.materials.get(st.material) : world.materials.find((x) => x.id === st.material);
    if (!m) throw new Error(`Unbekannte Zutat ${st.material}`);
    const part = new Array<number>(m.vec.length);
    for (let a = 0; a < part.length; a++) part[a] = m.vec[a]! * st.dose;
    return part;
  });
  const state: BrewState = { parts, essence: new Array<number>(n).fill(0), exp, world, materials: plan?.materials, aspect: null, aspectRules: false, volatility: 0, signs: [], forcedBackfire: null, fogCall: false };
  const trace: TraceEntry[] = [];
  const stages = rules(world, exp, ring, plan);
  const snapshot = () => (state.essence.some((v) => v !== 0) ? [...state.essence] : state.parts.reduce((s, p) => s.map((v, i) => v + p[i]!), new Array<number>(n).fill(0)));
  for (const stage of STAGES) {
    if (stage === "resolve" || stage === "manifest") break;
    if (stage === "stability") {
      // Probe (4): halve toward zero before stability
      for (let i = 0; i < state.essence.length; i++) {
        const v = state.essence[i]!;
        state.essence[i] = Math.max(-TUNING.clamp, Math.min(TUNING.clamp, exp.probe ? Math.trunc(v / 2) : v));
      }
    }
    const group = stages.get(stage);
    if (group) for (const { law, template } of group) {
      const before = plan ? undefined : snapshot();
      if (template.apply(state, law.params) && before) trace.push({ law: law.id, stage, before, after: snapshot() });
    }
    if (prefix && stage === "interact") prefix.interacted = state.essence.slice();
    if (stage === "mix") {
      for (const p of state.parts) for (let a = 0; a < n; a++) state.essence[a]! += p[a]!;
      const first = state.parts[0]!;
      let best = -1;
      for (let a = 0; a < n; a++) if (isAwake(world, a, ring) && first[a] !== 0 && (best < 0 || Math.abs(first[a]!) > Math.abs(first[best]!))) best = a;
      state.aspect = best < 0 ? null : best;
    }
  }
  const essence = state.essence;
  const awakeIdx = plan?.awake ?? essence.map((_, i) => i).filter((i) => isAwake(world, i, ring));
  let magnitude = 0;
  for (const i of awakeIdx) magnitude += Math.abs(essence[i]!);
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
  const sigs = plan?.effects ?? world.effects.filter((s) => s.ring <= ring).sort((a, b) => b.precedence - a.precedence);
  let win: EffectSignature | undefined;
  let secondary: Outcome["secondary"] = null;
  if (!backfire) {
    signature: for (const sig of sigs) {
      for (const c of sig.conds) if (!condHolds(c, essence)) continue signature;
      if (state.aspectRules && state.aspect !== null && sig.conds[0]!.axis !== state.aspect) continue;
      if (win) { secondary = sig.effect; break; }
      win = sig;
    }
  }
  const potency = win ? Math.max(1, Math.min(5, Math.abs(essence[win.conds[0]!.axis]!) - Math.abs(win.conds[0]!.value) + 1)) : 0;
  const last = exp.steps[exp.steps.length - 1]!;
  const form: Form = last.process === "burn" ? "Rauch" : last.process === "grind" ? "Pulver" : vessel.form;
  const sideEffects: (readonly [number, 1 | -1])[] = [];
  for (const i of awakeIdx) {
    if (Math.abs(essence[i]!) >= TUNING.sideThreshold && !win?.conds.some((c) => c.axis === i)) {
      sideEffects.push([i, essence[i]! > 0 ? 1 : -1]);
    }
  }
  return {
    essence,
    aspect: state.aspect,
    magnitude,
    capacity,
    effect: win ? { id: win.effect, potency } : null,
    secondary,
    form,
    sideEffects,
    warning,
    backfire,
    signs: state.signs,
    fogCall: state.fogCall,
    trace,
  };
}
