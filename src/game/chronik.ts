// The Chronik: what lasts of all runs together. Seals (Siegel) for circumstances and Prüfungen, which Prüfung is open,
// the colours for the lamps, and the last worlds. Kept next to the Lehrbuch, not in the run (docs/LAEUFE.md).
import { zielStand } from "./lauf.ts";
import { nebelOf } from "./nebel.ts";
import { day, type RunState } from "./run.ts";
import { LAEUFE, PRUEFUNGEN, UMSTAENDE, umstaendeOf, umstand, stufeOf } from "./umstand.ts";

export type Eintrag = { readonly seed: string; readonly tag: number; readonly sieg: boolean; readonly ring: number; readonly umstaende: readonly string[]; readonly stufe: number };
export type Chronik = {
  laeufe: number; siege: number;
  /** Highest Prüfung won; -1 before the first win (0 = the plain game). */
  hoechste: number;
  siegel: string[]; farbe: string;
  /** The last worlds, newest first. */
  welten: Eintrag[];
};
export const leereChronik = (): Chronik => ({ laeufe: 0, siege: 0, hoechste: -1, siegel: [], farbe: "gold", welten: [] });

// ---------- Seals ----------

export type SiegelArt = "ziel" | "sieg" | "hart";
export const SIEGEL_ARTEN: readonly SiegelArt[] = ["ziel", "sieg", "hart"];
export const siegelText = (art: SiegelArt): string => ({ ziel: "Nebenziel", sieg: "Gewonnen", hart: `Gewonnen ab Prüfung ${LAEUFE.hartAb}` })[art];
export const siegelVon = (c: Chronik, id: string): number => SIEGEL_ARTEN.filter((a) => c.siegel.includes(`${id}:${a}`)).length;
export const SIEGEL_ALLE = UMSTAENDE.length * SIEGEL_ARTEN.length + PRUEFUNGEN.length;
export function siegelName(key: string): string {
  const [id, art] = key.split(":");
  return id === "stufe" ? `Prüfung ${art}: ${PRUEFUNGEN[Number(art) - 1]?.name ?? ""}` : `${umstand(id!)?.name ?? id}: ${siegelText(art as SiegelArt)}`;
}

// ---------- What seals open ----------

export type Farbe = { readonly id: string; readonly name: string; readonly wert: number; readonly ab: number };
/** Colours for the keeper's lamps in the village, by the number of seals. */
export const FARBEN: readonly Farbe[] = [
  { id: "gold", name: "Lampengold", wert: 0xffd890, ab: 0 },
  { id: "moos", name: "Moosgrün", wert: 0x9fe87a, ab: 1 },
  { id: "eis", name: "Eisblau", wert: 0x86bcff, ab: 3 },
  { id: "glut", name: "Glutrot", wert: 0xff8068, ab: 8 },
  { id: "veilchen", name: "Veilchen", wert: 0xc48cff, ab: 14 },
  { id: "rose", name: "Heckenrose", wert: 0xff9ad0, ab: 21 },
  { id: "mond", name: "Mondweiß", wert: 0xeaf4ff, ab: 30 },
];
/** From this many seals on, two circumstances can be taken into one world. */
export const ZWEI_AB = 6;
export const farbeOffen = (c: Chronik, f: Farbe): boolean => c.siegel.length >= f.ab;
export const farbeVon = (id: string | undefined): Farbe => FARBEN.find((f) => f.id === id) ?? FARBEN[0]!;
export const zweiOffen = (c: Chronik): boolean => c.siegel.length >= ZWEI_AB;
/** Highest Prüfung the keeper may take now. */
export const pruefungOffen = (c: Chronik): number => Math.min(PRUEFUNGEN.length, c.hoechste + 1);
/** The next thing seals open, or null once all is open. */
export function naechstes(c: Chronik): { ab: number; was: string } | null {
  return [...FARBEN.map((f) => ({ ab: f.ab, was: `Laternenlicht „${f.name}“` })), { ab: ZWEI_AB, was: "Zwei Umstände in einer Welt" }]
    .filter((x) => x.ab > c.siegel.length).sort((a, b) => a.ab - b.ab)[0] ?? null;
}

// ---------- Keeping the books ----------

/** What a look at the run brought: new seals, and what they or a win opened, in the keeper's words. */
export type Neues = { readonly siegel: string[]; readonly offen: string[] };

/**
 * Brings the Chronik up to date with the run. Side goals count the moment they are reached, a run counts once when it
 * is won or lost (s.gezaehlt). Safe to call as often as one likes.
 */
export function abrechnen(c: Chronik, s: RunState): Neues {
  const vorher = c.siegel.length, stufeVorher = pruefungOffen(c);
  const neu: string[] = [];
  const gib = (key: string) => { if (!c.siegel.includes(key)) { c.siegel.push(key); neu.push(key); } };
  const us = umstaendeOf(s), stufe = stufeOf(s), sieg = nebelOf(s).erinnert;
  // A goal reached after the end does not count any more, one reached before stays (also over a reload)
  if (!s.gezaehlt) for (const u of us) if (zielStand(s, u).fertig) { if (!s.ziele?.includes(u.id)) (s.ziele ??= []).push(u.id); gib(`${u.id}:ziel`); }
  if (!s.gezaehlt && (sieg || s.lost)) {
    s.gezaehlt = true;
    c.laeufe++;
    if (sieg) {
      c.siege++;
      c.hoechste = Math.max(c.hoechste, stufe);
      for (const u of us) { gib(`${u.id}:sieg`); if (stufe >= LAEUFE.hartAb) gib(`${u.id}:hart`); }
      for (let i = 1; i <= stufe; i++) gib(`stufe:${i}`);
    }
    c.welten = [{ seed: s.seed, tag: day(s), sieg, ring: s.ring, umstaende: us.map((u) => u.id), stufe }, ...c.welten].slice(0, 12);
  }
  const offen: string[] = [];
  const n = pruefungOffen(c);
  if (n > stufeVorher && n > 0) offen.push(`Prüfung ${n}: ${PRUEFUNGEN[n - 1]!.name}`);
  for (const f of FARBEN) if (f.ab > vorher && f.ab <= c.siegel.length) offen.push(`Laternenlicht „${f.name}“`);
  if (ZWEI_AB > vorher && ZWEI_AB <= c.siegel.length) offen.push("Zwei Umstände in einer Welt");
  if (neu.length) (s.erworben ??= []).push(...neu);
  if (offen.length) (s.eroeffnet ??= []).push(...offen);
  return { siegel: neu, offen };
}

const KEY = "letzte-werkstatt:chronik";
export function ladeChronik(storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null): Chronik {
  try {
    const c = JSON.parse(storage?.getItem(KEY) ?? "null") as Partial<Chronik> | null;
    return c && Array.isArray(c.siegel) && Array.isArray(c.welten) ? { ...leereChronik(), ...c } : leereChronik();
  } catch { return leereChronik(); }
}
export function speichereChronik(c: Chronik, storage: Pick<Storage, "setItem"> | null = globalThis.localStorage ?? null): void {
  try { storage?.setItem(KEY, JSON.stringify(c)); } catch { /* full or blocked: main.ts already says so for the run */ }
}
