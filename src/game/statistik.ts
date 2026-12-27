// Run statistics (Seb: "stats auch am Ende"). Counters live in RunState.stats (created on first use, old saves keep
// working); everything else is read from the state. The epilogue and the lost screen show statistik(s).
import { dayOf } from "./clock.ts";
import { evaluateTheory } from "./knowledge.ts";
import type { RunState } from "./run.ts";
import { stufeOf, umstaendeOf } from "./umstand.ts";

export type Zaehler = {
  brews: number; probes: number; backfires: number;
  theoriesStruck: number;
  /** Mixes foreseen in every sense (entdeckung.ts). */
  vorhersagen: number;
  failedDeliveries: number;
  fightsWon: number; fightsFled: number; fightsLost: number;
  potionsUsed: number; lampsLit: number;
  tonguesDriven: number; wardsSet: number; journeys: number;
  encounters: number; keepsakes: number;
  /** Places in the fog found and finished (staetten.ts). */
  places: number; placesSolved: number;
  /** Garden and workshop (garten.ts, ausbau.ts). */
  ernten: number; blueten: number; bestellungen: number; ausbauten: number;
  /** Ripening stages reached, bottles with two effects, Meisterstücke (kunst.ts). */
  gereift: number; zweiklaenge: number; meisterstuecke: number;
  /** Bottles sold to the Krämer. */
  verkauft: number;
  /** Sleepers brought back from the fog edge (gespraech.ts wecken). */
  geweckt: number;
};
export type ZaehlerKey = keyof Zaehler;

export function zaehlerOf(s: RunState): Zaehler {
  const x = s as RunState & { stats?: Partial<Zaehler> };
  x.stats ??= {};
  return x.stats as Zaehler;
}
export function zaehle(s: RunState, key: ZaehlerKey, n = 1): void {
  const z = zaehlerOf(s);
  z[key] = (z[key] ?? 0) + n;
}

export type StatZeile = { readonly label: string; readonly wert: string };

/** Every line of the end stats, in reading order. `lehrbuch` = General Knowledge pages (kept by the UI, not the run). */
export function statistik(s: RunState, lehrbuch?: number): StatZeile[] {
  const z = zaehlerOf(s);
  const n = (k: ZaehlerKey) => z[k] ?? 0;
  const proven = s.theories.filter((t) => evaluateTheory(t, s.world, s.facts, s.ring).status === "bewiesen").length;
  const req = (st: string) => s.requests.filter((r) => r.status === st).length;
  const ringe = ["Die Lichtung", "Der Moorrand", "Die versunkenen Höfe", "Das stille Dorf"];
  const grenze = (s as RunState & { nebel?: { grenze?: string } }).nebel?.grenze;
  const tiefe = grenze === "kompass" ? "Die Nebelgrenze" : ringe[s.ring] ?? `Ring ${s.ring}`;
  const us = umstaendeOf(s), stufe = stufeOf(s);
  const rows: [string, string | number][] = [
    ...(us.length ? [["Umstand", us.map((u) => u.name).join(" + ")] as [string, string]] : []),
    ...(stufe ? [["Prüfung", stufe] as [string, number]] : []),
    ["Tage", dayOf(s.time)],
    ["Gebräue", n("brews")],
    ["Proben", n("probes")],
    ["Fehlschläge", n("backfires")],
    ["Experimente im Notizbuch", s.facts.length],
    ["Gebräue richtig vorhergesehen", n("vorhersagen")],
    ["Theorien bewiesen", proven],
    ["Gesetze im Kodex", s.codex.length],
    ["Theorien gestrichen", n("theoriesStruck")],
    ["Anliegen gelöst", req("done")],
    ["Falsch geliefert", n("failedDeliveries")],
    ["Anliegen verstrichen", req("expired")],
    ["Wege in den Nebel", n("journeys")],
    ["Begegnungen am Weg", n("encounters")],
    ["Fundstücke", n("keepsakes")],
    ["Orte im Nebel gefunden", n("places")],
    ["Davon gelöst", n("placesSolved")],
    ["Ernten", n("ernten")],
    ["Nebelblüten", n("blueten")],
    ["Bestellungen erfüllt", n("bestellungen")],
    ["Ausbauten", n("ausbauten")],
    ["Fläschchen gereift", n("gereift")],
    ["Zweiklänge", n("zweiklaenge")],
    ["Meisterstücke", n("meisterstuecke")],
    ["Kämpfe gewonnen", n("fightsWon")],
    ["Geflohen", n("fightsFled")],
    ["Kämpfe verloren", n("fightsLost")],
    ["Fläschchen verbraucht", n("potionsUsed")],
    ["Fläschchen verkauft", n("verkauft")],
    ["Laternen angezündet", n("lampsLit")],
    ["Nebelzungen vertrieben", n("tonguesDriven")],
    ["Bannzeichen gesetzt", n("wardsSet")],
    ["Tiefster Ring", tiefe],
    ["Leute an den Nebel verloren", s.villagers.filter((v) => v.lost).length],
  ];
  if (lehrbuch !== undefined) rows.push(["Seiten im Lehrbuch", lehrbuch]);
  rows.push(["Seed", s.seed]);
  return rows.map(([label, wert]) => ({ label, wert: String(wert) }));
}
