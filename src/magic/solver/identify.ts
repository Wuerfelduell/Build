// The bot scientist (MAGIC.md 14). It plays a ring with what the player has and proves the ring is fair:
// every request-relevant prediction is pinned down by experiments the player can run.
//
// Hypothesis space: the true world plus mutants that change one block (a material component +-1, a law removed,
// a law's parameters swapped for a neighbour from paramSpace, a law added, a signature threshold moved).
// A mutant no experiment can tell apart from the truth is fine if it also predicts the same request-relevant
// outcomes (it is "equivalent for play"); otherwise the world is ambiguous and rejected. A law whose removal
// changes nothing at all is dead and removed from the world.
import { belowThreshold } from "../templates/interact.ts";
import { condHolds, prepareBrewer, type BrewPrefix } from "../engine/brew.ts";
import { experimentSpace } from "../engine/space.ts";
import { lampHolds, lampNights, lampOK } from "../engine/lamp.ts";
export { experimentSpace, lampOK };
import { observe, obsKey } from "../engine/observe.ts";
import { worldRoller, type GenOptions } from "../generate/world.ts";
import { ringFeasible } from "../generate/fog.ts";
import { TUNING, GENERATOR_VERSION } from "../grammar/invariants.ts";
import { stream, type Rng } from "../rng.ts";
import { TEMPLATES, templateOf } from "../templates/index.ts";
import type { EffectSignature, Experiment, Law, Outcome, World } from "../types.ts";

export type Mutant = { readonly kind: "material" | "law-absent" | "law-param" | "law-added" | "signature"; readonly target: string; readonly world: World };

export type LawScore = { readonly id: string; readonly effort: number; readonly pinnedAt: number; readonly revealRate: number };
export type RingReport = {
  readonly ok: boolean;
  readonly reasons: readonly string[];
  readonly apprentice: number;
  readonly scholar: number;
  readonly fool: number;
  readonly laws: readonly LawScore[];
  readonly removedLaws: readonly string[];
  readonly mutants: number;
  readonly lamp: boolean;
};


export function relevantKey(o: Outcome): string {
  return `${o.effect ? `${o.effect.id}:${o.effect.potency}` : "-"}|${o.sideEffects.map((s) => s.join(":")).join(",")}|${o.backfire ? (o.backfire.severe ? "B!" : "B") : ""}|${o.form}|${o.fogCall ? "F" : ""}`;
}

function sameParams(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>) {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
}

export function mutants(world: World, ring: number, rng: Rng = stream(world.seed, `mutants-${ring}`)): Mutant[] {
  const out: Mutant[] = [];
  const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= ring) };
  const awake = world.axes.filter((a) => !a.hidden && a.wakesAtRing <= ring).map((a) => a.index);
  // Beyond ring 0 the player already knows the earlier rings: what is new is the ring's materials (on every axis),
  // the older materials on the axes that just woke, the ring's laws and the ring's effects.
  const woke = new Set(world.axes.filter((a) => !a.hidden && a.wakesAtRing === ring).map((a) => a.index));
  for (const m of world.materials.filter((x) => x.ring <= ring)) {
    for (const a of awake) for (const d of [-1, 1]) {
      if (ring > 0 && m.ring < ring && !woke.has(a)) continue;
      const nv = m.vec[a]! + d;
      if (Math.abs(nv) > TUNING.componentMax) continue;
      out.push({ kind: "material", target: m.id, world: { ...truth, materials: truth.materials.map((x) => (x === m ? { ...m, vec: m.vec.map((v, i) => (i === a ? nv : v)) } : x)) } });
    }
  }
  const subjectsOf = (laws: readonly Law[]) => new Set(laws.map((l) => templateOf(l).subject(l.params)));
  for (const law of truth.laws) {
    if (ring > 0 && law.ring < ring) continue;
    const others = truth.laws.filter((l) => l !== law);
    out.push({ kind: "law-absent", target: law.id, world: { ...truth, laws: others.filter((l) => !(l.template === "timeGate" && l.params.law === law.id)) } });
    const t = templateOf(law);
    const taken = subjectsOf(others);
    for (const params of t.paramSpace(world, ring)) {
      if (sameParams(params, law.params) || taken.has(t.subject(params))) continue;
      out.push({ kind: "law-param", target: law.id, world: { ...truth, laws: truth.laws.map((l) => (l === law ? { ...law, params } : l)) } });
    }
  }
  // Added laws: any eligible template the player might suspect (sampled beyond ring 0)
  const taken = subjectsOf(truth.laws);
  const adds: Law[] = [];
  for (const t of Object.values(TEMPLATES)) {
    if (t.minRing > ring || (ring === 0 && !["threshold", "opposition", "timeGate", "timeShift"].includes(t.id))) continue;
    for (const params of t.paramSpace(world, ring)) if (!taken.has(t.subject(params))) adds.push({ id: `X-${t.id}`, template: t.id, stage: t.stage, priority: 999, params, ring, school: "" });
  }
  for (const law of ring === 0 ? adds : rng.shuffle(adds).slice(0, 300)) out.push({ kind: "law-added", target: law.template, world: { ...truth, laws: [...truth.laws, law] } });
  for (const sig of truth.effects.filter((s) => (ring > 0 ? s.ring === ring : s.ring <= ring))) {
    const swap = (ns: EffectSignature) => ({ ...truth, effects: truth.effects.map((s) => (s === sig ? ns : s)) });
    const p = sig.conds[0]!;
    for (const d of [-1, 1]) {
      const v = p.value + d * Math.sign(p.value);
      if (Math.abs(v) >= 1 && Math.abs(v) <= 4) out.push({ kind: "signature", target: sig.effect, world: swap({ ...sig, conds: [{ ...p, value: v }, ...sig.conds.slice(1)] }) });
    }
    sig.conds.slice(1).forEach((_, i) => out.push({ kind: "signature", target: sig.effect, world: swap({ ...sig, conds: sig.conds.filter((__, j) => j !== i + 1) }) }));
  }
  return out;
}

type Seen = BrewPrefix & { obs: string; rel: string; outcome: Outcome };
type Hypothesis = Mutant & { look: (e: Experiment, actual: Seen) => Seen };

// Only conditions on the input itself can rule a law out before brewing. In particular a timeGate
// can change the active set before any stage is run, so it always goes through the full check.
function canApply(law: Law, e: Experiment): boolean {
  const p = law.params;
  switch (law.template) {
    case "processShift": case "processInvert": case "processAmplify":
      return e.steps.some((step) => step.process === p.process);
    case "weatherLaw": return e.cond.weather === p.weather;
    case "moonLaw": return e.cond.moon === p.moon;
    case "timeShift": case "fogCall": return e.cond.phase === p.phase;
    case "vesselMute": case "vesselAmplify": return e.vessel === p.vessel;
    case "heatLaw": return e.heat === p.heat;
    case "doseCeiling": return e.steps.some((step) => step.dose > (p.max as number));
    case "crowding": return e.steps.length > (p.n as number);
    case "lastSeals": return e.steps.length >= 2;
    default: return true;
  }
}

// Mutants never change the axes, the channel mapping or a signature's sign text. For the same
// experiment these are all inputs to observe/obsKey and relevantKey that can differ.
function sameReading(a: Outcome, b: Outcome): boolean {
  if (a.effect?.id !== b.effect?.id || a.effect?.potency !== b.effect?.potency ||
      a.warning !== b.warning || a.backfire?.severe !== b.backfire?.severe ||
      a.backfire?.text !== b.backfire?.text || a.fogCall !== b.fogCall ||
      a.signs.length !== b.signs.length || a.sideEffects.length !== b.sideEffects.length) return false;
  for (let i = 0; i < a.essence.length; i++) if (a.essence[i] !== b.essence[i]) return false;
  for (let i = 0; i < a.signs.length; i++) if (a.signs[i] !== b.signs[i]) return false;
  for (let i = 0; i < a.sideEffects.length; i++) {
    if (a.sideEffects[i]![0] !== b.sideEffects[i]![0] || a.sideEffects[i]![1] !== b.sideEffects[i]![1]) return false;
  }
  return true;
}

function comparisons(truth: World, ring: number) {
  const brewTruth = prepareBrewer(truth, ring);
  const cache = new Map<Experiment, Seen>();
  const describe = (world: World, e: Experiment, outcome: Outcome): Seen => ({
    outcome, obs: obsKey(observe(world, e, outcome, { ring, knownEffects: "all" })), rel: relevantKey(outcome),
  });
  function t(e: Experiment): Seen {
    let seen = cache.get(e);
    if (!seen) {
      const prefix: BrewPrefix = {};
      seen = describe(truth, e, brewTruth(e, prefix));
      seen.interacted = prefix.interacted;
      cache.set(e, seen);
    }
    return seen;
  }
  function hypothesis(m: Mutant): Hypothesis {
    const before = m.kind === "law-param" || m.kind === "law-absent" ? truth.laws.find((l) => l.id === m.target) : undefined;
    const after = m.kind === "law-added" ? m.world.laws.at(-1) :
      m.kind === "law-param" ? m.world.laws.find((l) => l.id === m.target) : undefined;
    // An appended threshold sees exactly the unmodified post-interact vector when it runs last.
    // Earlier rules, replacements and nonstandard priorities still need a full brew.
    const extra = m.kind === "law-added" && after?.template === "threshold" &&
      truth.laws.every((l) => l.stage !== "interact" || l.priority <= after.priority) ? after : undefined;
    const signature = m.kind === "signature" ? m.world.effects.find((s, i) => s !== truth.effects[i]) : undefined;
    const brewOther = prepareBrewer(m.world, ring);
    return { ...m, look(e, actual) {
      // A signature edit cannot affect the essence or backfire. A non-winning signature
      // that still cannot match cannot displace the winner. Secondary effects are not observed.
      if (signature && (actual.outcome.backfire || (actual.outcome.effect?.id !== signature.effect &&
          !signature.conds.every((c) => condHolds(c, actual.outcome.essence))))) return actual;
      if (extra && actual.interacted && belowThreshold(actual.interacted, extra.params)) return actual;
      if (m.kind === "material" && !e.steps.some((step) => step.material === m.target)) return actual;
      if ((before || after) && !(before && canApply(before, e)) && !(after && canApply(after, e))) return actual;
      const o = brewOther(e);
      return sameReading(actual.outcome, o) ? actual : describe(m.world, e, o);
    } };
  }
  // Later lamp and reachability checks use the very same experiments. Changed conditions
  // (day brew or a different night) need a separate evaluation, never a cached observation.
  const outcome = (e: Experiment) => cache.get(e)?.outcome ?? brewTruth(e);
  return { t, hypothesis, outcome };
}

/** Checks one ring of a world. */
export function identifyRing(input: World, ring = 0, opts: { bots?: boolean } = {}): { world: World; report: RingReport } {
  let world = input;
  const removed: string[] = [];
  const reasons: string[] = [];
  const rng = stream(world.seed, `bot-${ring}`);
  const space = experimentSpace(world, ring);
  // Fail fast: lamp and effects are cheap to check and decide most failed rolls (dead laws never change an outcome)
  if (opts.bots !== false && !ringFeasible(world, ring)) {
    const reasons = ["keine Nebellaterne baubar oder eine Wirkung unerreichbar"];
    return { world, report: { ok: false, reasons, apprentice: 0, scholar: 0, fool: 0, laws: [], removedLaws: [], mutants: 0, lamp: false } };
  }
  // Dead laws are removed until none is left (13.4)
  for (let pass = 0; pass < 6; pass++) {
    const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= ring) };
    const { t, hypothesis } = comparisons(truth, ring);
    const dead = truth.laws.filter((law) => law.ring === ring).find((law) => {
      const w2 = { ...truth, laws: truth.laws.filter((l) => l !== law) };
      const absent = hypothesis({ kind: "law-absent", target: law.id, world: w2 });
      return space.every((e) => {
        const b = t(e), a = absent.look(e, b);
        return a.obs === b.obs && a.rel === b.rel;
      });
    });
    if (!dead) break;
    removed.push(dead.id);
    world = { ...world, laws: world.laws.filter((l) => l.id !== dead.id && !(l.template === "timeGate" && l.params.law === dead.id)) };
  }
  const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= ring) };
  const { t, hypothesis, outcome } = comparisons(truth, ring);
  const order = rng.shuffle(space);
  const ms = mutants(world, ring).map(hypothesis);
  const live: Hypothesis[] = [];
  // Every mutant scans a prefix of exactly this order. Resolve each position lazily once.
  const observed: Seen[] = [];
  for (const m of ms) {
    let distinguishable = false;
    let relevantDiff = false;
    for (let i = 0; i < order.length; i++) {
      const e = order[i]!;
      const actual = observed[i] ??= t(e);
      const s = m.look(e, actual);
      if (s.obs !== actual.obs) { distinguishable = true; break; }
      if (s.rel !== actual.rel) relevantDiff = true;
    }
    if (distinguishable) live.push(m);
    else if (relevantDiff) reasons.push(`mehrdeutig: ${m.kind} ${m.target} sieht gleich aus, wirkt aber anders`);
  }
  // Fog lamp (17.2): a ward fuel that beats the ring's fog front at night must exist
  const front = world.fog.fronts[ring] ?? [];
  const nights = lampNights(truth, ring);
  const holds = (e: Experiment) => {
    const clear: Experiment = e.cond.weather === "clear" && e.cond.moon === "new"
      ? e : { ...e, cond: { ...e.cond, weather: "clear", moon: "new" } };
    return lampOK(outcome(clear), front, ring) && lampHolds(truth, ring, e, front, nights);
  };
  const lamp = front.some((f) => f !== 0) && space.some((e) => e.cond.phase === "night" && holds(e));
  if (!lamp) reasons.push("keine Nebellaterne baubar");
  else {
    const fuels = new Map<string, number>();
    let dayFuel = false;
    for (const e of space) {
      if (e.cond.phase !== "night") continue;
      const key = e.vessel + ":" + e.steps.map((st) => `${st.material}/${st.process}/${st.dose}`).join(">");
      if (fuels.has(key)) continue;
      if (holds(e)) {
        fuels.set(key, e.steps.length);
        // A keeper mostly brews by day: the lamp re-brews its fuel at night, so the day brew only must not backfire
        if (!outcome({ ...e, cond: { ...e.cond, phase: "day", weather: "clear", moon: "new" } }).backfire) dayFuel = true;
      }
    }
    if (!dayFuel) reasons.push("kein Laternen-Brennstoff, der sich bei Tag brauen lässt");
    const need = TUNING.lampFuelsMin[ring] ?? 1;
    if (fuels.size < need) reasons.push(`nur ${fuels.size} Laternen-Brennstoffe (mindestens ${need})`);
    if (ring === 0 && ![...fuels.values()].some((n) => n <= 2)) reasons.push("kein einfacher Laternen-Brennstoff (höchstens zwei Schritte)");
  }
  // Every effect of the ring must be reachable
  for (const sig of truth.effects.filter((s) => s.ring === ring)) {
    if (!space.some((e) => outcome(e).effect?.id === sig.effect)) reasons.push(`Wirkung ${sig.effect} unerreichbar`);
  }
  const sample = order.slice(0, 300);
  const laws: LawScore[] = truth.laws.filter((l) => l.ring === ring).map((law) => {
    const absent = ms.find((m) => m.kind === "law-absent" && m.target === law.id)!;
    const revealRate = sample.filter((e) => { const b = t(e); return absent.look(e, b).obs !== b.obs; }).length / sample.length;
    return { id: law.id, effort: 0, pinnedAt: 0, revealRate };
  });
  let apprentice = 0, scholar = 0, fool = 0;
  if (opts.bots !== false) {
    const ap = runBot("apprentice", live, space, rng, t);
    apprentice = ap.steps;
    for (const l of laws) {
      const s = ap.lawStats.get(l.id);
      (l as { effort: number }).effort = s?.effort ?? 0;
      (l as { pinnedAt: number }).pinnedAt = s?.pinnedAt ?? 0;
    }
    scholar = runBot("scholar", live, space, rng, t).steps;
    fool = runBot("fool", live, space, rng, t).steps;
    if (apprentice < 0) reasons.push("der Lehrling wird nicht fertig");
    for (const l of laws) {
      if (l.effort > TUNING.lawWindow[1] + ring * 5) reasons.push(`${l.id} braucht zu viele Versuche (${l.effort})`);
    }
  }
  return { world, report: { ok: reasons.length === 0, reasons, apprentice, scholar, fool, laws, removedLaws: removed, mutants: ms.length, lamp } };
}

/** Apprentice: single materials first, then doses, vessels, pairs, other hours. Scholar: max entropy. Fool: random. */
function runBot(kind: "apprentice" | "scholar" | "fool", live: readonly Hypothesis[], space: readonly Experiment[], rng: Rng, t: (e: Experiment) => Seen) {
  let hyps = [...live];
  const lawStats = new Map<string, { effort: number; pinnedAt: number }>();
  const cap = 200;
  const queue = kind === "apprentice" ? apprenticeOrder(space, rng) : [];
  let qi = 0;
  for (let step = 1; step <= cap; step++) {
    if (hyps.length === 0) return { steps: step - 1, lawStats };
    let e: Experiment;
    if (kind === "apprentice") {
      // The apprentice works through its plan in order and skips what it can already predict
      e = queue[qi % queue.length]!;
      for (let k = 0; k < queue.length; k++, qi++) {
        const c = queue[qi % queue.length]!;
        const seenC = t(c);
        if (hyps.some((h) => h.look(c, seenC).obs !== seenC.obs)) { e = c; qi++; break; }
      }
    } else if (kind === "fool") {
      e = space[rng.int(0, space.length - 1)]!;
    } else {
      let best = space[0]!, bestScore = -1;
      for (let i = 0; i < 30; i++) {
        const c = space[rng.int(0, space.length - 1)]!;
        const groups = new Map<string, number>();
        const seenC = t(c);
        // The truth is always the first group. Count matches directly, then update its
        // existing entry without changing the order of the floating-point sum below.
        let matches = 1;
        groups.set(seenC.obs, matches);
        for (const h of hyps) {
          const key = h.look(c, seenC).obs;
          if (key === seenC.obs) matches++;
          else groups.set(key, (groups.get(key) ?? 0) + 1);
        }
        groups.set(seenC.obs, matches);
        let sc = 0;
        const n = hyps.length + 1;
        for (const g of groups.values()) sc -= (g / n) * Math.log2(g / n);
        if (sc > bestScore) { bestScore = sc; best = c; }
      }
      e = best;
    }
    const seen = t(e);
    const touched = new Set<string>();
    hyps = hyps.filter((h) => {
      if (h.look(e, seen).obs === seen.obs) return true;
      if (kind === "apprentice" && (h.kind === "law-absent" || h.kind === "law-param")) touched.add(h.target);
      return false;
    });
    if (kind === "apprentice") {
      for (const id of touched) {
        const s = lawStats.get(id) ?? { effort: 0, pinnedAt: 0 };
        s.effort++;
        if (!hyps.some((h) => h.target === id)) s.pinnedAt = step;
        lawStats.set(id, s);
      }
    }
  }
  return { steps: hyps.length === 0 ? cap : -cap, lawStats };
}

function apprenticeOrder(space: readonly Experiment[], rng: Rng): Experiment[] {
  const score = (e: Experiment) => {
    let s = e.steps.length * 100 + (e.steps[0]!.dose - 1) * 10;
    if (e.vessel !== "clay") s += 30;
    if (e.cond.phase !== "day") s += 60 + e.steps.length * 50;
    if (e.heat !== "none" || e.steps.some((x) => x.process !== "none")) s += 150;
    if (e.probe) s += 5;
    return s + rng.next() * 40;
  };
  return [...space].map((e) => [e, score(e)] as const).sort((a, b) => a[1] - b[1]).map(([e]) => e);
}

export type CheckedWorld = { readonly world: World; readonly report: RingReport; readonly attempts: number };

const removedOf = (w: World) => ((w.meta as { removed?: readonly string[] }).removed ?? []);

/**
 * Checks one ring and rerolls only that ring (salt k) until it passes; earlier rings stay exactly as they are.
 * `world` must already be checked up to ring-1 (or be any world for ring 0).
 */
export function solveRing(world: World, ring: number, maxAttempts: number = TUNING.rerolls, opts: GenOptions = {}): CheckedWorld {
  return solve(world, ring, maxAttempts, worldRoller(world.seed, opts));
}

function solve(world: World, ring: number, maxAttempts: number, roll: ReturnType<typeof worldRoller>, from = 0): CheckedWorld {
  const salts = [...(world.meta.salts ?? [])].slice(0, ring);
  const removedBefore = removedOf(world);
  let last: CheckedWorld | null = null;
  // Everything must be solvable: when the normal rerolls are used up, keep rolling (a reserve of twice as many). Outer
  // rings pass rarely enough that 40 tries can miss (LOESBAR-2 ring 3: about 1 in 12 passes).
  for (let k = from; k < from + maxAttempts * 3; k++) {
    let raw: World;
    try { raw = roll([...salts, k]); } catch { continue; }
    raw = { ...raw, laws: raw.laws.filter((l) => !(l.ring < ring && removedBefore.includes(l.id))) };
    const { world: w, report } = identifyRing(raw, ring);
    const inRange = ring > 0 || (report.apprentice >= TUNING.ring0Experiments[0] / 2 && report.apprentice <= TUNING.ring0Experiments[1] * 2);
    const scores = { ...world.meta.scores, [`apprentice${ring}`]: report.apprentice, [`scholar${ring}`]: report.scholar, ...(ring === 0 ? { apprentice: report.apprentice, scholar: report.scholar, fool: report.fool } : {}) };
    const meta = { ...w.meta, scores, salts: [...salts, k], checked: ring, removed: [...removedBefore, ...report.removedLaws], attempts: k + 1 };
    last = { world: { ...w, meta }, report, attempts: k + 1 };
    if (report.ok && inRange) return last;
  }
  if (!last) throw new Error(`Keine Welt für ${world.seed}, Ring ${ring} (Generator v${GENERATOR_VERSION})`);
  // No passing variant at all: never mark this ring as checked, so the game never opens an unsolvable ring
  return { ...last, world: { ...last.world, meta: { ...last.world.meta, checked: ring - 1 } } };
}

/** How often ring 2 may be rolled again when ring 3 finds no passing variant behind it. */
const STEPS_BACK = 8;
/** Tries for a ring whose earlier rings the keeper already knows, so that they must stay. */
const LAST_RESERVE = 400;

/**
 * Checks every ring that is not checked yet, up to `until`. In about 1 of 30 worlds the second ring leaves no lamp for the
 * third, whatever is rolled there, and the last ring would stay closed for good. Then ring 2 is rolled again too. So a
 * ring is final, and `onRing` hears of it, only when nothing behind it can change it any more: ring 2 comes together
 * with ring 3. `seen` is the ring the keeper stands in: rings up to there never change.
 */
export function solveOuterRings(world: World, opts: { readonly until?: number; readonly seen?: number; readonly maxAttempts?: number; readonly roll?: ReturnType<typeof worldRoller>; readonly onRing?: (cw: CheckedWorld, ring: number) => void } = {}): CheckedWorld[] {
  const until = opts.until ?? 3, seen = opts.seen ?? 0, max = opts.maxAttempts ?? TUNING.rerolls;
  const roll = opts.roll ?? worldRoller(world.seed, {}), out: CheckedWorld[] = [];
  let held: CheckedWorld | null = null;
  const done = (cw: CheckedWorld, ring: number) => { out.push(cw); opts.onRing?.(cw, ring); };
  for (let r = (world.meta.checked ?? 0) + 1; r <= until; r++) {
    const before = world;
    let cw = solve(before, r, max, roll);
    if (r === 3 && !cw.report.ok) {
      if (seen < 2) {
        let second = before;
        for (let k = 0; k < STEPS_BACK && !cw.report.ok; k++) {
          const again = solve(withoutRing(second, 2, roll), 2, max, roll, (second.meta.salts?.[2] ?? 0) + 1);
          if (!again.report.ok) break;
          second = again.world;
          cw = solve(second, 3, max, roll);
          if (cw.report.ok) held = again;
        }
      } else cw = solve(before, r, LAST_RESERVE, roll, max * 3);
    }
    if (held) { done(held, 2); held = null; }
    if (r === 2 && until >= 3 && cw.report.ok) held = cw;
    else done(cw, r);
    world = cw.world;
    if (!cw.report.ok) break;
  }
  return out;
}

/** The world as it was before this ring: the laws the solver took out of it are forgotten, or they would silence new ones. */
function withoutRing(world: World, ring: number, roll: ReturnType<typeof worldRoller>): World {
  const earlier = new Set(roll(world.meta.salts ?? []).laws.filter((l) => l.ring < ring).map((l) => l.id));
  return { ...world, meta: { ...world.meta, removed: removedOf(world).filter((id) => earlier.has(id)) } } as World;
}

/** Ring 0 only (fast enough for the start of a run). Rings 1-3 follow with solveRing, e.g. in a worker. */
export function generateCheckedWorld(seed: string | number, opts: GenOptions = {}, maxAttempts = TUNING.rerolls): CheckedWorld {
  const roll = worldRoller(String(seed), opts);
  return solve(roll([]), 0, maxAttempts, roll);
}

/** All rings, each checked and rerolled on its own. `ok` is false only if a ring found no passing variant. */
export function generateSolvableWorld(seed: string | number, opts: GenOptions = {}, maxAttempts = TUNING.rerolls, onRing?: (ring: number) => void): CheckedWorld & { readonly reports: RingReport[]; readonly ok: boolean } {
  const roll = worldRoller(String(seed), opts);
  let cw = solve(roll([]), 0, maxAttempts, roll);
  const reports = [cw.report];
  onRing?.(0);
  const rings = opts.rings ?? 4;
  for (cw of solveOuterRings(cw.world, { until: rings - 1, maxAttempts, roll, onRing: (_, r) => onRing?.(r) })) reports.push(cw.report);
  return { ...cw, reports, ok: reports.every((x) => x.ok) };
}
