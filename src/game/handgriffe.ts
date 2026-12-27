// Handgriffe: the lasting part of the General Knowledge (Allgemeinwissen). Things a keeper has done often enough, over
// all runs, to know them by heart: the same list, the same goals and the same small help in every world. Kept next to
// the Lehrbuch, not in the run. Nothing here is ever needed to solve a world; it only saves a few steps.
// Goals and amounts live in BALANCE.handgriffe.
import { BALANCE } from "./balance.ts";
import type { RunState } from "./run.ts";
import { zaehlerOf } from "./statistik.ts";

export type Zahl = "ernten" | "blueten" | "bestellungen" | "ausbauten" | "gebraue" | "gesetze" | "laternen" | "anliegen" | "kaempfe" | "wege";
export type HandgriffId = keyof typeof BALANCE.handgriffe.ziel;
export type Handgriff = {
  readonly id: HandgriffId; readonly name: string; readonly text: string; readonly zahl: Zahl; readonly was: string;
  /** What it does, and whether it helps at once or from the next world on. */
  readonly hilft: string; readonly ab: "sofort" | "naechste";
};
const B = BALANCE.handgriffe;

export const HANDGRIFFE: readonly Handgriff[] = [
  { id: "erdhand", name: "Erdhand", text: "Erde merkt sich, wer sie umgräbt.", zahl: "ernten", was: "Ernten", hilft: `Jedes Beet beginnt mit ${B.erde} Punkten besserer Erde.`, ab: "naechste" },
  { id: "viertesBeet", name: "Das vierte Beet", text: "Wo einmal ein Beet war, findet der Spaten es wieder.", zahl: "ernten", was: "Ernten", hilft: "Das Beet am Brunnen ist von Anfang an umgegraben.", ab: "naechste" },
  { id: "bluetenkunde", name: "Blütenkunde", text: "Keine Nebelblüte öffnet sich zufällig. Jede hat ihre Stunde.", zahl: "blueten", was: "Nebelblüten", hilft: "Du kennst von jeder Pflanze sofort die Stunde ihrer Blüte.", ab: "sofort" },
  { id: "ruhigeHand", name: "Ruhige Hand", text: "Wer oft genug tropft, muss nicht mehr zählen.", zahl: "gebraue", was: "Gebräue und Proben", hilft: `Eine Probe dauert ${B.probeMinuten} Minuten weniger.`, ab: "sofort" },
  { id: "volleRegale", name: "Volle Regale", text: "Man räumt eine Werkstatt immer so ein, wie man die letzte verlassen hat.", zahl: "gebraue", was: "Gebräue und Proben", hilft: `Von jeder ersten Zutat liegt ${B.vorrat === 1 ? "eine" : B.vorrat} mehr im Regal.`, ab: "naechste" },
  { id: "handschlag", name: "Handschlag", text: "Krämerinnen vergessen Gesichter, aber keine Lieferung.", zahl: "bestellungen", was: "Bestellungen", hilft: `Du beginnst mit ${B.muenzen} Münzen mehr.`, ab: "naechste" },
  { id: "augenmass", name: "Augenmaß", text: "Ein Brett, das man selbst sägt, kostet nur das Brett.", zahl: "ausbauten", was: "Ausbauten", hilft: `Jeder Ausbau kostet ${B.rabattProzent} % weniger.`, ab: "sofort" },
  { id: "schoenschrift", name: "Schönschrift", text: "Ein Gesetz, das sauber dasteht, glaubt man eher.", zahl: "gesetze", was: "Gesetze im Kodex", hilft: `Jedes Gesetz im Kodex bringt ${B.gesetzMuenzen === 1 ? "eine Münze" : `${B.gesetzMuenzen} Münzen`} mehr.`, ab: "sofort" },
  { id: "dochtschere", name: "Dochtschere", text: "Ein kurzer Docht brennt länger als ein langer.", zahl: "laternen", was: "Laternen", hilft: "Die Laterne des alten Meisters brennt am Anfang eine Nacht länger.", ab: "naechste" },
  { id: "guterRuf", name: "Guter Ruf", text: "Vertrauen spricht sich herum, sogar an Orten, die es noch nicht gibt.", zahl: "anliegen", was: "Anliegen", hilft: `Alle Leute vertrauen dir am Anfang ein wenig mehr (+${B.vertrauen}).`, ab: "naechste" },
  { id: "dickeHaut", name: "Dicke Haut", text: "Narben sind auch ein Mantel.", zahl: "kaempfe", was: "Kämpfe", hilft: `Draußen hast du ${B.leben} Leben mehr.`, ab: "sofort" },
  { id: "wegkunde", name: "Wegkunde", text: "Die Steine liegen jedes Mal anders. Wie man geht, bleibt gleich.", zahl: "wege", was: "Wege", hilft: `Am ersten Fund eines Wegs hebst du ${B.funde} mehr auf.`, ab: "sofort" },
];
export const zielVon = (id: HandgriffId): number => B.ziel[id];

/** Known in this run (a copy of the lasting list, so the rules stay plain data). */
export const kann = (s: RunState, id: HandgriffId): boolean => (s.handgriffe ?? []).includes(id);

/** What this run has done so far, in the numbers the Handgriffe count. */
export function werte(s: RunState): Record<Zahl, number> {
  const z = zaehlerOf(s);
  return {
    ernten: z.ernten ?? 0, blueten: z.blueten ?? 0, bestellungen: z.bestellungen ?? 0, ausbauten: z.ausbauten ?? 0,
    gebraue: (z.brews ?? 0) + (z.probes ?? 0), gesetze: s.codex.length, laternen: z.lampsLit ?? 0,
    anliegen: s.requests.filter((r) => r.status === "done").length, kaempfe: z.fightsWon ?? 0, wege: z.journeys ?? 0,
  };
}

/** The life's work: finished runs added up, and the running one as last seen. */
export type Lebenswerk = { summe: Partial<Record<Zahl, number>>; lauf: { seed: string; nr?: number; werte: Record<Zahl, number> } | null; kann: HandgriffId[] };
export const leeresWerk = (): Lebenswerk => ({ summe: {}, lauf: null, kann: [] });
export const gesamt = (w: Lebenswerk, z: Zahl): number => (w.summe[z] ?? 0) + (w.lauf?.werte[z] ?? 0);

/**
 * Brings the life's work up to date with the run. A run carries a number (s.werkNr): a save that is a little older than
 * the life's work (crash, killed tab) is still the same run and never counts twice. Saves without a number are recognised
 * by their seed; if one of their numbers went down it is a new run in the same world. Old and new runs add up. Returns the Handgriffe learnt just now.
 */
export function nachtragen(w: Lebenswerk, s: RunState): Handgriff[] {
  const jetzt = werte(s), alt = w.lauf;
  const gleich = !!alt && alt.seed === s.seed && (s.werkNr !== undefined && alt.nr !== undefined ? s.werkNr === alt.nr
    : !(Object.keys(jetzt) as Zahl[]).some((k) => jetzt[k] < (alt.werte[k] ?? 0)));
  if (alt && !gleich) {
    for (const k of Object.keys(alt.werte) as Zahl[]) w.summe[k] = (w.summe[k] ?? 0) + alt.werte[k];
  }
  s.werkNr ??= gleich && alt?.nr !== undefined ? alt.nr : (alt?.nr ?? 0) + 1;
  w.lauf = { seed: s.seed, nr: s.werkNr, werte: jetzt };
  const neu = HANDGRIFFE.filter((h) => !w.kann.includes(h.id) && gesamt(w, h.zahl) >= zielVon(h.id));
  w.kann.push(...neu.map((h) => h.id));
  // Those that help at once join the run; the others change how a world begins
  s.handgriffe = [...new Set([...(s.handgriffe ?? []), ...w.kann.filter((id) => HANDGRIFFE.find((h) => h.id === id)?.ab === "sofort")])];
  return neu;
}

const KEY = "letzte-werkstatt:lebenswerk";
export function ladeWerk(storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null): Lebenswerk {
  try {
    const w = JSON.parse(storage?.getItem(KEY) ?? "null") as Lebenswerk | null;
    return w && w.summe && Array.isArray(w.kann) ? w : leeresWerk();
  } catch { return leeresWerk(); }
}
export function speichereWerk(w: Lebenswerk, storage: Pick<Storage, "setItem"> | null = globalThis.localStorage ?? null): void {
  try { storage?.setItem(KEY, JSON.stringify(w)); } catch { /* full or blocked: main.ts already says so for the run */ }
}
