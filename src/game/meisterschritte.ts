// Meisterschritte: the second list in the Leitfaden, once the Erste Schritte are done. Bigger milestones of a run,
// each paying BALANCE.meister.lohn coins the first time it comes true (small visible wins between the rings).
import { BALANCE } from "./balance.ts";
import { ringVerstanden } from "./entdeckung.ts";
import { schritteFertig } from "./einstieg.ts";
import { nebelOf } from "./nebel.ts";
import { log, type RunState } from "./run.ts";
import { zaehlerOf } from "./statistik.ts";
import { rang } from "./ausbau.ts";
import { bodenStufe } from "./garten.ts";

export type MeisterSchritt = { readonly id: string; readonly text: string; readonly done: (s: RunState) => boolean; /** From which ring on it can be done at all (0 if missing). */ readonly abRing?: number };

/** Most nights hold this many lamps at once only when the keeper has really learnt the front. */
const heldInOneNight = (s: RunState): number => {
  const per = new Map<number, number>();
  for (const n of s.lampNights) if (n.held) per.set(n.day, (per.get(n.day) ?? 0) + 1);
  return Math.max(0, ...per.values());
};

export const MEISTER_SCHRITTE: readonly MeisterSchritt[] = [
  { id: "ring1", text: "Den ersten Ring öffnen", done: (s) => s.ring >= 1 },
  { id: "kampf", text: "Ein Ding aus dem Nebel besiegen", done: (s) => (zaehlerOf(s).fightsWon ?? 0) > 0 },
  { id: "anliegen5", text: "Fünf Anliegen erfüllen", done: (s) => s.requests.filter((r) => r.status === "done").length >= 5 },
  { id: "kodex", text: "Ein Gesetz in den Kodex schreiben", done: (s) => s.codex.length > 0 },
  { id: "vorhersage", text: "Drei Mischungen richtig vorhersehen", done: (s) => (zaehlerOf(s).vorhersagen ?? 0) >= 3 },
  { id: "instrument", text: "Ein Instrument kaufen", done: (s) => s.instruments.length > 0 },
  { id: "ausbau", text: "Die Werkstatt ausbauen (Krämer)", done: (s) => (s.ausbau ?? []).length > 0 },
  { id: "bestellung", text: "Dem Krämer eine Bestellung bringen", done: (s) => (zaehlerOf(s).bestellungen ?? 0) > 0 },
  { id: "erde", text: "Ein Beet zu lockerer Erde bringen", done: (s) => s.beds.some((b) => bodenStufe(b) > 0) },
  { id: "bluete", text: "Eine Nebelblüte pflücken", abRing: 1, done: (s) => (zaehlerOf(s).blueten ?? 0) > 0 },
  { id: "waechter", text: "Einen Wächter am Ziel besiegen", abRing: 1, done: (s) => (s.bossesBeaten ?? []).length > 0 },
  { id: "gereift", text: "Ein Fläschchen im Reiferegal reifen lassen", abRing: 1, done: (s) => (zaehlerOf(s).gereift ?? 0) > 0 },
  { id: "drei", text: "Drei Laternen halten in einer Nacht", done: (s) => heldInOneNight(s) >= 3 },
  { id: "ringgesetze", text: "Alle Gesetze eines Rings im Kodex haben", done: (s) => [0, 1, 2, 3].some((r) => ringVerstanden(s, r)) },
  { id: "rang2", text: "Aus dem Erbe eine gute Werkstatt machen", abRing: 1, done: (s) => rang(s) >= 2 },
  { id: "meisterstueck", text: "Ein Meisterstück vollenden (Mischkelch)", abRing: 2, done: (s) => (zaehlerOf(s).meisterstuecke ?? 0) > 0 },
  { id: "ring3", text: "Ring 3 öffnen", abRing: 2, done: (s) => s.ring >= 3 },
  { id: "kompass", text: "Den Nebelkompass finden", abRing: 3, done: (s) => nebelOf(s).grenze === "kompass" },
];

/** The milestone to try next: the first open one that can be done in this ring. */
export const naechsterMeisterschritt = (s: RunState): MeisterSchritt | null => {
  const offen = MEISTER_SCHRITTE.filter((st) => !meisterErledigt(s).includes(st.id));
  return offen.find((st) => (st.abRing ?? 0) <= s.ring) ?? offen[0] ?? null;
};
export const meisterErledigt = (s: RunState): readonly string[] => s.meisterSchritte ?? [];
export const meisterFertig = (s: RunState) => MEISTER_SCHRITTE.every((st) => meisterErledigt(s).includes(st.id));

/** Ticks off milestones that came true (only after the Erste Schritte), pays and returns them for a toast each. */
export function pruefeMeister(s: RunState): { schritt: MeisterSchritt; lohn: number }[] {
  if (s.lost || !schritteFertig(s)) return [];
  s.meisterSchritte ??= [];
  const out: { schritt: MeisterSchritt; lohn: number }[] = [];
  for (const st of MEISTER_SCHRITTE) {
    if (s.meisterSchritte.includes(st.id) || !st.done(s)) continue;
    s.meisterSchritte.push(st.id);
    s.coins += BALANCE.meister.lohn;
    log(s, `Meisterschritt: ${st.text} (+${BALANCE.meister.lohn} Münzen)`, "win");
    out.push({ schritt: st, lohn: BALANCE.meister.lohn });
  }
  return out;
}
