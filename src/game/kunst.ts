// Die hohe Kunst: what the workshop offers once the first laws are known (from ring 1 on). Numbers in BALANCE.kunst,
// texts in content/kunst/kunst.json, rules in docs/KUNST.md.
//
// - Grundton: the sense that speaks loudest in a bottle. In every world each tone likes one other tone and shuns another
//   (neigungen). That is the hidden rule of this file, found by watching.
// - Reiferegal: bottles stand side by side. Overnight each one ripens next to a tone it likes and suffers next to one it
//   shuns. Ripe bottles are stronger. Bottles without a sign are good neighbours too.
// - Mischkelch (ring 2): the same rule joins two bottles into one with two effects.
// - Meisterstücke: large works asking for such bottles. Each one leaves something useful behind.
// - Practised recipes: a recipe brewed often gets quicker, then more generous, then better.
//
// Solvable by construction: what a Meisterstück asks for is taken from brews that exist in this ring, tones prefer only
// tones that are awake with them, and nothing here is needed to win. kunst-pruefung.ts checks it for whole worlds.
import KUNST_JSON from "../../content/kunst/kunst.json" with { type: "json" };
import { CHANNEL_LABEL, EFFECTS, POTENCY_LABEL, brew, stream, type EffectId, type Heat, type Step, type World } from "../magic/index.ts";
import { BALANCE } from "./balance.ts";
import { SECONDS_PER_MINUTE } from "./clock.ts";
import { bluetenVon } from "./garten.ts";
import { schluessel, type Recipe } from "./rezepte.ts";
import { FORM_NAME, advance, day, klingendeToene, log, ringOutcomes, type Potion, type PotionForm, type RunState } from "./run.ts";
import { zaehle } from "./statistik.ts";
import { tat } from "./gerede.ts";

const K = BALANCE.kunst;
export const KUNST_TEXT = KUNST_JSON;

/** One night (or one try at the Mischkelch) as the keeper saw it: a bottle of tone `ton` between two neighbours, and what came of it. */
export type Beobachtung = { readonly ton: number; readonly links: number | null; readonly rechts: number | null; readonly summe: number };
export type Forderung = { readonly wirkung?: EffectId; readonly zweit?: EffectId; readonly form?: PotionForm; readonly staerke?: number; readonly ton?: number; readonly stufe?: number };
export type StueckId = keyof typeof KUNST_JSON.stuecke;
export type StueckStand = { readonly id: StueckId; plaetze: { readonly will: Forderung; voll?: string }[]; fertig?: number };
export type KunstStand = {
  regal: (Potion | null)[];
  gesehen: Beobachtung[];
  /** What happened on the shelf last night, by place. */
  letzte?: { readonly tag: number; readonly summen: (number | null)[] };
  /** Tones whose likes and dislikes are fully known (paid once). */
  bekannt: number[];
  stuecke: StueckStand[];
  /** What each tone likes and shuns as of the last look, to notice when a new ring changes it: [tone, likes, shuns]. */
  regeln?: (readonly [number, number, number | null])[];
  /** Ring the open Meisterstücke were last checked against. */
  geprueft?: number;
  /** Free tries taken today (Zwillingsglas). */
  proben?: { readonly tag: number; readonly n: number };
};
export const kunstOf = (s: RunState): KunstStand => (s.kunst ??= { regal: [], gesehen: [], bekannt: [], stuecke: [] });

// ---------- Tones and what they like ----------

/** Tones awake in this ring (axis numbers). */
export const toene = (w: World, ring: number): number[] => w.axes.filter((a) => a.channel && !a.hidden && a.wakesAtRing <= ring).map((a) => a.index);
export const tonName = (s: RunState, ton: number | null): string => { const ch = ton === null ? null : s.world.axes[ton]?.channel; return ch ? CHANNEL_LABEL[ch] : "stumm"; };

/** The loudest awake tone of an essence; null when nothing speaks. On a tie the older axis wins. */
export function grundton(w: World, essence: readonly number[], ring: number): number | null {
  let best: number | null = null;
  for (const a of toene(w, ring)) if (essence[a] && (best === null || Math.abs(essence[a]!) > Math.abs(essence[best]!))) best = a;
  return best;
}
/** A bottle's tone. Bottles from older saves are looked up by brewing them once more on paper. */
export const tonVon = (s: RunState, p: Potion): number | null => (p.ton !== undefined ? p.ton : grundton(s.world, brew(s.world, p.exp, { ring: s.ring }).essence, s.ring));

/** The tones that can be heard in this ring: awake, and carried by some brew (the ring's laws can silence one). */
export const hoerbar = (s: RunState): number[] => { const da = klingendeToene(s); return toene(s.world, s.ring).filter((t) => da.has(t)); };
/** Which tones a tone may have feelings about: the first four care about each other, later ones about all awake by then. Too few left: about all. */
export function kreisVon(s: RunState, ton: number): number[] {
  const da = hoerbar(s).filter((x) => x !== ton), eigene = toene(s.world, Math.max(1, s.world.axes[ton]?.wakesAtRing ?? 1)), eng = da.filter((x) => eigene.includes(x));
  return eng.length >= 2 ? eng : da;
}

export type Neigung = { readonly mag: number; readonly meidet: number | null };
/**
 * The world's hidden rule: which tone each tone likes next to it, and which it shuns. Every tone has a fixed order of
 * all others; it likes the first one that can be heard and shuns the last. So when a new ring's laws silence a tone,
 * whoever liked it turns to the next one, and every bottle can always ripen. Never shown as such.
 */
export function neigungen(s: RunState): ReadonlyMap<number, Neigung> {
  const w = s.world, rng = stream(w.seed, "neigungen"), out = new Map<number, Neigung>();
  // The first four like each other in a circle, so at the start each tone is liked by exactly one of them
  const erste = rng.shuffle([...toene(w, 1)]);
  for (const t of toene(w, 9)) {
    const i = erste.indexOf(t), folge = i < 0 ? null : erste[(i + 1) % erste.length]!;
    const rang = [...(folge === null ? [] : [folge]), ...rng.shuffle(toene(w, 9).filter((x) => x !== t && x !== folge))];
    const kreis = kreisVon(s, t), da = rang.filter((x) => kreis.includes(x));
    if (da.length) out.set(t, { mag: da[0]!, meidet: da.length > 1 ? da.at(-1)! : null });
  }
  return out;
}
const wert = (n: Neigung | undefined, nachbar: number | null): number => (!n || nachbar === null ? 0 : nachbar === n.mag ? 1 : nachbar === n.meidet ? -1 : 0);

/** All preferences of a tone that fit everything the keeper has seen. */
export function moeglich(s: RunState, ton: number): Neigung[] {
  const andere = kreisVon(s, ton), gesehen = kunstOf(s).gesehen.filter((b) => b.ton === ton);
  const alle: Neigung[] = andere.length === 1 ? [{ mag: andere[0]!, meidet: null }] : andere.flatMap((mag) => andere.filter((x) => x !== mag).map((meidet) => ({ mag, meidet })));
  return alle.filter((n) => gesehen.every((b) => wert(n, b.links) + wert(n, b.rechts) === b.summe));
}
/** What the keeper can be sure of about `ton` beside `nachbar`: 1 likes, -1 shuns, 0 does not care, null not known yet. */
export function wissen(s: RunState, ton: number | null, nachbar: number | null): number | null {
  if (ton === null || nachbar === null || ton === nachbar) return 0;
  const werte = new Set(moeglich(s, ton).map((n) => wert(n, nachbar)));
  return werte.size === 1 ? [...werte][0]! : null;
}
/** Remembers what was seen (once each) and pays when a tone is fully understood. Returns the tones understood just now. */
function merke(s: RunState, b: Beobachtung): number[] {
  const k = kunstOf(s), gleich = (x: Beobachtung) => x.ton === b.ton && ((x.links === b.links && x.rechts === b.rechts) || (x.links === b.rechts && x.rechts === b.links));
  if (!k.gesehen.some(gleich)) k.gesehen.push(b);
  if (k.bekannt.includes(b.ton)) return [];
  const m = moeglich(s, b.ton);
  if (m.length !== 1) return [];
  k.bekannt.push(b.ton);
  s.coins += K.tonMuenzen;
  log(s, `Verstanden: ${tonName(s, b.ton)} reift neben ${tonName(s, m[0]!.mag)}${m[0]!.meidet === null ? "" : ` und leidet neben ${tonName(s, m[0]!.meidet)}`} (+${K.tonMuenzen} Münzen).`, "win");
  s.achievements.push("ton");
  return [b.ton];
}

/** When a new ring's laws change what a tone likes, everything noted about it is void. Says so, once. */
function pruefeToene(s: RunState): string[] {
  const k = kunstOf(s), neu = [...neigungen(s)].filter(([t]) => toene(s.world, s.ring).includes(t)).map(([t, n]) => [t, n.mag, n.meidet] as const), out: string[] = [];
  for (const [t, mag, meidet] of neu) {
    const alt = k.regeln?.find((x) => x[0] === t);
    if (!alt || (alt[1] === mag && alt[2] === meidet)) continue;
    const kannte = k.gesehen.some((b) => b.ton === t);
    k.gesehen = k.gesehen.filter((b) => b.ton !== t);
    k.bekannt = k.bekannt.filter((x) => x !== t);
    if (kannte) out.push(`Der neue Ring hat etwas verschoben: ${tonName(s, t)} verträgt sich nicht mehr mit denselben Nachbarn wie früher.`);
  }
  k.regeln = neu;
  for (const t of out) log(s, t, "info");
  return out;
}

// ---------- Ripening ----------

export const REIFE_NAME = ["jung", "gereift", "edel"] as const;
export const reifeStufe = (p: Pick<Potion, "reife">): number => K.reifAb.filter((n) => (p.reife ?? 0) >= n).length;
/** Points to the next stage, or null at the best. */
export const reifeFehlt = (p: Potion): number | null => { const n = K.reifAb.find((x) => (p.reife ?? 0) < x); return n === undefined ? null : n - (p.reife ?? 0); };

/** The same bottle with these ripening points: its strength follows from the strength it was brewed with. */
export function mitReife(p: Potion, punkte: number): Potion {
  const reife = Math.max(0, Math.min(K.reifAb.at(-1)!, punkte)), basis = p.basis ?? p.potency;
  const plus = K.reifStaerke * reifeStufe({ reife });
  const stark = (n: number) => Math.max(n, Math.min(K.staerkeMax, n + plus));
  return { ...p, reife, basis, potency: p.effect ? stark(basis) : 0, ...(p.zweit ? { zweit: { ...p.zweit, potency: stark(p.zweit.basis) } } : {}) };
}

/** A plant that has bloomed in the fog gives riper bottles (from ring 1 on): points the new bottle starts with. */
export const bluetenReife = (s: RunState, steps: readonly Pick<Step, "material">[]): number =>
  s.ring < 1 ? 0 : Math.min(K.blueteReifeMax, K.blueteReife * Math.max(0, ...steps.map((x) => bluetenVon(s, x.material))));

export const regalPlaetze = (s: RunState): number => K.plaetze + (kunstKann(s, "stimmen") ? K.regalPlus : 0);
/** The shelf, always as long as it is now. */
export function regal(s: RunState): (Potion | null)[] {
  const k = kunstOf(s);
  while (k.regal.length < regalPlaetze(s)) k.regal.push(null);
  return k.regal;
}
export function stelleInsRegal(s: RunState, potionId: number, platz?: number): boolean {
  if (s.lost || s.ring < 1) return false;
  const r = regal(s), i = platz ?? r.indexOf(null), p = s.potions.find((x) => x.id === potionId);
  if (!p || i < 0 || i >= r.length || r[i]) return false;
  s.potions = s.potions.filter((x) => x !== p);
  r[i] = p.ton === undefined ? { ...p, ton: tonVon(s, p) } : p;
  return true;
}
export function nimmAusRegal(s: RunState, platz: number): Potion | null {
  const r = regal(s), p = r[platz] ?? null;
  if (!p) return null;
  r[platz] = null;
  s.potions.push(p);
  return p;
}
/** Swaps two neighbouring places (also with an empty one). */
export function tausche(s: RunState, platz: number, richtung: -1 | 1): boolean {
  const r = regal(s), j = platz + richtung;
  if (platz < 0 || j < 0 || platz >= r.length || j >= r.length) return false;
  [r[platz], r[j]] = [r[j]!, r[platz]!];
  return true;
}
const nachbarn = (s: RunState, i: number) => { const r = regal(s), t = (p: Potion | null | undefined) => (p ? tonVon(s, p) : null); return { links: t(r[i - 1]), rechts: t(r[i + 1]) }; };
/** What the keeper can foresee for a place tonight from what was seen so far; null = not certain. */
export function vorhersage(s: RunState, i: number): number | null {
  const p = regal(s)[i];
  if (!p) return null;
  const ton = tonVon(s, p), n = nachbarn(s, i);
  if (ton === null) return 0;
  const w = new Set(moeglich(s, ton).map((x) => wert(x, n.links) + wert(x, n.rechts)));
  return w.size === 1 ? [...w][0]! : null;
}

const fuelle = (t: string, f: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k: string) => f[k] ?? "");

/** The shelf's night. Returns lines for the morning report. */
export function kunstNacht(s: RunState): string[] {
  if (s.ring < 1) return [];
  const out: string[] = [...pruefeToene(s)], r = regal(s), regeln = neigungen(s), d = day(s), rng = stream(s.seed, `reife-${d}`);
  if (r.some(Boolean)) {
    const plan = r.map((p, i) => { const ton = p ? tonVon(s, p) : null, n = nachbarn(s, i); return { ton, ...n, summe: ton === null ? 0 : wert(regeln.get(ton), n.links) + wert(regeln.get(ton), n.rechts) }; });
    let reift = 0;
    const saetze: string[] = [];
    plan.forEach((x, i) => {
      const p = r[i];
      if (!p || !x.summe) return;
      const neu = mitReife(p, (p.reife ?? 0) + x.summe), vor = reifeStufe(p), nun = reifeStufe(neu);
      r[i] = neu;
      if (x.summe > 0) reift++;
      if (nun > vor) { zaehle(s, "gereift"); saetze.push(fuelle(rng.pick(KUNST_TEXT.nacht.stufe), { Flasche: p.name, Stufe: REIFE_NAME[nun]! })); s.achievements.push("reife"); }
      else if (x.summe < 0) saetze.push(fuelle(rng.pick(KUNST_TEXT.nacht.leidet), { Flasche: p.name }));
    });
    if (reift && !saetze.length) saetze.push(KUNST_TEXT.nacht.reift[0]!);
    for (const t of saetze) log(s, t, "info");
    out.push(...saetze);
    kunstOf(s).letzte = { tag: d, summen: plan.map((x, i) => (r[i] ? x.summe : null)) };
    // Only a bottle with at least one neighbour of another tone teaches something
    for (const x of plan) if (x.ton !== null && [x.links, x.rechts].some((n) => n !== null && n !== x.ton)) {
      const { ton, links, rechts, summe } = x;
      for (const t of merke(s, { ton, links, rechts, summe })) out.push(`Im Reiferegal verstanden: was ${tonName(s, t)} neben sich mag und was nicht.`);
    }
  }
  pruefeStuecke(s);
  return out;
}

// ---------- Two effects in one bottle ----------

/** The side of a bottle that has one of these effects (strongest demand first: the main effect), as a bottle of its own. Null if none has. */
export function seiteMit(p: Potion, wirkungen: readonly string[], staerke = 1): Potion | null {
  const eins = !!p.effect && wirkungen.includes(p.effect), zwei = !!p.zweit && wirkungen.includes(p.zweit.effect);
  const zweite = (): Potion => ({ ...p, effect: p.zweit!.effect, potency: p.zweit!.potency, sign: p.zweit!.sign });
  if (eins && (p.potency >= staerke || !zwei)) return p;
  return zwei ? zweite() : null;
}

export type MischErgebnis = "vereint" | "gleichgültig" | "verdorben";
/** Why these two cannot go into the Mischkelch, or null. */
export function mischHindernis(s: RunState, a: Potion | undefined, b: Potion | undefined): string | null {
  if (s.lost) return "Die Werkstatt ist verloren.";
  if (s.ring < K.mischenAbRing) return `Der Kelch hat einen Sprung. Hinter Ring ${K.mischenAbRing} gibt es jemanden, der so etwas flickt.`;
  if (!a || !b || a === b) return "Dafür brauchst du zwei Fläschchen.";
  if (!a.effect || !b.effect) return "Beide müssen ein Zeichen tragen.";
  if (a.zweit || b.zweit) return "Mehr als zwei Wirkungen hält kein Glas.";
  if (a.effect === b.effect) return "Beide tragen dasselbe Zeichen. Das gibt nur mehr vom Gleichen.";
  return null;
}
/**
 * Pours b into a. If a's tone likes b's tone, one bottle with both effects comes out. If it does not care, both stay as
 * they were. If it shuns it, b is spoilt and a loses its ripeness. Either way the keeper learns something about the tones.
 */
export function mische(s: RunState, aId: number, bId: number): { ok: boolean; text: string; art?: MischErgebnis; potion?: Potion } {
  const a = s.potions.find((x) => x.id === aId), b = s.potions.find((x) => x.id === bId), nein = mischHindernis(s, a, b);
  if (nein || !a || !b) return { ok: false, text: nein ?? "Das geht nicht." };
  const ta = tonVon(s, a), tb = tonVon(s, b), w = ta === null ? 0 : wert(neigungen(s).get(ta), tb);
  const ersetze = (neu: Potion) => { s.potions = s.potions.filter((x) => x !== b).map((x) => (x === a ? neu : x)); };
  let res: { ok: boolean; text: string; art: MischErgebnis; potion?: Potion };
  if (w > 0) {
    const jung: Potion = { ...a, ton: ta, zweit: { effect: b.effect!, basis: b.basis ?? b.potency, potency: b.potency, sign: b.sign },
      sides: [...new Set([...a.sides, ...b.sides])], tags: [...new Set([...a.tags, ...b.tags])] };
    // As ripe as the younger of the two
    const neu = mitReife(jung, Math.min(a.reife ?? 0, b.reife ?? 0));
    ersetze(neu);
    zaehle(s, "zweiklaenge");
    s.achievements.push("zweiklang");
    res = { ok: true, art: "vereint", potion: neu, text: `Zweiklang! ${a.name} trägt jetzt zwei Zeichen.` };
    log(s, res.text, "win");
  } else if (w < 0) {
    ersetze({ ...mitReife(a, 0), ton: ta });
    res = { ok: false, art: "verdorben", text: `Es zischt. ${b.name} ist verdorben${(a.reife ?? 0) > 0 ? `, und ${a.name} ist wieder jung` : ""}.` };
    log(s, res.text, "danger");
  } else res = { ok: false, art: "gleichgültig", text: "Sie liegen übereinander wie Öl und Wasser. Du gießt sie wieder auseinander, nichts ist verloren." };
  if (ta !== null && tb !== null && ta !== tb) merke(s, { ton: ta, links: tb, rechts: null, summe: w });
  advance(s, K.mischMinuten * SECONDS_PER_MINUTE, null);
  return res;
}

// ---------- Meisterstücke ----------

export type StueckDef = { readonly id: StueckId; readonly ring: number; readonly hilft: string; /** What stands on the wall once it is done (workshop atlas). */ readonly bild: string };
const mehr = (n: number, eins: string, viele: string) => (n === 1 ? eins : `${n} ${viele}`);
export const STUECKE: readonly StueckDef[] = [
  { id: "stimmen", ring: 1, hilft: `Das Reiferegal hat ${K.regalPlus} Plätze mehr.`, bild: "moebel_becher" },
  { id: "paar", ring: 1, hilft: `${K.freieProben === 1 ? "Einmal" : `${K.freieProben} Mal`} am Tag kostet eine Probe keine Zutaten.`, bild: "moebel_teekrug" },
  { id: "zweiklang", ring: 2, hilft: "Ein schwerer Fehlschlag frisst keinen Vorrat mehr.", bild: "moebel_teller" },
  { id: "edel", ring: 2, hilft: `Nebelzungen lassen ${mehr(K.glockeNaechte, "eine Nacht", "Nächte")} früher los.`, bild: "moebel_schluessel" },
  { id: "doppel", ring: 3, hilft: `Jede neue Laterne brennt ${mehr(K.dochtNaechte, "eine Nacht", "Nächte")} länger.`, bild: "moebel_kerze" },
  { id: "letztes", ring: 3, hilft: `Der Nebel weicht sofort um ${K.letztesNebel} Stufen mehr.`, bild: "moebel_spiegel" },
];
export const stueckDef = (id: StueckId): StueckDef => STUECKE.find((x) => x.id === id)!;
/** Is this Meisterstück finished (and its help at work)? */
export const kunstKann = (s: RunState, id: StueckId): boolean => !!s.kunst?.stuecke.some((x) => x.id === id && x.fertig !== undefined);
export const fertigeStuecke = (s: RunState): StueckId[] => (s.kunst?.stuecke ?? []).filter((x) => x.fertig !== undefined).map((x) => x.id);

/** Does a bottle fill this place? */
export function passtZu(s: RunState, will: Forderung, p: Potion): boolean {
  if (reifeStufe(p) < (will.stufe ?? 0)) return false;
  if (will.form && p.form !== will.form) return false;
  if (will.ton !== undefined && tonVon(s, p) !== will.ton) return false;
  if (will.zweit) return !!p.zweit && [[p.effect, p.zweit.effect], [p.zweit.effect, p.effect]].some(([x, y]) => x === will.wirkung && y === will.zweit);
  return !will.wirkung || !!seiteMit(p, [will.wirkung], will.staerke) && seiteMit(p, [will.wirkung], will.staerke)!.potency >= (will.staerke ?? 1);
}
/** A place in words, with the names of the effects (as the requests do). */
export function forderungText(s: RunState, w: Forderung): string {
  const was = w.zweit ? `Zweiklang aus ${EFFECTS[w.wirkung!].name} und ${EFFECTS[w.zweit].name}` : w.wirkung ? `${w.form ? `${FORM_NAME[w.form]}: ` : ""}${EFFECTS[w.wirkung].name}` : `Grundton ${tonName(s, w.ton ?? null)}`;
  return [was, w.stufe ? REIFE_NAME[w.stufe] : "", (w.staerke ?? 1) > 1 ? `mindestens ${POTENCY_LABEL[w.staerke!]}` : ""].filter(Boolean).join(", ");
}

/** Can this ring's brews fill the place (ripening aside, which every bottle can do)? */
export function erreichbar(s: RunState, w: Forderung): boolean {
  if (w.ton !== undefined) return hoerbar(s).includes(w.ton);
  const da = ringOutcomes(s);
  if (!w.zweit) return da.some((p) => p.effect === w.wirkung && p.potency >= (w.staerke ?? 1) && (!w.form || p.form === w.form));
  const regeln = neigungen(s), von = (e: EffectId) => new Set(da.filter((p) => p.effect === e).map((p) => p.ton ?? null));
  const a = von(w.wirkung!), b = von(w.zweit), geht = (x: ReadonlySet<number | null>, y: ReadonlySet<number | null>) => [...x].some((t) => t !== null && y.has(regeln.get(t)?.mag ?? -1));
  return geht(a, b) || geht(b, a);
}

/** What a new Meisterstück asks for: always read off brews that exist in this ring. */
function fordere(s: RunState, id: StueckId): Forderung[] {
  const rng = stream(s.seed, `stueck-${id}-${s.ring}`), da = ringOutcomes(s);
  const wirkungen = [...new Set(da.map((p) => p.effect!))].sort((a, b) => a.localeCompare(b));
  /** One effect: with a form and strength some brew really has. */
  const eine = (e: EffectId, stufe: number, mitForm: boolean): Forderung => {
    const p = rng.pick(da.filter((x) => x.effect === e));
    return { wirkung: e, stufe, ...(mitForm ? { form: p.form } : {}), staerke: Math.min(3, p.potency) };
  };
  const paare = rng.shuffle(wirkungen.flatMap((a, i) => wirkungen.slice(i + 1).map((b) => [a, b] as const))).filter(([wirkung, zweit]) => erreichbar(s, { wirkung, zweit }));
  const reihe = rng.shuffle([...wirkungen]);
  // Should a world know no pair at all, a very old bottle takes its place
  const paar = (n: number, stufe: number): Forderung => { const x = paare[n % Math.max(1, paare.length)]; return x ? { wirkung: x[0], zweit: x[1], stufe } : eine(reihe[n % reihe.length]!, 2, false); };
  switch (id) {
    case "stimmen": return rng.shuffle(hoerbar(s)).slice(0, 3).map((ton) => ({ ton, stufe: 1 }));
    case "paar": return [eine(reihe[0]!, 0, true), eine(reihe[1 % reihe.length]!, 1, false)];
    case "zweiklang": return [paar(0, 0)];
    case "edel": return [eine(reihe[0]!, 2, false), eine(reihe[1 % reihe.length]!, 1, true)];
    case "doppel": return [paar(0, 0), paar(1, 1)];
    case "letztes": return [paar(0, 2), eine(reihe[0]!, 2, false), { ton: rng.pick(hoerbar(s)), stufe: 2 }];
  }
}
/** Lays out the Meisterstücke of the open rings. When a ring's new laws take a brew away, the open places ask for something else. */
export function pruefeStuecke(s: RunState): StueckStand[] {
  const k = kunstOf(s);
  if (s.ring < 1 || k.geprueft === s.ring) return k.stuecke;
  k.geprueft = s.ring;
  for (const def of STUECKE.filter((d) => d.ring <= s.ring)) {
    const da = k.stuecke.find((x) => x.id === def.id);
    if (!da) { k.stuecke.push({ id: def.id, plaetze: fordere(s, def.id).map((will) => ({ will })) }); continue; }
    if (da.fertig !== undefined || da.plaetze.every((p) => p.voll || erreichbar(s, p.will))) continue;
    const neu = fordere(s, def.id);
    da.plaetze = da.plaetze.map((p, i) => (p.voll || erreichbar(s, p.will) ? p : { will: neu[i] ?? neu[0]! }));
    log(s, `Die Schrift auf „${KUNST_TEXT.stuecke[def.id].name}“ hat sich geändert. Der neue Ring hat ihr etwas weggenommen.`, "info");
  }
  return k.stuecke;
}

/** Puts a bottle into a place of a Meisterstück. A bottle that does not fit is kept. */
export function legeEin(s: RunState, id: StueckId, platz: number, potionId: number): { ok: boolean; text: string; fertig?: boolean } {
  const st = pruefeStuecke(s).find((x) => x.id === id), ort = st?.plaetze[platz], p = s.potions.find((x) => x.id === potionId);
  if (s.lost || !st || st.fertig !== undefined || !ort || ort.voll || !p) return { ok: false, text: "Das geht nicht." };
  if (!passtZu(s, ort.will, p)) return { ok: false, text: "Es passt nicht. Das Fläschchen behältst du." };
  s.potions = s.potions.filter((x) => x !== p);
  zaehle(s, "potionsUsed");
  ort.voll = p.name;
  const neu = [ort.will.wirkung, ort.will.zweit].filter((e): e is EffectId => !!e && !s.knownEffects.includes(e));
  s.knownEffects.push(...neu);
  const name = KUNST_TEXT.stuecke[id].name, gelernt = neu.length ? ` Du weißt jetzt, was sein Zeichen bedeutet: ${neu.map((e) => EFFECTS[e].name).join(", ")}.` : "";
  if (st.plaetze.some((x) => !x.voll)) return { ok: true, text: `${p.name} sitzt.${gelernt}` };
  st.fertig = day(s);
  const def = stueckDef(id), muenzen = K.stueckMuenzen[def.ring] ?? 0, nebel = (K.stueckNebel[def.ring] ?? 0) + (id === "letztes" ? K.letztesNebel : 0);
  s.coins += muenzen;
  s.fog = Math.max(0, s.fog - nebel);
  zaehle(s, "meisterstuecke");
  tat(s, null, "stueck", "meister", 1);
  s.achievements.push("meisterstueck");
  log(s, `Meisterstück: ${name}. ${KUNST_TEXT.stuecke[id].fertig} ${def.hilft} (+${muenzen} Münzen, Nebel −${nebel})`, "win");
  return { ok: true, fertig: true, text: `Meisterstück: ${name}! ${def.hilft}${gelernt}` };
}

/** Free tries left today (Zwillingsglas). */
export function freieProben(s: RunState): number {
  if (!kunstKann(s, "paar")) return 0;
  const p = kunstOf(s).proben;
  return Math.max(0, K.freieProben - (p?.tag === day(s) ? p.n : 0));
}
export function nutzeFreieProbe(s: RunState): boolean {
  const rest = freieProben(s);
  if (rest > 0) kunstOf(s).proben = { tag: day(s), n: K.freieProben - rest + 1 };
  return rest > 0;
}

// ---------- Practised recipes ----------

export const UEBUNG_NAME = ["neu", "geläufig", "sicher", "im Schlaf"] as const;
export const UEBUNG_TEXT = [
  "", `Jedes Mal ${K.uebungMinuten} Minuten schneller.`, `Im Kessel ab ${K.gratisAb} Portionen ${mehr(K.gratis, "ein Fläschchen", "Fläschchen")} gratis dazu.`, "Jedes Fläschchen kommt schon ein wenig gereift aus dem Glas.",
] as const;
/** How well a recipe is known by hand (0 to 3). Counts from the first brew, helps from ring 1 on. */
export const uebung = (s: RunState, r: Recipe | null | undefined): number => (!r || s.ring < 1 ? 0 : K.uebungAb.filter((n) => (r.gebraut ?? 0) >= n).length);
export const rezeptZu = (s: RunState, x: { steps: readonly Step[]; vessel: string; heat?: Heat }): Recipe | null => { const k = schluessel(x.steps, x.vessel, x.heat ?? "none"); return s.recipes.find((r) => schluessel(r.steps, r.vessel, r.heat) === k) ?? null; };
/** Bottles a kettle batch gives on top. */
export const mitGratis = (s: RunState, r: Recipe, n: number): number => (uebung(s, r) >= 2 && n >= K.gratisAb ? K.gratis : 0);
/** Counts bottles made by a recipe and says so when it reaches the next stage. */
export function uebe(s: RunState, r: Recipe | null, n: number): void {
  if (!r || n < 1) return;
  const vor = uebung(s, r);
  r.gebraut = (r.gebraut ?? 0) + n;
  const nun = uebung(s, r);
  if (nun > vor) { log(s, `${r.name} geht dir jetzt leichter von der Hand: ${UEBUNG_NAME[nun]}. ${UEBUNG_TEXT[nun]}`, "win"); s.achievements.push("uebung"); }
}
