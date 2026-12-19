// The bot scientist: plays a world with exactly what the player has (materials, vessels, processes, hours of
// the current ring, no instruments at the start) and checks that the hidden rules can be worked out.
//
// "Can be worked out" is checked locally: for every law, the world with that law removed and the world with any
// other parameters for it must look different in at least one available experiment; same for every material
// value (one step up or down). Alternatives no experiment can tell apart are equivalent for the player, except a
// law whose removal changes nothing at all: that law is dead and the world is rejected.
import { brew, obsKey } from "./brew.ts";
import { generateWorld, type GenOptions } from "./generate.ts";
import { stream, type Rng } from "./rng.ts";
import { TEMPLATES, templateOf } from "./templates.ts";
import { PROCESSES, TIMES, type Experiment, type Ingredient, type Law, type World } from "./types.ts";

export type Alternative = {
  readonly kind: "law-absent" | "law-param" | "material";
  /** Law id or material id. */
  readonly target: string;
  readonly world: World;
};

export type LawReport = {
  readonly id: string;
  /** Share of random experiments that show this law at all (tell it from its absence). */
  readonly revealRate: number;
  /** Parameter alternatives no experiment can tell apart from the true law. */
  readonly equivalents: number;
  readonly verdict: "ok" | "dead" | "trivial" | "hopeless";
};

export type WorldReport = {
  readonly ok: boolean;
  readonly reasons: readonly string[];
  /** Experiments the bot needed to rule out every distinguishable alternative. */
  readonly botExperiments: number;
  readonly laws: readonly LawReport[];
  readonly alternatives: number;
};

export type CheckOptions = {
  readonly ring?: number;
  /** Instruments (axes) the player is assumed to have. */
  readonly instruments?: readonly number[];
  /** Run the bot (slower) or only the identifiability checks. */
  readonly bot?: boolean;
  readonly trivialRate?: number;
  readonly hopelessRate?: number;
  readonly botCap?: number;
};

export const TRIVIAL_RATE = 0.6;
export const HOPELESS_RATE = 0.004;

/** Every experiment the player can run in a ring (singles with doses 1-3, ordered pairs, a sample of triples). */
export function experimentSpace(world: World, ring = 0, rng?: Rng): Experiment[] {
  const mats = world.materials.filter((m) => m.ring <= ring).map((m) => m.id);
  const vessels = world.vessels.filter((v) => v.ring <= ring).map((v) => v.id);
  const mixes: Ingredient[][] = [];
  for (const a of mats) for (const d of [1, 2, 3] as const) mixes.push([{ mat: a, dose: d }]);
  for (const a of mats) for (const b of mats) if (a !== b) mixes.push([{ mat: a, dose: 1 }, { mat: b, dose: 1 }]);
  const r = rng ?? stream(world.seed, "experiment-space");
  for (let i = 0; i < 120; i++) {
    const pick = r.shuffle(mats).slice(0, 3);
    if (pick.length === 3) mixes.push(pick.map((mat) => ({ mat, dose: r.pick([1, 1, 2] as const) })));
  }
  const out: Experiment[] = [];
  for (const ingredients of mixes) for (const vessel of vessels) for (const process of PROCESSES) for (const time of TIMES) out.push({ ingredients, vessel, process, time });
  return out;
}

/** Worlds that differ from the true one in a single law or a single material value. */
export function alternatives(world: World, ring = 0): Alternative[] {
  const out: Alternative[] = [];
  const laws = world.laws.filter((l) => l.ring <= ring);
  const active: World = { ...world, laws };
  for (const law of laws) {
    const others = laws.filter((l) => l !== law);
    out.push({ kind: "law-absent", target: law.id, world: { ...active, laws: others } });
    const t = templateOf(law);
    const subjects = new Set(others.map((l) => templateOf(l).subject(l.params)));
    for (const params of t.paramSpace(world, ring)) {
      if (sameParams(params, law.params) || subjects.has(t.subject(params))) continue;
      const alt: Law = { ...law, params };
      out.push({ kind: "law-param", target: law.id, world: { ...active, laws: laws.map((l) => (l === law ? alt : l)) } });
    }
  }
  for (const m of world.materials.filter((x) => x.ring <= ring)) {
    m.props.forEach((v, a) => {
      for (const d of [-1, 1]) {
        const nv = v + d;
        if (nv < -3 || nv > 3) continue;
        const props = m.props.map((x, i) => (i === a ? nv : x));
        out.push({ kind: "material", target: m.id, world: { ...active, materials: active.materials.map((x) => (x === m ? { ...m, props } : x)) } });
      }
    });
  }
  return out;
}

function sameParams(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>) {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

export function checkWorld(world: World, opts: CheckOptions = {}): WorldReport {
  const ring = opts.ring ?? 0;
  const instruments = opts.instruments ?? [];
  const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= ring) };
  const rng = stream(world.seed, `scientist-${ring}`);
  const space = rng.shuffle(experimentSpace(world, ring, rng));
  const truthKeys = new Map<Experiment, string>();
  const seen = (e: Experiment) => {
    let k = truthKeys.get(e);
    if (k === undefined) { k = obsKey(brew(truth, e, { instruments }).observation); truthKeys.set(e, k); }
    return k;
  };
  const differs = (alt: World, e: Experiment) => obsKey(brew(alt, e, { instruments }).observation) !== seen(e);
  const alts = alternatives(world, ring);
  const distinguishable: Alternative[] = [];
  const reasons: string[] = [];
  const laws: LawReport[] = [];
  const equivalents = new Map<string, number>();
  for (const alt of alts) {
    if (space.some((e) => differs(alt.world, e))) distinguishable.push(alt);
    else if (alt.kind === "law-param") equivalents.set(alt.target, (equivalents.get(alt.target) ?? 0) + 1);
    else if (alt.kind === "law-absent") reasons.push(`${alt.target} ist tot (ändert nie etwas Sichtbares)`);
  }
  const sample = space.slice(0, 400);
  for (const law of truth.laws) {
    const absent = alts.find((a) => a.kind === "law-absent" && a.target === law.id)!;
    const revealRate = sample.filter((e) => differs(absent.world, e)).length / sample.length;
    const verdict = revealRate === 0 && reasons.some((r) => r.startsWith(`${law.id} `)) ? "dead"
      : revealRate > (opts.trivialRate ?? TRIVIAL_RATE) ? "trivial"
        : revealRate < (opts.hopelessRate ?? HOPELESS_RATE) ? "hopeless" : "ok";
    if (verdict === "trivial") reasons.push(`${law.id} ist zu offensichtlich (${Math.round(revealRate * 100)} % aller Versuche zeigen es)`);
    if (verdict === "hopeless") reasons.push(`${law.id} ist kaum zu finden (${(revealRate * 100).toFixed(2)} % der Versuche)`);
    laws.push({ id: law.id, revealRate, equivalents: equivalents.get(law.id) ?? 0, verdict });
  }
  const botExperiments = opts.bot === false ? 0 : runBot(truth, distinguishable, space, rng, instruments, opts.botCap ?? 300);
  if (botExperiments < 0) reasons.push("Der Bot findet nicht alle Gesetze");
  return { ok: reasons.length === 0, reasons, botExperiments: Math.abs(botExperiments), laws, alternatives: alts.length };
}

/**
 * The bot keeps every hypothesis still consistent with what it has seen (the true world is one of them, but the
 * bot does not know which), picks from a few random experiments the one that splits the hypotheses best, runs it,
 * and drops every hypothesis that predicted something else. Returns the number of experiments, negative on cap.
 */
function runBot(truth: World, alts: readonly Alternative[], space: readonly Experiment[], rng: Rng, instruments: readonly number[], cap: number): number {
  let hyps: World[] = [truth, ...alts.map((a) => a.world)];
  for (let step = 1; step <= cap; step++) {
    if (hyps.length <= 1) return step - 1;
    let best: Experiment | null = null;
    let bestScore = -1;
    for (let i = 0; i < 24; i++) {
      const e = space[rng.int(0, space.length - 1)]!;
      const groups = new Map<string, number>();
      for (const h of hyps) { const k = obsKey(brew(h, e, { instruments }).observation); groups.set(k, (groups.get(k) ?? 0) + 1); }
      let score = 0;
      for (const c of groups.values()) score -= (c / hyps.length) * Math.log2(c / hyps.length);
      if (score > bestScore) { bestScore = score; best = e; }
    }
    const e = best!;
    const seen = obsKey(brew(truth, e, { instruments }).observation);
    hyps = hyps.filter((h) => obsKey(brew(h, e, { instruments }).observation) === seen);
  }
  return hyps.length <= 1 ? cap : -cap;
}

export type CheckedWorld = { readonly world: World; readonly report: WorldReport; readonly attempts: number };

/**
 * Generates a world and rerolls until it passes the check for ring 0. The reroll is deterministic: attempt k uses
 * the derived seed (seed * 1000 + k), so the same seed always lands on the same world.
 */
export function generateCheckedWorld(seed: number, opts: GenOptions & CheckOptions = {}, maxAttempts = 40): CheckedWorld {
  let last: CheckedWorld | null = null;
  for (let k = 0; k < maxAttempts; k++) {
    const sub = k === 0 ? seed : (seed * 1000 + k) >>> 0;
    const world = { ...generateWorld(sub, opts), seed };
    const report = checkWorld({ ...world, seed: sub }, opts);
    last = { world: { ...world, seed: sub }, report, attempts: k + 1 };
    if (report.ok) return last;
  }
  return last!;
}

export { TEMPLATES };
