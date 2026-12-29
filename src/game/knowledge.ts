// The notebook's reasoning (MAGIC.md 10): facts are logged observations, theories are law-shaped guesses with a
// computed status. A theory is a predicate on worlds; its status comes from which nearby worlds (the truth and
// single changes of it) are still consistent with every fact the keeper has logged.
import { PHASE_WANN, TAG_WORT, brew, observe, obsKey, sinnWort, templateOf, vesselById, type Channel, type EffectId, type Experiment, type Law, type Observation, type Phase, type Reading, type World } from "../magic/index.ts";
import { imGefaess } from "../magic/grammar/vessels.ts";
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
/** Where a finding and a refuted theory part: a sense, or the whole brew (channel null). */
export type Widerspruch = { readonly channel: Channel; readonly soll: Reading; readonly ist: Reading } | { readonly channel: null; readonly text: string };
export type TheoryResult = {
  readonly status: TheoryStatus;
  /** Fact that killed it (widerlegt), and what that brew would have looked like if the theory were true. */
  readonly killer?: number;
  readonly grund?: Widerspruch;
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

const obsIn = (world: World, f: Fact, ring: number): Observation =>
  observe(world, f.exp, brew(world, f.exp, { ring }), { ring, instruments: f.opts.instruments, knownEffects: new Set(f.opts.known) });
const keyIn = (world: World, f: Fact, ring: number): string => obsKey(obsIn(world, f, ring));

/** What speaks against a world in which the theory holds: the clearest thing this finding shows differently. */
function widerspruch(world: World, f: Fact, ring: number): Widerspruch {
  const o = obsIn(world, f, ring);
  if (!!o.backfire !== !!f.obs.backfire) return { channel: null, text: o.backfire ? "Dann wäre das Gefäß geplatzt. Es hat gehalten." : "Dann hätte das Gefäß gehalten. Es ist geplatzt." };
  const anders = f.obs.readings.flatMap((ist) => {
    const soll = o.readings.find((r) => r.channel === ist.channel);
    return !soll || soll.masked || ist.masked || (soll.bin === ist.bin && soll.sign === ist.sign && soll.exact === ist.exact) ? [] : [{ channel: ist.channel, soll, ist, weit: Math.abs(soll.bin * soll.sign - ist.bin * ist.sign) }];
  }).sort((a, b) => b.weit - a.weit)[0];
  if (anders) return { channel: anders.channel, soll: anders.soll, ist: anders.ist };
  if (o.effectSign !== f.obs.effectSign) return { channel: null, text: o.effectSign ? `Dann hieße es dort: ${o.effectSign}.` : "Dann trüge es dort kein Zeichen." };
  return { channel: null, text: "Dann sähe es dort in einer Kleinigkeit anders aus." };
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
  // The sign a brew gives as it passes a line says that something happens there, not what: a guess about it may claim it
  if (old?.template === "threshold" && law.template === "threshold") law = { ...law, params: { ...law.params, signText: old.params.signText! } };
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
      // The same line could bring something else instead: only when that is ruled out too, the theory is proven
      const ziele = truth.axes.filter((x) => x.channel && !x.hidden && x.wakesAtRing <= ring && x.index !== axis).map((x) => x.index);
      const list = ziele.flatMap((ziel) => [3, 4].flatMap((value) => [1, -1, 2, -2].map((delta) => ({ axis, sign: t.sign, value, target: ziel, delta, signText: "" }))));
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

type Stand = { world: World; ring: number; fr: Frame; p: World[]; notP: World[]; n: number; killer?: number; grund?: Widerspruch };
/** Per fact list and theory: the nearby worlds still standing, so each new fact is checked only once. */
const staende = new WeakMap<readonly Fact[], Map<string, Stand>>();
/** Laws that name two things in no order: "Klang und Licht" is the same guess as "Licht und Klang". */
const PAARE: Readonly<Record<string, readonly [string, string]>> = { resonanz: ["a", "b"], unruhe: ["a", "b"], tabu: ["t1", "t2"] };
export function theoryKey(t: object): string {
  const x = { ...t } as Record<string, unknown>;
  delete x.id;
  const ordne = (o: Record<string, unknown>, [a, b]: readonly [string, string]) => (String(o[a]) > String(o[b]) ? { ...o, [a]: o[b], [b]: o[a] } : o);
  const paar = x.kind === "gesetz" ? PAARE[String(x.form)] : undefined;
  if (paar) x.slots = ordne(x.slots as Record<string, unknown>, paar);
  const y = x.kind === "opposition" ? ordne(x, ["a", "b"]) : x;
  return JSON.stringify(Object.entries(y).sort(([a], [b]) => (a < b ? -1 : 1)), (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
}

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
    const p = st.p.filter((w) => agrees(w, f, r));
    // The finding that rules out the last way the theory could still hold is the one that kills it
    if (!p.length && st.p.length) { st.killer = f.id; st.grund = widerspruch(st.p[0]!, f, r); }
    st.p = p;
    st.notP = st.notP.filter((w) => agrees(w, f, r));
  }
  return st;
}

/** Computes a theory's status against the keeper's facts (10.3). */
export function evaluateTheory(t: Theory, world: World, facts: readonly Fact[], ring: number): TheoryResult {
  const st = standOf(t, world, facts, ring);
  if (!st) return { status: "ungeprüft", note: "Notiz" };
  if (st.p.length === 0) return { status: "widerlegt", ...(st.killer !== undefined ? { killer: st.killer } : {}), ...(st.grund ? { grund: st.grund } : {}) };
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
  const gross = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  switch (t.kind) {
    case "note": return t.text;
    case "prop": return t.sign === 0 ? `${matName(t.material)} rührt nicht an: ${label(t.channel)}.` : `In ${matName(t.material)} steckt ${sinnWort(t.channel, t.sign)}.`;
    case "opposition": return `${label(t.a)} und ${label(t.b)} löschen einander aus.`;
    case "gate": return `Nur ${PHASE_WANN[t.phase]} wirkt ${label(t.channel)}.`;
    case "shift": return `${gross(PHASE_WANN[t.phase])} kommt ${sinnWort(t.channel, t.sign)} hinzu.`;
    case "threshold": return `Viel ${sinnWort(t.channel, t.sign)} bringt ${sinnWort(t.target, t.tsign, "wen")} mit sich.`;
    case "vessel": return `${imGefaess(vesselById(t.vessel).name)} wird ${label(t.channel)} ${t.mode === "stronger" ? "stärker" : "still"}.`;
    case "gesetz": { const f = gesetzform(t.form); return f ? formSatz(f, t.slots, world) : "?"; }
    case "catalyst": return `Schon ein wenig ${TAG_WORT[t.tag as keyof typeof TAG_WORT] ?? t.tag} verdoppelt ${label(t.channel)}.`;
  }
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
