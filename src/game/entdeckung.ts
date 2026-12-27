// Discovery at the bench: what the keeper can expect from a planned brew, where reality deviates from it (that is
// where an unknown law hides), and which brew would test a theory.
//
// The expectation is the keeper's own arithmetic done for them, never the truth: it uses only what their findings say
// about each ingredient brewed alone, the additive grammar of every world, and the laws already in their codex. So it
// is wrong wherever an unknown law acts, and that deviation is the clue. Writing the right law into the codex makes
// the expectation right and the deviations explain themselves.
import {
  CHANNEL_LABEL, CHANNEL_WORDS, HEAT_LABEL, MOON_LABEL, PHASES, PHASE_LABEL, PHASE_WANN, PROCESSES_BY_RING, PROCESS_LABEL, TAG_LABEL, TUNING, WEATHER_LABEL,
  binOf, observe, stream, obsKey, vesselById, type Channel, type Experiment, type Heat, type Law, type Material, type Observation, type Process, type Reading, type Step, type World,
} from "../magic/index.ts";
import { HIDDEN_TAGS, LAW_TAGS } from "../magic/grammar/tags.ts";
import { imGefaess } from "../magic/grammar/vessels.ts";
import { BALANCE } from "./balance.ts";
import { prepareBrewer } from "../magic/engine/brew.ts";
import { MASKS } from "../magic/grammar/channels.ts";
import { gesetzform } from "./gesetzformen.ts";
import { factRing, offeneWelten, type Fact, type Theory, type TheoryIdea, type TheoryStatus, type Widerspruch } from "./knowledge.ts";
import { ideasFrom, unterschied, type Kenntnis } from "./vermuten.ts";
import { conditions, doBrew, log, theoryStatus, writeCodex, type BrewResult, type RunState } from "./run.ts";
import { lawCoinsOf } from "./ausbau.ts";
import { zaehle } from "./statistik.ts";
import { have } from "./verarbeiten.ts";

// ---------- What the keeper knows about each ingredient ----------

/** An ingredient whose make-up is swapped in place, so one prepared world tries thousands of them. */
type Probestoff = Omit<Material, "vec"> & { vec: number[] };

type Modell = {
  /** The world as the keeper knows it: only codex laws. */
  readonly world: World;
  /** Per ingredient: every make-up its lone findings allow (missing: never brewed alone). */
  readonly stoffe: ReadonlyMap<string, readonly (readonly number[])[]>;
  /** Per ingredient: senses its lone findings say nothing about (they woke later). */
  readonly offen: ReadonlyMap<string, ReadonlySet<number>>;
};

const allein = (f: Fact) => f.exp.steps.length === 1;
const lesbar = (r: Reading | undefined) => !!r && !r.masked;
const wert = (r: Reading) => (r.exact !== undefined ? `=${r.exact}` : `${r.bin}${r.bin ? (r.sign > 0 ? "+" : "-") : ""}`);

/** Every make-up of an ingredient on these axes with at most `most` properties. */
function zusammensetzungen(axes: readonly number[], len: number, most: number): number[][] {
  const out: number[][] = [];
  const max = TUNING.componentMax;
  const go = (i: number, left: number, v: number[]) => {
    if (i === axes.length) { out.push([...v]); return; }
    for (let x = -max; x <= max; x++) {
      if (x !== 0 && left === 0) continue;
      v[axes[i]!] = x;
      go(i + 1, left - (x !== 0 ? 1 : 0), v);
    }
    v[axes[i]!] = 0;
  };
  go(0, most, new Array<number>(len).fill(0));
  return out;
}

const probestoff = (m: Material): Probestoff => ({ ...m, vec: [...m.vec] });
const setze = (m: Probestoff, vec: readonly number[]) => { for (let i = 0; i < vec.length; i++) m.vec[i] = vec[i]!; };
const MASKIERBAR = new Set<Channel>(MASKS.map(([, v]) => v));

/** A test for one lone finding: do its readable senses fit this make-up? */
function pruefer(world: World, m: Probestoff, f: Fact, ring: number): (vec: readonly number[]) => boolean {
  const w: World = { ...world, materials: [m] };
  const go = prepareBrewer(w, ring);
  const lesungen = f.obs.readings.filter(lesbar).map((r) => ({ r, a: w.axes.find((x) => x.channel === r.channel)!.index }));
  return (vec) => {
    setze(m, vec);
    const o = go(f.exp);
    let maskiert: Observation | null = null;
    for (const { r, a } of lesungen) {
      const v = o.essence[a]!;
      if (r.exact !== undefined ? v === r.exact : binOf(v) === r.bin && Math.sign(v) === r.sign) continue;
      // A louder sense may cover this one: then it says nothing against the make-up
      if (r.exact === undefined && MASKIERBAR.has(r.channel)) {
        maskiert ??= observe(w, f.exp, o, { ring, instruments: f.opts.instruments });
        if (maskiert.readings.find((x) => x.channel === r.channel)?.masked) continue;
      }
      return false;
    }
    return true;
  };
}

type Eintrag = { key: string; m: Modell; abw: Map<number, readonly Abweichung[]>; spiel: Map<number, readonly Channel[]>; je: Map<string, { n: number; cand: readonly (readonly number[])[] }> };
const modelle = new WeakMap<readonly Fact[], Eintrag & { basis: string }>();

function modellOf(s: RunState) {
  const lone = s.facts.reduce((n, f) => n + (allein(f) ? 1 : 0), 0);
  const basis = `${s.ring}|${s.codex.join(",")}|${s.world.meta.checked ?? 0}`, key = `${basis}|${lone}`;
  const alt = modelle.get(s.facts);
  if (alt?.key === key) return alt;
  const world: World = { ...s.world, laws: s.world.laws.filter((l) => s.codex.includes(l.id)) };
  const achsen = s.world.axes.filter((a) => a.channel && !a.hidden && a.wakesAtRing <= s.ring);
  const stoffe = new Map<string, readonly (readonly number[])[]>(), offen = new Map<string, Set<number>>();
  const je = new Map<string, Fact[]>(), stand: Eintrag["je"] = new Map();
  for (const f of s.facts) if (allein(f)) { const id = f.exp.steps[0]!.material; je.set(id, [...(je.get(id) ?? []), f]); }
  // Ingredients have up to three properties, very rarely a fourth. That one is only considered when nothing else can be
  // the reason any more (every law known), else it would explain away what a law does.
  const most = TUNING.sparsity.length + (s.world.laws.some((l) => l.ring <= s.ring && !s.codex.includes(l.id)) ? 0 : 1);
  for (const [id, fs] of je) {
    const m = s.world.materials.find((x) => x.id === id);
    if (!m) continue;
    const vorher = alt?.basis === basis ? alt.je.get(id) : undefined;
    // Only senses that some lone finding could show; the others stay open
    const da = achsen.filter((a) => fs.some((f) => lesbar(f.obs.readings.find((r) => r.channel === a.channel))));
    offen.set(id, new Set(achsen.filter((a) => !da.includes(a)).map((a) => a.index)));
    if (vorher?.n === fs.length) { stoffe.set(id, vorher.cand); stand.set(id, vorher); continue; }
    const probe = probestoff(m);
    let cand: number[][] = zusammensetzungen(da.map((a) => a.index), s.world.axes.length, Math.max(most, ...fs.map((f) => f.obs.readings.filter((r) => lesbar(r) && r.bin > 0).length)));
    // Raw findings first: they show the thing itself. A finding that fits none of what is left is itself a deviation.
    for (const f of [...fs].sort((a, b) => Number(a.exp.steps[0]!.process !== "none") - Number(b.exp.steps[0]!.process !== "none") || a.id - b.id)) {
      const ring = factRing(s.world, f);
      const rest = cand.filter(pruefer(world, probe, f, ring));
      if (rest.length) cand = rest;
    }
    stoffe.set(id, cand);
    stand.set(id, { n: fs.length, cand });
  }
  const neu = { key, basis, je: stand, m: { world, stoffe, offen }, abw: new Map<number, readonly Abweichung[]>(), spiel: new Map<number, readonly Channel[]>() };
  modelle.set(s.facts, neu);
  return neu;
}

// ---------- Expectation ----------

export type Erwartung = {
  readonly sinne: readonly {
    readonly channel: Channel;
    /** Every reading the keeper's knowledge allows; null: an ingredient's part in it is unknown. */
    readonly moeglich: readonly Reading[] | null;
  }[];
  /** Ingredients never brewed alone. */
  readonly unbekannt: readonly string[];
  /** Too much for the vessel: surely, perhaps, or not (null: cannot be told). */
  readonly zuViel: "sicher" | "vielleicht" | "nein" | null;
  readonly zeichen: readonly string[];
  readonly nebelruf: boolean;
};

const LIMIT = 4000;
const achsenVon = (l: Law): number[] | "alle" => {
  if (l.template === "dominance" || (l.template === "vesselMute" && Number(l.params.axis) < 0) || l.template === "crowding") return "alle";
  return ["axis", "a", "b", "from", "to", "target"].map((k) => l.params[k]).filter((v): v is number => typeof v === "number" && v >= 0);
};

/** What the keeper's own findings and codex say about a brew. */
export function erwarte(s: RunState, exp: Experiment, ring = s.ring, instruments: readonly Channel[] = s.instruments): Erwartung {
  const { world, stoffe, offen } = modellOf(s).m;
  const ids = [...new Set(exp.steps.map((st) => st.material))];
  const unbekannt = ids.filter((id) => !stoffe.has(id));
  const achsen = s.world.axes.filter((a) => a.channel && !a.hidden && a.wakesAtRing <= ring);
  // A sense is open when some ingredient's part in it is; a codex law that links senses passes that on
  const zu = new Set<number>();
  for (const id of ids) for (const a of offen.get(id) ?? []) if (achsen.some((x) => x.index === a)) zu.add(a);
  for (let geaendert = zu.size > 0; geaendert;) {
    geaendert = false;
    for (const l of world.laws) {
      const ax = achsenVon(l), alle = ax === "alle" ? achsen.map((a) => a.index) : ax;
      if (alle.some((a) => zu.has(a))) for (const a of alle) if (!zu.has(a)) { zu.add(a); geaendert = true; }
    }
  }
  const nichts: Erwartung = { sinne: achsen.map((a) => ({ channel: a.channel!, moeglich: null })), unbekannt, zuViel: null, zeichen: [], nebelruf: false };
  if (unbekannt.length || !ids.length) return nichts;
  const listen = ids.map((id) => stoffe.get(id)!);
  if (listen.reduce((n, l) => n * l.length, 1) > LIMIT) return nichts;
  const stoff = ids.map((id) => probestoff(s.world.materials.find((m) => m.id === id)!));
  const w: World = { ...world, materials: stoff }, go1 = prepareBrewer(w, ring);
  const seh = new Map<Channel, Map<string, Reading>>(achsen.map((a) => [a.channel!, new Map()]));
  const zeichen = new Set<string>();
  let voll = 0, alle = 0, ruf = false;
  const go = (i: number) => {
    if (i < ids.length) { for (const vec of listen[i]!) { setze(stoff[i]!, vec); go(i + 1); } return; }
    const o = go1(exp);
    alle++;
    if (o.backfire) voll++;
    if (o.fogCall) ruf = true;
    for (const z of o.signs) zeichen.add(z);
    for (const r of observe(w, exp, o, { ring, instruments }).readings) seh.get(r.channel)?.set(r.masked ? "m" : wert(r), r);
  };
  go(0);
  return {
    sinne: achsen.map((a) => ({ channel: a.channel!, moeglich: zu.has(a.index) ? null : [...seh.get(a.channel!)!.values()] })),
    unbekannt,
    zuViel: zu.size ? null : voll === alle ? "sicher" : voll ? "vielleicht" : "nein",
    zeichen: [...zeichen],
    nebelruf: ruf,
  };
}

/** One certain reading for every sense: a real prediction. */
export const sicher = (e: Erwartung): boolean => e.sinne.every((x) => x.moeglich?.length === 1 && !x.moeglich[0]!.masked);

// ---------- Deviations ----------

export type AbweichungsArt = "fehlt" | "dazu" | "gedreht" | "staerker" | "schwaecher" | "zeichen" | "geplatzt";
export type Abweichung = { readonly fact: number; readonly channel: Channel | null; readonly art: AbweichungsArt; readonly text: string };

/** A reading in one short phrase ("still", "stark rot"). */
export function leseWort(r: Reading): string {
  if (r.masked) return "überdeckt";
  if (r.bin === 0) return "still";
  const w = CHANNEL_WORDS[r.channel];
  return `${r.exact !== undefined ? "" : r.bin === 1 ? "schwach " : "stark "}${r.sign > 0 ? w.posWord : w.negWord}${r.exact !== undefined ? ` (genau ${r.exact > 0 ? "+" : ""}${r.exact})` : ""}`;
}

function vergleiche(e: Erwartung, f: Fact): Abweichung[] {
  const out: Abweichung[] = [];
  for (const { channel, moeglich } of e.sinne) {
    const r = f.obs.readings.find((x) => x.channel === channel);
    if (!lesbar(r) || !moeglich || moeglich.some((x) => x.masked || wert(x) === wert(r!))) continue;
    const vor = moeglich[0]!;
    const art: AbweichungsArt = r!.bin === 0 ? "fehlt" : moeglich.every((x) => x.bin === 0) ? "dazu" : moeglich.every((x) => x.sign !== r!.sign) ? "gedreht"
      : moeglich.every((x) => (x.exact !== undefined ? Math.abs(x.exact) < Math.abs(r!.exact ?? 0) : x.bin < r!.bin)) ? "staerker" : "schwaecher";
    out.push({ fact: f.id, channel, art, text: `${CHANNEL_LABEL[channel]}: erwartet ${moeglich.length === 1 ? leseWort(vor) : moeglich.map(leseWort).join(" oder ")}, gesehen ${leseWort(r!)}` });
  }
  const offen = e.sinne.some((x) => !x.moeglich);
  if (!offen && f.obs.signs.some((z) => !e.zeichen.includes(z))) {
    const z = f.obs.signs.find((x) => !e.zeichen.includes(x))!;
    out.push({ fact: f.id, channel: null, art: "zeichen", text: `Unerklärtes Zeichen: ${z}` });
  }
  if (e.zuViel === "nein" && f.obs.backfire) out.push({ fact: f.id, channel: null, art: "geplatzt", text: "Das hätte das Gefäß aushalten müssen" });
  return out;
}

/** Where a finding deviates from what the keeper's knowledge says today. */
export function abweichungen(s: RunState, f: Fact): readonly Abweichung[] {
  const c = modellOf(s);
  let a = c.abw.get(f.id);
  if (!a) {
    const e = erwarte(s, f.exp, Math.min(s.ring, factRing(s.world, f)), f.opts.instruments);
    c.abw.set(f.id, a = vergleiche(e, f));
    c.spiel.set(f.id, e.sinne.filter((x) => x.moeglich?.length && x.moeglich.every((r) => r.bin > 0)).map((x) => x.channel));
  }
  return a;
}
/** Senses that something in this brew stirs, whether or not they showed in the end. */
export function sinneImSpiel(s: RunState, f: Fact): readonly Channel[] {
  abweichungen(s, f);
  return modellOf(s).spiel.get(f.id) ?? [];
}

export type Raetsel = {
  readonly key: string;
  readonly titel: string;
  readonly facts: readonly number[];
  /** What these findings share and others do not, the most telling first. */
  readonly gemeinsam: readonly string[];
  /** Nothing joins all of them, but this joins some: probably more than one cause. */
  readonly teil: { readonly was: string; readonly facts: readonly number[] } | null;
  /** An hour or vessel in which this sense always behaved, while everywhere else it did not. */
  readonly nie: string | null;
  /** The first thing they share never went without the deviation so far. */
  readonly immer: boolean;
};

const ART_TEXT: Record<AbweichungsArt, string> = {
  fehlt: "verschwindet, wo etwas sein müsste", dazu: "taucht auf, wo nichts sein dürfte", gedreht: "kippt ins Gegenteil",
  staerker: "ist stärker, als es sein dürfte", schwaecher: "ist schwächer, als es sein müsste", zeichen: "Ein Zeichen, das nichts erklärt", geplatzt: "Ein Gefäß versagt zu früh",
};

/** The circumstances of a brew a keeper can read off the page. */
function umstaende(s: RunState, f: Fact): string[] {
  const e = f.exp, out = [PHASE_LABEL[e.cond.phase], vesselById(e.vessel).name, `Wetter: ${WEATHER_LABEL[e.cond.weather]}`, `Mond: ${MOON_LABEL[e.cond.moon]}`];
  if (e.heat !== "none") out.push(HEAT_LABEL[e.heat]);
  for (const st of e.steps) {
    if (st.process !== "none") out.push(PROCESS_LABEL[st.process]);
    const m = s.world.materials.find((x) => x.id === st.material);
    if (m) { out.push(m.name); for (const t of m.tags) if (!HIDDEN_TAGS.includes(t)) out.push(`Merkmal ${TAG_LABEL[t]}`); }
  }
  if (e.steps.length > 2) out.push("mehr als zwei Zutaten");
  const stark = f.obs.readings.filter((r) => lesbar(r) && r.bin === 2);
  for (const r of stark) out.push(sinnStark(r.channel, r.sign));
  for (const c of sinneImSpiel(s, f)) out.push(sinnDabei(c));
  return [...new Set(out)];
}
const sinnDabei = (c: Channel) => `${CHANNEL_LABEL[c]} spielt mit`;
const sinnStark = (c: Channel, sign: number) => `${CHANNEL_LABEL[c]} stark ${sign > 0 ? CHANNEL_WORDS[c].posWord : CHANNEL_WORDS[c].negWord}`;

/** The open puzzles: deviations no codex law explains yet, gathered by sense and kind, biggest first. */
export function raetsel(s: RunState): Raetsel[] {
  const g = new Map<string, { a: Abweichung; facts: Set<number> }>();
  for (const f of s.facts) for (const a of abweichungen(s, f)) {
    const key = `${a.channel ?? ""}:${a.art}`;
    const x = g.get(key) ?? { a, facts: new Set<number>() };
    x.facts.add(f.id);
    g.set(key, x);
  }
  if (!g.size) return [];
  const um = new Map(s.facts.map((f) => [f.id, umstaende(s, f)]));
  const anteil = new Map<string, number>();
  for (const l of um.values()) for (const u of l) anteil.set(u, (anteil.get(u) ?? 0) + 1);
  /** What the findings share. A circumstance that is just as common elsewhere says nothing; one that never went well says most. */
  const verbindet = (ids: readonly number[], c: Channel | null) => {
    const grund = ids.length / s.facts.length;
    const zahl = new Map<string, number>();
    for (const i of ids) for (const u of um.get(i)!) zahl.set(u, (zahl.get(u) ?? 0) + 1);
    return [...zahl].filter(([u]) => !(c && (u === sinnDabei(c) || u.startsWith(`${CHANNEL_LABEL[c]} stark`))))
      .map(([u, n]) => ({ u, n, quote: n / anteil.get(u)! }))
      .filter((x) => x.n >= 2 && x.quote >= Math.min(1, grund * 1.5) && anteil.get(x.u)! < s.facts.length * 0.8)
      .sort((x, y) => y.n - x.n || y.quote - x.quote);
  };
  /** Where the sense takes part and never went wrong. Says most when the puzzle has no circumstance of its own ("only by day"). */
  const niemals = (ids: readonly number[], c: Channel): string | null => {
    const dabei = s.facts.filter((f) => sinneImSpiel(s, f).includes(c)), odd = new Set(ids);
    const orte: [string, (f: Fact) => boolean][] = [...PHASES.map((p): [string, (f: Fact) => boolean] => [PHASE_WANN[p], (f) => f.exp.cond.phase === p]),
      ...s.vessels.map((v): [string, (f: Fact) => boolean] => [imGefaess(vesselById(v).name), (f) => f.exp.vessel === v])];
    for (const [name, hier] of orte) {
      const da = dabei.filter(hier), sonst = dabei.filter((f) => !hier(f));
      if (da.length >= 2 && sonst.length >= 2 && da.every((f) => !odd.has(f.id)) && sonst.every((f) => odd.has(f.id))) return name;
    }
    return null;
  };
  const mach = (key: string, titel: string, ids: readonly number[], c: Channel | null): Raetsel => {
    const v = ids.length < 2 ? [] : verbindet(ids, c), alle = v.filter((x) => x.n === ids.length);
    // A shared ingredient already says its traits, a strong sense that it plays a part
    const namen = new Set(alle.map((x) => x.u));
    const eigen = new Set([
      ...s.world.materials.filter((m) => namen.has(m.name)).flatMap((m) => m.tags.map((t) => `Merkmal ${TAG_LABEL[t]}`)),
      ...s.world.axes.flatMap((a) => (a.channel && [1, -1].some((z) => namen.has(sinnStark(a.channel!, z))) ? [sinnDabei(a.channel)] : [])),
    ]);
    const gemeinsam = alle.filter((x) => !eigen.has(x.u)).slice(0, 3);
    const best = gemeinsam.length ? undefined : v.filter((x) => x.n < ids.length).sort((x, y) => y.n * y.quote - x.n * x.quote)[0];
    return {
      key, titel, facts: ids, gemeinsam: gemeinsam.map((x) => x.u),
      teil: best ? { was: best.u, facts: ids.filter((i) => um.get(i)!.includes(best.u)) } : null,
      nie: c && ids.length > 1 ? niemals(ids, c) : null,
      immer: gemeinsam[0]?.quote === 1,
    };
  };
  const out: Raetsel[] = [], fertig = new Set<string>();
  // One cause can make a sense vanish here and appear there: if one circumstance never went without a deviation of
  // this sense, it is one puzzle
  for (const c of new Set([...g.values()].map((x) => x.a.channel))) {
    if (!c) continue;
    const teile = [...g].filter(([, x]) => x.a.channel === c), ids = [...new Set(teile.flatMap(([, x]) => [...x.facts]))];
    if (teile.length < 2) continue;
    const r = mach(`${c}:`, `${CHANNEL_LABEL[c]} ist nicht, wie es sein müsste`, ids, c);
    if (r.immer) { out.push(r); for (const [k] of teile) fertig.add(k); }
  }
  for (const [key, { a, facts }] of g) if (!fertig.has(key)) out.push(mach(key, a.channel ? `${CHANNEL_LABEL[a.channel]} ${ART_TEXT[a.art]}` : ART_TEXT[a.art], [...facts], a.channel));
  return out.sort((x, y) => y.facts.length - x.facts.length);
}

/**
 * Two findings that show a puzzle side by side: one with the deviation and one without, alike but for one thing.
 * A pair that suggests something comes before one that does not.
 */
export function vergleichspaar(s: RunState, r: Raetsel): readonly [Fact, Fact] | null {
  const c = r.key.split(":")[0] || null;
  const betroffen = (f: Fact) => abweichungen(s, f).some((a) => a.channel === c);
  const mit = s.facts.filter((f) => r.facts.includes(f.id)).sort((x, y) => x.exp.steps.length - y.exp.steps.length || y.id - x.id);
  let erstes: readonly [Fact, Fact] | null = null, proben = 0;
  for (const f of mit) for (const g of s.facts) {
    if (g === f || betroffen(g) || !unterschied(g, f)) continue;
    erstes ??= [g, f];
    if (vermutungen(s, g, f).length) return [g, f];
    if (++proben >= 12) return erstes;
  }
  return erstes;
}

/** No such pair yet: the brew that would make one. The simplest finding of the puzzle with one thing taken away. */
export function gegenprobe(s: RunState, r: Raetsel): Experiment | null {
  const mit = s.facts.filter((f) => r.facts.includes(f.id)).sort((x, y) => x.exp.steps.length - y.exp.steps.length);
  for (const f of mit) {
    const e: Experiment = { ...f.exp, cond: { ...conditions(s), phase: f.exp.cond.phase } };
    const wege: Experiment[] = [
      ...(e.heat !== "none" ? [{ ...e, heat: "none" as const }] : []),
      ...e.steps.flatMap((st, i) => (st.process === "none" ? [] : [{ ...e, steps: e.steps.map((x, j) => (j === i ? { ...x, process: "none" as const } : x)) }])),
      ...(e.steps.length > 1 ? e.steps.map((_, i) => ({ ...e, steps: e.steps.filter((_, j) => j !== i) })) : []),
      ...PHASES.filter((p) => p !== e.cond.phase).map((phase) => ({ ...e, cond: { ...e.cond, phase } })),
      ...s.vessels.filter((v) => v !== e.vessel).map((vessel) => ({ ...e, vessel })),
    ];
    const da = (x: Experiment) => x.steps.every((st) => have(s, st.material, st.process) >= st.dose);
    const neu = wege.find((x) => da(x) && !wieVorher(s, x));
    if (neu) return neu;
  }
  return null;
}

/** Why a finding refutes a theory, in one sentence. */
export const grundText = (g: Widerspruch): string =>
  g.channel === null ? g.text : `Dann wäre dort bei ${CHANNEL_LABEL[g.channel]}: ${leseWort(g.soll)}. Gesehen hast du: ${leseWort(g.ist)}.`;

// ---------- Comparing two findings ----------

const STUNDENGESETZE = ["opposition", "threshold", "resonance"];
/** Codex laws a time of day could switch on and off. */
export const stundengesetze = (s: RunState): Law[] => s.world.laws.filter((l) => s.codex.includes(l.id) && STUNDENGESETZE.includes(l.template));

/** What an ingredient showed raw and alone, from the brew most like this one (same hour, vessel, flame). */
export function einzeln(s: RunState, id: string, wie: Fact): Fact | undefined {
  let best: Fact | undefined, nah = -1;
  for (const f of s.facts) {
    if (!allein(f) || f.exp.steps[0]!.material !== id || f.exp.steps[0]!.process !== "none") continue;
    const n = Number(f.exp.cond.phase === wie.exp.cond.phase) + Number(f.exp.vessel === wie.exp.vessel) + Number(f.exp.heat === wie.exp.heat);
    if (n >= nah) { best = f; nah = n; }
  }
  return best;
}

/** Guesses two findings suggest that differ in one thing. Refuted ones are left out. */
export function vermutungen(s: RunState, a: Fact, b: Fact): TheoryIdea[] {
  const kanal = (x: unknown) => s.world.axes[x as number]?.channel;
  const wissen: Kenntnis = {
    merkmale: (id) => (s.world.materials.find((m) => m.id === id)?.tags ?? []).filter((t) => LAW_TAGS.includes(t) && !HIDDEN_TAGS.includes(t)),
    allein: (id) => einzeln(s, id, a)?.obs.readings,
    stundengesetze: stundengesetze(s).map((l) => ({ id: l.id, sinne: [l.params.axis, l.params.a, l.params.b, l.params.target].map(kanal).filter((c): c is Channel => !!c) })),
  };
  return ideasFrom(a, b, s.theories, (t) => theoryStatus(s, { ...t, id: -1 } as Theory).status !== "widerlegt", wissen);
}

// ---------- Brewing with eyes open ----------

export type TheorieWandel = { readonly theory: Theory; readonly status: TheoryStatus; readonly lawId?: string };
export type Befund = {
  readonly result: BrewResult;
  readonly erwartung: Erwartung;
  readonly abweichungen: readonly Abweichung[];
  /** A certain prediction for a mix never tried like this, and it came true. */
  readonly getroffen: boolean;
  readonly theorien: readonly TheorieWandel[];
};

const wieVorher = (s: RunState, e: Experiment) => {
  const k = (x: Experiment) => JSON.stringify([x.steps.map((st) => [st.material, st.dose, st.process]), x.vessel, x.heat, x.probe, x.cond.phase]);
  return s.facts.some((f) => k(f.exp) === k(e));
};

/** Brews and says what it means: expectation against finding, and which pinned theories it moved. */
export function braue(s: RunState, input: { steps: Step[]; vessel: string; heat: Heat; probe: boolean }): Befund {
  const exp: Experiment = { ...input, cond: conditions(s) };
  const erwartung = erwarte(s, exp), bekannt = wieVorher(s, exp);
  const vorher = new Map(s.theories.map((t) => [t.id, theoryStatus(s, t).status]));
  const result = doBrew(s, input);
  if (!result.ok) return { result, erwartung, abweichungen: [], getroffen: false, theorien: [] };
  const abw = vergleiche(erwartung, result.fact);
  const getroffen = !bekannt && exp.steps.length >= 2 && !result.fact.obs.backfire && sicher(erwartung) && !abw.length;
  if (getroffen) zaehle(s, "vorhersagen");
  const theorien = s.theories.flatMap((theory): TheorieWandel[] => {
    const r = theoryStatus(s, theory);
    return r.status === vorher.get(theory.id) ? [] : [{ theory, status: r.status, ...(r.lawId ? { lawId: r.lawId } : {}) }];
  });
  return { result, erwartung, abweichungen: abw, getroffen, theorien };
}

export const gesetzeImRing = (s: RunState, ring: number) => s.world.laws.filter((l) => l.ring === ring);
export const ringVerstanden = (s: RunState, ring: number) => gesetzeImRing(s, ring).length > 0 && gesetzeImRing(s, ring).every((l) => s.codex.includes(l.id));

/** Writes a proven law into the codex and counts what it explains; a whole ring understood pays extra. */
export function schreibeGesetz(s: RunState, t: Theory): { ok: boolean; text: string; erklaert: number; ring: number | null } {
  const zahl = () => s.facts.filter((f) => abweichungen(s, f).length).length;
  const vor = zahl();
  const r = writeCodex(s, t);
  if (!r.ok) return { ...r, erklaert: 0, ring: null };
  const erklaert = Math.max(0, vor - zahl());
  const b = BALANCE.entdeckung;
  s.coins += lawCoinsOf(s);
  const ring = s.world.laws.find((l) => l.id === s.codex.at(-1))!.ring;
  const fertig = ringVerstanden(s, ring);
  if (fertig) {
    s.coins += b.ringMuenzen;
    s.fog = Math.max(0, s.fog - b.ringNebel);
    log(s, `Alle Gesetze von Ring ${ring} stehen im Kodex. (+${b.ringMuenzen} Münzen)`, "win");
  }
  return { ok: true, text: r.text, erklaert, ring: fertig ? ring : null };
}

// ---------- How to test a theory ----------

export type Pruefversuch = {
  readonly exp: Experiment;
  /** Every open possibility is settled by it. */
  readonly entscheidet: boolean;
  /** It may burst: only brews that burst can tell here. */
  readonly riskant: boolean;
};

/** Which circumstances a theory talks about, so the search looks there first. */
function themen(t: Theory) {
  const o: { phase?: string; vessel?: string; heat?: string; process?: string; tags: string[] } = { tags: [] };
  if (t.kind === "gate" || t.kind === "shift") o.phase = t.phase;
  if (t.kind === "vessel") o.vessel = t.vessel;
  if (t.kind === "catalyst") o.tags.push(t.tag);
  if (t.kind === "gesetz") {
    for (const [k, l] of Object.entries(gesetzform(t.form)?.luecken ?? {})) {
      const v = t.slots[k]!;
      if (l.art === "stunde") o.phase = v;
      else if (l.art === "gefaess") o.vessel = v;
      else if (l.art === "flamme") o.heat = v;
      else if (l.art === "zubereitung") o.process = v;
      else if (l.art === "merkmal") o.tags.push(v);
    }
  }
  return o;
}

const zuerst = <T extends string>(x: string | undefined, list: readonly T[]): T[] => (x && list.includes(x as T) ? [x as T, ...list.filter((y) => y !== x)] : [...list]);

/**
 * A brew that can tell "true" from "false" for this theory, from what the keeper has: the simplest one that settles it,
 * else the one that rules out most. It says where to look, never what will be seen. null: nothing in reach can.
 */
export function pruefversuch(s: RunState, t: Theory, budget = 60_000): Pruefversuch | null {
  const w = offeneWelten(t, s.world, s.facts, s.ring);
  if (!w || !w.wahr.length || !w.falsch.length) return null;
  const ring = s.ring, jetzt = conditions(s), th = themen(t);
  const procs = PROCESSES_BY_RING[Math.min(ring, PROCESSES_BY_RING.length - 1)]!;
  const vorrat = s.world.materials.filter((m) => m.ring <= ring).map((m) => ({ m, passt: th.tags.some((x) => m.tags.includes(x as never)) }));
  const step = (x: Zutat, dose: 1 | 2 | 3): Step => ({ material: x.id, process: x.process, dose });
  type Zutat = { id: string; process: Process; n: number; passt: boolean };
  const zutaten = (ps: readonly Process[]): Zutat[] => ps.flatMap((process) => vorrat.map(({ m, passt }) => ({ id: m.id, process, passt, n: Math.max(have(s, m.id, process), s.stock[m.id] ?? 0) }))).filter((x) => x.n > 0);
  const rng = stream(s.seed, `pruefversuch-${s.facts.length}`);
  const max = TUNING.maxSteps[ring] ?? 3;
  /** Singles, then pairs, then fuller vessels; what carries the theory's traits comes first. */
  const mische = (haupt: readonly Zutat[], roh: readonly Zutat[]): Step[][] => {
    const out: Step[][] = [];
    for (const x of [...haupt].sort((a, b) => Number(b.passt) - Number(a.passt))) for (const d of [1, 2, 3] as const) if (x.n >= d) out.push([step(x, d)]);
    const paare = rng.shuffle(haupt.flatMap((a) => roh.filter((b) => b.id !== a.id).map((b) => [a, b] as const)))
      .sort((p, q) => Number(q[0].passt) + Number(q[1].passt) - Number(p[0].passt) - Number(p[1].passt));
    for (const [a, b] of paare) {
      out.push([step(a, 1), step(b, 1)], [step(b, 1), step(a, 1)]);
      if (a.n >= 2) out.push([step(a, 2), step(b, 1)]);
    }
    for (let n = 3; n <= max; n++) if (roh.length >= n) for (let i = 0; i < 60; i++) out.push(rng.shuffle([...roh]).slice(0, n).map((x) => step(x, 1)));
    return out;
  };
  const roh = zutaten(["none"]);
  const phasen = zuerst(jetzt.phase, PHASES), gefaesse = [...s.vessels], heats: Heat[] = ring >= 1 ? ["none", "low", "high"] : ["none"];
  const eng = {
    phasen: th.phase ? zuerst(th.phase, phasen) : phasen.slice(0, 1),
    gefaesse: th.vessel ? gefaesse.filter((v) => v === th.vessel) : gefaesse.map((id) => ({ id, traegt: vesselById(id).capacity })).sort((a, b) => b.traegt - a.traegt).slice(0, 3).map((x) => x.id),
    heats: th.heat ? heats.filter((x) => x === th.heat) : heats.slice(0, 1),
    mix: mische(th.process ? zutaten([th.process as Process]) : roh, roh),
  };
  const known = new Set(s.knownEffects);
  const wahr = w.wahr.slice(0, 6), falsch = w.falsch.slice(0, 12);
  const blick = [...wahr, ...falsch].map((x) => ({ x, go: prepareBrewer(x, ring) }));
  let best: Pruefversuch | null = null, meist = 0;
  // Counted in brews tried, not in time, so the same notebook always gets the same answer
  let rest = budget;
  const suche = (r: { phasen: readonly Experiment["cond"]["phase"][]; gefaesse: readonly string[]; heats: readonly Heat[]; mix: readonly Step[][] }, riskant: boolean): Pruefversuch | null => {
    for (const heat of r.heats) for (const steps of r.mix) for (const vessel of r.gefaesse) for (const phase of r.phasen) for (const probe of riskant ? [false] : [false, true]) {
      if (rest <= 0) return null;
      rest -= blick.length;
      const exp: Experiment = { steps, vessel, heat, probe, cond: { ...jetzt, phase } };
      // Never send the keeper into a brew that bursts if one of the possibilities is true, unless nothing else can tell
      const outs = blick.map((b) => b.go(exp));
      if (!riskant && outs.some((o) => o.backfire)) continue;
      const k = outs.map((o, i) => obsKey(observe(blick[i]!.x, exp, o, { ring, instruments: s.instruments, knownEffects: known })));
      const a = k.slice(0, wahr.length), b = k.slice(wahr.length);
      const n = b.reduce((c, y) => c + a.filter((l) => l !== y).length, 0);
      if (n === a.length * b.length) return { exp, entscheidet: w.wahr.length <= 6 && w.falsch.length <= 12, riskant };
      if (n > meist) { meist = n; best = { exp, entscheidet: false, riskant }; }
      break; // the same brew as a probe shows less
    }
    return null;
  };
  const weit = { phasen, gefaesse: zuerst(th.vessel, gefaesse), heats: zuerst(th.heat, heats), mix: eng.mix };
  const eng1 = suche(eng, false) ?? suche(eng, true) ?? best;
  if (eng1) return eng1;
  // Nothing at this hour: some senses only answer at theirs, so the wide search gets its own patience
  rest = budget;
  const weit1 = suche(weit, false) ?? best;
  if (weit1) return weit1;
  rest = budget;
  return suche(weit, true) ?? best
    ?? suche({ phasen: phasen.slice(0, 1), gefaesse: gefaesse.slice(0, 3), heats, mix: mische(zutaten(procs.filter((p) => p !== "none")), roh) }, false) ?? best;
}
