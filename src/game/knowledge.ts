// The notebook's reasoning (MAGIC.md 10): facts are logged observations, theories are law-shaped guesses with a
// computed status. A theory is a predicate on worlds; its status comes from which nearby worlds (the truth and
// single changes of it) are still consistent with every fact the keeper has logged.
import { brew, observe, obsKey, templateOf, vesselById, type Channel, type EffectId, type Experiment, type Law, type Observation, type Phase, type World } from "../magic/index.ts";

export type FactOptions = { readonly instruments: readonly Channel[]; readonly known: readonly EffectId[] };
export type Fact = {
  readonly id: number;
  readonly day: number;
  readonly exp: Experiment;
  readonly obs: Observation;
  readonly key: string;
  readonly opts: FactOptions;
  readonly starred?: boolean;
};

export type Theory =
  | { readonly id: number; readonly kind: "prop"; readonly material: string; readonly channel: Channel; readonly sign: 1 | -1 | 0 }
  | { readonly id: number; readonly kind: "opposition"; readonly a: Channel; readonly b: Channel }
  | { readonly id: number; readonly kind: "gate"; readonly channel: Channel; readonly phase: Phase }
  | { readonly id: number; readonly kind: "shift"; readonly phase: Phase; readonly channel: Channel; readonly sign: 1 | -1 }
  | { readonly id: number; readonly kind: "threshold"; readonly channel: Channel; readonly sign: 1 | -1; readonly target: Channel; readonly tsign: 1 | -1 }
  | { readonly id: number; readonly kind: "vessel"; readonly vessel: string; readonly channel: Channel; readonly mode: "stronger" | "silent" }
  | { readonly id: number; readonly kind: "catalyst"; readonly tag: string; readonly channel: Channel }
  | { readonly id: number; readonly kind: "note"; readonly text: string };

export type TheoryStatus = "ungeprüft" | "gestützt" | "widerlegt" | "bewiesen";
export type TheoryResult = {
  readonly status: TheoryStatus;
  /** Fact that killed it (widerlegt). */
  readonly killer?: number;
  /** A true law this theory states (bewiesen + lawId -> may go into the codex). */
  readonly lawId?: string;
  readonly note?: string;
};

const sgn = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);

export function axisOf(world: World, ch: Channel): number {
  const a = world.axes.find((x) => x.channel === ch);
  if (!a) throw new Error(`Kein Kanal ${ch}`);
  return a.index;
}

/** Does this world agree with this fact? */
export function agrees(world: World, f: Fact, ring: number): boolean {
  const o = brew(world, f.exp, { ring });
  return obsKey(observe(world, f.exp, o, { ring, instruments: f.opts.instruments, knownEffects: new Set(f.opts.known) })) === f.key;
}

function firstDisagreement(world: World, facts: readonly Fact[], ring: number): Fact | null {
  for (const f of facts) if (!agrees(world, f, ring)) return f;
  return null;
}

const subjectOf = (l: Pick<Law, "template" | "params">) => templateOf(l).subject(l.params);
function withLaw(world: World, law: Law): World {
  const s = subjectOf(law);
  return { ...world, laws: [...world.laws.filter((l) => subjectOf(l) !== s), law] };
}
const newLaw = (template: string, params: Law["params"], ring: number): Law => ({ id: `T-${template}`, template, stage: templateOf({ template, params } as Law).stage, priority: 50, params, ring, school: "" });

type Frame = { P: (w: World) => Law | boolean; worldsP: World[]; worldsNotP: World[] };

function frame(t: Theory, truth: World, ring: number): Frame | null {
  const laws = truth.laws;
  const find = (pred: (l: Law) => boolean) => laws.find(pred);
  const variants = (make: (p: Record<string, unknown>) => Law["params"], list: Record<string, unknown>[], template: string, isP: (l: Law) => boolean) => {
    const hit = find(isP);
    const others = list.map(make).map((params) => newLaw(template, params, ring));
    const worldsP = hit ? [truth] : others.filter((l) => isP(l)).map((l) => withLaw(truth, l));
    const without = hit ? [{ ...truth, laws: laws.filter((l) => l !== hit) }] : [truth];
    const worldsNotP = [...without, ...others.filter((l) => !isP(l)).map((l) => withLaw(truth, l))];
    return { P: (w: World) => w.laws.find(isP) ?? false, worldsP, worldsNotP };
  };
  switch (t.kind) {
    case "note": return null;
    case "prop": {
      const a = axisOf(truth, t.channel);
      const m = truth.materials.find((x) => x.id === t.material);
      if (!m) return null;
      const set = (v: number) => ({ ...truth, materials: truth.materials.map((x) => (x === m ? { ...m, vec: m.vec.map((y, i) => (i === a ? v : y)) } : x)) });
      const vals = [-3, -2, -1, 0, 1, 2, 3];
      const has = sgn(m.vec[a]!) === t.sign;
      return {
        P: (w) => sgn(w.materials.find((x) => x.id === t.material)!.vec[a]!) === t.sign,
        worldsP: has ? [truth] : vals.filter((v) => sgn(v) === t.sign).map(set),
        worldsNotP: vals.filter((v) => sgn(v) !== t.sign).map(set),
      };
    }
    case "opposition": {
      const [a, b] = [axisOf(truth, t.a), axisOf(truth, t.b)].sort((x, y) => x - y) as [number, number];
      if (a === b) return null;
      return variants((p) => p as Law["params"], [{ a, b }], "opposition", (l) => l.template === "opposition" && l.params.a === a && l.params.b === b);
    }
    case "gate": {
      const axis = axisOf(truth, t.channel);
      const phases = ["dawn", "day", "dusk", "night"];
      return variants((p) => p as Law["params"], phases.map((ph) => ({ target: "axis", law: "", axis, phases: [ph] })), "timeGate",
        (l) => l.template === "timeGate" && l.params.target === "axis" && l.params.axis === axis && (l.params.phases as readonly string[]).includes(t.phase));
    }
    case "shift": {
      const axis = axisOf(truth, t.channel);
      const list = ["dawn", "day", "dusk", "night"].flatMap((phase) => [1, 2, -1, -2].map((delta) => ({ phase, axis, delta })));
      return variants((p) => p as Law["params"], list, "timeShift", (l) => l.template === "timeShift" && l.params.axis === axis && l.params.phase === t.phase && sgn(l.params.delta as number) === t.sign);
    }
    case "threshold": {
      const axis = axisOf(truth, t.channel), target = axisOf(truth, t.target);
      if (axis === target) return null;
      const list = [3, 4].flatMap((value) => [1, 2].map((d) => ({ axis, sign: t.sign, value, target, delta: d * t.tsign, signText: "" })));
      return variants((p) => p as Law["params"], list, "threshold", (l) => l.template === "threshold" && l.params.axis === axis && l.params.sign === t.sign && l.params.target === target && sgn(l.params.delta as number) === t.tsign);
    }
    case "vessel": {
      const axis = axisOf(truth, t.channel);
      const template = t.mode === "stronger" ? "vesselAmplify" : "vesselMute";
      return variants((p) => p as Law["params"], [{ vessel: t.vessel, axis }], template, (l) => l.template === template && l.params.vessel === t.vessel && l.params.axis === axis);
    }
    case "catalyst": {
      const axis = axisOf(truth, t.channel);
      return variants((p) => p as Law["params"], [{ tag: t.tag, axis }], "catalyst", (l) => l.template === "catalyst" && l.params.tag === t.tag && l.params.axis === axis);
    }
  }
}

/** Computes a theory's status against the keeper's facts (10.3). */
export function evaluateTheory(t: Theory, world: World, facts: readonly Fact[], ring: number): TheoryResult {
  const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= ring) };
  const fr = frame(t, truth, ring);
  if (!fr) return { status: "ungeprüft", note: "Notiz" };
  const pOk = fr.worldsP.filter((w) => !firstDisagreement(w, facts, ring));
  if (pOk.length === 0) {
    const killer = fr.worldsP.length ? firstDisagreement(fr.worldsP[0]!, facts, ring)?.id : undefined;
    return { status: "widerlegt", ...(killer !== undefined ? { killer } : {}) };
  }
  const notOk = fr.worldsNotP.filter((w) => !firstDisagreement(w, facts, ring));
  const hit = fr.P(truth);
  const lawId = typeof hit === "object" ? hit.id : undefined;
  if (notOk.length === 0) return { status: "bewiesen", ...(lawId ? { lawId } : { note: t.kind === "prop" ? "Eigenschaft gesichert" : "wahr, aber kein Grundgesetz – es folgt aus anderem" }) };
  if (notOk.length < fr.worldsNotP.length) return { status: "gestützt" };
  return { status: "ungeprüft", note: "Kein bisheriger Versuch könnte das widerlegen." };
}

export function describeTheory(t: Theory, world: World, label: (ch: Channel) => string, matName: (id: string) => string): string {
  const phase = (p: Phase) => ({ dawn: "Morgengrauen", day: "Tag", dusk: "Abenddämmerung", night: "Nacht" })[p];
  const sign = (s: number, ch: Channel) => `${label(ch)} ${s > 0 ? "+" : s < 0 ? "−" : "keins"}`;
  switch (t.kind) {
    case "note": return t.text;
    case "prop": return `${matName(t.material)} hat ${t.sign === 0 ? `kein ${label(t.channel)}` : sign(t.sign, t.channel)}.`;
    case "opposition": return `${label(t.a)} und ${label(t.b)} löschen einander aus.`;
    case "gate": return `Nur bei ${phase(t.phase)} wirkt ${label(t.channel)}.`;
    case "shift": return `Bei ${phase(t.phase)} kommt ${sign(t.sign, t.channel)} hinzu.`;
    case "threshold": return `Viel ${sign(t.sign, t.channel)} bringt ${sign(t.tsign, t.target)} mit sich.`;
    case "vessel": return `${vesselById(t.vessel)?.name ?? t.vessel}: ${label(t.channel)} wird darin ${t.mode === "stronger" ? "stärker" : "still"}.`;
    case "catalyst": return `Ein wenig ${t.tag} verdoppelt ${label(t.channel)}.`;
  }
  void world;
}

/** Theories a careful keeper could draw from two brews that differ in one thing only (same ingredients, doses and flame):
 * the time of day or the vessel. Built from the two observations alone, never from the world's laws, so they can be
 * wrong; the notebook tests them like any other guess. Leaves out what is already pinned and what keep() rejects
 * (the notebook drops guesses the facts already refute). */
export function ideasFrom(a: Fact, b: Fact, pinned: readonly Theory[], keep: (t: TheoryIdea) => boolean = () => true): TheoryIdea[] {
  if (a.obs.backfire || b.obs.backfire) return [];
  if (JSON.stringify(a.exp.steps) !== JSON.stringify(b.exp.steps) || a.exp.heat !== b.exp.heat) return [];
  const phaseDiff = a.exp.cond.phase !== b.exp.cond.phase, vesselDiff = a.exp.vessel !== b.exp.vessel;
  if (phaseDiff === vesselDiff) return [];
  const out: TheoryIdea[] = [];
  for (const rb of b.obs.readings) {
    const ra = a.obs.readings.find((r) => r.channel === rb.channel);
    if (!ra || ra.masked || rb.masked || (ra.bin === rb.bin && ra.sign === rb.sign)) continue;
    // hi: the brew where the sense shows more
    const [lo, hi, fl, fh] = rb.bin > ra.bin ? [ra, rb, a, b] : [rb, ra, b, a];
    if (phaseDiff) {
      if (lo.bin === 0) out.push({ kind: "gate", channel: hi.channel, phase: fh.exp.cond.phase });
      else if (hi.sign !== 0) out.push({ kind: "shift", channel: hi.channel, phase: fh.exp.cond.phase, sign: hi.sign > 0 ? 1 : -1 });
    } else {
      out.push({ kind: "vessel", channel: hi.channel, vessel: fh.exp.vessel, mode: "stronger" });
      if (lo.bin === 0) out.push({ kind: "vessel", channel: hi.channel, vessel: fl.exp.vessel, mode: "silent" });
    }
  }
  const key = (t: object) => JSON.stringify(Object.entries(t).filter(([k]) => k !== "id").sort());
  const have = new Set(pinned.map(key));
  return out.filter((t) => !have.has(key(t)) && keep(t)).slice(0, 4);
}

export type TheoryIdea = Theory extends infer T ? (T extends Theory ? Omit<T, "id"> : never) : never;
