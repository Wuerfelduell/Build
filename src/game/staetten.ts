// Places in the fog (docs/WEGE.md "Orte im Nebel"): every path has a signpost, and behind it one small place per path.
// Each has something to find out, keeps what the keeper did there, and gives something again on a later path. Pure rules
// on the run state, no DOM. Numbers in wege-werte.ts STAETTEN, texts in content/wege/staetten.json.
//
// Solvable by construction: puzzles are drawn as a solution first, and hints are added until only that solution fits
// (tests/staetten.test.ts tries every world). Nobody ever has to come here, and leaving is always free.
import TEXT from "../../content/wege/staetten.json" with { type: "json" };
import { describeLaw, stream } from "../magic/index.ts";
import type { GameContent } from "./content.ts";
import { day, log, villagerOf, type RunState } from "./run.ts";
import { zaehle } from "./statistik.ts";
import { laufend, tat } from "./gerede.ts";
import type { ThemaId } from "./gerede-werte.ts";
import { STAETTEN } from "./wege-werte.ts";
import { beuteNehmen, preisText, wegKey, wegOf, zahlen, type Folge, type Preis } from "./wege.ts";

export const STATT_IDS = ["wachhaus", "bleiche", "glashaus", "beinhaus", "naeherin", "zollhaus", "laeuthaus", "kammer"] as const;
export type StattId = (typeof STATT_IDS)[number];
export const STATT_TEXT = TEXT;
export const stattName = (id: StattId): string => TEXT.orte[id].name;

/** What the village says differently once a place is put right (gerede.ts). */
export const STATT_THEMA: Record<StattId, ThemaId> = { wachhaus: "laternen", bleiche: "zuviel", glashaus: "beete", beinhaus: "brunnen", naeherin: "pfade", zollhaus: "kraemer", laeuthaus: "glocke", kammer: "meister" };

export type Saat = "zutat" | "muenzen" | "haar";
export type Wiegung = { readonly l: readonly number[]; readonly r: readonly number[]; /** Which side is lighter: -1 left, 1 right, 0 neither. */ readonly e: -1 | 0 | 1; readonly weg: string };
/** What a place remembers. Everything but the visits is optional, so places can grow new parts without a new save version. */
export type StattStand = {
  wege: string[];
  /** Day on which its riddle was solved. */
  geloest?: number;
  /** Wrong answers on the path they were given on. */
  fehl?: { weg: string; n: number };
  /** What was already used on this path. */
  genutzt?: { weg: string; was: string[] };
  /** Lamps lit so far, owners of the shirts (index + 1, 0 = none), candles burning, strokes rung. */
  an?: number[];
  runde?: number;
  wiegen?: Wiegung[];
  toepfe?: ({ was: Saat; tag: number; weg: string } | null)[];
  geerntet?: Saat[];
  stufe?: number;
  wahl?: string;
};

export const stattOf = (s: RunState, id: StattId): StattStand => ((s.staetten ??= {})[id] ??= { wege: [] });
const kenne = (s: RunState, id: StattId): boolean => !!s.staetten?.[id]?.wege.length;
export const geloest = (s: RunState, id: StattId): boolean => s.staetten?.[id]?.geloest !== undefined;
export const geloesteZahl = (s: RunState): number => STATT_IDS.filter((id) => geloest(s, id)).length;
/** The place this path has led to, if the keeper took the turning. */
export const stattJetzt = (s: RunState): StattId | null => wegOf(s)?.statt ?? null;
const hierWeg = (s: RunState): string => s.journey?.weg ?? (s.journey ? wegKey(s, s.journey) : "");
const gesperrt = (s: RunState, st: StattStand): boolean => st.fehl?.weg === hierWeg(s) && st.fehl.n >= STAETTEN.versuche;
const genutzt = (s: RunState, st: StattStand, was: string): boolean => st.genutzt?.weg === hierWeg(s) && st.genutzt.was.includes(was);
function nutze(s: RunState, st: StattStand, was: string) {
  if (st.genutzt?.weg !== hierWeg(s)) st.genutzt = { weg: hierWeg(s), was: [] };
  st.genutzt.was.push(was);
}
function fehler(s: RunState, st: StattStand) {
  if (st.fehl?.weg !== hierWeg(s)) st.fehl = { weg: hierWeg(s), n: 0 };
  st.fehl.n++;
}

// ---------- The signpost ----------

export type Brett = { readonly id: StattId; readonly neu: boolean; readonly text: string; readonly hinweis: string };

/** Where the signpost of this path points: every place already known, and one that is not. */
export function bretter(s: RunState): Brett[] {
  const darf = STATT_IDS.filter((id) => STAETTEN.ring[id] <= s.ring);
  const bekannt = darf.filter((id) => kenne(s, id));
  const neu = darf.filter((id) => !kenne(s, id) && (id !== "kammer" || geloesteZahl(s) >= STAETTEN.kammerAb));
  // The last place, once it may be found, waits for nobody
  // What the village talks about can be read out here: such a place comes first, and its board has a name
  const rede = neu.filter((id) => beredet(s, id));
  const einer = neu.includes("kammer") ? "kammer" : neu.length ? stream(s.seed, `statt-${hierWeg(s)}`).pick(rede.length ? rede : neu) : null;
  const benannt = !!einer && rede.includes(einer) && einer !== "kammer";
  return [
    ...(einer ? [{ id: einer, neu: true, text: benannt ? TEXT.gabelung.gerede.replace("{Ort}", stattName(einer)) : TEXT.gabelung.neu, hinweis: benannt ? TEXT.gabelung.geredeHinweis : TEXT.gabelung.neuHinweis } as Brett] : []),
    ...bekannt.map((id) => ({ id, neu: false, text: stattName(id), hinweis: lage(s, id) })),
  ];
}

const beredet = (s: RunState, id: StattId): boolean => laufend(s).some(({ t }) => t === STATT_THEMA[id]);
/** The place behind something the village talks about, as long as it can be reached and is not put right yet. */
export function ortZumGerede(s: RunState, t: ThemaId): { id: StattId; bekannt: boolean } | null {
  const id = STATT_IDS.find((x) => x !== "kammer" && STATT_THEMA[x] === t && STAETTEN.ring[x] <= s.ring && !geloest(s, x));
  return id ? { id, bekannt: kenne(s, id) } : null;
}

/** One line on what waits at a known place. */
export function lage(s: RunState, id: StattId): string {
  const st = stattOf(s, id), o = TEXT.orte[id];
  if (id === "glashaus" && st.toepfe?.some(Boolean)) return st.toepfe.some((t) => t && reif(s, t)) ? TEXT.orte.glashaus.reif : TEXT.orte.glashaus.waechst;
  return st.geloest !== undefined ? o.geloest : o.offen;
}

/** Takes the turning. A path leads to one place only; going back in there on the same path is free. */
export function biegeAb(s: RunState, id: StattId): { neu: boolean; text: string } | null {
  const w = wegOf(s);
  if (!w || (w.statt ? w.statt !== id : !bretter(s).some((b) => b.id === id))) return null;
  const st = stattOf(s, id), neu = !st.wege.length;
  w.statt = id;
  if (!st.wege.includes(hierWeg(s))) {
    st.wege.push(hierWeg(s));
    if (neu) { zaehle(s, "places"); log(s, `${stattName(id)}: ${TEXT.orte[id].ankunft}`, "voice"); }
  }
  return { neu, text: neu ? TEXT.orte[id].ankunft : TEXT.orte[id].wieder };
}

// ---------- Riddles: a solution, and hints until only it is left ----------

type Satz = { readonly text: string; gilt(p: readonly number[]): boolean };
const PERM4: readonly (readonly number[])[] = [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].flatMap((b) => [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3].map((d) => [a, b, c, d])))).filter((p) => new Set(p).size === 4);
const gross = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** From all true sentences, a short list that leaves exactly one of the 24 arrangements. */
function auswahl(loesung: readonly number[], saetze: readonly Satz[], rng: { shuffle<X>(l: X[]): X[] }): Satz[] {
  const wahr = rng.shuffle(saetze.filter((x) => x.gilt(loesung)));
  let rest = PERM4.slice();
  const nimm: Satz[] = [];
  for (const x of wahr) {
    const n = rest.filter((p) => x.gilt(p));
    if (n.length < rest.length) { nimm.push(x); rest = n; }
    if (rest.length === 1) break;
  }
  // Whatever a later hint made superfluous goes
  for (const x of [...nimm]) {
    const ohne = nimm.filter((y) => y !== x);
    if (PERM4.filter((p) => ohne.every((y) => y.gilt(p))).length === 1) nimm.splice(nimm.indexOf(x), 1);
  }
  return nimm;
}
const paare = [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].filter((b) => b !== a).map((b) => [a, b] as const));

/** Wachhaus: `platz[i]` is when lamp i has to be lit (0 first). */
export function wachRaetsel(seed: string): { platz: readonly number[]; saetze: Satz[] } {
  const rng = stream(seed, "statt-wachhaus"), platz = rng.pick(PERM4), O = TEXT.orte.wachhaus, H = O.hinweise, z = O.zeichen;
  const f = (t: string, a: number, b = a) => t.replace("{A}", gross(z[a]!.nom)).replace("{B}", z[b]!.nom).replace("{b}", z[b]!.nom).replace("{dA}", z[a]!.dat).replace("{dB}", z[b]!.dat);
  const saetze: Satz[] = [
    ...paare.map(([a, b]) => ({ text: f(H.vor, a, b), gilt: (p: readonly number[]) => p[a]! < p[b]! })),
    ...paare.map(([a, b]) => ({ text: f(H.gleich, a, b), gilt: (p: readonly number[]) => p[a]! + 1 === p[b]! })),
    ...[0, 1, 2, 3].map((a) => ({ text: f(H.nichtErste, a), gilt: (p: readonly number[]) => p[a] !== 0 })),
    ...[0, 1, 2, 3].map((a) => ({ text: f(H.nichtLetzte, a), gilt: (p: readonly number[]) => p[a] !== 3 })),
    ...paare.filter(([a, b]) => a < b).map(([a, b]) => ({ text: f(H.zwischen, a, b), gilt: (p: readonly number[]) => Math.abs(p[a]! - p[b]!) === 2 })),
  ];
  return { platz, saetze: auswahl(platz, saetze, rng) };
}

/** Bleiche: which shirts hang on the line from left to right, and `platz[i]`: where the shirt of person i hangs. */
export function bleichRaetsel(seed: string): { hemden: readonly number[]; platz: readonly number[]; saetze: Satz[] } {
  const rng = stream(seed, "statt-bleiche"), platz = rng.pick(PERM4), O = TEXT.orte.bleiche, H = O.hinweise, l = O.leute;
  const hemden = rng.shuffle(O.hemden.map((_, i) => i)).slice(0, 4);
  const f = (t: string, a: number, b: number, hemd = 0) => t.replace("{A}", gross(l[a]!.nom)).replace("{gA}", l[a]!.gen).replace("{gB}", l[b]!.gen).replace("{hemd}", O.hemden[hemd]!);
  const saetze: Satz[] = [
    ...paare.map(([a, b]) => ({ text: f(H.links, a, b), gilt: (p: readonly number[]) => p[a]! < p[b]! })),
    ...paare.filter(([a, b]) => a < b).map(([a, b]) => ({ text: f(H.neben, a, b), gilt: (p: readonly number[]) => Math.abs(p[a]! - p[b]!) === 1 })),
    ...[0, 1, 2, 3].flatMap((a) => hemden.map((hemd, ort) => ({ text: f(H.nicht, a, a, hemd), gilt: (p: readonly number[]) => p[a] !== ort }))),
    ...[0, 1, 2, 3].flatMap((a) => hemden.map((hemd, ort) => ({ text: f(H.nebenHemd, a, a, hemd), gilt: (p: readonly number[]) => Math.abs(p[a]! - ort) === 1 }))),
  ];
  return { hemden, platz, saetze: auswahl(platz, saetze, rng) };
}

/** Beinhaus: touching a candle turns it and both neighbours over. With five in a ring every state can be reached from every other. */
export const kippe = (an: readonly number[], i: number): number[] => an.map((x, j) => ([4, 0, 1].includes((j - i + 5) % 5) ? 1 - x : x));
export function kerzen(s: RunState): readonly number[] {
  const st = s.staetten?.beinhaus;
  if (st?.an) return st.an;
  const rng = stream(s.seed, "statt-beinhaus");
  return rng.shuffle([0, 1, 2, 3, 4]).slice(0, rng.int(2, 3)).reduce<number[]>((an, i) => kippe(an, i), [1, 1, 1, 1, 1]);
}

/** Zollhaus: the light coin (0..8). */
export const leichteMuenze = (seed: string): number => stream(seed, "statt-zollhaus").int(0, 8);

/** Läuthaus: what is rung over there on call n, and what has to be answered (docs in the beam's text). */
export function ruf(seed: string, n: number): { ruf: readonly number[]; antwort: readonly number[] } {
  const rng = stream(seed, `statt-laeuthaus-${n}`), lang = STAETTEN.rufe[n]!, r: number[] = [];
  while (r.length < lang) { const g = rng.int(0, 3); if (g !== r.at(-1)) r.push(g); }
  // The cracked bell has to be in the third call, or its rule would not show
  if (n === 2 && !r.includes(2)) r[1 + rng.int(0, lang - 3)] = 2;
  return { ruf: r, antwort: n === 1 ? [...r].reverse() : n === 2 ? r.filter((g) => g !== 2) : r };
}

/** Is what was sown ready to take? */
export const reif = (s: RunState, t: { tag: number; weg: string }): boolean => t.tag < day(s) && t.weg !== hierWeg(s);

// ---------- What the keeper can do there ----------

/** What a choice or a touch brings. `heil`: life back to full. `zeile` lines are gains; `ruf`: bells to swing. */
export type Antwort = {
  readonly text: string; readonly zeilen: string[]; readonly leben: number; readonly sammlung: number; readonly heil: boolean;
  /** Something big enough for a page of its own (touches else only show a line at the edge). */
  readonly gross: boolean; readonly ruf?: readonly number[];
};
const antwort = (text: string, x: Partial<Antwort> = {}): Antwort => ({ text, zeilen: [], leben: 0, sammlung: 0, heil: false, gross: false, ...x });

export type Moeglich = { readonly text: string; readonly preis: string; readonly geht: boolean; tun(): Antwort };
/** A thing one reads or talks to. The last choice is always free. */
export type Ansicht = { readonly titel: string; readonly text: string; readonly liste: readonly string[]; readonly wahl: readonly Moeglich[] };

export type DingId = string;
/** Every thing one can use at a place, in the order of its map (src/world/staetten-karte.ts). */
export const DINGE: Record<StattId, readonly DingId[]> = {
  wachhaus: ["lampe0", "lampe1", "lampe2", "lampe3", "buch", "bank", "tuer"],
  bleiche: ["hemd0", "hemd1", "hemd2", "hemd3", "waescherin"],
  glashaus: ["topf0", "topf1", "topf2", "schild"],
  beinhaus: ["kerze0", "kerze1", "kerze2", "kerze3", "kerze4", "altar"],
  naeherin: ["frau"],
  zollhaus: ["zoellner", "waage"],
  laeuthaus: ["glocke0", "glocke1", "glocke2", "glocke3", "balken", "seil"],
  kammer: ["lampe", "buch", "zettel"],
};
const nummer = (d: DingId) => Number(d.at(-1));

export function dingName(s: RunState, id: StattId, d: DingId): string {
  const O = TEXT.orte, n = nummer(d);
  switch (id) {
    case "wachhaus": return d.startsWith("lampe") ? O.wachhaus.lampe.replace("{dA}", O.wachhaus.zeichen[n]!.dat) : O.wachhaus[d as "buch" | "bank" | "tuer"].titel;
    case "bleiche": {
      if (d === "waescherin") return O.bleiche.waescherin.titel;
      if (geloest(s, id)) return O.bleiche.tasche.titel;
      const wem = s.staetten?.bleiche?.an?.[n];
      return wem ? `Das Hemd ${O.bleiche.leute[wem - 1]!.gen}` : gross(O.bleiche.hemden[bleichRaetsel(s.seed).hemden[n]!]!);
    }
    case "glashaus": return d === "schild" ? O.glashaus.schild.titel : O.glashaus.topf.titel;
    case "beinhaus": return d === "altar" ? O.beinhaus.altar.titel : O.beinhaus.kerze;
    case "naeherin": return O.naeherin.frau.titel;
    case "zollhaus": return O.zollhaus[d as "zoellner" | "waage"].titel;
    case "laeuthaus": return d === "balken" ? O.laeuthaus.balken.titel : d === "seil" ? O.laeuthaus.seil : gross(O.laeuthaus.glocken[n]!);
    case "kammer": return O.kammer[d as "lampe" | "buch" | "zettel"].titel;
  }
}

/** Things that are gone once their place is finished (nothing to press there any more). */
export function dingDa(s: RunState, id: StattId, d: DingId): boolean {
  if (id === "kammer") return !geloest(s, id);
  if (id === "zollhaus" && d === "waage") return !geloest(s, id);
  if (id === "laeuthaus" && geloest(s, id)) return d === "balken" || d === "glocke0";
  if (geloest(s, id)) return !/^(lampe|kerze)/.test(d);
  return true;
}

function nebelWeg(s: RunState, n: number): string[] {
  const vor = s.fog;
  s.fog = Math.max(0, s.fog - n);
  return vor > s.fog ? [`Nebel −${vor - s.fog}`] : [];
}
function fertig(s: RunState, id: StattId, f: Omit<Folge, "text">): string[] {
  stattOf(s, id).geloest = day(s);
  zaehle(s, "placesSolved");
  tat(s, null, "ort", STATT_THEMA[id], 1);
  return beuteNehmen(s, { text: "", ...f }, `statt-${id}`);
}
const nichts = (text: string): Moeglich => ({ text, preis: "", geht: true, tun: () => antwort("") });
const gehen = (text: string, danach: string): Moeglich => ({ ...nichts(text), tun: () => antwort(danach) });
const mitPreis = (s: RunState, text: string, p: Preis, tun: () => Antwort): Moeglich => {
  const x = preisText(s, p);
  return { text, preis: x.text, geht: x.geht, tun: () => { zahlen(s, p); return tun(); } };
};
/** Once per path: afterwards the choice stays visible but tired. */
const einmal = (s: RunState, st: StattStand, was: string, m: Moeglich): Moeglich =>
  genutzt(s, st, was) ? { ...m, geht: false, preis: TEXT.schonGenutzt } : { ...m, tun: () => { nutze(s, st, was); return m.tun(); } };

/** A true law of this world that is not in the codex yet and that no place has told, as lines; else something for the pocket. */
function wahrheit(s: RunState, key: string): string[] {
  const gesagt = (s.stattWahrheit ??= []);
  const offen = s.world.laws.filter((l) => l.ring <= s.ring && !s.codex.includes(l.id) && !gesagt.includes(l.id) && !describeLaw(l, s.world).includes("Gesetz „"));
  if (!offen.length) return [TEXT.wahrheitLeer, ...beuteNehmen(s, { text: "", selten: 1 }, `wahr-${key}`)];
  const l = stream(s.seed, `statt-wahr-${gesagt.length}`).pick(offen);
  gesagt.push(l.id);
  const t = `„${describeLaw(l, s.world)}“`;
  log(s, `Im Nebel gehört: ${t}`, "voice");
  return [t];
}
/** Did the places tell a law that is not in the codex yet? (Listed in the notebook, gehoert.ts.) */
export const wahrheiten = (s: RunState): number => (s.stattWahrheit ?? []).filter((id) => !s.codex.includes(id)).length;

/** Hints are shared out between two things that can be read. */
const teil = (saetze: readonly Satz[], n: 0 | 1) => saetze.filter((_, i) => i % 2 === n).map((x) => x.text);

/** Reads or talks to a thing: its page, or null for a thing one simply touches (beruehre) and for the scales (wiege, nenne). */
export function ansicht(s: RunState, c: GameContent, id: StattId, d: DingId): Ansicht | null {
  const st = stattOf(s, id), zu = gesperrt(s, st), da = geloest(s, id);
  if (id === "wachhaus") {
    const O = TEXT.orte.wachhaus;
    if (d === "tuer") return { titel: O.tuer.titel, text: da ? O.tuer.text : O.tuer.zu, liste: [], wahl: [
      ...(da ? [einmal(s, st, "rast", { ...nichts(O.tuer.rasten), tun: () => antwort(O.tuer.gerastet, { heil: true }) })] : []), gehen(O.tuer.gehen, da ? O.tuer.gegangen : "")] };
    if (d === "buch" || d === "bank") return { titel: O[d].titel, text: O[d].text, liste: teil(wachRaetsel(s.seed).saetze, d === "buch" ? 0 : 1), wahl: [nichts("Weiter")] };
  }
  if (id === "bleiche") {
    const O = TEXT.orte.bleiche, R = bleichRaetsel(s.seed);
    if (da) return { titel: O.tasche.titel, text: O.tasche.text, liste: [], wahl: [
      einmal(s, st, "tasche", { ...nichts(O.tasche.greifen), tun: () => antwort(O.tasche.gegriffen, { zeilen: beuteNehmen(s, { text: "", selten: 1, zutat: 1 }, `tasche-${hierWeg(s)}`) }) }), gehen(O.tasche.gehen, O.tasche.gegangen)] };
    const an = (st.an ??= [0, 0, 0, 0]);
    if (d === "waescherin") {
      const alle = an.every(Boolean) && new Set(an).size === 4;
      return { titel: O.waescherin.titel, text: zu ? TEXT.gesperrt : O.waescherin.text, liste: R.saetze.map((x) => x.text), wahl: [
        ...(zu ? [] : [{ text: O.waescherin.fertig, preis: alle ? "" : O.waescherin.fehlt, geht: alle, tun: () => bleichePruefen(s) }]), gehen(O.waescherin.gehen, O.waescherin.gegangen)] };
    }
    const n = nummer(d), T = O.hemd, hemd = O.hemden[R.hemden[n]!]!;
    return { titel: gross(hemd), text: `${T.text.replace("{hemd}", hemd)} ${T.wem}`, liste: [], wahl: [
      ...O.leute.map((l, i): Moeglich => ({ text: gross(l.dat), preis: an[n] === i + 1 ? "so hängt es gerade" : an.includes(i + 1) ? "hängt gerade an einem anderen" : "", geht: true,
        // One name, one shirt: naming it here takes it off the other
        tun: () => { an.forEach((x, j) => { if (x === i + 1) an[j] = 0; }); an[n] = i + 1; return antwort(T.gemerkt.replace("{gA}", l.gen)); } })),
      { ...nichts(T.niemand), tun: () => { const hatte = an[n]; an[n] = 0; return antwort(hatte ? T.geleert : ""); } }] };
  }
  if (id === "glashaus") return glashaus(s, st, d);
  if (id === "beinhaus" && d === "altar") {
    const A = TEXT.orte.beinhaus.altar;
    if (!da) return { titel: A.titel, text: A.text.replace("{n}", String(kerzen(s).reduce((a, b) => a + b, 0))), liste: [], wahl: [gehen(A.zurueck, A.betrachtet)] };
    return { titel: A.titel, text: A.geloest, liste: [], wahl: [einmal(s, st, "frage", mitPreis(s, A.fragen, { trank: true }, () => antwort(A.gefragt, { zeilen: wahrheit(s, hierWeg(s)) }))), gehen(A.gehen, A.gegangen)] };
  }
  if (id === "naeherin") return naeherin(s, st);
  if (id === "zollhaus" && d === "zoellner") {
    const Z = TEXT.orte.zollhaus.zoellner, W = STAETTEN.zollhaus;
    return { titel: Z.titel, text: da ? Z.laden : zu ? TEXT.gesperrt : Z.text, liste: [], wahl: [
      ...(da ? [einmal(s, st, "kauf", mitPreis(s, Z.kaufen, { muenzen: W.preis }, () => antwort(Z.gekauft, { zeilen: beuteNehmen(s, { text: "", selten: 2, zutat: 1 }, `zoll-${hierWeg(s)}`) })))] : []), gehen(da ? Z.gehen : "Weiter", da ? Z.gegangen : "")] };
  }
  if (id === "laeuthaus" && d === "balken") {
    const B = TEXT.orte.laeuthaus.balken;
    return { titel: B.titel, text: B.text, liste: [...B.regeln, da ? B.fertig : zu ? TEXT.gesperrt : B.stand.replace("{n}.", B.zahlen[st.runde ?? 0]!)], wahl: [nichts("Weiter")] };
  }
  if (id === "kammer") return kammer(s, c, st, d);
  return null;
}

function bleichePruefen(s: RunState): Antwort {
  const W = TEXT.orte.bleiche.waescherin, st = stattOf(s, "bleiche"), R = bleichRaetsel(s.seed);
  const n = R.platz.filter((ort, wer) => st.an![ort] === wer + 1).length;
  if (n === 4) return antwort(W.richtig, { gross: true, zeilen: [...fertig(s, "bleiche", { selten: 2 }), `+${STAETTEN.leben.bleiche} Leben auf jedem Weg`] });
  fehler(s, st);
  return antwort(n === 0 ? W.falsch0 : n === 1 ? W.falsch1 : W.falsch.replace("{n}", ["", "", "Zwei", "Drei"][n]!), gesperrt(s, st) ? { zeilen: [TEXT.gesperrt] } : {});
}

function glashaus(s: RunState, st: StattStand, d: DingId): Ansicht {
  const O = TEXT.orte.glashaus, T = O.topf, W = STAETTEN.glashaus, hat = (st.geerntet ??= []), toepfe = (st.toepfe ??= [null, null, null]);
  if (d === "schild") return { titel: O.schild.titel, text: O.schild.text, liste: [hat.length ? O.schild.stand.replace("{liste}", hat.map((x) => O.namen[x]).join(", ")) : O.schild.nichts], wahl: [nichts("Weiter")] };
  const n = nummer(d), t = toepfe[n];
  const lassen = gehen(T.gehen, t ? "" : T.gegangen);
  if (t && !reif(s, t)) return { titel: T.titel, text: T.waechst, liste: [], wahl: [nichts("Weiter")] };
  if (t) return { titel: T.titel, text: { zutat: T.ernteZutat, muenzen: T.ernteMuenzen, haar: T.ernteHaar }[t.was], liste: [], wahl: [{ ...nichts(T.ernten), tun: () => {
    toepfe[n] = null;
    const mal = geloest(s, "glashaus") ? 2 : 1, key = `topf-${n}-${t.weg}`;
    const zeilen = beuteNehmen(s, t.was === "zutat" ? { text: "", selten: W.zutat * mal } : t.was === "muenzen" ? { text: "", muenzen: W.ernte + (mal - 1) * (W.ernte - W.muenzen) } : { text: "", fundstueck: true, ...(mal > 1 ? { selten: 1 } : {}) }, key);
    if (!hat.includes(t.was)) hat.push(t.was);
    const alle = hat.length === 3 && !geloest(s, "glashaus");
    if (alle) zeilen.push(...fertig(s, "glashaus", {}));
    return antwort(alle ? T.alle : "", { zeilen, gross: true });
  } }, lassen] };
  const saee = (was: Saat, text: string, leben = 0) => () => { toepfe[n] = { was, tag: day(s), weg: hierWeg(s) }; return antwort(text, { leben }); };
  return { titel: T.titel, text: T.leer, liste: [], wahl: [
    mitPreis(s, T.zutat, { zutat: 1 }, saee("zutat", T.zutatGesaet)),
    mitPreis(s, T.muenzen, { muenzen: W.muenzen }, saee("muenzen", T.muenzenGesaet)),
    { text: T.haar, preis: `${W.leben} Leben`, geht: true, tun: saee("haar", T.haarGesaet, -W.leben) }, lassen] };
}

function naeherin(s: RunState, st: StattStand): Ansicht {
  const F = TEXT.orte.naeherin.frau, stufe = st.stufe ?? 0, kopf = { titel: F.titel, liste: [] };
  const schritt = (n: number, a: () => Antwort) => () => { st.stufe = n; nutze(s, st, "schritt"); return a(); };
  const weg = gehen(F.warten, F.gewartet);
  if (geloest(s, "naeherin")) return { ...kopf, text: F.fertig, wahl: [einmal(s, st, "flick", mitPreis(s, F.flicken, { zutat: 2 }, () => antwort(F.geflickt, { heil: true, sammlung: 1 }))), weg] };
  if (genutzt(s, st, "schritt")) return { ...kopf, text: F.zuFrueh, wahl: [nichts("Weiter")] };
  if (stufe === 0) return { ...kopf, text: F.stufe0, wahl: [mitPreis(s, F.gib0, { zutat: 3 }, schritt(1, () => antwort(F.gabe0, { gross: true, zeilen: [`+${STAETTEN.leben.naeherin} Leben auf jedem Weg`] }))), weg] };
  if (stufe === 1) return { ...kopf, text: F.stufe1, wahl: [mitPreis(s, F.gib1, { trank: true }, schritt(2, () => antwort(F.gabe1, { gross: true, zeilen: wahrheit(s, "nadel") }))), weg] };
  const naht = (wahl: string, text: string, zeilen: () => string[]) => schritt(3, () => { st.wahl = wahl; return antwort(text, { gross: true, zeilen: [...zeilen(), ...fertig(s, "naeherin", {})] }); });
  return { ...kopf, text: F.stufe2, wahl: [
    { ...nichts(F.riss), preis: `Nebel −${STAETTEN.nebel.naeherin}`, tun: naht("riss", F.rissGenaeht, () => nebelWeg(s, STAETTEN.nebel.naeherin)) },
    { ...nichts(F.schatten), preis: "Die Flucht gelingt immer", tun: naht("schatten", F.schattenGenaeht, () => ["Die Flucht aus einem Kampf gelingt dir jetzt immer"]) }, weg] };
}

function kammer(s: RunState, c: GameContent, st: StattStand, d: DingId): Ansicht {
  const K = TEXT.orte.kammer, X = K[d as "lampe" | "buch" | "zettel"], weg = gehen(K.gehen, K.gegangen);
  if (geloest(s, "kammer")) return { titel: X.titel, text: K.vorbei, liste: [], wahl: [nichts("Weiter")] };
  const nimm = (text: string, zeilen: () => string[]) => () => { st.wahl = d; const z = zeilen(); fertig(s, "kammer", {}); return antwort(text, { gross: true, zeilen: z }); };
  if (d === "lampe") return { titel: X.titel, text: `${X.text} ${K.nimm}`, liste: [], wahl: [{ ...nichts(X.nehmen), preis: `Nebel −${STAETTEN.nebel.kammer}`, tun: nimm(X.genommen, () => nebelWeg(s, STAETTEN.nebel.kammer)) }, weg] };
  if (d === "buch") return { titel: X.titel, text: `${X.text} ${K.nimm}`, liste: [], wahl: [{ ...nichts(X.nehmen), preis: "zwei wahre Gesetze", tun: nimm(X.genommen, () => [...wahrheit(s, "kammer1"), ...wahrheit(s, "kammer2")]) }, weg] };
  // Whoever vanished after a missed request can be called back (fort.ts); a house the fog took stays taken
  const wer = s.villagers.find((v) => v.lost && v.fort), name = wer ? (villagerOf(c, wer.id)?.name ?? "jemand") : "", Z = K.zettel;
  return { titel: Z.titel, text: wer ? `${Z.text.replace("{Name}", name)} ${K.nimm}` : Z.leer, liste: [], wahl: [
    ...(wer ? [{ ...nichts(Z.nehmen), preis: `${name.split(" ")[0]} kommt heim`, tun: nimm(Z.genommen.replace("{Name}", name.split(" ")[0]!), () => { delete wer.fort; wer.lost = false; return [`${name} ist wieder in Letzthof`]; }) }] : []), weg] };
}

/** Touches a lamp, a candle, a bell or the rope. Null when there is nothing to do here. */
export function beruehre(s: RunState, id: StattId, d: DingId): Antwort | null {
  const st = stattOf(s, id), n = nummer(d);
  if (id === "wachhaus" && d.startsWith("lampe")) {
    const O = TEXT.orte.wachhaus, an = (st.an ??= []), name = gross(O.zeichen[n]!.nom);
    if (geloest(s, id) || an.includes(n)) return antwort(O.brennt.replace("{A}", name));
    if (gesperrt(s, st)) return antwort(TEXT.gesperrt);
    an.push(n);
    if (an.length < 4) return antwort(O.entzuendet.replace("{A}", name));
    if (an.every((x, i) => wachRaetsel(s.seed).platz[x] === i)) return antwort(O.richtig, { gross: true, zeilen: [...nebelWeg(s, STAETTEN.nebel.wachhaus), ...fertig(s, id, { fundstueck: true })] });
    st.an = [];
    fehler(s, st);
    return antwort(O.falsch, { gross: true, zeilen: gesperrt(s, st) ? [TEXT.gesperrt] : [] });
  }
  if (id === "beinhaus" && d.startsWith("kerze")) {
    if (geloest(s, id)) return null;
    st.an = kippe(kerzen(s), n);
    if (st.an.some((x) => !x)) return antwort(st.wege.length === 1 && !genutzt(s, st, "docht") ? (nutze(s, st, "docht"), TEXT.orte.beinhaus.beruehrt) : "");
    return antwort(TEXT.orte.beinhaus.richtig, { gross: true, zeilen: [...wahrheit(s, "beinhaus"), ...fertig(s, id, { fundstueck: true })] });
  }
  if (id === "laeuthaus") {
    const O = TEXT.orte.laeuthaus, runde = st.runde ?? 0;
    if (geloest(s, id)) {
      if (d !== "glocke0") return antwort(O.stumm);
      if (genutzt(s, st, "mut")) return antwort(TEXT.schonGenutzt);
      nutze(s, st, "mut");
      return antwort(O.mut, { gross: true, sammlung: STAETTEN.mut, ruf: [0] });
    }
    if (gesperrt(s, st)) return antwort(TEXT.gesperrt);
    const soll = ruf(s.seed, runde);
    if (d === "seil") { st.an = []; return antwort(O.ruf, { ruf: soll.ruf }); }
    const an = (st.an ??= []);
    if (soll.antwort[an.length] !== n) {
      st.an = [];
      fehler(s, st);
      return antwort(gesperrt(s, st) ? O.falschZu : O.falsch, { ruf: [n] });
    }
    an.push(n);
    if (an.length < soll.antwort.length) return antwort("", { ruf: [n] });
    st.an = [];
    st.runde = runde + 1;
    if (st.runde < STAETTEN.rufe.length) return antwort(O.weiter, { ruf: [n] });
    return antwort(O.richtig, { gross: true, ruf: [n], zeilen: [...nebelWeg(s, STAETTEN.nebel.laeuthaus), ...fertig(s, id, { selten: 2 })] });
  }
  return null;
}

// ---------- The scales at the Zollhaus ----------

export const wiegenRest = (s: RunState): number => STAETTEN.zollhaus.wiegen - (s.staetten?.zollhaus?.wiegen ?? []).filter((w) => w.weg === hierWeg(s)).length;
export const zollZu = (s: RunState): boolean => gesperrt(s, stattOf(s, "zollhaus"));
/** Weighs coins against coins (as many left as right). Everything weighed stays written down, also for the next path. */
export function wiege(s: RunState, l: readonly number[], r: readonly number[]): Wiegung | null {
  const st = stattOf(s, "zollhaus");
  if (geloest(s, "zollhaus") || zollZu(s) || wiegenRest(s) <= 0 || !l.length || l.length !== r.length || new Set([...l, ...r]).size !== l.length * 2) return null;
  const x = leichteMuenze(s.seed), w: Wiegung = { l: [...l], r: [...r], e: l.includes(x) ? -1 : r.includes(x) ? 1 : 0, weg: hierWeg(s) };
  (st.wiegen ??= []).push(w);
  return w;
}
/** Names the light coin. One wrong name is all the Zöllner hears on a path. */
export function nenne(s: RunState, i: number): Antwort | null {
  const st = stattOf(s, "zollhaus"), Z = TEXT.orte.zollhaus.zoellner;
  if (geloest(s, "zollhaus") || zollZu(s)) return null;
  if (i === leichteMuenze(s.seed)) return antwort(Z.richtig, { gross: true, zeilen: fertig(s, "zollhaus", { muenzen: STAETTEN.zollhaus.muenzen, fundstueck: true }) });
  st.fehl = { weg: hierWeg(s), n: STAETTEN.versuche };
  return antwort(Z.falsch, { gross: true });
}

// ---------- What stays with the keeper ----------

/** Life more on every path (wege.ts lebenMax). */
export const stattLeben = (s: RunState): number => (geloest(s, "bleiche") ? STAETTEN.leben.bleiche : 0) + ((s.staetten?.naeherin?.stufe ?? 0) >= 1 ? STAETTEN.leben.naeherin : 0);
/** The shadow is sewn on: fleeing always works (wege.ts gabe). */
export const stattFlucht = (s: RunState): boolean => s.staetten?.naeherin?.wahl === "schatten";
/** Known places for the book, in the order they can be found. */
export const bekannteStaetten = (s: RunState): StattId[] => STATT_IDS.filter((id) => kenne(s, id));
