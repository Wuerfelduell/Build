// Einstieg (the first days): the old master's legacy, the "Erste Schritte" list with small rewards, and the morning
// report after every night. Pure (no DOM); the UI draws it (src/ui/leitfaden.ts, src/ui/morgen.ts).
//
// Why: a naive keeper who brews random mixes of the start stock finds lamp fuel in only about 4 of 20 worlds before
// the stock runs out (npm run einstieg). The legacy gives a first lamp that holds and a written lead to the next ones;
// the steps give a small visible win every few minutes; the report says what the night did and why.
import { BALANCE } from "./balance.ts";
import { brew } from "../magic/engine/brew.ts";
import { lampCandidates } from "../magic/generate/fog.ts";
import { lampHolds } from "../magic/engine/lamp.ts";
import { vesselById } from "../magic/grammar/vessels.ts";
import { stream } from "../magic/rng.ts";
import type { Experiment } from "../magic/types.ts";
import { day, log, matName, potionLike, type Lamp, type RunState } from "./run.ts";
import { zaehlerOf } from "./statistik.ts";

// ---------- The master's legacy ----------

/** What the old master left: the fuel of the lamp still burning, written down without the amounts. */
export type Zettel = { readonly materials: readonly string[]; readonly vessel: string; /** Spoons per step; null = smudged. */ readonly doses?: readonly (number | null)[] };

/** A ring-0 lamp fuel that holds every night, from the start stock, a free vessel and no fire; seeded per world. */
export function meisterRezept(s: RunState): Experiment | null {
  const w = s.world;
  const front = w.fog.fronts[0];
  if (!front) return null;
  const startMats = new Set(w.materials.filter((m) => m.ring === 0).map((m) => m.id));
  const all = lampCandidates(w, 0).filter((e) => lampHolds(w, 0, e, front));
  if (!all.length) return null;
  const simple = all.filter((e) => s.vessels.includes(e.vessel) && e.heat === "none"
    && e.steps.every((st) => st.process === "none" && startMats.has(st.material)));
  const pool = simple.length ? simple : all;
  // Two or three ingredients make the best first puzzle; one ingredient only leaves the amount to find
  const best = Math.min(...pool.map((e) => Math.abs(e.steps.length - 2.5)));
  const pick = pool.filter((e) => Math.abs(e.steps.length - 2.5) === best);
  return stream(s.seed, "meister").pick(pick);
}

/** Lights the master's lamp on the ring-0 front and writes his note. Called once by newRun. */
export function meistersErbe(s: RunState): void {
  const n: number = BALANCE.einstieg.meisterNaechte;
  if (n <= 0) return;
  const exp = meisterRezept(s);
  if (!exp) return;
  const o = brew(s.world, exp, { ring: 0 });
  const fuel = { ...potionLike(s, o, exp), id: s.nextId++, name: "Des Meisters Licht", sign: null, day: 0 };
  const lamp: Lamp = { id: s.nextId++, ring: 0, frame: exp.vessel, fuel, nightsLeft: n, lastNight: null };
  s.lamps.push(lamp);
  s.zettel = { materials: exp.steps.map((st) => st.material), vessel: exp.vessel, doses: verwischt(s, exp) };
  log(s, `Eine Laterne am Rand brennt noch: das letzte Licht des alten Meisters. Es reicht für ${n} ${n === 1 ? "Nacht" : "Nächte"}.`, "win");
  log(s, `Auf der Werkbank liegt ein Zettel des Meisters: ${zettelText(s)}`, "info");
}

/**
 * Which amounts are smudged: as many as possible, as long as at least BALANCE.einstieg.zettelTreffer of the amount
 * combinations left open still hold every night (so a few tries at the lamp post find one, in every world).
 */
export function verwischt(s: RunState, exp: Experiment): (number | null)[] {
  const w = s.world, front = w.fog.fronts[0]!, k = exp.steps.length;
  let best: { hidden: number[]; share: number } = { hidden: [], share: 1 };
  for (let mask = 1; mask < 1 << k; mask++) {
    const hidden = [...Array(k).keys()].filter((j) => mask & (1 << j));
    let holds = 0, total = 0;
    for (let c = 0; c < 3 ** hidden.length; c++) {
      const steps = exp.steps.map((st, j) => {
        const h = hidden.indexOf(j);
        return h < 0 ? st : { ...st, dose: (1 + (Math.floor(c / 3 ** h) % 3)) as 1 | 2 | 3 };
      });
      total++;
      if (lampHolds(w, 0, { ...exp, steps }, front)) holds++;
    }
    const share = holds / total;
    if (share < BALANCE.einstieg.zettelTreffer) continue;
    if (hidden.length > best.hidden.length || (hidden.length === best.hidden.length && share > best.share)) best = { hidden, share };
  }
  return exp.steps.map((st, j) => (best.hidden.includes(j) ? null : st.dose));
}

export function zettelText(s: RunState): string {
  const z = s.zettel;
  if (!z) return "";
  const spoons = (d: number | null | undefined) => (d == null ? "" : `${d} Löffel `);
  const mats = z.materials.map((m, j) => spoons(z.doses?.[j]) + matName(s, m));
  const smudged = !z.doses || z.doses.some((d) => d == null);
  const list = mats.length === 1 ? mats[0]! : mats.length === 2 ? `erst ${mats[0]}, dann ${mats[1]}` : `erst ${mats.slice(0, -1).join(", dann ")}, zuletzt ${mats.at(-1)}`;
  const hidden = z.doses ? z.doses.filter((d) => d == null).length : z.materials.length;
  const tail = !smudged ? "" : hidden === z.materials.length ? " Wie viel von jedem, ist verwischt." : hidden === 1 ? " Eine Menge ist verwischt." : " Manche Mengen sind verwischt.";
  return `„Laternenlicht: ${list}. In der ${vesselById(z.vessel).name}.“${tail}`;
}

/** True while the master's own lamp still burns. */
export const meisterBrennt = (s: RunState) => s.lamps.some((l) => l.fuel.name === "Des Meisters Licht");

// ---------- Erste Schritte ----------

export type ErsterSchritt = { readonly id: string; readonly text: string; readonly done: (s: RunState) => boolean };

/** In order of a typical first hour. Each one, the first time it is true, pays BALANCE.einstieg.lohn coins. */
export const ERSTE_SCHRITTE: readonly ErsterSchritt[] = [
  { id: "brau", text: "Einen Versuch an der Werkbank brauen", done: (s) => s.facts.some((f) => !f.exp.probe) },
  { id: "zeichen", text: "Ein Fläschchen mit Zeichen brauen", done: (s) => s.potions.some((p) => !!p.sign) || s.knownEffects.length > 0 },
  { id: "nachfragen", text: "Bei jemandem nachfragen (Q)", done: (s) => s.requests.some((r) => (r.told ?? 0) > 0) },
  { id: "anliegen", text: "Ein Anliegen erfüllen", done: (s) => s.requests.some((r) => r.status === "done") },
  { id: "rezept", text: "Ein Gebräu ins Rezeptbuch schreiben", done: (s) => s.recipes.length > 0 },
  { id: "beet", text: "Im Garten ein Beet säen", done: (s) => s.beds.some((b) => !!b.material) },
  { id: "laterne", text: "Selbst eine Laterne entzünden", done: (s) => (zaehlerOf(s).lampsLit ?? 0) > 0 },
  { id: "nacht", text: "Die erste Nacht überstehen", done: (s) => day(s) >= 2 },
  { id: "halten", text: "Eine eigene Laterne hält eine Nacht", done: (s) => s.lampNights.some((n) => n.held && n.fuelName !== "Des Meisters Licht") },
];

export const schritteErledigt = (s: RunState): readonly string[] => s.ersteSchritte ?? [];
export const schritteFertig = (s: RunState) => schritteErledigt(s).length >= ERSTE_SCHRITTE.length;

/** Ticks off every step that has become true, pays its reward and returns the new ones (for a toast each). */
export function pruefeSchritte(s: RunState): { schritt: ErsterSchritt; lohn: number; alle: boolean }[] {
  if (s.lost) return [];
  s.ersteSchritte ??= [];
  const out: { schritt: ErsterSchritt; lohn: number; alle: boolean }[] = [];
  for (const st of ERSTE_SCHRITTE) {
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
};
