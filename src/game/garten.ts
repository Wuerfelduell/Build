// The garden: watering, soil that gets better with every harvest, compost, fog blossoms (three per plant, one after the
// other: at its hour, then under a moon, then in a weather) and the Krämer's orders. Pure rules on the run state, no DOM. Numbers in BALANCE.garten, texts in
// content/garten/garten.json.
//
// Solvable by construction: everything here only adds to the plain harvest (BALANCE.harvest after growDays; talk of the village can
// cost one of it, gerede-werte.ts, never the seed), nothing takes a plant away, and an order that runs out costs nothing. No solvability check depends on this file.
import GARTEN_JSON from "../../content/garten/garten.json" with { type: "json" };
import { stream, type Moon, type Phase, type Weather } from "../magic/index.ts";
import { hatAusbau } from "./ausbau.ts";
import { BALANCE } from "./balance.ts";
import type { GameContent } from "./content.ts";
import { ruht } from "./folgen.ts";
import { SECONDS_PER_MINUTE, moonOf } from "./clock.ts";
import { tat } from "./gerede.ts";
import { redet } from "./gerede-werte.ts";
import { kann } from "./handgriffe.ts";
import { blockiert } from "./nebel.ts";
import { advance, day, log, matName, phase, plant, villagerOf, type Bed, type RunState } from "./run.ts";
import { zaehle, zaehlerOf } from "./statistik.ts";
import { plus, reifTage } from "./umstand.ts";

export const GARTEN_TEXT = GARTEN_JSON;
const G = BALANCE.garten;

export type LehrlingAufgabe = "giessen" | "ernten" | "sammeln" | "frei";
export type Bestellung = { readonly nr: number; readonly material: string; readonly n: number; readonly bis: number; readonly lohn: number; readonly text: string };
export type GartenStand = {
  /** Compost: things on the heap, and portions of dark earth no bed has taken yet. */
  haufen: number; erde: number;
  /** Harvests per plant, and the days its fog blossoms were picked (first, second, third). */
  geerntet: Record<string, number>; blueten: Record<string, number[]>;
  bestellung?: Bestellung; bestellNr: number; bestellAb: number;
  lehrling?: LehrlingAufgabe;
};
/** The garden's state, made on first use (older saves have none). */
export const gartenOf = (s: RunState): GartenStand => (s.garten ??= { haufen: 0, erde: 0, geerntet: {}, blueten: {}, bestellNr: 0, bestellAb: G.bestellung.abTag });

const mat = (s: RunState, id: string) => s.world.materials.find((m) => m.id === id);

// ---------- Growing ----------

/** Days until the plant in this bed is ripe (0 = ripe), null for an empty bed. */
export const tageBisReif = (s: RunState, b: Bed): number | null => (b.material ? Math.max(0, reifTage(s) - (day(s) - b.planted)) : null);
export const reif = (s: RunState, b: Bed): boolean => tageBisReif(s, b) === 0;
/** How far along the plant is, as its drawing: 1..4 while it grows (by the hour), 5 when ripe. */
export function wuchsStufe(s: RunState, b: Bed): number {
  if (reif(s, b)) return 5;
  const alter = s.time / BALANCE.daySeconds + 1 - b.planted;
  return Math.max(1, Math.min(4, 1 + Math.floor((alter / reifTage(s)) * 4)));
}

// ---------- Soil and water ----------

export const BODEN_NAME = ["magere Erde", "lockere Erde", "gute Erde", "schwarze Erde"] as const;
/** Soil stage 0..3 of a bed. */
export const bodenStufe = (b: Bed): number => G.bodenAb.filter((n) => (b.boden ?? 0) >= n).length;
/** Points still missing to the next soil stage, or null at the best. */
export const bodenFehlt = (b: Bed): number | null => { const n = G.bodenAb.find((x) => (b.boden ?? 0) < x); return n === undefined ? null : n - (b.boden ?? 0); };

/** Today's water is already in the bed. */
export const nass = (s: RunState, b: Bed): boolean => b.nass === day(s);
const giessbar = (s: RunState, i: number): boolean => { const b = s.beds[i]; return !!b?.material && !reif(s, b) && !nass(s, b) && !blockiert(s, `beet:${i}`); };
export const durstig = (s: RunState): number[] => s.beds.map((_, i) => i).filter((i) => giessbar(s, i));
function wasser(s: RunState, i: number) { const b = s.beds[i]!; b.nass = day(s); b.guss = (b.guss ?? 0) + 1; }

/** Water one bed, or with the rain barrel (ausbau "regentonne") every thirsty bed in the same time. Returns how many got water. */
export function giesse(s: RunState, i: number): number {
  if (!giessbar(s, i)) return 0;
  const alle = hatAusbau(s, "regentonne") ? durstig(s) : [i];
  for (const k of alle) wasser(s, k);
  advance(s, G.giessMinuten * SECONDS_PER_MINUTE, null);
  return alle.length;
}

export type Ertrag = { readonly n: number; readonly teile: readonly { readonly text: string; readonly n: number }[] };
/** What this bed will give, and why. */
export function ertragVon(s: RunState, b: Bed): Ertrag {
  const teile = [{ text: "Ernte", n: BALANCE.harvest as number }];
  if (plus(s, "ernte")) teile.push({ text: "gutes Jahr", n: plus(s, "ernte") });
  if ((b.guss ?? 0) >= G.guesse) teile.push({ text: "gut gegossen", n: G.gussPlus });
  if (redet(s, "beete", "ernte")) teile.push({ text: "zertrampelt, weil im Dorf Angst umgeht", n: redet(s, "beete", "ernte") });
  const st = bodenStufe(b);
  if (st > 0) teile.push({ text: BODEN_NAME[st]!, n: G.bodenPlus[st - 1]! });
  const bl = b.material ? bluetenVon(s, b.material) : 0;
  if (bl) teile.push({ text: bl === 1 ? "Nebelblüte" : `${bl} Nebelblüten`, n: bl * G.bluetePlus });
  return { n: teile.reduce((a, x) => a + x.n, 0), teile };
}

/** Harvests a ripe bed: the crop, better soil, and the fog blossom if it stands open right now. Null when there is nothing to take. */
export function ernte(s: RunState, i: number): { n: number; material: string; bluete: boolean; stufe: boolean } | null {
  const b = s.beds[i];
  if (blockiert(s, `beet:${i}`) || !b?.material || !reif(s, b)) return null;
  const g = gartenOf(s), material = b.material, n = ertragVon(s, b).n;
  s.stock[material] = (s.stock[material] ?? 0) + n;
  g.geerntet[material] = (g.geerntet[material] ?? 0) + 1;
  zaehle(s, "ernten");
  const bluete = knospe(s, material) === "offen";
  if (bluete) pflueckeBluete(s, material);
  const vor = bodenStufe(b);
  b.boden = (b.boden ?? 0) + G.bodenProErnte;
  b.material = null;
  delete b.guss; delete b.nass;
  if (!s.achievements.includes("garten")) s.achievements.push("garten");
  return { n, material, bluete, stufe: bodenStufe(b) > vor };
}

/** At planting: a wet day counts as the first watering. */
export function gesaet(s: RunState, b: Bed): void {
  delete b.guss; delete b.nass;
  if (s.weather === "rain" || s.weather === "storm") { b.guss = 1; b.nass = day(s); }
}

// ---------- Compost ----------

/** Throw raw ingredients on the heap (ausbau "kompost"). They turn into earth overnight, and the earth goes straight into the beds. */
export function kompostiere(s: RunState, material: string, n: number): boolean {
  if (!hatAusbau(s, "kompost") || n < 1 || (s.stock[material] ?? 0) < n) return false;
  s.stock[material]! -= n;
  gartenOf(s).haufen += n;
  return true;
}
/** Spreads the dark earth: each portion goes to the bed that is closest to better soil. Returns how many were used and how many beds got better. */
function verteileErde(s: RunState, g: GartenStand): { n: number; besser: number } {
  let n = 0, besser = 0;
  while (g.erde > 0) {
    const naechstes = s.beds.flatMap((b, i) => { const fehlt = bodenFehlt(b); return fehlt === null || blockiert(s, `beet:${i}`) ? [] : [{ b, fehlt }]; }).sort((x, y) => x.fehlt - y.fehlt)[0];
    if (!naechstes) break;
    const { b, fehlt } = naechstes;
    if (fehlt === 1) besser++;
    b.boden = (b.boden ?? 0) + 1;
    g.erde--; n++;
  }
  return { n, besser };
}

// ---------- Fog blossoms ----------

export type Bluehzeit = { readonly stunde: Phase; readonly wetter?: Weather; readonly mond?: Moon };
/** The three blossoms every plant can give, in order. */
export const BLUETEN_JE = 3;
/** How many this plant has given in this run. */
export const bluetenVon = (s: RunState, material: string): number => gartenOf(s).blueten[material]?.length ?? 0;
export const bluetenZahl = (s: RunState): number => Object.values(gartenOf(s).blueten).reduce((n, x) => n + x.length, 0);
/** When this plant's blossom number n (0..2) opens in this world: always at the plant's hour, the second only under one moon, the third only in one weather. */
export function bluehzeit(s: RunState, material: string, n = Math.min(BLUETEN_JE - 1, bluetenVon(s, material))): Bluehzeit {
  const rng = stream(s.seed, `bluete-${material}`);
  const stunde = rng.pick(["dawn", "dusk", "night"] as const), mond = rng.pick(["new", "waxing", "full", "waning"] as const), wetter = rng.pick(["clear", "rain", "mist", "frost", "storm"] as const);
  return n === 0 ? { stunde } : n === 1 ? { stunde, mond } : { stunde, wetter };
}
const stundeStimmt = (s: RunState, z: Bluehzeit) => z.stunde === phase(s);
const restStimmt = (s: RunState, z: Bluehzeit) => (!z.wetter || z.wetter === s.weather) && (!z.mond || z.mond === moonOf(day(s)));
/** What a ripe plant in a bed shows: it has given all its blossoms, the next one stands open, stirs (one thing is right) or stays shut. */
export type Knospe = "gezogen" | "offen" | "regt sich" | "zu";
export function knospe(s: RunState, material: string): Knospe {
  if (bluetenVon(s, material) >= BLUETEN_JE) return "gezogen";
  const z = bluehzeit(s, material), h = stundeStimmt(s, z), r = restStimmt(s, z);
  return h && r ? "offen" : (z.wetter || z.mond) && (h || r) ? "regt sich" : "zu";
}
export const KNOSPE_TEXT: Record<Knospe, string> = {
  gezogen: "Sie blüht, wie du es ihr beigebracht hast.",
  offen: "Eine Nebelblüte steht offen! Wer jetzt erntet, bekommt sie.",
  "regt sich": "Zwischen den Blättern sitzt eine Knospe. Sie regt sich, geht aber nicht auf. Etwas stimmt schon.",
  zu: "Zwischen den Blättern sitzt eine Knospe, fest zu. Nicht jetzt.",
};

/** What the keeper has worked out about a plant's hour from harvesting it: the hour first, then the rest. */
export function bluehHinweis(s: RunState, material: string): { stunde: string | null; rest: string | null; ganz: boolean } {
  const da = bluetenVon(s, material), z = bluehzeit(s, material), n = gartenOf(s).geerntet[material] ?? 0;
  const stunde = da || kann(s, "bluetenkunde") || n >= G.hinweisNach[0]! ? GARTEN_TEXT.stunde[z.stunde] : null;
  const zweites = z.wetter ? GARTEN_TEXT.wetter[z.wetter] : z.mond ? GARTEN_TEXT.mond[z.mond] : null;
  const rest = zweites && (da >= BLUETEN_JE || n >= G.hinweisNach[da]!) ? zweites : null;
  return { stunde, rest, ganz: !!stunde && (!zweites || !!rest) };
}
export const BLUETE_ART = ["", ", mondbleich", ", wetterhart"] as const;
export const blueteText = (material: string): { name: string; text: string } => (GARTEN_TEXT.blueten as Record<string, { name: string; text: string }>)[material] ?? { name: "Nebelblüte", text: "" };
/** Every plant of this world that can bloom. */
export const pflanzen = (s: RunState) => s.world.materials.filter((m) => m.plant);

function pflueckeBluete(s: RunState, material: string) {
  const g = gartenOf(s);
  const nr = (g.blueten[material] ??= []).push(day(s));
  zaehle(s, "blueten");
  tat(s, null, "bluete", "beete", 1);
  s.coins += G.blueteMuenzen;
  const n = bluetenZahl(s), b = blueteText(material), alle = pflanzen(s).length * BLUETEN_JE;
  log(s, `Nebelblüte: ${b.name}${BLUETE_ART[nr - 1]} (${matName(s, material)}).${nr === 1 ? ` ${b.text}` : ""} +${G.blueteMuenzen} Münzen, und ${matName(s, material)} trägt ab jetzt mehr.`, "win");
  s.achievements.push("bluete");
  if (n % G.blueteNebelJe === 0 || n === alle) {
    s.fog = Math.max(0, s.fog - G.blueteNebel);
    log(s, `${n} Nebelblüten hängen am Trockengestell. Der Nebel meidet ihren Geruch und weicht um ${G.blueteNebel === 1 ? "eine Stufe" : `${G.blueteNebel} Stufen`}.`, "win");
  }
}

// ---------- The Krämer's orders: anything that grows back, plants more often ----------

/** Delivers the open order. */
export function liefereBestellung(s: RunState): Bestellung | null {
  const g = gartenOf(s), b = g.bestellung;
  if (!b || blockiert(s, "kraemer") || (s.stock[b.material] ?? 0) < b.n) return null;
  s.stock[b.material]! -= b.n;
  s.coins += b.lohn;
  delete g.bestellung;
  g.bestellAb = day(s) + G.bestellung.pause;
  zaehle(s, "bestellungen");
  tat(s, null, "bestellt", "kraemer", 1);
  log(s, `Bestellung erfüllt: ${b.n}× ${matName(s, b.material)} für den Krämer (+${b.lohn} Münzen).`, "win");
  return b;
}
function neueBestellung(s: RunState, g: GartenStand, letzte: string | null): Bestellung {
  const B = G.bestellung, nr = ++g.bestellNr, rng = stream(s.seed, `bestellung-${nr}`);
  const offen = s.world.materials.filter((m) => m.ring <= s.ring && (m.plant || s.sources[m.id] !== undefined)).flatMap((m) => (m.plant ? Array.from({ length: B.pflanzenGewicht }, () => m) : [m])), andere = offen.filter((m) => m.id !== letzte);
  const m = rng.pick(andere.length ? andere : offen);
  const n = B.menge + Math.min(B.mehrMax, Math.floor((zaehlerOf(s).bestellungen ?? 0) / B.mehrAlle));
  const bis = day(s) + B.frist;
  const text = rng.pick(GARTEN_TEXT.bestellung).replace("{n}", String(n)).replace("{Ding}", m.name).replace("{bis}", String(bis));
  return { nr, material: m.id, n, bis, lohn: n * B.preis[m.rarity], text };
}

// ---------- Dawn ----------

/** The garden's morning, after the sources refilled and the day's weather is known. Returns what the morning report says. */
export function gartenMorgen(s: RunState, c: GameContent | null = null): string[] {
  const g = gartenOf(s), out: string[] = [], d = day(s);
  if (g.haufen >= G.kompostJeErde) {
    const n = Math.floor(g.haufen / G.kompostJeErde);
    g.haufen -= n * G.kompostJeErde; g.erde += n;
  }
  const erde = g.erde > 0 ? verteileErde(s, g) : null;
  if (erde?.n) out.push(`Der Komposthaufen dampft: ${erde.n} Eimer dunkle Erde liegen schon in den Beeten.${erde.besser ? ` ${erde.besser === 1 ? "Ein Beet hat" : `${erde.besser} Beete haben`} jetzt bessere Erde.` : ""}`);
  if (s.weather === "rain" || s.weather === "storm") {
    const n = s.beds.filter((b) => b.material && !reif(s, b)).length;
    s.beds.forEach((b, i) => { if (b.material && !reif(s, b)) wasser(s, i); });
    if (n) out.push("Der Regen gießt heute für dich.");
  }
  const helfer = helferAm(s, d), getan = lehrling(s, g, (helfer && c && villagerOf(c, helfer.id)?.name.split(" ")[0]) || "Jemand aus dem Dorf");
  if (helfer && getan) helfer.trust = Math.min(100, helfer.trust + G.lehrlingVertrauen);
  if (getan) out.push(getan);
  // Who believes in these beds waters them (gerede.ts)
  const hilfe = durstig(s).slice(0, redet(s, "beete", "beete"));
  for (const i of hilfe) wasser(s, i);
  if (hilfe.length) out.push(`Jemand aus dem Dorf hat heute früh ${hilfe.length === 1 ? "ein Beet" : `${hilfe.length} Beete`} gegossen.`);
  // Orders: one at a time; one that ran out is simply gone
  let letzte: string | null = null;
  if (g.bestellung && g.bestellung.bis < d) {
    letzte = g.bestellung.material;
    out.push(`Bestellung verfallen: ${matName(s, letzte)}. Der Krämer hat es jetzt woanders her und trägt es dir nicht nach.`);
    delete g.bestellung;
    g.bestellAb = d + G.bestellung.pause;
  } else if (!g.bestellung && d >= g.bestellAb) {
    g.bestellung = neueBestellung(s, g, letzte);
    out.push(`Der Krämer bestellt: ${g.bestellung.text} (${g.bestellung.lohn} Münzen)`);
  }
  for (const t of out) log(s, t, "info");
  return out;
}

export const LEHRLING: readonly { readonly id: LehrlingAufgabe; readonly name: string; readonly text: string }[] = [
  { id: "giessen", name: "Gießen", text: "Jeden Morgen bekommt jedes Beet Wasser." },
  { id: "ernten", name: "Ernten und neu säen", text: "Reife Beete werden geerntet und gleich wieder bestellt. Auf Nebelblüten achtet dabei keiner." },
  { id: "sammeln", name: "Sammeln", text: `Jeden Morgen liegen bis zu ${G.lehrlingSammelt} Zutaten vom Brunnen und Wegrand bereit.` },
  { id: "frei", name: "Nichts anfassen", text: "Manchmal ist das das Beste." },
];
export const lehrlingAufgabe = (s: RunState): LehrlingAufgabe => gartenOf(s).lehrling ?? "giessen";

/** Whose turn it is at the apprentice's desk: everybody who is there and well, one after the other. */
function helferAm(s: RunState, d: number) {
  const da = s.villagers.filter((v) => !v.lost && !ruht(s, v.id));
  return da.length ? da[d % da.length]! : null;
}
/** Does the day's job and says who did what, or null when there was nothing to do. */
function lehrling(s: RunState, g: GartenStand, wer: string): string | null {
  if (!hatAusbau(s, "lehrling")) return null;
  const was = g.lehrling ?? "giessen";
  if (was === "giessen") {
    const d = durstig(s);
    for (const i of d) wasser(s, i);
    return d.length ? `${wer} war früh da und hat ${d.length === 1 ? "ein Beet" : `${d.length} Beete`} gegossen.` : null;
  }
  if (was === "ernten") {
    const korb: string[] = [];
    s.beds.forEach((_, i) => {
      const e = ernte(s, i);
      if (!e) return;
      korb.push(`${e.n}× ${matName(s, e.material)}`);
      plant(s, i, e.material);
    });
    return korb.length ? `${wer} hat geerntet und neu gesät: ${korb.join(", ")}.` : null;
  }
  if (was === "sammeln" && !blockiert(s, "brunnen")) {
    const korb: string[] = [];
    let frei: number = G.lehrlingSammelt;
    // The fullest source first, so nothing sits at its limit
    for (const [k, n] of Object.entries(s.sources).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
      const x = Math.min(frei, n);
      if (x < 1) continue;
      s.sources[k] = n - x; s.stock[k] = (s.stock[k] ?? 0) + x; frei -= x;
      korb.push(`${x}× ${matName(s, k)}`);
    }
    return korb.length ? `${wer} hat für dich gesammelt: ${korb.join(", ")}.` : null;
  }
  return null;
}
