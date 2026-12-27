// Numbers of the fog paths (Seb balances): moods, encounters, side arms, finds, keepsakes. Texts in content/wege/*.json,
// rules in wege.ts, the live part (listening, drifting fog, the chase) in src/world/pfad-leben.ts. Doc: docs/WEGE.md.
import type { GabeId, LageId } from "./wege.ts";
import type { StattId } from "./staetten.ts";

export const WEGE = {
  /** How likely each mood is, by ring (0..4). The very first path of a run is always "still". */
  lagen: [
    { still: 2, horchen: 2, folgt: 0, lichter: 2, schwaden: 2 },
    { still: 1, horchen: 3, folgt: 2, lichter: 2, schwaden: 2 },
    { still: 1, horchen: 3, folgt: 3, lichter: 2, schwaden: 2 },
    { still: 1, horchen: 3, folgt: 3, lichter: 2, schwaden: 3 },
    { still: 0, horchen: 3, folgt: 3, lichter: 2, schwaden: 3 },
  ] as readonly Record<LageId, number>[],
  /** Encounters on the way itself, and side arms with a clearing, by ring. */
  begegnungen: [1, 2, 2, 3, 2] as readonly number[],
  arme: [1, 1, 2, 2, 2] as readonly number[],
  /** Finds along the way: this many plus the ring. */
  funde: 2,
  /** The keeper never drops below this many lives from a choice (only fights can take you down). */
  lebenMin: 5,

  /** Horchen: seconds between two times, warning, listening; what each keepsake adds to the warning. */
  horchen: { pause: [5, 9] as const, warnung: 1.1, dauer: 1.9, gabe: 0.4 },
  /** Schwaden: how many bands (plus half the ring), how long each is; seconds open, warning, closed. */
  schwaden: { zahl: 2, lang: 3, offen: 4.2, warnung: 1.3, zu: 1.9 },
  /** The chase on the way back: tiles per second (the keeper walks 4), head start in tiles, seconds until it starts,
   *  how far it falls back after a fight or an encounter. */
  folgt: { tempo: 3.5, vorsprung: 4, wartet: 1.2, zurueck: 7 },
  /** Whispers from the fog: seconds between two. */
  fluestern: [11, 22] as const,

  /** Keepsakes (Fundstücke): what one is worth, and how much of a kind counts at most. */
  gaben: {
    leben: { wert: 2, max: 8 },
    sammlung: { wert: 1, max: 2 },
    stock: { wert: 1, max: 2 },
    flucht: { wert: 1, max: 1 },
    beute: { wert: 1, max: 2 },
    horchen: { wert: 1, max: 2 },
    sammler: { wert: 1, max: 2 },
  } as Record<GabeId, { wert: number; max: number }>,
  /** Instead of a keepsake once all are found: rare materials. */
  ersatzSelten: 2,
};

/** Places in the fog (staetten.ts): behind the signpost every path has, one per path. */
export const STAETTEN = {
  /** Ring that has to be open before the signpost can lead there. */
  ring: { wachhaus: 0, bleiche: 1, glashaus: 1, beinhaus: 2, naeherin: 2, kammer: 2, zollhaus: 3, laeuthaus: 3 } as Record<StattId, number>,
  /** So many places have to be finished before the last one shows itself. */
  kammerAb: 3,
  /** Wrong answers a place takes on one path before it turns away until the next. */
  versuche: 2,
  /** Zollhaus: weighings on one path (two are always enough for nine coins), finder's fee, price of the drawer. */
  zollhaus: { wiegen: 2, muenzen: 10, preis: 4 },
  /** Läuthaus: strokes per call. */
  rufe: [4, 4, 5] as readonly number[],
  /** Glashaus: coins sown, coins harvested, life a strand of hair and a drop of blood cost. */
  glashaus: { muenzen: 3, ernte: 7, leben: 4, zutat: 3 },
  /** Fog levels taken back, once each. */
  nebel: { wachhaus: 1, naeherin: 2, laeuthaus: 1, kammer: 2 },
  /** Life more on every path: the shirt from the Bleiche, the mended coat. */
  leben: { bleiche: 3, naeherin: 2 },
  /** Sammlung for the next fight after a stroke of the small bell. */
  mut: 2,
};
