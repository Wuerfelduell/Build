// The fog paths (docs/WEGE.md): what a journey is like (its mood), who and what waits along the way, and the keepsakes
// the keeper brings home. Pure rules on the run state, no DOM. Numbers in wege-werte.ts, texts in content/wege/*.json.
//
// Solvable by construction: every encounter has a choice that costs nothing and starts no fight, side arms are never
// needed, and choices never take the keeper below WEGE.lebenMin.
import WEGE_JSON from "../../content/wege/wege.json" with { type: "json" };
import BEGEGNUNGEN_JSON from "../../content/wege/begegnungen.json" with { type: "json" };
import { EFFECTS, stream, type EffectId } from "../magic/index.ts";
import { KAMPF } from "../combat/werte.ts";
import type { GameContent } from "./content.ts";
import { day, log, matName, villagerOf, type Potion, type RunState } from "./run.ts";
import { zaehle } from "./statistik.ts";
import { WEGE } from "./wege-werte.ts";
import { lebenPlus } from "./ausbau.ts";
import { stattFlucht, stattLeben, type StattId } from "./staetten.ts";

export type LageId = "still" | "horchen" | "folgt" | "lichter" | "schwaden";
export type GabeId = "leben" | "sammlung" | "stock" | "flucht" | "beute" | "horchen" | "sammler";
export type Farbe = "gelb" | "blau";
export type Folge = {
  readonly text: string; readonly gewicht?: number;
  /** Materials up to the path's ring; `selten` ones are of the outermost open ring. */
  readonly zutat?: number; readonly selten?: number; readonly saat?: number;
  readonly muenzen?: number; readonly leben?: number; readonly sammlung?: number;
  readonly fundstueck?: boolean; readonly kunde?: boolean;
  /** Something attacks; everything else in this outcome is what a win brings. */
  readonly kampf?: boolean;
};
export type Preis = { readonly muenzen?: number; readonly zutat?: number; readonly trank?: boolean; readonly wirkung?: readonly EffectId[] };
export type Wahl = { readonly text: string; readonly braucht?: Preis; readonly folgen: readonly Folge[] };
export type Begegnung = {
  readonly id: string; readonly wo: "weg" | "nische" | "licht" | "luege"; readonly ringe: readonly number[];
  readonly bild: string; readonly titel: string; readonly text: string; readonly wahl: readonly Wahl[];
};
export type Fundstueck = { readonly id: string; readonly name: string; readonly text: string; readonly gabe: GabeId };

export const WEGE_TEXT = WEGE_JSON;
export const BEGEGNUNGEN = BEGEGNUNGEN_JSON as readonly Begegnung[];
export const FUNDSTUECKE = WEGE_JSON.fundstuecke as readonly Fundstueck[];

/** One path of the run, drawn up when it is first walked and kept, so leaving and coming back changes nothing. */
export type WegStand = {
  readonly lage: LageId;
  /** Encounter ids: on the way, and at the end of each side arm. */
  readonly weg: readonly string[]; readonly nischen: readonly string[];
  /** Lichter: each arm's light, and the colour that lies. */
  readonly lichter: readonly Farbe[]; readonly luege: Farbe;
  /** Encounters already met ("w0", "n1"), finds already taken. */
  erledigt: string[]; funde: number[];
  /** The place behind the signpost this path has led to (staetten.ts). */
  statt?: StattId;
};

type Journey = NonNullable<RunState["journey"]>;
/** The border path (no request) is a new one each day. */
export const wegKey = (s: RunState, j: Journey): string => (j.requestId < 0 ? `grenze:${day(s)}` : String(j.requestId));

const gewichtet = <X>(rng: { next(): number }, list: readonly X[], g: (x: X) => number): X => {
  let roll = rng.next() * list.reduce((n, x) => n + g(x), 0);
  for (const x of list) if ((roll -= g(x)) < 0) return x;
  return list[list.length - 1]!;
};

/** The state of the path being walked (made on first use), or null when the keeper is not out there. */
export function wegOf(s: RunState): WegStand | null {
  const j = s.journey;
  if (!j) return null;
  const key = wegKey(s, j);
  // A border path begun before midnight stays the same until the keeper is home
  const alt = j.weg ? s.wege?.[j.weg] : undefined;
  if (alt) return alt;
  s.journey = { ...j, weg: key };
  s.wege ??= {};
  return (s.wege[key] ??= planen(s, key, j.ring));
}

function planen(s: RunState, key: string, ring: number): WegStand {
  const r = Math.min(ring, 4), rng = stream(s.seed, `weg-${key}`);
  const erster = !Object.keys(s.wege ?? {}).length;
  const chancen = WEGE.lagen[r]!;
  const lage = erster ? "still" : gewichtet(rng, Object.keys(chancen) as LageId[], (l) => chancen[l]);
  const gesehen = (s.begegnet ??= []);
  // Unseen encounters first; once all are known, the ones met longest ago
  const ziehe = (wo: "weg" | "nische"): string => {
    const passt = BEGEGNUNGEN.filter((b) => b.wo === wo && b.ringe[0]! <= r && b.ringe[1]! >= r);
    const neu = passt.filter((b) => !gesehen.includes(b.id));
    const id = neu.length ? rng.pick(neu).id : passt.reduce((alt, b) => (gesehen.lastIndexOf(b.id) < gesehen.lastIndexOf(alt.id) ? b : alt)).id;
    gesehen.push(id);
    return id;
  };
  const n = WEGE.arme[r]!;
  const luege = rng.pick(["gelb", "blau"] as const);
  const ehrlich: Farbe = luege === "gelb" ? "blau" : "gelb";
  // With two arms one light tells the truth and one lies; a single arm is a coin toss the chalk settles
  const erste = rng.pick([luege, ehrlich]);
  const lichter = lage === "lichter" ? Array.from({ length: n }, (_, i): Farbe => (i % 2 ? (erste === luege ? ehrlich : luege) : erste)) : [];
  return {
    lage, luege, lichter,
    weg: Array.from({ length: WEGE.begegnungen[r]! }, () => ziehe("weg")),
    nischen: Array.from({ length: n }, (_, i) => (lage === "lichter" ? (lichter[i] === luege ? "hinterhalt" : "schatz") : ziehe("nische"))),
    erledigt: [], funde: [],
  };
}

/** The line that tells the keeper what kind of path this is. */
export function auftakt(w: WegStand): { name: string; text: string } {
  const l = WEGE_TEXT.lagen[w.lage];
  return { name: l.name, text: l.auftakt.replace("{Lüge}", w.luege === "gelb" ? "gelben" : "blauen") };
}

/** Someone from the village whose name the fog uses: the asker, else anyone still there. */
export function nebelName(s: RunState, c: GameContent, salz = ""): string {
  const ar = s.requests.find((r) => r.id === s.journey?.requestId);
  const da = s.villagers.filter((v) => !v.lost);
  const id = ar?.villager ?? (da.length ? stream(s.seed, `nebelname-${salz}-${day(s)}`).pick(da).id : "");
  return villagerOf(c, id)?.name.split(" ")[0] ?? "Severin";
}

export type Slot = { readonly art: "w" | "n"; readonly index: number };
const slotKey = (x: Slot) => `${x.art}${x.index}`;
export const slotOffen = (s: RunState, x: Slot): boolean => {
  const w = wegOf(s);
  return !!w && !w.erledigt.includes(slotKey(x)) && !!(x.art === "w" ? w.weg : w.nischen)[x.index];
};
export function begegnungAn(s: RunState, x: Slot): Begegnung | null {
  const w = wegOf(s);
  const id = (x.art === "w" ? w?.weg : w?.nischen)?.[x.index];
  return BEGEGNUNGEN.find((b) => b.id === id) ?? null;
}

const traenkeMit = (s: RunState, wirkung: readonly EffectId[]): Potion[] => s.potions.filter((p) => [p.effect, p.zweit?.effect].some((e) => !!e && wirkung.includes(e) && s.knownEffects.includes(e)));
/** The bottle the keeper can best do without: one without a sign first, the oldest. */
const entbehrlich = (s: RunState): Potion | undefined => s.potions.find((p) => !p.sign) ?? s.potions[0];
const vorrat = (s: RunState) => Object.entries(s.stock).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

/** What a choice costs, in words, and whether the keeper can pay it. */
export function preisText(s: RunState, p: Preis | undefined): { text: string; geht: boolean } {
  if (!p) return { text: "", geht: true };
  const teile: string[] = [];
  let geht = true;
  if (p.muenzen) { teile.push(`${p.muenzen} ${p.muenzen === 1 ? "Münze" : "Münzen"}`); geht &&= s.coins >= p.muenzen; }
  if (p.zutat) { const [m] = vorrat(s); teile.push(m && m[1] >= p.zutat ? `${p.zutat}× ${matName(s, m[0])}` : `${p.zutat}× eine Zutat`); geht &&= !!m && m[1] >= p.zutat; }
  if (p.trank) { const t = entbehrlich(s); teile.push(t ? t.name : "ein Fläschchen"); geht &&= !!t; }
  if (p.wirkung) { const t = traenkeMit(s, p.wirkung)[0]; teile.push(t ? t.name : `ein Fläschchen, das du als ${p.wirkung.map((e) => EFFECTS[e].name).join(" oder ")} kennst`); geht &&= !!t; }
  return { text: teile.join(", "), geht };
}

export type Ergebnis = {
  readonly text: string; readonly zeilen: string[];
  /** Life the keeper gains or loses at once (the caller holds the keeper's life). */
  readonly leben: number; readonly sammlung: number;
  /** A fight starts; on a win call `beuteNehmen(s, folge, key)`. */
  readonly kampf: Folge | null; readonly key: string;
};

/** Makes a choice at an encounter. The outcome is fixed per path, place and choice, so reloading changes nothing. */
export function waehle(s: RunState, c: GameContent, slot: Slot, index: number, kunde: () => string | null): Ergebnis | null {
  const w = wegOf(s), b = begegnungAn(s, slot), wahl = b?.wahl[index];
  if (!w || !b || !wahl || !slotOffen(s, slot) || !preisText(s, wahl.braucht).geht) return null;
  w.erledigt.push(slotKey(slot));
  zahlen(s, wahl.braucht);
  const key = `${s.journey!.weg}-${slotKey(slot)}-${index}`;
  const folge = gewichtet(stream(s.seed, `begegnung-${key}`), wahl.folgen, (f) => f.gewicht ?? 1);
  const text = mitName(folge.text, nebelName(s, c, key));
  zaehle(s, "encounters");
  log(s, `${b.titel}: ${text}`, "voice");
  if (folge.kampf) return { text, zeilen: [], leben: 0, sammlung: 0, kampf: folge, key };
  const zeilen = beuteNehmen(s, folge, key);
  if (folge.kunde) {
    const k = kunde();
    zeilen.push(k ?? WEGE_TEXT.kundeFrei);
    if (!k) zeilen.push(...beuteNehmen(s, { text: "", zutat: 1 }, `${key}-frei`));
  }
  return { text, zeilen, leben: folge.leben ?? 0, sammlung: folge.sammlung ?? 0, kampf: null, key };
}

export const mitName = (t: string, name: string) => t.replaceAll("{Name}", name);

export function zahlen(s: RunState, p: Preis | undefined) {
  if (!p) return;
  if (p.muenzen) s.coins -= p.muenzen;
  if (p.zutat) { const [m] = vorrat(s); if (m) s.stock[m[0]] = m[1] - p.zutat; }
  const t = p.trank ? entbehrlich(s) : p.wirkung ? traenkeMit(s, p.wirkung)[0] : undefined;
  if (t) s.potions = s.potions.filter((x) => x !== t);
}

/** Books what an outcome gives and returns it as lines for the page. */
export function beuteNehmen(s: RunState, f: Folge, key: string): string[] {
  const rng = stream(s.seed, `wegbeute-${key}`);
  const out: string[] = [];
  const ring = Math.min(s.journey?.ring ?? s.ring, s.ring, 3);
  const gib = (id: string, n: number) => { s.stock[id] = (s.stock[id] ?? 0) + n; out.push(`${matName(s, id)} × ${n}`); };
  const bis = s.world.materials.filter((m) => m.ring <= ring), aussen = s.world.materials.filter((m) => m.ring === ring);
  if (f.zutat) gib(rng.pick(bis).id, f.zutat);
  let selten = f.selten ?? 0;
  if (f.saat) { const pfl = bis.filter((m) => m.plant); gib(rng.pick(pfl.length ? pfl : bis).id, f.saat); }
  if (f.fundstueck) {
    const x = neuesFundstueck(s, key);
    if (x) { out.push(`Fundstück: ${x.name} (${gabeText(x.gabe)})`); }
    else { selten += WEGE.ersatzSelten; out.push(WEGE_TEXT.alleGefunden); }
  }
  if (selten) { const r = aussen.filter((m) => m.rarity !== "common"); gib(rng.pick(r.length ? r : aussen).id, selten); }
  if (f.muenzen) { s.coins += f.muenzen; out.push(`${f.muenzen} ${f.muenzen === 1 ? "Münze" : "Münzen"}`); }
  return out;
}

// ---------- Keepsakes ----------

function neuesFundstueck(s: RunState, key: string): Fundstueck | null {
  const habe = (s.fundstuecke ??= []);
  const frei = FUNDSTUECKE.filter((x) => !habe.includes(x.id));
  if (!frei.length) return null;
  const x = stream(s.seed, `fundstueck-${key}`).pick(frei);
  habe.push(x.id);
  zaehle(s, "keepsakes");
  log(s, `Fundstück: ${x.name}. ${x.text}`, "win");
  return x;
}

/** How much of a gift the keeper's keepsakes add up to. */
export function gabe(s: RunState, id: GabeId): number {
  const n = FUNDSTUECKE.filter((x) => x.gabe === id && s.fundstuecke?.includes(x.id)).length;
  return Math.min(WEGE.gaben[id].max, n * WEGE.gaben[id].wert + (id === "flucht" && stattFlucht(s) ? 1 : 0));
}
export const gabeText = (id: GabeId) => WEGE_TEXT.gaben[id].replace("{n}", String(WEGE.gaben[id].wert));
export const lebenMax = (s: RunState) => KAMPF.keeperHp + gabe(s, "leben") + lebenPlus(s) + stattLeben(s);
