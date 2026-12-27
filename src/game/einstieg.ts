// Einstieg (the first days): the old master's legacy, the "Erste Schritte" list with small rewards, and the morning
// report after every night. Pure (no DOM); the UI draws it (src/ui/leitfaden.ts, src/ui/morgen.ts).
//
// Why: a naive keeper who brews random mixes of the start stock finds lamp fuel in only about 4 of 20 worlds before
// the stock runs out (npm run einstieg). The legacy gives a first lamp that holds and a written lead to the next ones;
// the steps give a small visible win every few minutes; the report says what the night did and why.
import { BALANCE } from "./balance.ts";
import { NEBEL } from "./nebel-werte.ts";
import { brew } from "../magic/engine/brew.ts";
import { lampCandidates } from "../magic/generate/fog.ts";
import { lampHolds, lampNights } from "../magic/engine/lamp.ts";
import { imGefaess, vesselById } from "../magic/grammar/vessels.ts";
import { stream } from "../magic/rng.ts";
import type { EffectId, Experiment, Heat, Phase, Process } from "../magic/types.ts";
import { HEAT_LABEL, PROCESS_LABEL } from "../magic/index.ts";
import { EFFECTS } from "../magic/grammar/effects.ts";
import { advance, buyVessel, conditions, day, doBrew, gather, harvest, lightLamp, log, plant, matName, newRun, potionLike, vesselKauf, type Lamp, type RunState } from "./run.ts";
import type { GameContent } from "./content.ts";
import { phaseOf } from "./clock.ts";
import { have, processMaterial } from "./verarbeiten.ts";
import { generateCheckedWorld, solveRing } from "../magic/solver/identify.ts";
import { zaehlerOf } from "./statistik.ts";
import { kann } from "./handgriffe.ts";

// ---------- The master's legacy ----------

/** What the old master left: the fuel of the lamp still burning, written down without the amounts. */
export type Zettel = {
  readonly materials: readonly string[]; readonly vessel: string; /** Spoons per step; null = smudged. */ readonly doses?: readonly (number | null)[];
  /** The ring whose front this fuel holds (0 when missing: older saves). */ readonly ring?: number;
  /** Per step, how the ingredient is prepared (missing: raw). */ readonly processes?: readonly Process[];
  readonly heat?: Heat;
  /** Hours at which it can be brewed without bursting (missing: any). */ readonly stunden?: readonly Phase[];
  /** Who wrote it down (missing: the old master). */ readonly von?: string;
};

/** The note that belongs to the front the keeper faces now (an older ring's note is history). */
export const zettelAktiv = (s: RunState): Zettel | null => (s.zettel && (s.zettel.ring ?? 0) === s.ring && s.ring <= 3 ? s.zettel : null);

/** A ring-0 lamp fuel that holds every night, from the start stock, a free vessel and no fire; seeded per world. */
export const meisterRezept = (s: RunState): Experiment | null => rezeptFuer(s, 0);

/**
 * A lamp fuel for `ring`'s front that holds every night, never bursts while brewing, from ingredients the keeper can
 * have by then; simplest first (owned vessel, no fire, raw ingredients, two or three steps). Seeded per world and ring.
 */
export function rezeptFuer(s: RunState, ring: number): Experiment | null {
  const w = s.world;
  const front = w.fog.fronts[ring];
  if (!front) return null;
  const mats = new Set(w.materials.filter((m) => m.ring <= ring).map((m) => m.id));
  const all = lampCandidates(w, ring).filter((e) => lampHolds(w, ring, e, front) && e.steps.every((st) => mats.has(st.material)));
  if (!all.length) return null;
  // Brewable at any hour and in any weather the lamp faces without bursting (the lamp itself is judged at night);
  // failing that, at as many hours as possible (the note then says when)
  const safeHours = (e: Experiment) => sichereStunden(s, e, ring).length;
  const safe = (e: Experiment) => safeHours(e) === 4;
  const affordable = (e: Experiment) => s.vessels.includes(e.vessel) || vesselKauf(s, e.vessel) !== null;
  const tiers = [
    (e: Experiment) => s.vessels.includes(e.vessel) && e.heat === "none" && e.steps.every((st) => st.process === "none"),
    (e: Experiment) => affordable(e) && e.heat === "none" && e.steps.every((st) => st.process === "none"),
    (e: Experiment) => affordable(e),
    () => true,
  ];
  let pool: Experiment[] = [];
  // A whole night's lamps are needed at once, and guessing smudged doses costs stock: prefer fuels whose ingredients refill at a source every dawn
  // over ones that only grow in the garden (a few seeds, two days per harvest)
  const plantIds = new Set(w.materials.filter((m) => m.plant).map((m) => m.id));
  const nachschub = (e: Experiment) => e.steps.every((st) => !plantIds.has(st.material));
  for (const tier of tiers) {
    pool = all.filter((e) => tier(e) && safe(e) && nachschub(e));
    if (!pool.length) pool = all.filter((e) => tier(e) && safe(e));
    if (pool.length) break;
  }
  // Ring 0: a light that shows its ward at every hour, so a first brew at dawn is recognised at the lamp post too
  if (ring === 0) { const bann = pool.filter((e) => immerBann(s, e, ring)); if (bann.length) pool = bann; }
  if (!pool.length) { const most = Math.max(...all.map(safeHours)); pool = all.filter((e) => safeHours(e) === most); }
  // Two or three ingredients make the best puzzle; one ingredient only leaves the amount to find
  const best = Math.min(...pool.map((e) => Math.abs(e.steps.length - 2.5)));
  const pick = pool.filter((e) => Math.abs(e.steps.length - 2.5) === best);
  const rng = stream(s.seed, ring === 0 ? "meister" : `zettel-${ring}`);
  if (ring > 0) return rng.pick(pick);
  // The master's note keeps an amount to find, if any fuel allows it (see verwischt); a few tries are enough
  const rest = [...pick], erste = rng.pick(rest);
  for (let e = erste, n = 0; n < 40; n++) {
    if (verwischt(s, e, 0).includes(null)) return e;
    rest.splice(rest.indexOf(e), 1);
    if (!rest.length) break;
    e = rng.pick(rest);
  }
  return erste;
}

/** Hours of the day at which this fuel can be brewed without bursting, in every weather and moon its lamp faces. */
export function sichereStunden(s: RunState, e: Experiment, ring: number): Phase[] {
  const hours = ["dawn", "day", "dusk", "night"] as const;
  return hours.filter((phase) => lampNights(s.world, ring).every((n) => !brew(s.world, { ...e, cond: { ...n, phase } }, { ring }).backfire));
}

/** Would this brew show the ward if it were made now? (In some worlds a light wards only at certain hours.) */
export const banntJetzt = (s: RunState, e: Experiment) => brew(s.world, { ...e, cond: conditions(s) }, { ring: s.ring }).effect?.id === "ward";

/** Does this brew ward at every hour of a clear day (not only at night, when the lamp is judged)? */
const immerBann = (s: RunState, e: Experiment, ring: number) =>
  (["dawn", "day", "dusk", "night"] as const).every((phase) => brew(s.world, { ...e, cond: { ...e.cond, phase } }, { ring }).effect?.id === "ward");

/** A ring opened: whoever came out of the fog remembers how they made light out there (rings 1-3). */
export function ringZettel(s: RunState, von: string | null): string | null {
  const ring = s.ring;
  if (ring < 1 || ring > 3 || !BALANCE.einstieg.ringZettel) return null;
  const exp = rezeptFuer(s, ring);
  if (!exp) return null;
  s.zettel = zettelAus(s, exp, ring, von ?? undefined);
  const text = `${von ?? "Jemand"} schreibt dir auf, womit man draußen Licht gemacht hat: ${zettelText(s)}`;
  log(s, text, "voice");
  zettelSaat(s);
  return text;
}

/** Garden plants a note needs come with it as seed: three or four lamps must burn at once, more than two seeds can grow in time. */
function zettelSaat(s: RunState): void {
  const n = BALANCE.einstieg.zettelSaat;
  const pflanzen = [...new Set(s.zettel?.materials ?? [])].filter((id) => s.world.materials.find((m) => m.id === id)?.plant);
  if (!n || !pflanzen.length) return;
  for (const id of pflanzen) s.stock[id] = (s.stock[id] ?? 0) + n;
  log(s, `Im Zettel steckt ein Tütchen Saatgut: ${pflanzen.map((id) => `${matName(s, id)} (${n})`).join(", ")}. Säe davon im Garten, bevor alles in der Laterne verbrennt.`, "win");
}

function zettelAus(s: RunState, exp: Experiment, ring: number, von?: string): Zettel {
  return {
    materials: exp.steps.map((st) => st.material), vessel: exp.vessel, doses: verwischt(s, exp, ring), ring,
    ...(exp.steps.some((st) => st.process !== "none") ? { processes: exp.steps.map((st) => st.process) } : {}),
    ...(exp.heat !== "none" ? { heat: exp.heat } : {}),
    ...(von ? { von } : {}),
    ...(() => { const h = sichereStunden(s, exp, ring); return h.length < 4 ? { stunden: h } : {}; })(),
  };
}

/** Lights the master's lamp on the ring-0 front and writes his note. Called once by newRun. */
export function meistersErbe(s: RunState, exp = meisterRezept(s)): void {
  if (BALANCE.einstieg.meisterNaechte <= 0) return;
  const n: number = BALANCE.einstieg.meisterNaechte + (kann(s, "dochtschere") ? BALANCE.handgriffe.meisterNaechte : 0);
  if (!exp) return;
  const o = brew(s.world, exp, { ring: 0 });
  const fuel = { ...potionLike(s, o, exp), id: s.nextId++, name: "Des Meisters Licht", sign: null, day: 0 };
  const lamp: Lamp = { id: s.nextId++, ring: 0, frame: exp.vessel, fuel, nightsLeft: n, lastNight: null };
  s.lamps.push(lamp);
  s.zettel = zettelAus(s, exp, 0);
  log(s, `Eine Laterne am Rand brennt noch: das letzte Licht des alten Meisters. Es reicht für ${n} ${n === 1 ? "Nacht" : "Nächte"}.`, "win");
  log(s, `Auf der Werkbank liegt ein Zettel des Meisters: ${zettelText(s)}`, "info");
  zettelSaat(s);
}

/**
 * Which amounts are smudged: as many as possible, as long as at least BALANCE.einstieg.zettelTreffer of the amount
 * combinations left open still hold every night (so a few tries at the lamp post find one, in every world).
 * On the first ring, if the fuel shows its ward at every hour, whatever else holds must do so too: the bottle that lights the first lamp then teaches the
 * sign, and the same note helps the first person.
 */
export function verwischt(s: RunState, exp: Experiment, ring = 0): (number | null)[] {
  const w = s.world, front = w.fog.fronts[ring]!, k = exp.steps.length;
  const need = BALANCE.einstieg.zettelTreffer[Math.min(ring, BALANCE.einstieg.zettelTreffer.length - 1)]!;
  const klar = ring === 0 && immerBann(s, exp, ring);
  let best: { hidden: number[]; share: number } = { hidden: [], share: 1 };
  for (let mask = 1; mask < 1 << k; mask++) {
    const hidden = [...Array(k).keys()].filter((j) => mask & (1 << j));
    let holds = 0, total = 0, stumm = false;
    for (let c = 0; c < 3 ** hidden.length; c++) {
      const steps = exp.steps.map((st, j) => {
        const h = hidden.indexOf(j);
        return h < 0 ? st : { ...st, dose: (1 + (Math.floor(c / 3 ** h) % 3)) as 1 | 2 | 3 };
      });
      total++;
      if (!lampHolds(w, ring, { ...exp, steps }, front)) continue;
      holds++;
      if (klar && !immerBann(s, { ...exp, steps }, ring)) { stumm = true; break; }
    }
    if (stumm) continue;
    const share = holds / total;
    if (share < need) continue;
    if (hidden.length > best.hidden.length || (hidden.length === best.hidden.length && share > best.share)) best = { hidden, share };
  }
  return exp.steps.map((st, j) => (best.hidden.includes(j) ? null : st.dose));
}

const STUNDE: Record<Phase, string> = { dawn: "im Morgengrauen", day: "am Tag", dusk: "in der Abenddämmerung", night: "in der Nacht" };

export function zettelText(s: RunState): string {
  const z = s.zettel;
  if (!z) return "";
  const spoons = (d: number | null | undefined) => (d == null ? "" : `${d} Löffel `);
  const mats = z.materials.map((m, j) => spoons(z.doses?.[j]) + matName(s, m) + (z.processes?.[j] && z.processes[j] !== "none" ? `, ${PROCESS_LABEL[z.processes[j]!]}` : ""));
  const smudged = !z.doses || z.doses.some((d) => d == null);
  const list = mats.length === 1 ? mats[0]! : mats.length === 2 ? `erst ${mats[0]}, dann ${mats[1]}` : `erst ${mats.slice(0, -1).join(", dann ")}, zuletzt ${mats.at(-1)}`;
  const hidden = z.doses ? z.doses.filter((d) => d == null).length : z.materials.length;
  const tail = !smudged ? "" : hidden === z.materials.length ? " Wie viel von jedem, ist verwischt." : hidden === 1 ? " Eine Menge ist verwischt." : " Manche Mengen sind verwischt.";
  const v = vesselById(z.vessel);
  const fire = (z.heat ? ` Flamme: ${HEAT_LABEL[z.heat]}.` : "") + (z.stunden?.length ? ` Nur ${z.stunden.map((p) => STUNDE[p]).join(" oder ")} brauen, sonst platzt es.` : "");
  const buy = s.vessels.includes(z.vessel) ? "" : ` (${v.name}: beim Krämer, ${v.price} Münzen)`;
  return `„Laternenlicht: ${list}. ${imGefaess(v.name)}.${fire}“${buy}${tail}`;
}

/** True while the master's own lamp still burns. */
export const meisterBrennt = (s: RunState) => s.lamps.some((l) => l.fuel.name === "Des Meisters Licht");

// ---------- Erste Schritte ----------

export type ErsterSchritt = { readonly id: string; readonly text: string; readonly done: (s: RunState) => boolean; /** Only in worlds where it can be done. */ readonly geht?: (s: RunState) => boolean };

/** In order of a typical first hour. Each one, the first time it is true, pays BALANCE.einstieg.lohn coins. */
export const ERSTE_SCHRITTE: readonly ErsterSchritt[] = [
  { id: "brau", text: "Einen Versuch an der Werkbank brauen", done: (s) => s.facts.some((f) => !f.exp.probe) },
  { id: "zeichen", text: "Ein Fläschchen mit Zeichen brauen", done: (s) => s.potions.some((p) => !!p.sign) || s.knownEffects.length > 0 },
  { id: "laterne", text: "Selbst eine Laterne entzünden", done: (s) => (zaehlerOf(s).lampsLit ?? 0) > 0 },
  { id: "anliegen", text: "Ein Anliegen erfüllen", done: (s) => s.requests.some((r) => r.status === "done") },
  { id: "nachfragen", text: "Bei jemandem nachfragen (Q)", done: (s) => s.requests.some((r) => (r.told ?? 0) > 0) },
  { id: "nacht", text: "Die erste Nacht überstehen", done: (s) => day(s) >= 2 },
  { id: "halten", text: "Eine eigene Laterne hält eine Nacht", done: (s) => s.lampNights.some((n) => n.held && n.fuelName !== "Des Meisters Licht") },
  { id: "rezept", text: "Ein Gebräu ins Rezeptbuch schreiben", done: (s) => s.recipes.length > 0 },
  { id: "beet", text: "Im Garten ein Beet säen", done: (s) => s.beds.some((b) => !!b.material), geht: (s) => s.world.materials.some((m) => m.plant && m.ring <= s.ring) },
];

export const schritteErledigt = (s: RunState): readonly string[] => s.ersteSchritte ?? [];
/** The steps this world allows (a world without ring-0 plants has no garden step). */
export const schritteFuer = (s: RunState) => ERSTE_SCHRITTE.filter((st) => !st.geht || st.geht(s) || schritteErledigt(s).includes(st.id));
export const schritteFertig = (s: RunState) => schritteFuer(s).every((st) => schritteErledigt(s).includes(st.id));

/** Ticks off every step that has become true, pays its reward and returns the new ones (for a toast each). */
export function pruefeSchritte(s: RunState): { schritt: ErsterSchritt; lohn: number; alle: boolean }[] {
  if (s.lost) return [];
  s.ersteSchritte ??= [];
  const out: { schritt: ErsterSchritt; lohn: number; alle: boolean }[] = [];
  for (const st of schritteFuer(s)) {
    if (s.ersteSchritte.includes(st.id) || !st.done(s)) continue;
    s.ersteSchritte.push(st.id);
    let lohn = BALANCE.einstieg.lohn;
    const alle = schritteFertig(s);
    if (alle) lohn += BALANCE.einstieg.lohnAlle;
    s.coins += lohn;
    log(s, `Erster Schritt: ${st.text} (+${lohn} Münzen)${alle ? ". Alle ersten Schritte geschafft!" : ""}`, "win");
    if (alle) s.achievements.push("quest");
    out.push({ schritt: st, lohn, alle });
  }
  return out;
}

// ---------- Morning report ----------

export type NachtBericht = {
  /** The day that begins with this report. */
  readonly day: number;
  readonly fogBefore: number;
  readonly fogAfter: number;
  /** What moved the fog, in the keeper's words, with its share (+ rises, - falls). */
  readonly teile: readonly { readonly text: string; readonly n: number }[];
  readonly lampsHeld: number;
  readonly lampsFlickered: number;
  readonly burnedOut: number;
  readonly lost: readonly string[];
  readonly ringOpened: number | null;
  readonly expired: number;
  /** Who moved in this morning. Optional for older saves. */
  readonly neue?: readonly string[];
  /** What was said and seen this morning, word for word: who arrived, who asks for help, what the fog did in the village. */
  readonly ankunft?: readonly string[];
  readonly bitten?: readonly string[];
  /** The people of this morning: who moved in, who asks for something, each with their own words. Optional for older saves. */
  readonly leute?: readonly { readonly id: string; readonly neu: boolean; readonly gruss?: string; readonly bitte?: string }[];
  /** Lamps of the current front that flickered, and those that burned out. */
  readonly vorn?: { readonly flackerten: number; readonly aus: number };
  /** The garden's morning: rain, compost, apprentices, the Krämer's order (garten.ts). */
  readonly garten?: readonly string[];
  /** What ripened or suffered on the Reiferegal (kunst.ts). */
  readonly kunst?: readonly string[];
  readonly zungen?: readonly string[];
  /** What the people say whose request ran out, and what happened at the border. */
  readonly verpasst?: readonly string[];
  readonly grenze?: readonly string[];
  /** What came of an earlier decision in the village (ereignisse.ts). */
  readonly ereignisse?: readonly string[];
  /** What the village has begun to talk about, or stopped (gerede.ts). */
  readonly gerede?: readonly string[];
  /** The note for the next front (and its seed packet), when a ring opened. */
  readonly zettel?: readonly string[];
  /** The current front last night: lamps that held it, lamps needed, nights in a row so far. */
  readonly front?: { readonly ring: number; readonly held: number; readonly need: number; readonly nights: number };
};

// ---------- What a failed delivery teaches ----------

/** Effects a sign is known NOT to be (by the potion's true effect, as the player only sees its sign). */
export const zeichenNicht = (s: RunState, effect: EffectId): readonly EffectId[] => s.zeichenNicht?.[effect] ?? [];

/**
 * A bottle with a sign that did nothing: its sign is none of the effects the request wanted. When only one effect of
 * this world is left that the sign could be, the keeper knows it (by elimination). Returns the line for the log.
 */
export function lerneAusFehlschlag(s: RunState, effect: EffectId | null, sign: string | null, wanted: readonly EffectId[]): string | null {
  if (!effect || !sign || s.knownEffects.includes(effect)) return null;
  s.zeichenNicht ??= {};
  const before = s.zeichenNicht[effect] ?? [];
  const now = [...new Set([...before, ...wanted.filter((e) => e !== effect)])];
  s.zeichenNicht[effect] = now;
  const names = (xs: readonly EffectId[]) => xs.map((e) => EFFECTS[e].name).join(", ");
  // Elimination: effects of this world so far, whose sign is not known yet, and not ruled out
  const open = s.world.effects.filter((e) => e.ring <= s.ring && !s.knownEffects.includes(e.effect) && !now.includes(e.effect)).map((e) => e.effect);
  if (open.length === 1 && open[0] === effect) {
    s.knownEffects.push(effect);
    const text = `Durch Ausschluss weißt du es jetzt: Das Zeichen „${sign}“ heißt ${EFFECTS[effect].name}.`;
    log(s, text, "win");
    return text;
  }
  const fresh = now.filter((e) => !before.includes(e));
  if (!fresh.length) return null;
  const text = `Notiert: Das Zeichen „${sign}“ ist nicht ${names(fresh)}.`;
  log(s, text, "info");
  return text;
}

// ---------- Pacing bot ----------

/**
 * A keeper who has found each note's amounts: brews the current note's fuel, buys its vessel, gathers and gardens when
 * short, lights a lamp with every bottle, sleeps when nothing is left. Returns the dawn each ring opened (index = ring).
 */
export function zettelBot(seed: string, content: GameContent, bisRing = 1, maxTage = 10): { ringDay: number | null; ringDays: number[]; lit: number; why: string } {
  const s = newRun(seed, content, { world: generateCheckedWorld(seed).world });
  for (let r = 1; r <= bisRing; r++) s.world = solveRing(s.world, r).world; // the browser checks rings in the background
  const ringDays: number[] = [];
  let lit = 0;
  while (day(s) <= maxTage && s.ring < bisRing && !s.lost) {
    const ring = s.ring;
    const exp = ring === 0 ? meisterRezept(s) : rezeptFuer(s, ring);
    if (!exp) return { ringDay: null, ringDays, lit, why: `kein Rezept für Ring ${ring}` };
    if (!s.vessels.includes(exp.vessel)) buyVessel(s, exp.vessel);
    // ingredients per (material, process); processed ones come from raw stock at their station
    const need = new Map<string, { m: string; p: Process; n: number }>();
    for (const st of exp.steps) { const k = st.material + "|" + st.process; const e = need.get(k) ?? { m: st.material, p: st.process, n: 0 }; e.n += st.dose; need.set(k, e); }
    const waiting = (m: string, p: Process) => s.pending.filter((x) => x.material === m && x.process === p).reduce((a, x) => a + x.n, 0);
    const missing = (e: { m: string; p: Process; n: number }) => Math.max(0, e.n - have(s, e.m, e.p) - waiting(e.m, e.p));
    const rawNeed = (m: string) => [...need.values()].filter((e) => e.m === m).reduce((a, e) => a + (e.p === "none" ? e.n : missing(e)), 0);
    const short = () => [...need.values()].filter((e) => have(s, e.m, e.p) < e.n);
    const rawShort = () => [...new Set([...need.values()].map((e) => e.m))].filter((m) => (s.stock[m] ?? 0) < rawNeed(m));
    for (const m of rawShort()) gather(s, m);
    s.beds.forEach((_, i) => harvest(s, i));
    // plants: sow every free bed with what the note needs for a whole night's lamps (a player who reads the guide does this)
    const genug = (m: string) => (s.stock[m] ?? 0) >= rawNeed(m) * NEBEL.lampenFuerRing[Math.min(ring, NEBEL.lampenFuerRing.length - 1)]!;
    for (const m of new Set([...need.values()].map((e) => e.m))) {
      // keep one brew's worth; with less than that, sow one so the garden starts
      const keep = (s.stock[m] ?? 0) < rawNeed(m) ? 0 : rawNeed(m);
      while (!genug(m) && (s.stock[m] ?? 0) > keep) {
        const free = s.beds.findIndex((b) => !b.material);
        if (free < 0 || !plant(s, free, m)) break;
        if (keep === 0) break;
      }
    }
    for (const e of need.values()) {
      const d = missing(e);
      if (e.p !== "none" && d > 0 && (s.stock[e.m] ?? 0) >= d) processMaterial(s, e.m, e.p, d);
    }
    const ok = sichereStunden(s, exp, ring);
    if (!short().length && s.vessels.includes(exp.vessel) && !ok.includes(phaseOf(s.time))) { advance(s, 60, content); continue; }
    if (!short().length && s.vessels.includes(exp.vessel)) {
      const r = doBrew(s, { steps: [...exp.steps], vessel: exp.vessel, heat: exp.heat });
      if (r.ok && r.potion && lightLamp(s, r.potion.id, exp.vessel).ok) { lit++; continue; }
    }
    const d = day(s);
    while (day(s) === d && !s.lost) advance(s, 60, content);
    while (ringDays.length < s.ring) ringDays.push(day(s));
  }
  return { ringDay: ringDays[0] ?? null, ringDays, lit, why: s.lost ? "verloren" : `Ring ${s.ring} an Tag ${day(s)}` };
}

/** At the lamp post: a bottle brewed from the note's ingredients that does not hold gets a pointer at the smudged amount. */
export const passt = (z: Zettel, exp: Experiment) => exp.steps.length === z.materials.length
  && exp.steps.every((st, j) => st.material === z.materials[j] && st.process === (z.processes?.[j] ?? "none"));

/** A bottle in the bag brewed from the current note's ingredients (the guide sends it to the lamp post first). */
export function zettelFlasche(s: RunState): { name: string } | null {
  const z = zettelAktiv(s);
  return z ? s.potions.find((p) => passt(z, p.exp)) ?? null : null;
}

export function zettelHinweis(s: RunState, exp: Experiment): string | null {
  const z = zettelAktiv(s);
  if (!z || !passt(z, exp)) return null;
  const off = exp.steps.map((st, j) => ({ name: matName(s, st.material), want: z.doses?.[j] ?? null, dose: st.dose }));
  const wrongKnown = off.filter((o) => o.want != null && o.want !== o.dose);
  if (wrongKnown.length) return `Zettel des Meisters: Bei ${wrongKnown.map((o) => o.name).join(" und ")} steht eine andere Menge (${wrongKnown.map((o) => `${o.want} Löffel`).join(", ")}).`;
  const open = off.filter((o) => o.want == null);
  if (!open.length) return null;
  return `Die Zutaten vom Zettel stimmen. Ändere nur die verwischte Menge (${open.map((o) => `${o.name}, jetzt ${o.dose} Löffel`).join("; ")}) und brau noch einmal.`;
}

/** A lamp lit from the note's ingredients holds: the smudged amounts are found, the note is whole again. */
export function zettelErgaenzen(s: RunState, exp: Experiment): string | null {
  const z = zettelAktiv(s);
  if (!z || !z.doses?.some((d) => d == null)) return null;
  if (!passt(z, exp) || exp.steps.some((st, j) => z.doses![j] != null && z.doses![j] !== st.dose)) return null;
  const found = exp.steps.map((st, j) => (z.doses![j] == null ? `${st.dose} Löffel ${matName(s, st.material)}` : null)).filter(Boolean);
  s.zettel = { ...z, doses: exp.steps.map((st) => st.dose) };
  const text = `Auf dem Zettel ${found.length === 1 ? "steht jetzt die richtige Menge" : "stehen jetzt die richtigen Mengen"}: ${found.join(", ")}.`;
  log(s, text, "win");
  return text;
}
