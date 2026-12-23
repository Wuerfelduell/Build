// The notebook's reasoning (MAGIC.md 10): facts are logged observations, theories are law-shaped guesses with a
// computed status. A theory is a predicate on worlds; its status comes from which nearby worlds (the truth and
// single changes of it) are still consistent with every fact the keeper has logged.
import { CHANNEL_WORDS, TAG_LABEL, brew, observe, obsKey, templateOf, vesselById, type Channel, type EffectId, type Experiment, type Law, type Observation, type Phase, type World } from "../magic/index.ts";
import { formFuer, formSatz, gesetzform, type Slots } from "./gesetzformen.ts";

export type FactOptions = { readonly instruments: readonly Channel[]; readonly known: readonly EffectId[] };
export type Fact = {
  readonly id: number;
  readonly day: number;
  readonly exp: Experiment;
  readonly obs: Observation;
  readonly key: string;
  readonly opts: FactOptions;
  readonly starred?: boolean;
  /** Ring that was open when it was brewed: later laws and senses were not awake yet (older saves lack it, see factRing). */
  readonly ring?: number;
};

export type Theory =
  | { readonly id: number; readonly kind: "prop"; readonly material: string; readonly channel: Channel; readonly sign: 1 | -1 | 0 }
  | { readonly id: number; readonly kind: "opposition"; readonly a: Channel; readonly b: Channel }
  | { readonly id: number; readonly kind: "gate"; readonly channel: Channel; readonly phase: Phase }
  | { readonly id: number; readonly kind: "shift"; readonly phase: Phase; readonly channel: Channel; readonly sign: 1 | -1 }
  | { readonly id: number; readonly kind: "threshold"; readonly channel: Channel; readonly sign: 1 | -1; readonly target: Channel; readonly tsign: 1 | -1 }
  | { readonly id: number; readonly kind: "vessel"; readonly vessel: string; readonly channel: Channel; readonly mode: "stronger" | "silent" }
  | { readonly id: number; readonly kind: "catalyst"; readonly tag: string; readonly channel: Channel }
  /** Every other kind of law: a sentence from gesetzformen.ts with its blanks filled. */
  | { readonly id: number; readonly kind: "gesetz"; readonly form: string; readonly slots: Slots }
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

const ringe = new WeakMap<Fact, number>();
/** The ring a fact was brewed in. Facts of older saves do not say: the first ring in which the world gives this finding. */
export function factRing(world: World, f: Fact): number {
  if (f.ring !== undefined) return f.ring;
  let r = ringe.get(f);
  if (r === undefined) {
    r = [0, 1, 2, 3, 4].find((x) => keyIn(world, f, x) === f.key) ?? 0;
    ringe.set(f, r);
  }
  return r;
}

function keyIn(world: World, f: Fact, ring: number): string {
  const o = brew(world, f.exp, { ring });
  return obsKey(observe(world, f.exp, o, { ring, instruments: f.opts.instruments, knownEffects: new Set(f.opts.known) }));
}

/** Does this world agree with this fact, as it stood in the ring the fact comes from? */
export function agrees(world: World, f: Fact, ring: number): boolean {
  return keyIn(world, f, ring) === f.key;
}

const subjectOf = (l: Pick<Law, "template" | "params">) => templateOf(l).subject(l.params);
/** The world with this law in place of whatever law had the same subject (in its place in the order). */
function withLaw(world: World, law: Law): World {
  const s = subjectOf(law);
  const old = world.laws.find((l) => subjectOf(l) === s);
  return { ...world, laws: old ? world.laws.filter((l) => l === old || subjectOf(l) !== s).map((l) => (l === old ? { ...law, priority: old.priority } : l)) : [...world.laws, law] };
}
const newLaw = (template: string, params: Law["params"], ring: number): Law => ({ id: `T-${template}`, template, stage: templateOf({ template, params } as Law).stage, priority: 50, params, ring, school: "" });

type Frame = { P: (w: World) => Law | boolean; worldsP: World[]; worldsNotP: World[] };

function frame(t: Theory, truth: World, ring: number): Frame | null {
  const laws = truth.laws;
  const find = (pred: (l: Law) => boolean) => laws.find(pred);
  const variants = (make: (p: Record<string, unknown>) => Law["params"], list: Record<string, unknown>[], template: string, isP: (l: Law) => boolean) => {
    const hit = find(isP);
    // A guessed law counts from the ring it could first exist in; a true one from its own
    const others = list.map(make).map((params) => newLaw(template, params, hit ? hit.ring : Math.min(ring, templateOf({ template }).minRing)));
    const worldsP = hit ? [truth] : others.filter((l) => isP(l)).map((l) => withLaw(truth, l));
    const without = hit ? [{ ...truth, laws: laws.filter((l) => l !== hit) }] : [truth];
    const worldsNotP = [...without, ...others.filter((l) => !isP(l)).map((l) => withLaw(truth, l))];
    return { P: (w: World) => w.laws.find(isP) ?? false, worldsP, worldsNotP };
  };
  switch (t.kind) {
    case "note": return null;
    case "gesetz": {
      const f = gesetzform(t.form);
      if (!f) return null;
      const c = { achse: (ch: string) => truth.axes.find((a) => a.channel === ch)?.index ?? -9 };
      const isP = (l: Law) => l.template === f.template && f.passt(l.params, t.slots, c);
      const hit = find(isP);
      const space = templateOf(f).paramSpace(truth, ring).map((params) => newLaw(f.template, params, hit ? hit.ring : Math.min(ring, f.ring)));
      if (!hit) return { P: (w) => w.laws.find(isP) ?? false, worldsP: space.filter(isP).map((l) => withLaw(truth, l)), worldsNotP: [truth] };
      const same = subjectOf(hit);
      return {
        P: (w) => w.laws.find(isP) ?? false,
        worldsP: [truth],
        worldsNotP: [{ ...truth, laws: laws.filter((l) => l !== hit) }, ...space.filter((l) => !isP(l) && subjectOf(l) === same).map((l) => withLaw(truth, l))],
      };
    }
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

type Stand = { world: World; ring: number; fr: Frame; p: World[]; notP: World[]; n: number; killer?: number };
/** Per fact list and theory: the nearby worlds still standing, so each new fact is checked only once. */
const staende = new WeakMap<readonly Fact[], Map<string, Stand>>();
const theoryKey = (t: object) => JSON.stringify(Object.entries(t).filter(([k]) => k !== "id").sort(([a], [b]) => (a < b ? -1 : 1)), (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

function standOf(t: Theory, world: World, facts: readonly Fact[], ring: number): Stand | null {
  let map = staende.get(facts);
  if (!map) staende.set(facts, map = new Map());
  const key = theoryKey(t);
  let st = map.get(key);
  if (!st || st.world !== world || st.ring !== ring || st.n > facts.length) {
    const fr = frame(t, { ...world, laws: world.laws.filter((l) => l.ring <= ring) }, ring);
    if (!fr) return null;
    st = { world, ring, fr, p: fr.worldsP, notP: fr.worldsNotP, n: 0 };
    map.set(key, st);
  }
  for (; st.n < facts.length; st.n++) {
    const f = facts[st.n]!, r = Math.min(factRing(world, f), ring);
    const first = st.fr.worldsP[0];
    if (st.killer === undefined && first && st.p.includes(first) && !agrees(first, f, r)) st.killer = f.id;
    st.p = st.p.filter((w) => agrees(w, f, r));
    st.notP = st.notP.filter((w) => agrees(w, f, r));
  }
  return st;
}

/** Computes a theory's status against the keeper's facts (10.3). */
export function evaluateTheory(t: Theory, world: World, facts: readonly Fact[], ring: number): TheoryResult {
  const st = standOf(t, world, facts, ring);
  if (!st) return { status: "ungeprüft", note: "Notiz" };
  if (st.p.length === 0) return { status: "widerlegt", ...(st.killer !== undefined ? { killer: st.killer } : {}) };
  const hit = st.fr.P({ ...world, laws: world.laws.filter((l) => l.ring <= ring) });
  const lawId = typeof hit === "object" ? hit.id : undefined;
  if (st.notP.length === 0) return { status: "bewiesen", ...(lawId ? { lawId } : { note: t.kind === "prop" ? "Eigenschaft gesichert" : "wahr, aber kein Grundgesetz – es folgt aus anderem" }) };
  if (st.notP.length < st.fr.worldsNotP.length) return { status: "gestützt" };
  return { status: "ungeprüft", note: "Kein bisheriger Versuch könnte das widerlegen." };
}

/** The nearby worlds the facts still allow, with the theory true and with it false (for finding a test, entdeckung.ts). */
export function offeneWelten(t: Theory, world: World, facts: readonly Fact[], ring: number): { readonly wahr: readonly World[]; readonly falsch: readonly World[] } | null {
  const st = standOf(t, world, facts, ring);
  return st && { wahr: st.p, falsch: st.notP };
}

export function describeTheory(t: Theory, world: World, label: (ch: Channel) => string, matName: (id: string) => string): string {
  const phase = (p: Phase) => ({ dawn: "Morgengrauen", day: "Tag", dusk: "Abenddämmerung", night: "Nacht" })[p];
  const sign = (s: number, ch: Channel) => `${label(ch)} (${s > 0 ? CHANNEL_WORDS[ch].posWord : CHANNEL_WORDS[ch].negWord})`;
  switch (t.kind) {
    case "note": return t.text;
    case "prop": return `${matName(t.material)} hat ${t.sign === 0 ? `kein ${label(t.channel)}` : sign(t.sign, t.channel)}.`;
    case "opposition": return `${label(t.a)} und ${label(t.b)} löschen einander aus.`;
    case "gate": return `Nur bei ${phase(t.phase)} wirkt ${label(t.channel)}.`;
    case "shift": return `Bei ${phase(t.phase)} kommt ${sign(t.sign, t.channel)} hinzu.`;
    case "threshold": return `Viel ${sign(t.sign, t.channel)} bringt ${sign(t.tsign, t.target)} mit sich.`;
    case "vessel": return `${vesselById(t.vessel)?.name ?? t.vessel}: ${label(t.channel)} wird darin ${t.mode === "stronger" ? "stärker" : "still"}.`;
    case "gesetz": { const f = gesetzform(t.form); return f ? formSatz(f, t.slots, world) : "?"; }
    case "catalyst": return `Ein wenig ${TAG_LABEL[t.tag as keyof typeof TAG_LABEL] ?? t.tag} verdoppelt ${label(t.channel)}.`;
  }
}

const sameSteps = (a: Fact, b: Fact, k: (st: Experiment["steps"][number]) => unknown) =>
  a.exp.steps.length === b.exp.steps.length && a.exp.steps.every((st, i) => JSON.stringify(k(st)) === JSON.stringify(k(b.exp.steps[i]!)));
const stepKey = (st: Experiment["steps"][number]) => `${st.material}|${st.dose}|${st.process}`;

/** The one thing two brews differ in, or null (nothing, or more than one thing: then nothing can be concluded). */
export function unterschied(a: Fact, b: Fact): "phase" | "vessel" | "heat" | "process" | "order" | "extra" | "weather" | "moon" | null {
  if (a.exp.probe !== b.exp.probe) return null;
  const d: NonNullable<ReturnType<typeof unterschied>>[] = [];
  if (a.exp.cond.phase !== b.exp.cond.phase) d.push("phase");
  if (a.exp.vessel !== b.exp.vessel) d.push("vessel");
  if (a.exp.heat !== b.exp.heat) d.push("heat");
  if (!sameSteps(a, b, stepKey)) {
    const [s, l] = a.exp.steps.length <= b.exp.steps.length ? [a, b] : [b, a];
    const rest = l.exp.steps.map(stepKey);
    const all = s.exp.steps.map(stepKey).every((k) => { const i = rest.indexOf(k); if (i >= 0) rest.splice(i, 1); return i >= 0; });
    if (sameSteps(a, b, (st) => [st.material, st.dose])) d.push("process");
    else if (all && !rest.length) d.push("order");
    else if (all && rest.length === 1) d.push("extra");
    else return null;
  }
  // The sky moves by itself: it only counts when nothing else was changed
  if (!d.length) {
    if (a.exp.cond.weather !== b.exp.cond.weather) d.push("weather");
    if (a.exp.cond.moon !== b.exp.cond.moon) d.push("moon");
  }
  return d.length === 1 ? d[0]! : null;
}

/** Theories a careful keeper could draw from two brews that differ in one thing only. Built from the two observations
 * alone, never from the world's laws, so they can be wrong; the notebook tests them like any other guess. Leaves out
 * what is already pinned and what keep() rejects (the notebook drops guesses the facts already refute).
 * tagsOf: the visible traits of an ingredient that laws can hang on. */
export function ideasFrom(a: Fact, b: Fact, pinned: readonly Theory[], keep: (t: TheoryIdea) => boolean = () => true, tagsOf: (material: string) => readonly string[] = () => []): TheoryIdea[] {
  if (a.obs.backfire || b.obs.backfire) return [];
  const d = unterschied(a, b);
  if (!d) return [];
  const out: TheoryIdea[] = [];
  const form = (f: string, slots: Slots) => out.push({ kind: "gesetz", form: f, slots });
  const pairs = b.obs.readings.flatMap((rb) => { const ra = a.obs.readings.find((r) => r.channel === rb.channel); return !ra || ra.masked || rb.masked ? [] : [[ra, rb] as const]; });
  const changed = pairs.filter(([ra, rb]) => ra.bin !== rb.bin || ra.sign !== rb.sign || ra.exact !== rb.exact);
  const signed = (r: Observation["readings"][number]) => r.exact ?? r.bin * r.sign;
  if (d === "process") {
    const i = a.exp.steps.findIndex((st, k) => st.process !== b.exp.steps[k]!.process);
    // From the plain brew to the processed one
    const back = b.exp.steps[i]!.process === "none", st = (back ? a : b).exp.steps[i]!;
    if ((back ? b : a).exp.steps[i]!.process !== "none") return [];
    const ch = changed.map(([x, y]) => (back ? [y, x] as const : [x, y] as const));
    for (const [vor, nach] of ch) if (vor.sign !== 0 && nach.sign === -vor.sign) form("umkehr", { process: st.process, a: vor.channel });
    for (const [vor, nach] of ch) if (vor.bin > 0 && nach.bin === 0) for (const [v2, n2] of ch) if (v2.channel !== vor.channel && n2.bin > 0) form("verschiebung", { process: st.process, a: vor.channel, b: v2.channel });
    if (ch.length && ch.every(([vor, nach]) => vor.sign === nach.sign && nach.bin >= vor.bin)) for (const tag of tagsOf(st.material)) form("staerkung", { process: st.process, tag });
  } else if (d === "order") {
    for (const [ra] of changed) form("letztes", { a: ra.channel });
    if (!changed.length && a.obs.effectSign !== b.obs.effectSign) form("erstes", {});
  } else if (d === "extra") {
    const [s, l] = a.exp.steps.length < b.exp.steps.length ? [a, b] : [b, a];
    const rest = l.exp.steps.map(stepKey);
    for (const k of s.exp.steps.map(stepKey)) rest.splice(rest.indexOf(k), 1);
    const more = l.exp.steps.find((st) => stepKey(st) === rest[0])!;
    for (const [ra] of changed) {
      const vor = s.obs.readings.find((r) => r.channel === ra.channel)!, nach = l.obs.readings.find((r) => r.channel === ra.channel)!;
      if (vor.bin > 0 && nach.bin === 0) for (const tag of tagsOf(more.material)) form("hemmer", { tag, a: vor.channel });
      else if (vor.sign === nach.sign && nach.bin > vor.bin) for (const tag of tagsOf(more.material)) out.push({ kind: "catalyst", tag, channel: vor.channel });
    }
  } else for (const [ra, rb] of changed) {
    // hi: the brew where the sense shows more
    const [lo, hi, fl, fh] = Math.abs(signed(rb)) > Math.abs(signed(ra)) ? [ra, rb, a, b] : [rb, ra, b, a];
    const ch = hi.channel;
    if (d === "phase") {
      if (lo.bin === 0) out.push({ kind: "gate", channel: ch, phase: fh.exp.cond.phase });
      else if (hi.sign !== 0) out.push({ kind: "shift", channel: ch, phase: fh.exp.cond.phase, sign: hi.sign > 0 ? 1 : -1 });
    } else if (d === "vessel") {
      out.push({ kind: "vessel", channel: ch, vessel: fh.exp.vessel, mode: "stronger" });
      if (lo.bin === 0) out.push({ kind: "vessel", channel: ch, vessel: fl.exp.vessel, mode: "silent" });
    } else if (d === "heat") {
      const [ohne, mit, f] = a.exp.heat === "none" ? [ra, rb, b] : [rb, ra, a];
      if ((a.exp.heat === "none") === (b.exp.heat === "none")) continue;
      form("flamme", { heat: f.exp.heat, a: ch, art: ohne.sign !== 0 && mit.sign === -ohne.sign ? "invert" : signed(mit) > signed(ohne) ? "plus" : "minus" });
    } else if (d === "weather") {
      const [ohne, mit, f] = b.exp.cond.weather === "clear" ? [rb, ra, a] : [ra, rb, b];
      form("wetter", { weather: f.exp.cond.weather, a: ch, sign: signed(mit) > signed(ohne) ? "1" : "-1" });
    } else if (d === "moon") {
      form("mond", { moon: fh.exp.cond.moon, a: ch, art: "double" });
      if (lo.bin === 0) form("mond", { moon: fl.exp.cond.moon, a: ch, art: "silence" });
    }
  }
  const have = new Set(pinned.map(theoryKey));
  return out.filter((t) => !have.has(theoryKey(t)) && keep(t)).slice(0, 4);
}

/** Is this very theory already pinned? */
export const angepinnt = (list: readonly Theory[], t: TheoryIdea): boolean => list.some((x) => theoryKey(x) === theoryKey(t));

export type TheoryIdea = Theory extends infer T ? (T extends Theory ? Omit<T, "id"> : never) : never;

/** The theory that states this law, or null if no sentence covers it (tests and `npm run gesetze`; never shown). */
export function theorieFuer(world: World, l: Law): TheoryIdea | null {
  const p = l.params, ch = (a: unknown) => world.axes[a as number]!.channel!, sg = (v: unknown) => (Number(v) > 0 ? 1 : -1) as 1 | -1;
  switch (l.template) {
    case "opposition": return { kind: "opposition", a: ch(p.a), b: ch(p.b) };
    case "timeGate": if (p.target === "axis") return { kind: "gate", channel: ch(p.axis), phase: (p.phases as readonly Phase[])[0]! }; break;
    case "timeShift": return { kind: "shift", phase: p.phase as Phase, channel: ch(p.axis), sign: sg(p.delta) };
    case "threshold": return { kind: "threshold", channel: ch(p.axis), sign: sg(p.sign), target: ch(p.target), tsign: sg(p.delta) };
    case "vesselAmplify": return { kind: "vessel", vessel: String(p.vessel), channel: ch(p.axis), mode: "stronger" };
    case "vesselMute": if (Number(p.axis) >= 0) return { kind: "vessel", vessel: String(p.vessel), channel: ch(p.axis), mode: "silent" }; break;
    case "catalyst": return { kind: "catalyst", tag: String(p.tag), channel: ch(p.axis) };
  }
  const f = formFuer(l, world);
  return f && { kind: "gesetz", ...f };
}
