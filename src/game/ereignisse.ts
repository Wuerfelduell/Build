// Dorfereignisse. Die Uhr und das Fenster steuert der Aufrufer (docs/EREIGNISSE.md).
import DATEN from "../../content/dorf/ereignisse.json" with { type: "json" };
import { TIMES, type Effect, type MaterialTag, type Place, type TimeOfDay } from "../dorf/vocab.ts";
import { EFFECTS, stream } from "../magic/index.ts";
import { BALANCE } from "./balance.ts";
import type { GameContent } from "./content.ts";
import { ARTEN, EREIGNIS_WERTE as W } from "./ereignisse-werte.ts";
import { stand } from "./gespraech.ts";
import type { NebelState } from "./nebel.ts";
import { conditions, day, log, phase, resolveNight, seedsForSale, villagerOf, type RunState } from "./run.ts";
import { zaehle } from "./statistik.ts";

export type Folge = { muenzen: number } | { vertrauen: string; um: number } | { nebel: number }
  | { zutat: MaterialTag; menge: number } | { saat: number } | { spur: string };
export type Wahl = {
  id: string; text: string;
  braucht?: { muenzen?: number; vertrauen?: { wer: string; min: number }; geheimnis?: string; wirkung?: Effect };
  ergebnis: string; wirkt: readonly Folge[];
  spaeter?: { tage: number; text: string; wirkt: readonly Folge[] };
};
export type Ereignis = {
  id: string; titel: string; art: typeof ARTEN[number]; ring: number; zeit: TimeOfDay;
  ort: Exclude<Place, "unterwegs">; leute: readonly string[];
  wenn?: {
    tagMin?: number; tagMax?: number; nebelMin?: number; nebelMax?: number;
    wetter?: readonly RunState["weather"][]; verlorenMin?: number; geheimnis?: string; faden?: string; muenzenMin?: number;
  };
  nach?: { ereignis: string; wahl: string } | null;
  text: string; wahl: readonly Wahl[];
};
export const EREIGNISSE: readonly Ereignis[] = DATEN as unknown as readonly Ereignis[];
const katalog = new Map(EREIGNISSE.map(e => [e.id, e]));
const mitNebel = new Set(EREIGNISSE.filter(e => e.wahl.some(w =>
  [...w.wirkt, ...w.spaeter?.wirkt ?? []].some(f => "nebel" in f))).map(e => e.id));

type Stand = {
  ab: number;
  geplant?: { tag: number; id: string };
  offen?: string;
  /** Zuordnung Ereignis → Wahl. Eine leere ID markiert einen abgebrochenen Dialog. */
  entschieden: Record<string, string>;
  faellig: { tag: number; id: string }[];
};
type MitEreignissen = RunState & { ereignisse?: Stand };
const zustand = (s: MitEreignissen) => s.ereignisse;
// nebelOf legt bei alten Spielständen das Feld an. Das Lesen eines Dialogs bleibt folgenlos.
const nebelRuhig = (s: RunState & { nebel?: NebelState }) => s.nebel?.erinnert === true;
const person = (slug: string) => "bewohner:" + slug;
const da = (s: RunState, slug: string) => s.villagers.find(v => v.id === person(slug) && !v.lost && !v.fort);
const kennt = (s: RunState, key: string) => s.secretsKnown?.includes(person(key));
const ringMorgen = (s: RunState) => phase(s) === "dawn" && s.nacht?.day === day(s) && s.nacht.ringOpened != null;
const pause = (s: RunState) => !W.an || s.lost || !!s.journey || ringMorgen(s);

function passt(s: RunState, c: GameContent, z: Stand, e: Ereignis): boolean {
  const w = e.wenn, d = day(s);
  return e.ring <= s.ring && !Object.hasOwn(z.entschieden, e.id)
    && (!e.nach || z.entschieden[e.nach.ereignis] === e.nach.wahl)
    && (!mitNebel.has(e.id) || !nebelRuhig(s))
    && e.leute.every(id => da(s, id) && villagerOf(c, person(id)))
    && (!w || (
      (w.tagMin == null || d >= w.tagMin) && (w.tagMax == null || d <= w.tagMax)
      && (w.nebelMin == null || s.fog >= w.nebelMin) && (w.nebelMax == null || s.fog <= w.nebelMax)
      && (!w.wetter || w.wetter.includes(s.weather))
      && (w.verlorenMin == null || s.villagers.filter(v => v.lost).length >= w.verlorenMin)
      && (!w.geheimnis || !!kennt(s, w.geheimnis)) && (!w.faden || !!s.faeden?.includes(w.faden))
      && (w.muenzenMin == null || s.coins >= w.muenzenMin)
    ));
}

/** Einmal für die verbleibenden Tageszeiten losen. Sonst käme fast immer die erste Stunde zum Zug. */
export function pruefeEreignis(s: RunState, c: GameContent): Ereignis | null {
  const d = day(s);
  if (pause(s) || d < W.abTag) return null;
  const z: Stand = ((s as MitEreignissen).ereignisse ??= { ab: W.abTag, entschieden: {}, faellig: [] });
  if (d < z.ab || offenesEreignis(s)) return null;
  // Ein alter Spielstand kann inzwischen einen Sieg oder abwesende Beteiligte enthalten.
  if (z.offen) { z.entschieden[z.offen] = ""; delete z.offen; }
  const jetzt = TIMES.indexOf(phase(s));
  let e = z.geplant?.tag === d ? katalog.get(z.geplant.id) : undefined;
  if (!e || TIMES.indexOf(e.zeit) < jetzt || !passt(s, c, z, e)) {
    const pool = EREIGNISSE.filter(x => TIMES.indexOf(x.zeit) >= jetzt && passt(s, c, z, x));
    if (!pool.length) return null;
    // Eine getroffene Entscheidung soll noch in diesem Lauf wiederkehren.
    const ketten = pool.filter(x => x.nach);
    e = stream(s.seed, "dorfereignis", d).pick(ketten.length ? ketten : pool);
    z.geplant = { tag: d, id: e.id };
  }
  if (e.zeit !== phase(s)) return null;
  delete z.geplant;
  z.offen = e.id;
  return e;
}

/** Nach dem Laden wieder anzeigen, auch wenn dieser Spieltakt kein neues Ereignis auslöst. */
export function offenesEreignis(s: RunState): Ereignis | null {
  const id = zustand(s)?.offen;
  if (!id || pause(s) || (mitNebel.has(id) && nebelRuhig(s))) return null;
  const e = katalog.get(id);
  return e?.leute.every(slug => da(s, slug)) ? e : null;
}

const begrenze = (n: number, [min, max]: readonly [number, number]) => Math.max(min, Math.min(max, n));
const preis = (w: Wahl) => Math.max(0, w.braucht?.muenzen ?? 0);
const flasche = (s: RunState, wirkung: Effect, id?: number) =>
  s.potions.find(p => (p.effect === wirkung || p.zweit?.effect === wirkung) && (id === undefined || p.id === id));

function sperre(s: RunState, c: GameContent, w: Wahl, potionId?: number): string {
  const b = w.braucht, v = b?.vertrauen;
  const kosten = preis(w) + w.wirkt.reduce((n, f) => n + ("muenzen" in f ? Math.max(0, -f.muenzen) : 0), 0);
  if (kosten && s.coins - kosten < W.kasseMin) return `Du brauchst ${kosten} ${kosten === 1 ? "Münze" : "Münzen"}.`;
  if (v && (da(s, v.wer)?.trust ?? -Infinity) < v.min)
    return `Dafür brauchst du bei ${villagerOf(c, person(v.wer))?.name ?? v.wer} mindestens ${v.min} Vertrauen.`;
  if (b?.geheimnis && !kennt(s, b.geheimnis)) return "Dazu fehlt dir noch ein Geheimnis.";
  if (b?.wirkung && !flasche(s, b.wirkung, potionId)) return "Dafür fehlt das passende Fläschchen.";
  return "";
}

export function antworten(s: RunState, c: GameContent, e: Ereignis) {
  return e.wahl.map(wahl => {
    const warum = sperre(s, c, wahl);
    return { wahl, offen: !warum, warum };
  });
}

// Das Haus wird VOR der Entlastung durch einen neuen Ring geprüft. Die echte Nacht auf einer
// Kopie berücksichtigt auch Zungen, überfällige Anliegen und vom Nebel abhängige Brennstoffe.
// Ohne Content entfallen das Anwerben und neue Anliegen nach der Hausprüfung.
function nachtRisiko(s: RunState, fog: number) {
  const probe = structuredClone(s);
  probe.time = day(s) * BALANCE.daySeconds;
  probe.fog = fog;
  resolveNight(probe, null);
  return { haeuser: probe.housesLost, verloren: probe.lost };
}

function nebelAendern(s: RunState, n: number): number {
  if (nebelRuhig(s)) return 0;
  const vor = s.fog;
  const neu = Math.max(W.nebelMin, vor + Math.sign(n) * W.nebelSchritt);
  if (vor === neu) return 0;
  if (neu > vor && (vor >= W.nebelStopp || neu >= BALANCE.fogLossLevel
    || Math.floor(neu / BALANCE.fogLevelsPerHouse) - 1 > s.housesLost)) return 0;
  if (neu > vor || (s.lamps.length && conditions(s).fog !== conditions({ ...s, fog: neu }).fog)) {
    const danach = nachtRisiko(s, neu);
    if (danach.verloren || (danach.haeuser > s.housesLost && danach.haeuser > nachtRisiko(s, vor).haeuser)) return 0;
  }
  s.fog = neu;
  return neu - vor;
}

const plus = (n: number) => n > 0 ? "+" + n : String(n);
function anwenden(s: RunState, c: GameContent, folgen: readonly Folge[], key: string): string[] {
  const rng = stream(s.seed, key);
  const zeilen: string[] = [];
  let nebelGeprueft = false;
  for (const f of folgen) {
    if ("muenzen" in f) {
      // Bei Kredit nie weiter ins Minus und auch keine Schulden erlassen.
      const verfuegbar = Math.max(0, s.coins - W.kasseMin);
      const n = Math.max(-verfuegbar, begrenze(f.muenzen, W.muenzen));
      s.coins += n;
      if (n) zeilen.push(`Münzen ${plus(n)}`);
    } else if ("vertrauen" in f) {
      const alle = f.vertrauen === "alle";
      const n = begrenze(f.um, alle ? W.alle : W.einzeln);
      let geaendert = false;
      for (const v of s.villagers) {
        if (v.lost || v.fort || (!alle && v.id !== person(f.vertrauen))) continue;
        const alt = v.trust;
        v.trust = begrenze(alt + n, W.vertrauen);
        if (v.trust === alt) continue;
        geaendert = true;
        if (!alle) zeilen.push(`Vertrauen bei ${villagerOf(c, v.id)?.name ?? f.vertrauen} ${plus(v.trust - alt)}`);
      }
      if (alle && geaendert) zeilen.push(`Vertrauen im Dorf ${plus(n)}`);
    } else if ("nebel" in f) {
      if (nebelGeprueft) continue;
      nebelGeprueft = true;
      const n = nebelAendern(s, f.nebel);
      if (n) zeilen.push(`Nebel ${plus(n)}`);
    } else if ("spur" in f) {
      const [wer, was] = f.spur.split("#");
      if (!wer || !was || kennt(s, f.spur)) continue;
      const spuren = (stand(s, person(wer)).spuren ??= []);
      if (!spuren.includes(was)) {
        spuren.push(was);
        zeilen.push(`Eine Spur führt zu ${villagerOf(c, person(wer))?.name ?? wer}.`);
      }
    } else {
      const auswahl = "saat" in f ? seedsForSale(s) : s.world.materials.filter(m => m.ring <= s.ring && m.tags.includes(f.zutat));
      if (!auswahl.length) continue; // Das Merkmal gibt es in dieser Welt noch nicht.
      const m = rng.pick(auswahl);
      const n = begrenze("saat" in f ? f.saat : f.menge, W.gabe);
      s.stock[m.id] = (s.stock[m.id] ?? 0) + n;
      zeilen.push(`${"saat" in f ? "Saat: " : ""}${m.name} +${n}`);
    }
  }
  return zeilen;
}

/**
 * What the keeper may offer for an answer that takes a flask: everything with a sign, except signs known to mean something
 * else. Which one is right is not said (that would give the sign away). null: the answer needs no flask.
 */
export function angebote(s: RunState, w: Wahl): RunState["potions"] | null {
  const wirkung = w.braucht?.wirkung;
  return wirkung ? s.potions.filter(p => p.effect && (p.effect === wirkung || p.zweit?.effect === wirkung || !s.knownEffects.includes(p.effect))) : null;
}

/** The offered flask does something else: it is used up, the answer stays open. False: it is the right one, or none. */
export function danebenGegriffen(s: RunState, w: Wahl, potionId: number): string | null {
  const p = s.potions.find(x => x.id === potionId);
  if (!p || !w.braucht?.wirkung || p.effect === w.braucht.wirkung || p.zweit?.effect === w.braucht.wirkung) return null;
  s.potions.splice(s.potions.indexOf(p), 1);
  zaehle(s, "potionsUsed");
  log(s, `${p.name} hat hier nichts geholfen. „${p.sign ?? "Das Zeichen"}“ bedeutet nicht ${EFFECTS[w.braucht.wirkung].name}.`, "info");
  return `${p.name} ist verbraucht und hat nichts geholfen. „${p.sign ?? "Das Zeichen"}“ bedeutet nicht ${EFFECTS[w.braucht.wirkung].name}.`;
}

export function entscheide(s: RunState, c: GameContent, wahlId: string, potionId?: number) {
  const e = offenesEreignis(s), z = zustand(s);
  const w = e?.wahl.find(x => x.id === wahlId);
  const nein = (text: string) => ({ ok: false, text, zeilen: [] as string[] });
  if (!e || !w || !z) return nein("Diese Wahl steht nicht zur Verfügung.");
  const warum = sperre(s, c, w, potionId);
  if (warum) return nein(warum);

  const zeilen: string[] = [];
  if (w.braucht?.wirkung) {
    const p = flasche(s, w.braucht.wirkung, potionId)!;
    s.potions.splice(s.potions.indexOf(p), 1);
    zaehle(s, "potionsUsed");
    zeilen.push(`${p.name} abgegeben`);
    // It did what was asked: now the keeper knows what this sign means (as in run.ts deliver)
    if (p.effect && !s.knownEffects.includes(p.effect)) {
      s.knownEffects.push(p.effect);
      zeilen.push(`Du weißt jetzt, was das Zeichen „${p.sign}“ bedeutet: ${EFFECTS[p.effect].name}`);
    }
  }
  if (preis(w)) {
    s.coins -= preis(w);
    zeilen.push(`Münzen −${preis(w)}`);
  }
  z.entschieden[e.id] = w.id;
  delete z.offen;
  z.ab = day(s) + stream(s.seed, "abstand-" + e.id).int(...W.abstandTage);
  if (w.spaeter) z.faellig.push({ tag: day(s) + w.spaeter.tage, id: e.id });
  zeilen.push(...anwenden(s, c, w.wirkt, `wahl-${e.id}-${w.id}`));
  log(s, [e.titel, w.text, w.ergebnis, ...zeilen].join(" · "), "voice");
  return { ok: true, text: w.ergebnis, zeilen };
}

/** Nach resolveNight. Auch nach einem übersprungenen Morgen jede Folge genau einmal. */
export function ereignisMorgen(s: RunState, c: GameContent): string[] {
  const z = zustand(s);
  if (!W.an || s.lost || !z?.faellig.length) return [];
  const out: string[] = [];
  const heute = z.faellig.filter(x => x.tag <= day(s));
  z.faellig = z.faellig.filter(x => x.tag > day(s));
  for (const { id } of heute) {
    const w = katalog.get(id)?.wahl.find(x => x.id === z.entschieden[id]);
    if (!w?.spaeter) continue;
    // Auch bei fehlerhaften Daten höchstens ein Anstieg pro Wahl.
    const schon = w.wirkt.some(f => "nebel" in f && f.nebel > 0);
    const folgen = w.spaeter.wirkt.filter(f => !schon || !("nebel" in f) || f.nebel <= 0);
    const zeilen = anwenden(s, c, folgen, `morgen-${id}-${w.id}`);
    log(s, [w.spaeter.text, ...zeilen].join(" · "), "voice");
    out.push(zeilen.length ? `${w.spaeter.text} (${zeilen.join(" · ")})` : w.spaeter.text);
  }
  return out;
}
