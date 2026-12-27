// Gerede: what the village believes, and how it gets from one head into the next (docs/GEREDE.md).
//
// A piece of talk is about one subject and has two sides, fear and courage. Everybody who holds it believes it with a
// strength from 1 to 3 (below zero: fear). At dusk each of them tells one more person: the closest who does not think so
// yet. How it arrives depends on who tells it: some say it as it was, some make it bigger, some leave half away, some
// turn it round. Those ways of telling are dealt anew in every world, and the keeper finds them out by watching.
// Two opposite beliefs cancel each other. After some days everybody has forgotten it, so nothing here can get stuck.
//
// Nothing here gates a request, a lamp or a ring, and fear never takes a number below 1 or costs a house or a person.
import TEXTE from "../../content/dorf/gerede.json" with { type: "json" };
import type { Domain, Effect } from "../dorf/vocab.ts";
import { stream } from "../magic/index.ts";
import type { GameContent, Villager } from "./content.ts";
import { istNeu } from "./einfuehrung.ts";
import { ruht } from "./folgen.ts";
import { GEREDE_WERTE as W, THEMA_VON, THEMEN, istBrauch, redeStufe, stufe, type Stufe, type ThemaId } from "./gerede-werte.ts";
import { umstaendeOf } from "./umstand.ts";
import type { Antwort } from "./gespraech.ts";
import { day, log, villagerOf, type Potion, type RunState } from "./run.ts";
import { zaehle, zaehlerOf } from "./statistik.ts";

export type Art = "treu" | "laut" | "leise" | "dreht";
export type Anlass = keyof typeof TEXTE.anlass;
type ThemaText = { name: string; angst: string[]; mut: string[]; wirkt: Record<string, string>; brauch: { name: string; text: string }; beweis: Effect[]; gezeigt: string; /** The person it is about says it from their side. */ selbst?: Record<string, { angst: string[]; mut: string[] }> };

/** What one person holds: strength (below 0: fear), until which day, from whom ("du": the keeper's word, "tat": what the keeper did; missing: it began here). */
export type Glaube = { w: number; bis: number; von?: string };
/** One telling: what the teller believed, and what arrived. */
export type Wort = { readonly tag: number; readonly von: string; readonly an: string; readonly rein: number; readonly raus: number; gesehen?: boolean };
export type Runde = {
  readonly seit: number;
  /** Last day on which it was fed: when it began, and whenever the keeper added a word. */
  frisch?: number;
  readonly anlass: Anlass; readonly quelle: string;
  glaube: Record<string, Glaube>;
  /** Who has heard enough of it, until which day. */
  satt: Record<string, number>;
  worte: Wort[];
  /** Whose belief the keeper knows. */
  gewusst: string[];
  /** Asked about it, or seen: the keeper knows where it began. */
  quelleBekannt?: boolean;
};
/** Something the keeper did, or left undone: who saw it best, and what it says about a subject. */
export type Tat = { readonly tag: number; readonly anlass: Anlass; readonly t: ThemaId; readonly seite: 1 | -1; readonly wer?: string };
export type GeredeStand = {
  /** Next day on which something new can start. */
  ab: number;
  runden: Partial<Record<ThemaId, Runde>>;
  brauch: ThemaId[];
  /** Mornings in a row with full courage. */
  reif: Partial<Record<ThemaId, number>>;
  /** Subjects the keeper has heard of, and whose way of telling they know. */
  bekannt: ThemaId[]; arten: string[];
  wort: { tag: number; n: number };
  /** Deeds nobody talks about yet (tat): a morning may pick one up. */
  taten?: Tat[];
  /** Counters of the last morning, to see what happened since. */
  vorher: Record<string, number>;
  /** The introduction was given. */
  erklaert?: boolean;
};

const T = TEXTE.themen as unknown as Record<ThemaId, ThemaText>;
const vorname = (c: GameContent, id: string) => villagerOf(c, id)?.name.split(" ")[0] ?? "Jemand";
const mit = (text: string, name: string) => text.replaceAll("{Name}", name);
export const themaText = (t: ThemaId): ThemaText => T[t];
/** The sentence for how much someone believes it; `wer`: who says it (the one it is about says it differently, `selbst`). */
export const satz = (t: ThemaId, w: number, wer?: string): string => {
  const x = (wer && T[t].selbst?.[wer]) || T[t];
  return (w < 0 ? x.angst : x.mut)[Math.min(3, Math.max(1, Math.abs(w))) - 1]!;
};
export const wirktText = (s: RunState, t: ThemaId): string => {
  const n = redeStufe(s, t);
  return n === 0 || (istBrauch(s, t) && n < 0) ? "" : T[t].wirkt[String(n)]!;
};

const neuerStand = (): GeredeStand => ({ ab: 0, runden: {}, brauch: [], reif: {}, bekannt: [], arten: [], wort: { tag: 0, n: 0 }, vorher: {} });
const stand = (s: RunState): GeredeStand => (s.gerede ??= neuerStand());
/** Only what is going round now, in a fixed order. */
export const laufend = (s: RunState): { t: ThemaId; r: Runde }[] => (W.an ? THEMEN.flatMap((t) => { const r = s.gerede?.runden[t]; return r ? [{ t, r }] : []; }) : []);
const da = (s: RunState, id: string) => s.villagers.some((v) => v.id === id && !v.lost);

// ---------- How people tell things ----------

/** Dealt per world: every four people in a row hold one of each kind, so every world has someone to use. */
export function artVon(s: RunState, c: GameContent, id: string): Art {
  const i = c.villagers.findIndex((v) => v.id === id), reihe = c.villagers.map((v) => v.ring).map((r, j) => ({ r, j })).sort((a, b) => a.r - b.r || a.j - b.j);
  const platz = reihe.findIndex((x) => x.j === i);
  return stream(s.seed, `erzaehlt-${Math.floor(platz / 4)}`).shuffle(["treu", "laut", "leise", "dreht"] as Art[])[Math.max(0, platz) % 4]!;
}
/** What arrives when somebody with this way of telling passes on `w` (0: nothing). */
export function weiter(art: Art, w: number): number {
  const n = Math.abs(w), v = Math.sign(w);
  return art === "laut" ? v * Math.min(3, n + 1) : art === "leise" ? v * (n - 1) || 0 : art === "dreht" ? -w : w;
}
/** Hearing `neu` while believing `alt`: the opposite is weighed against it, the same again changes nothing. */
const gehoert = (alt: number, neu: number) => (Math.sign(alt) === Math.sign(neu) ? alt : alt + neu);

/** Whom somebody talks to, closest first. Nobody carries tales to an enemy. */
export const vertraute = (s: RunState, v: Villager): string[] =>
  v.bonds.map((b, i) => ({ b, i })).filter(({ b }) => b.kind !== "feud" && da(s, b.to)).sort((a, b) => b.b.strength - a.b.strength || a.i - b.i).map(({ b }) => b.to);

// ---------- Dusk: the words fly ----------

/** Who tells whom this evening, if nothing changes until then. Also the forecast in the book. */
export function abend(s: RunState, c: GameContent, t: ThemaId): Wort[] {
  const r = s.gerede?.runden[t], tag = day(s), out: Wort[] = [], dran = new Set<string>();
  // Old news is told no more, so everything ends, even where fear and courage would chase each other for ever
  if (!r || tag - (r.frisch ?? r.seit) >= W.neuigkeit) return out;
  // The most convinced speak first
  const wer = s.villagers.filter((v) => !v.lost && !ruht(s, v.id) && r.glaube[v.id]).sort((a, b) => Math.abs(r.glaube[b.id]!.w) - Math.abs(r.glaube[a.id]!.w));
  for (const vs of wer) {
    const v = villagerOf(c, vs.id), rein = r.glaube[vs.id]!.w, raus = v ? weiter(artVon(s, c, v.id), rein) : 0;
    if (!v || !raus) continue;
    const an = vertraute(s, v).find((id) => !dran.has(id) && Math.sign(r.glaube[id]?.w ?? 0) !== Math.sign(raus) && (r.glaube[id] || (r.satt[id] ?? 0) < tag));
    if (!an) continue;
    dran.add(an);
    out.push({ tag, von: v.id, an, rein, raus });
  }
  return out;
}

/** At dusk everybody tells one more person (run.ts onPhase). */
export function geredeAbend(s: RunState, c: GameContent | null): void {
  if (!W.an || !c) return;
  for (const { t, r } of laufend(s)) {
    // Everything is said at the same time: first who says what, then what it does
    const worte = abend(s, c, t);
    for (const w of worte) setze(s, r, w.an, gehoert(r.glaube[w.an]?.w ?? 0, w.raus), w.von);
    r.worte = [...r.worte.filter((w) => w.tag > day(s) - W.haelt), ...worte];
  }
}

function setze(s: RunState, r: Runde, id: string, w: number, von?: string) {
  if (!w) { delete r.glaube[id]; r.gewusst = r.gewusst.filter((x) => x !== id); return; }
  r.glaube[id] = { w: Math.max(-3, Math.min(3, w)), bis: day(s) + W.haelt, ...(von ? { von } : {}) };
  // Known is only what the keeper saw or heard; a new belief has to be looked at again
  r.gewusst = r.gewusst.filter((x) => x !== id);
}

// ---------- Dawn: things are forgotten, things begin ----------

/** What the night knows that could set tongues wagging (run.ts resolveNight). */
export type Nachtlage = { readonly knall: number; readonly gerufen: number; readonly hielten: number; readonly flackerten: number; readonly fort: number; readonly neu: number; readonly ring: boolean };
type Grund = { anlass: Anlass; t: ThemaId; seite: 1 | -1; wer?: string };

function gruende(s: RunState, n: Nachtlage): Grund[] {
  const g = stand(s), d = day(s), z = zaehlerOf(s), out: Grund[] = [];
  const mehr = (k: string, jetzt: number) => { const alt = g.vorher[k] ?? 0; g.vorher[k] = jetzt; return jetzt > alt; };
  if (n.knall) out.push({ anlass: "knall", t: "flaschen", seite: -1 }, { anlass: "knall", t: "meister", seite: -1 });
  if (n.gerufen) out.push({ anlass: "gerufen", t: "glocke", seite: -1 });
  if (n.fort) out.push({ anlass: "fort", t: "zuviel", seite: -1 });
  if (n.neu) out.push({ anlass: "neu", t: "zuviel", seite: -1 });
  if (n.ring) out.push({ anlass: "ring", t: "pfade", seite: 1 });
  if (n.flackerten) out.push({ anlass: "geflackert", t: "laternen", seite: -1 });
  else if (n.hielten) out.push({ anlass: "gehalten", t: "laternen", seite: 1 });
  if ((s as { nebel?: { zungen?: { ort: string }[] } }).nebel?.zungen?.some((x) => x.ort === "brunnen")) out.push({ anlass: "zunge", t: "brunnen", seite: -1 });
  if (mehr("won", z.fightsWon ?? 0)) out.push({ anlass: "sieg", t: "pfade", seite: 1 });
  if (mehr("fled", (z.fightsFled ?? 0) + (z.fightsLost ?? 0))) out.push({ anlass: "flucht", t: "pfade", seite: -1 });
  if (mehr("ernte", z.ernten ?? 0)) out.push({ anlass: "ernte", t: "beete", seite: 1 }, { anlass: "ernte", t: "beete", seite: -1 });
  if (mehr("verkauft", z.verkauft ?? 0)) out.push({ anlass: "verkauft", t: "kraemer", seite: -1 });
  if (mehr("geweckt", z.geweckt ?? 0)) out.push({ anlass: "geweckt", t: "glocke", seite: 1 });
  // A run's circumstances are the first thing people talk about (umstand.ts)
  if (!g.bekannt.length) for (const u of umstaendeOf(s)) out.push({ anlass: "umstand", ...u.gerede });
  // Deeds of the last days, the one who saw it first of all
  g.taten = (g.taten ?? []).filter((x) => d - x.tag <= W.tatTage);
  for (const x of g.taten) out.push({ anlass: x.anlass, t: x.t, seite: x.seite, ...(x.wer && da(s, x.wer) ? { wer: x.wer } : {}) });
  return out;
}

/** The subject a request belongs to: helping somebody with the well makes them talk about the well. */
export const themaVon = (domain: Domain): ThemaId => THEMA_VON[domain] ?? "flaschen";

/**
 * The keeper did something people see (or let somebody down). If the village already talks about that subject, whoever it
 * concerns thinks differently at once, as after a word of weight W.tat; else a coming morning may start to talk about it.
 * Costs none of the day's words. Returns a line on what they think now, or null.
 */
export function tat(s: RunState, c: GameContent | null, anlass: Anlass, t: ThemaId, seite: 1 | -1, wer?: string): string | null {
  if (!W.an || s.lost || istNeu(s)) return null;
  const g = stand(s), r = g.runden[t];
  if (!r) { (g.taten ??= []).push({ tag: day(s), anlass, t, seite, ...(wer ? { wer } : {}) }); return null; }
  // Without a witness: somebody who thinks the opposite, else anybody
  const wach = s.villagers.filter((v) => !v.lost && !ruht(s, v.id)), gegner = wach.filter((v) => Math.sign(r.glaube[v.id]?.w ?? 0) === -seite);
  const id = wer ?? (wach.length ? stream(s.seed, `tat-${t}-${s.nextId}-${Math.floor(s.time)}`).pick(gegner.length ? gegner : wach).id : undefined);
  if (!id || !da(s, id)) return null;
  const alt = r.glaube[id]?.w ?? 0, nun = Math.max(-3, Math.min(3, alt + seite * W.tat));
  if (nun === alt) return null;
  if (seite > 0) r.frisch = day(s);
  setze(s, r, id, nun, "tat");
  if (nun) r.gewusst.push(id);
  if (!Object.keys(r.glaube).length) delete g.runden[t];
  const name = c ? vorname(c, id) : null;
  return !name ? null : nun ? `(${name} glaubt jetzt: „${satz(t, nun)}“)` : `(${name} glaubt nicht mehr, was man sich über „${T[t].name}“ erzählt.)`;
}

/** After the night (run.ts): old talk dies down, customs settle, something new may begin. Lines for the morning report. */
export function geredeMorgen(s: RunState, c: GameContent, n: Nachtlage): string[] {
  if (!W.an || s.lost) return [];
  const g = stand(s), d = day(s), out: string[] = [];
  const sagen = (text: string, kind: "win" | "fog" | "voice") => { out.push(text); log(s, text, kind); };
  for (const { t, r } of laufend(s)) {
    for (const [id, x] of Object.entries(r.glaube)) if (x.bis <= d || !da(s, id)) { delete r.glaube[id]; r.satt[id] = d + W.satt; }
    const jetzt = redeStufe(s, t);
    if (jetzt === 2 && !g.brauch.includes(t)) {
      g.reif[t] = (g.reif[t] ?? 0) + 1;
      if (g.reif[t]! >= W.brauchNaechte) {
        g.brauch.push(t);
        delete g.reif[t];
        s.achievements.push("brauch");
        sagen(`Neuer Brauch in Letzthof: ${T[t].brauch.name}. ${T[t].brauch.text} (Bleibt für diese Welt.)`, "win");
      }
    } else if (jetzt !== 2) delete g.reif[t];
    if (!Object.keys(r.glaube).length) { delete g.runden[t]; sagen(`Über „${T[t].name}“ redet keiner mehr.`, "voice"); }
  }
  const alle = gruende(s, n);
  if (istNeu(s) || d < W.abTag || d < g.ab || laufend(s).length >= W.zugleich) return out;
  const rng = stream(s.seed, `gerede-${d}`);
  const frei = alle.filter((x) => !g.runden[x.t] && !(x.seite < 0 && g.brauch.includes(x.t)));
  let grund: Grund | null = frei.length ? rng.pick(frei) : null;
  if (!grund && rng.chance(W.grundlos)) {
    const still = THEMEN.filter((t) => !g.runden[t] && !g.brauch.includes(t));
    if (still.length) grund = { anlass: "traum", t: rng.pick(still), seite: -1 };
  }
  if (!grund) return out;
  // Dreams come to those the fog has touched; the rest starts with anybody who is up and about
  const wach = s.villagers.filter((v) => !v.lost && !ruht(s, v.id) && villagerOf(c, v.id));
  const nah = grund.anlass === "traum" ? wach.filter((v) => ["drawn", "touched", "afraid"].includes(villagerOf(c, v.id)!.fog)) : [];
  if (!wach.length) return out;
  const wer = grund.wer ?? rng.pick(nah.length ? nah : wach).id;
  beginne(s, grund.t, grund.anlass, wer, grund.seite * W.start);
  g.taten = (g.taten ?? []).filter((x) => x.t !== grund.t);
  g.ab = d + W.pause;
  sagen(`Im Dorf geht etwas um: „${satz(grund.t, grund.seite * W.start)}“`, grund.seite < 0 ? "fog" : "voice");
  if (!g.erklaert) {
    g.erklaert = true;
    out.push("(Wer es glaubt, um den kreist eine Motte: grau für Angst, hell für Mut. In der Dämmerung fliegen die Worte von einem zum andern. Glauben es genug, verändert es das Dorf. Du kannst mitreden: im Gespräch und im Buch Leute (L), Seite „Gerede“.)");
  }
  return out;
}

function beginne(s: RunState, t: ThemaId, anlass: Anlass, wer: string, w: number, von?: string): Runde {
  const g = stand(s), r: Runde = { seit: day(s), anlass, quelle: wer, glaube: {}, satt: {}, worte: [], gewusst: [] };
  g.runden[t] = r;
  if (!g.bekannt.includes(t)) g.bekannt.push(t);
  setze(s, r, wer, w, von);
  return r;
}

// ---------- What the keeper sees ----------

/** Knows what they believe and what came out of their mouth: then the keeper knows how they tell things. */
function lerneArten(s: RunState, c: GameContent, r: Runde): string[] {
  const g = stand(s), out: string[] = [];
  for (const w of r.worte) {
    if (!w.gesehen || !r.gewusst.includes(w.von) || g.arten.includes(w.von)) continue;
    // At full strength bigger looks the same as before, so it proves nothing
    const art = artVon(s, c, w.von);
    if ((art === "laut" || art === "treu") && Math.abs(w.rein) >= 3) continue;
    g.arten.push(w.von);
    const text = mit(TEXTE.arten[art].text, vorname(c, w.von));
    log(s, text, "win");
    out.push(text);
  }
  return out;
}

/** The keeper stands near: what this person believes shows on their face (szene.ts). Returns what it taught. */
export function geredeSehen(s: RunState, c: GameContent, id: string): string[] {
  const out: string[] = [];
  for (const { r } of laufend(s)) if (r.glaube[id] && !r.gewusst.includes(id)) { r.gewusst.push(id); out.push(...lerneArten(s, c, r)); }
  return out;
}

/** The keeper watched a word fly from one to the other. */
export function wortGesehen(s: RunState, c: GameContent, t: ThemaId, w: { tag: number; von: string; an: string }): string[] {
  const r = s.gerede?.runden[t], x = r?.worte.find((y) => y.tag === w.tag && y.von === w.von && y.an === w.an);
  if (!r || !x || x.gesehen) return [];
  x.gesehen = true;
  // Whoever says it believes it
  if (r.glaube[w.von]) r.gewusst = [...new Set([...r.gewusst, w.von])];
  return lerneArten(s, c, r);
}

export const artBekannt = (s: RunState, c: GameContent, id: string): Art | null => (W.an && s.gerede?.arten.includes(id) ? artVon(s, c, id) : null);
export const artName = (a: Art): string => TEXTE.arten[a].name;
/** Whom somebody will talk to is known from gossip about them (gespraech.ts) or from having seen them do it. */
export const bandBekannt = (s: RunState, von: string, an: string): boolean =>
  !!s.leute?.[von]?.gehoert?.includes(`bond:${an}`) || laufend(s).some(({ r }) => r.worte.some((w) => w.gesehen && w.von === von && w.an === an));

// ---------- Talking to people ----------

export const worteUebrig = (s: RunState): number => Math.max(0, W.worteProTag - (s.gerede?.wort.tag === day(s) ? s.gerede.wort.n : 0));
/** How much the keeper's word weighs with this person (0: they do not listen). */
export const gewicht = (s: RunState, id: string): number => { const v = s.villagers.find((x) => x.id === id); return v ? W.gewichtAb.filter((ab) => v.trust >= ab).length : 0; };
export const glaubt = (s: RunState, t: ThemaId, id: string): number => s.gerede?.runden[t]?.glaube[id]?.w ?? 0;
/** Subjects the keeper can speak about. */
export const gespraechsstoff = (s: RunState): ThemaId[] => (W.an ? THEMEN.filter((t) => s.gerede?.bekannt.includes(t)) : []);

/** "Wo hast du das her?": who told them, or why it began with them. */
export function woher(s: RunState, c: GameContent, id: string, t: ThemaId): Antwort {
  const r = s.gerede?.runden[t], x = r?.glaube[id], name = vorname(c, id);
  if (!r || !x) return { zeilen: [`${name} redet nicht mehr davon.`], kind: "info" };
  r.gewusst = [...new Set([...r.gewusst, id])];
  const zeilen = [`„${satz(t, x.w, id)}“`];
  if (x.von === "du") zeilen.push(`„${TEXTE.anlass.du}“`);
  else if (x.von === "tat") zeilen.push(`„${TEXTE.anlass.tat}“`);
  else if (!x.von) {
    r.quelleBekannt = true;
    zeilen.push(`„${TEXTE.anlass[r.anlass]}“`, `(Hier hat es angefangen: bei ${name}.)`);
  } else {
    const w = [...r.worte].reverse().find((y) => y.an === id && y.von === x.von);
    zeilen.push(`„Hab ich von ${vorname(c, x.von)}.“`);
    if (w) { w.gesehen = true; if (w.raus !== x.w) zeilen.push(`(${vorname(c, x.von)} hat gesagt: „${satz(t, w.raus, x.von)}“)`); }
  }
  zeilen.push(...lerneArten(s, c, r).map((z) => `(${z})`));
  return { zeilen, kind: "voice" };
}

/** The keeper's own word: courage (1) or fear (-1). Weighs as much as they trust the keeper; a proof weighs 3. */
export function sagen(s: RunState, c: GameContent, id: string, t: ThemaId, seite: 1 | -1, beweis?: Potion): Antwort {
  const nein = (text: string): Antwort => ({ zeilen: [text], kind: "info" });
  const name = vorname(c, id), n = beweis ? 3 : gewicht(s, id), g = stand(s);
  if (!W.an || !da(s, id) || !g.bekannt.includes(t)) return nein("Darüber gibt es gerade nichts zu sagen.");
  if (!worteUebrig(s)) return nein("Für heute hast du genug geredet.");
  if (!n) return nein(`${name} hört dir nicht zu.`);
  if (beweis && !beweise(s, t).includes(beweis)) return nein("Das beweist hier nichts.");
  const alt = glaubt(s, t, id);
  if (Math.sign(alt) === seite && Math.abs(alt) >= 3) return nein(`${name} glaubt das schon, so fest es geht.`);
  g.wort = { tag: day(s), n: (g.wort.tag === day(s) ? g.wort.n : 0) + 1 };
  const zeilen: string[] = [];
  if (beweis) {
    s.potions = s.potions.filter((p) => p !== beweis);
    zaehle(s, "potionsUsed");
    zeilen.push(mit(T[t].gezeigt, name));
  }
  // The keeper's word adds to what they think already, on either side
  const nun = Math.max(-3, Math.min(3, alt + seite * n));
  const r = g.runden[t] ?? (nun ? beginne(s, t, "du", id, nun, "du") : null);
  if (r) {
    r.frisch = day(s);
    setze(s, r, id, nun, "du");
    if (nun) r.gewusst.push(id);
    if (!Object.keys(r.glaube).length) delete g.runden[t];
  }
  const rng = stream(s.seed, `gerede-wort-${day(s)}-${g.wort.n}-${id}`);
  zeilen.push(mit(rng.pick(nun === 0 ? TEXTE.hoert.ruhe : nun < 0 ? TEXTE.hoert.angst : TEXTE.hoert.mut), name));
  if (nun) zeilen.push(`(${name} glaubt jetzt: „${satz(t, nun, id)}“)`);
  log(s, `Du hast mit ${name} über „${T[t].name}“ geredet.`, "info");
  return { zeilen, kind: nun < 0 ? "danger" : "win" };
}

/** The sign of this bottle that would prove the brave side; a Zweiklang (kunst.ts) can do it with either. Null if none can, or the keeper cannot read it. */
export const beweisZeichen = (s: RunState, t: ThemaId, p: Potion) =>
  [p.effect, p.zweit?.effect].find((e) => e && s.knownEffects.includes(e) && (T[t].beweis as readonly string[]).includes(e)) ?? null;

/** Bottles that would prove the brave side, the cheapest first: plain ones before a Zweiklang, weak ones before strong. */
export const beweise = (s: RunState, t: ThemaId): Potion[] =>
  s.potions.filter((p) => beweisZeichen(s, t, p)).sort((a, b) => Number(!!a.zweit) - Number(!!b.zweit) || a.potency - b.potency);

// ---------- The book ----------

export type GeredeKarte = {
  readonly t: ThemaId; readonly name: string; readonly stufe: Stufe; readonly mittel: number; readonly brauch: boolean;
  readonly laut: string | null; readonly wirkt: string; readonly tage: number | null; readonly reif: number; readonly runde: Runde | null;
};
/** One card per subject that is going round or has become a custom. */
export function geredeKarten(s: RunState): GeredeKarte[] {
  if (!W.an || !s.gerede) return [];
  const leute = s.villagers.filter((v) => !v.lost);
  return THEMEN.filter((t) => s.gerede!.runden[t] || istBrauch(s, t)).map((t) => {
    const r = s.gerede!.runden[t] ?? null, werte = leute.map((v) => r?.glaube[v.id]?.w ?? 0).filter((w) => w);
    const mittel = leute.length ? werte.reduce((a, b) => a + b, 0) / leute.length : 0, seite = werte.filter((w) => Math.sign(w) === (Math.sign(mittel) || 1));
    const laut = seite.length ? seite.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)) : 0;
    return { t, name: T[t].name, stufe: stufe(s, t), mittel, brauch: istBrauch(s, t), laut: laut ? satz(t, laut) : null, wirkt: wirktText(s, t), tage: r ? day(s) - r.seit : null, reif: s.gerede!.reif[t] ?? 0, runde: r };
  });
}

/** What someone mutters in passing about it (gespraech.ts zuruf). */
export function geredeZuruf(s: RunState, id: string, rnd: () => number): string | null {
  const hat = laufend(s).filter(({ r }) => r.glaube[id]);
  const x = hat[Math.floor(rnd() * hat.length)];
  return x ? satz(x.t, x.r.glaube[id]!.w, id) : null;
}
