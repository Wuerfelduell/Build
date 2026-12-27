// Die Geschichte des alten Meisters (docs/GESCHICHTE.md): his 60 pages, the keeper's 40 dreams and the 20 endings,
// from content/geschichte/*.json (Codex order 16). Pure rules on the run state, no DOM; the UI shows what comes back.
//
// Where pages lie (`fund`): werkstatt (once a day on entering the workshop), laterne (once a day at work on a lamp
// post), ziel:<art> (at a journey's destination of that kind), bewohner:<slug> (handed over in a talk, with trust),
// kampf (after a won fight, once a day), grenze (on the border path, ring 4). A page shows only once its ring is open
// and every page in `after` is found. Nothing here gates a win: the story is a reward, never a lock.
import SEITEN_JSON from "../../content/geschichte/seiten.json" with { type: "json" };
import TRAEUME_JSON from "../../content/geschichte/traeume.json" with { type: "json" };
import ENDEN_JSON from "../../content/geschichte/enden.json" with { type: "json" };
import { describeLaw, stream } from "../magic/index.ts";
import { BALANCE } from "./balance.ts";
import type { GameContent } from "./content.ts";
import { nebelOf } from "./nebel.ts";
import { day, log, type RunState } from "./run.ts";

export type Seite = { readonly id: string; readonly ring: number; readonly fund: string; readonly titel: string; readonly text: string; readonly after: readonly string[]; readonly gesetz: boolean };
export type Traum = { readonly id: string; readonly ring: number; readonly nebelAb: number; readonly text: string; readonly bezug?: string };
type Wenn = { verlorenMin?: number; verlorenMax?: number; geheimnisseMin?: number; seitenMin?: number; tageMax?: number; fadenUrteil?: boolean; grund?: Grund };
export type Ende = { readonly id: string; readonly titel: string; readonly text: string; readonly wenn?: Wenn };
export type Grund = "nebel" | "leer" | "meister";

export const SEITEN = SEITEN_JSON as readonly Seite[];
export const TRAEUME = TRAEUME_JSON as readonly Traum[];
export const ENDEN = ENDEN_JSON as { readonly sieg: readonly Ende[]; readonly niederlage: readonly Ende[] };

export type GeschichteStand = {
  /** Page ids in the order found. */
  seiten: string[];
  /** Law ids written into {Gesetz} pages ("" = the line is smudged: no law left to tell). */
  gesetze: Record<string, string>;
  /** Dreams dreamt, with the night (the day the morning after belongs to). */
  traeume: { id: string; tag: number }[];
  /** Per kind of place: the day and how many pages it gave that day. */
  heute?: Record<string, { tag: number; n: number }>;
  /** Nights already asked for a dream (so a skipped or dreamless night is not asked again). */
  traumTag?: number;
  /** The ending shown (id). */
  ende?: string;
};

export const geschichteOf = (s: RunState): GeschichteStand => (s.geschichte ??= { seiten: [], gesetze: {}, traeume: [] });
const seiteById = (id: string) => SEITEN.find((x) => x.id === id);

/** How far the story reaches: the opened ring, and 4 once the border path has called. */
export function geschichtsRing(s: RunState): number {
  return nebelOf(s).grenze !== "zu" ? 4 : s.ring;
}

/** Pages that can be found now at a place of this kind (exact `fund`, or a predicate), in file order. */
export function offeneSeiten(s: RunState, fund: string | ((f: string) => boolean)): Seite[] {
  const g = geschichteOf(s), ring = geschichtsRing(s);
  const match = typeof fund === "string" ? (f: string) => f === fund : fund;
  return SEITEN.filter((p) => match(p.fund) && p.ring <= ring && !g.seiten.includes(p.id) && p.after.every((a) => g.seiten.includes(a)));
}

/** Marks a page found (logs it, picks the law for {Gesetz}). */
function nimm(s: RunState, p: Seite): Seite {
  const g = geschichteOf(s);
  g.seiten.push(p.id);
  if (p.gesetz) {
    // Laws that only make sense by another law's name ("Das Gesetz „L3“ wirkt nur …") stay out of a page
    const laws = s.world.laws.filter((l) => l.ring <= s.ring && !s.codex.includes(l.id) && !Object.values(g.gesetze).includes(l.id) && lesbar(l, s.world));
    g.gesetze[p.id] = laws.length ? stream(s.seed, `blatt-${p.id}`).pick(laws).id : "";
  }
  s.achievements.push("blatt");
  log(s, `Ein Blatt des alten Meisters: „${p.titel}“. ${seiteText(s, p)}`, "voice");
  return p;
}

/** A law a page can state on its own: no reference to another law by its id. */
export const lesbar = (l: RunState["world"]["laws"][number], w: RunState["world"]) => !/„L\d+“/.test(describeLaw(l, w));

/** At most `max` pages from this kind of place per day. */
function heuteFrei(s: RunState, art: string, max: number): boolean {
  const h = (geschichteOf(s).heute ??= {})[art];
  return !h || h.tag !== day(s) || h.n < max;
}
function zaehleHeute(s: RunState, art: string) {
  const all = (geschichteOf(s).heute ??= {});
  const h = all[art];
  all[art] = h && h.tag === day(s) ? { tag: h.tag, n: h.n + 1 } : { tag: day(s), n: 1 };
}

/** The page's text as the keeper reads it: {Gesetz} filled with a true law of this world (or smudged). */
export function seiteText(s: RunState, p: Seite): string {
  if (!p.gesetz) return p.text;
  const lawId = geschichteOf(s).gesetze[p.id];
  const law = lawId ? s.world.laws.find((l) => l.id === lawId) : undefined;
  return p.text.replace("{Gesetz}", law ? `${describeLaw(law, s.world)}` : "(Hier ist die Zeile verwischt, die Tinte zerlaufen.)");
}

/** Entering the workshop: a page from a drawer, once a day. Once the border is open, its last pages turn up here too. */
export function werkstattBlatt(s: RunState): Seite | null {
  if (!heuteFrei(s, "werkstatt", BALANCE.geschichte.werkstattProTag)) return null;
  const p = offeneSeiten(s, "werkstatt")[0] ?? (nebelOf(s).grenze === "kompass" ? offeneSeiten(s, "grenze")[0] : undefined);
  if (!p) return null;
  zaehleHeute(s, "werkstatt");
  return nimm(s, p);
}

/** Work at a lamp post (lighting a lamp): a page folded into the post, once a day. */
export function laternenBlatt(s: RunState): Seite | null {
  if (!heuteFrei(s, "laterne", BALANCE.geschichte.laterneProTag)) return null;
  const p = offeneSeiten(s, "laterne")[0];
  if (!p) return null;
  zaehleHeute(s, "laterne");
  return nimm(s, p);
}

/** A won fight: a page where the creature stood, once a day. */
export function kampfBlatt(s: RunState): Seite | null {
  if (!heuteFrei(s, "kampf", BALANCE.geschichte.kampfProTag)) return null;
  const p = offeneSeiten(s, "kampf")[0];
  if (!p) return null;
  zaehleHeute(s, "kampf");
  return nimm(s, p);
}

/**
 * At a journey's destination: a page of that kind of place. Kinds no request in this content leads to (no journey
 * ends there) are found at any destination instead, so every page stays reachable.
 */
export function zielBlatt(s: RunState, c: GameContent, destination: string): Seite | null {
  const reachable = new Set<string>(c.requests.flatMap((r) => (r.journey?.destination ? [r.journey.destination] : [])));
  const p = offeneSeiten(s, `ziel:${destination}`)[0] ?? offeneSeiten(s, (f) => f.startsWith("ziel:") && !reachable.has(f.slice(5)))[0];
  return p ? nimm(s, p) : null;
}

/** On the border path (the compass, the wall): its pages, one per visit. */
export function grenzBlatt(s: RunState): Seite | null {
  const p = offeneSeiten(s, "grenze")[0];
  return p ? nimm(s, p) : null;
}

/** The page this person can give now (ring and order allow it), whatever the trust. */
export function blattVon(s: RunState, villagerId: string): Seite | null {
  return offeneSeiten(s, villagerId)[0] ?? null;
}

/** The person hands the page over (gespraech.ts checks trust first). */
export function blattGeben(s: RunState, villagerId: string): Seite | null {
  const p = blattVon(s, villagerId);
  return p ? nimm(s, p) : null;
}

/**
 * Tonight's dream, asked once per night (the morning report calls it): one not dreamt yet, of an open ring, when the
 * fog stood at least at its `nebelAb` (minus traumNaeher per day of the run). Not every night: BALANCE.geschichte.traumChance.
 */
export function traumDerNacht(s: RunState, nacht: number, nebel = s.fog): Traum | null {
  const g = geschichteOf(s);
  if (g.traumTag === nacht) return TRAEUME.find((t) => g.traeume.some((x) => x.id === t.id && x.tag === nacht)) ?? null;
  g.traumTag = nacht;
  const rng = stream(s.seed, `traum-${nacht}`);
  if (rng.next() >= BALANCE.geschichte.traumChance) return null;
  const ring = geschichtsRing(s);
  // The longer the run, the closer they come: a keeper who holds the fog low still dreams
  const naehe = nebel + Math.floor(nacht * BALANCE.geschichte.traumNaeher);
  const offen = TRAEUME.filter((t) => t.ring <= ring && naehe >= t.nebelAb && !g.traeume.some((x) => x.id === t.id));
  if (!offen.length) return null;
  // Dreams that echo something the keeper has met come first (a found page, a person still here)
  const nah = offen.filter((t) => t.bezug && (t.bezug.startsWith("seite:") ? g.seiten.includes(t.bezug.slice(6)) : t.bezug.startsWith("bewohner:") ? s.villagers.some((v) => v.id === t.bezug && !v.lost) : false));
  const t = rng.pick(nah.length && rng.next() < 0.6 ? nah : offen);
  g.traeume.push({ id: t.id, tag: nacht });
  return t;
}

/** What an ending looks at. */
export function endeZahlen(s: RunState) {
  return {
    tage: day(s),
    verloren: s.villagers.filter((v) => v.lost).length,
    seiten: geschichteOf(s).seiten.length,
    geheimnisse: new Set(s.secretsKnown ?? []).size,
    urteil: (s.faeden ?? []).includes("urteil"),
  };
}

/** Why the run was lost: everybody gone (leer), else the fog took Letzthof (nebel). */
export function verlustGrund(s: RunState): Grund {
  return s.villagers.length > 0 && s.villagers.every((v) => v.lost) ? "leer" : "nebel";
}

/** The first ending of the group whose every condition holds (bounds inclusive); fills its placeholders. */
export function waehleEnde(s: RunState, c: GameContent, gruppe: "sieg" | "niederlage", grund?: Grund): { id: string; titel: string; text: string } | null {
  const z = endeZahlen(s);
  const passt = (w: Wenn | undefined) => !w || (
    (w.grund === undefined || w.grund === grund) &&
    (w.verlorenMin === undefined || z.verloren >= w.verlorenMin) &&
    (w.verlorenMax === undefined || z.verloren <= w.verlorenMax) &&
    (w.geheimnisseMin === undefined || z.geheimnisse >= w.geheimnisseMin) &&
    (w.seitenMin === undefined || z.seiten >= w.seitenMin) &&
    (w.tageMax === undefined || z.tage <= w.tageMax) &&
    (!w.fadenUrteil || z.urteil));
  const e = ENDEN[gruppe].find((x) => passt(x.wenn));
  if (!e) return null;
  const fill = (t: string) => t.replace(/\{(Tage|Verloren|Seiten|Siedlung)\}/g, (_, k: string) =>
    String(k === "Tage" ? z.tage : k === "Verloren" ? z.verloren : k === "Seiten" ? z.seiten : c.settlement?.name ?? "Letzthof"));
  geschichteOf(s).ende = e.id;
  return { id: e.id, titel: fill(e.titel), text: fill(e.text) };
}
