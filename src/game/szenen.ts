// Kleine Gespräche im Vorbeigehen. Erst die letzte Zeile zählt, auch für die Pause.
import daten from "../../content/dorf/szenen.json" with { type: "json" };
import type { Place, TimeOfDay } from "../dorf/vocab.ts";
import { stream } from "../magic/index.ts";
import { SECONDS_PER_MINUTE } from "./clock.ts";
import type { GameContent } from "./content.ts";
import { ruht } from "./folgen.ts";
import { gerufen } from "./gespraech.ts";
import type { NebelState } from "./nebel.ts";
import { day, phase, type RunState } from "./run.ts";

export const SZENEN_WERTE = { an: true, proTag: 3, pause: 60 };

type Bedingungen = {
  nebelMin?: number;
  nebelMax?: number;
  tagMin?: number;
  tagMax?: number;
  wetter?: readonly RunState["weather"][];
  verlorenMin?: number;
  geheimnis?: string;
  faden?: string;
  vertrauen?: { wer: string; min: number };
  boss?: number;
  gewonnen?: true;
};

export type Szene = {
  readonly id: string;
  readonly wer: readonly string[];
  readonly ort: Exclude<Place, "haus" | "unterwegs">;
  readonly zeit: readonly TimeOfDay[];
  readonly ring: number;
  readonly wenn?: Bedingungen;
  readonly nach: readonly string[];
  readonly spur?: string;
  readonly zeilen: readonly ({ wer: string; text: string } | { regie: string })[];
};

export const SZENEN = daten as readonly Szene[];
const nachId = new Map(SZENEN.map(x => [x.id, x]));

export type SzenenStand = {
  gehoert: string[];
  tag: number;
  heute: number;
  zuletzt: number; // s.time in Spielsekunden, auch über die Morgendämmerung hinweg
  spuren: { id: string; spur: string; text: string }[];
};

type MitSzenen = RunState & { szenen?: SzenenStand; nebel?: NebelState };
export const szenenStand = (s: RunState) => (s as MitSzenen).szenen;
const bewohner = (slug: string) => "bewohner:" + slug;

function passt(s: MitSzenen, w: Bedingungen): boolean {
  const tag = day(s);
  const vertrauen = w.vertrauen;
  return (w.nebelMin === undefined || s.fog >= w.nebelMin)
    && (w.nebelMax === undefined || s.fog <= w.nebelMax)
    && (w.tagMin === undefined || tag >= w.tagMin)
    && (w.tagMax === undefined || tag <= w.tagMax)
    && (!w.wetter || w.wetter.includes(s.weather))
    && (w.verlorenMin === undefined || s.villagers.filter(v => v.lost).length >= w.verlorenMin)
    && (!w.geheimnis || !!s.secretsKnown?.includes(bewohner(w.geheimnis)))
    && (!w.faden || !!s.faeden?.includes(w.faden))
    && (!vertrauen || s.villagers.some(v => v.id === bewohner(vertrauen.wer) && v.trust >= vertrauen.min))
    && (w.boss === undefined || !!s.bossesBeaten?.includes(w.boss))
    && (!w.gewonnen || !!s.nebel?.erinnert);
}

/** Alle Szenen, die gerade spielen könnten. Liest auch alte Spielstände ohne sie zu ergänzen. */
export function moeglicheSzenen(s: RunState, c: GameContent, ort?: Place): Szene[] {
  const stand = szenenStand(s);
  if (!SZENEN_WERTE.an || s.lost
      || (stand?.tag === day(s) && stand.heute >= SZENEN_WERTE.proTag)
      || (stand && s.time < stand.zuletzt + SZENEN_WERTE.pause * SECONDS_PER_MINUTE)) return [];

  const zeit = phase(s);
  const gehoert = new Set(stand?.gehoert);
  const da = new Set(s.villagers.filter(v => !v.lost && !ruht(s, v.id) && !gerufen(s, v.id)
    && c.villagers.some(p => p.id === v.id)).map(v => v.id));
  return SZENEN.filter(x => (ort === undefined || ort === x.ort) && x.ring <= s.ring && x.zeit.includes(zeit)
    && !gehoert.has(x.id) && x.nach.every(id => gehoert.has(id))
    && x.wer.every(slug => da.has(bewohner(slug))) && (!x.wenn || passt(s, x.wenn)));
}

// Bei drei Sprechern zählt jedes der drei Paare einzeln, unabhängig von der Reihenfolge.
function paare(x: Szene): string[] {
  return x.wer.flatMap((a, i) => x.wer.slice(i + 1).map(b => a < b ? a + "/" + b : b + "/" + a));
}

/** Rein lesend. Die Welt liefert die wirklich Anwesenden als Slugs oder Bewohner-IDs. `ohne`: gerade gescheiterte Szenen, damit sie die anderen am Ort nicht aufhalten. */
export function naechsteSzene(s: RunState, c: GameContent, ort: Place, anwesend: readonly string[], ohne: { has(id: string): boolean } = new Set()): Szene | null {
  const nah = new Set(anwesend.map(id => id.replace(/^bewohner:/, "")));
  let wahl = moeglicheSzenen(s, c, ort).filter(x => !ohne.has(x.id) && x.wer.every(slug => nah.has(slug)));
  if (!wahl.length) return null;
  if (wahl.some(x => x.nach.length)) wahl = wahl.filter(x => x.nach.length);
  if (wahl.some(x => x.wenn)) wahl = wahl.filter(x => x.wenn);

  const bisher = new Map<string, number>();
  const gehoert = szenenStand(s)?.gehoert ?? [];
  for (const id of gehoert) {
    const x = nachId.get(id);
    if (x) for (const p of paare(x)) bisher.set(p, (bisher.get(p) ?? 0) + 1);
  }
  const haeufigkeit = wahl.map(x => {
    const p = paare(x);
    return p.reduce((n, k) => n + (bisher.get(k) ?? 0), 0) / p.length;
  });
  const min = Math.min(...haeufigkeit);
  return stream(s.seed, `szene-${day(s)}-${phase(s)}-${ort}-${gehoert.length}`)
    .pick(wahl.filter((_, i) => haeufigkeit[i] === min));
}

/** Nach der letzten Zeile. `begonnen`: die Welt hat die Szene geprüft, als sie anfing; dann zählt sie auch, wenn
 * inzwischen die Stunde, der Tag oder das Wetter gewechselt hat. Eine Beobachtung bleibt von den aufgedeckten Geheimnissen getrennt. */
export function szeneGehoert(s: RunState, c: GameContent, id: string, begonnen = false): string | null {
  const x = nachId.get(id);
  if (!x || szenenStand(s)?.gehoert.includes(id) || (!begonnen && !moeglicheSzenen(s, c, x.ort).includes(x))) return null;
  const tag = day(s);
  const stand: SzenenStand = ((s as MitSzenen).szenen ??= { gehoert: [], tag, heute: 0, zuletzt: s.time, spuren: [] });
  stand.gehoert.push(id);
  stand.heute = stand.tag === tag ? stand.heute + 1 : 1;
  stand.tag = tag;
  stand.zuletzt = s.time;
  if (!x.spur) return null;
  const regie = x.zeilen.find(z => "regie" in z);
  const text = regie?.regie ?? "An diesem Gespräch ist dir etwas aufgefallen.";
  stand.spuren.push({ id, spur: x.spur, text });
  return text;
}
