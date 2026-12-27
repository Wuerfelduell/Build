// All numbers of the village talk (gerede.ts) in one place, and what talk does to the rest of the game. A leaf: it
// imports no rules, so every rule file can ask it without a circle.
import type { Domain } from "../dorf/vocab.ts";
import type { RunState } from "./run.ts";

export const GEREDE_WERTE = {
  /** false: no talk at all. Nothing spreads, nothing is shown, nothing has an effect. */
  an: true,
  /** First day on which something can start (a first run waits until its introduction is over). */
  abTag: 3,
  /** Days between two new pieces of talk, and how many can go round at once. */
  pause: 2, zugleich: 3,
  /** Chance that something starts on a morning when nothing happened that would be a reason. */
  grundlos: 0.5,
  /** Days a person holds on to what they heard, and then does not want to hear it again from others. */
  haelt: 5, satt: 4,
  /** Days after which nobody passes it on any more, counted from its beginning or the keeper's last word on it. */
  neuigkeit: 8,
  /** How strongly the first one believes it (1 to 3). */
  start: 2,
  /** Average belief per head (0 to 3) from which it has an effect, and from which it has the full one. */
  stufen: [0.5, 1.3],
  /** Words the keeper has per day, and trust from which a word weighs 1, 2, 3 (below the first: nobody listens). */
  worteProTag: 2, gewichtAb: [0, 25, 50],
  /** Mornings in a row with full courage until it becomes a custom that stays for this world. */
  brauchNaechte: 3,
  /** What the keeper does (help, neglect, a tongue driven off, a place solved) turns the one it concerns by this much, and
   *  for how many days a deed nobody talks about yet can still start some talk. */
  tat: 2, tatTage: 2,
  /** Tiles from which the keeper sees what somebody believes, and a word flying from one to the other. */
  sicht: 6, sichtWort: 9,
  /** Effects: [full fear, fear, nothing, courage, full courage]. */
  brunnen: [-1, -1, 0, 1, 2],
  lohn: [-0.3, -0.15, 0, 0.15, 0.3],
  verkauf: [-1, -1, 0, 1, 2],
  ernte: [-1, -1, 0, 0, 0],
  beete: [0, 0, 0, 1, 9],
  ruf: [2, 1.5, 1, 0.5, 0],
  vertrauen: [-1, -1, 0, 1, 2],
  leben: [-3, -2, 0, 2, 4],
  /** Fog: one level every how many nights (0 = never), and for the custom. */
  nebelAlle: [1, 2, 0, 2, 1], nebelBrauchAlle: 3,
} as const;

export const THEMEN = ["brunnen", "laternen", "flaschen", "kraemer", "beete", "glocke", "zuviel", "pfade", "meister"] as const;
export type ThemaId = (typeof THEMEN)[number];
/** The subject behind the trouble a request is about (all others: the bottles). */
export const THEMA_VON: Partial<Record<Domain, ThemaId>> = {
  water: "brunnen", field: "beete", trade: "kraemer", fog: "laternen", visitor: "zuviel", house: "zuviel", mind: "glocke", dead: "meister",
};
/** -2 full fear, -1 fear, 0, 1 courage, 2 full courage. */
export type Stufe = -2 | -1 | 0 | 1 | 2;

/** What the talk itself says right now, without customs. */
export function redeStufe(s: RunState, t: ThemaId): Stufe {
  const r = s.gerede?.runden[t];
  if (!GEREDE_WERTE.an || !r) return 0;
  let summe = 0, leute = 0;
  for (const v of s.villagers) if (!v.lost) { leute++; summe += r.glaube[v.id]?.w ?? 0; }
  const m = leute ? summe / leute : 0, [a, b] = GEREDE_WERTE.stufen;
  return Math.abs(m) >= b ? (m < 0 ? -2 : 2) : Math.abs(m) >= a ? (m < 0 ? -1 : 1) : 0;
}

export const istBrauch = (s: RunState, t: ThemaId): boolean => GEREDE_WERTE.an && !!s.gerede?.brauch.includes(t);

/** What holds in the village: a custom keeps at least the first step of courage. */
export function stufe(s: RunState, t: ThemaId): Stufe {
  const n = redeStufe(s, t);
  return istBrauch(s, t) && n < 1 ? 1 : n;
}

type Reihe = "brunnen" | "lohn" | "verkauf" | "ernte" | "beete" | "ruf" | "vertrauen" | "leben";
export const redet = (s: RunState, t: ThemaId, k: Reihe): number => GEREDE_WERTE[k][stufe(s, t) + 2]!;
/** Changes a number; fear never takes it below 1 (nor touches one that is there already). */
export function mitGerede(s: RunState, basis: number, t: ThemaId, k: Reihe): number {
  const n = redet(s, t, k);
  return n < 0 ? Math.max(Math.min(basis, 1), basis + n) : basis + n;
}

/** Fog levels the talk about the lamps brings tonight (+1, 0, -1). Fear spares a village where it would cost a house (run.ts). */
export function redeNebel(s: RunState, tag: number): number {
  const n = redeStufe(s, "laternen");
  if (istBrauch(s, "laternen") && n < 1) return tag % GEREDE_WERTE.nebelBrauchAlle === 0 ? -1 : 0;
  const alle = GEREDE_WERTE.nebelAlle[n + 2]!;
  return alle && tag % alle === 0 ? -Math.sign(n) : 0;
}
