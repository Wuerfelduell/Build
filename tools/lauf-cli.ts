// A whole run, played by an informed bot: it knows the world's truth but obeys stock, coins, vessels and time
// (gathers each morning, brews lamp fuel that holds tonight, serves requests at their hour, walks journeys without
// fights, visits the fog wall after the compass). It measures pacing, not difficulty for a human: on which day each
// ring opens, whether the border can be held, where fuel or coins run out.
//   npm run lauf -- [seed=BOT-1] [maxDays=40] [roh]   (roh: brew raw ingredients only, no processing)
// GARTEN=1 plays the garden and the upgrades too. DUMPGRENZE=1 writes it once the border path opens. DUMP=<day> or DUMPRING=<ring> writes the run state to /tmp/lauf-state.json (load it as the save to look around).
import { loadContent } from "../src/dorf/load.ts";
import { AUSBAU, kaufeAusbau, priceOf, rang } from "../src/game/ausbau.ts";
import * as K from "../src/game/garten.ts";
import { werte } from "../src/game/handgriffe.ts";
import { generateCheckedWorld, solveOuterRings } from "../src/magic/solver/identify.ts";
import { brew, vesselById, VESSELS } from "../src/magic/index.ts";
import { experimentSpace } from "../src/magic/engine/space.ts";
import { lampCandidates } from "../src/magic/generate/fog.ts";
import * as R from "../src/game/run.ts";
import { canProcess, have, processMaterial } from "../src/game/verarbeiten.ts";
import { lampenNoetig, lampenRing, nebelOf, kompassFinden, frontFor, vertreiben } from "../src/game/nebel.ts";
import { startJourney, arrive, endJourney } from "../src/game/journey.ts";
import { BALANCE } from "../src/game/balance.ts";
import { beginne } from "../src/game/lauf.ts";
import { NACHSCHUB, besonders } from "../src/game/umstand.ts";
import { geredeTag, kunstAbend, kunstMorgen, kunstTag } from "./spaet-bot.ts";
import { besucheOrt, zufallFuerOrte } from "./labor/sicht-spaet.ts";
import { laufend } from "../src/game/gerede.ts";
import { redeStufe } from "../src/game/gerede-werte.ts";

const content = loadContent();
/** GARTEN=1: also waters, composts, waits for fog blossoms, delivers orders and buys every upgrade. */
const GARTEN = !!process.env.GARTEN;
function garten() {
  s.beds.forEach((_, i) => { K.giesse(s, i); while (K.erdeEinarbeiten(s, i)); });
  for (const [k, n] of Object.entries(s.stock)) if (n > 14) K.kompostiere(s, k, n - 14);
  const b = K.liefereBestellung(s);
  if (b) note(`Bestellung ${b.n}× ${b.material} +${b.lohn}`);
}
/** SPAET=kunst,gerede,orte: also works with the shelf, the Meisterstücke and the chalice, talks to the village (spaet-bot.ts) and follows
 *  every signpost to a place in the fog, whose riddles it solves at once. */
const SPAET = (process.env.SPAET ?? "").split(",");
const PROC = process.argv[4] !== "roh"; // the keeper processes ingredients; "roh" = raw brews only
const seed = process.argv[2] ?? "BOT-1";
const maxDays = Number(process.argv[3] ?? 40);
let cw = generateCheckedWorld(seed);
let world = cw.world;
world = solveOuterRings(world).at(-1)?.world ?? world; // what the background worker does
const s = R.newRun(seed, content, { world });
// LAUF=regenzeit,garten and STUFE=1..6: the run's circumstances and Prüfung (docs/LAEUFE.md)
if (process.env.LAUF || process.env.STUFE) beginne(s, content, { umstaende: (process.env.LAUF ?? "").split(",").filter(Boolean), stufe: Number(process.env.STUFE ?? 0) });
const out: string[] = [];
const note = (t: string) => out.push(`D${R.day(s)} ${R.phase(s)} fog${s.fog} r${s.ring} $${s.coins}: ${t}`);
const affordable = (e: any) => {
  const need: Record<string, number> = {};
  for (const st of e.steps) need[st.material + "|" + st.process] = (need[st.material + "|" + st.process] ?? 0) + st.dose;
  // raw counts per material: processed needs can be met by processing raw stock first (same-day processes only)
  const raw: Record<string, number> = {};
  for (const [k, n] of Object.entries(need)) { const [m, p] = k.split("|"); const short = Math.max(0, n - have(s, m!, p as any)); if (short && (p === "none" || p === "bury" || p === "moonlight" || !canProcess(s, p as any))) return false; raw[m!] = (raw[m!] ?? 0) + (p === "none" ? n : short); }
  return Object.entries(raw).every(([m, n]) => (s.stock[m] ?? 0) >= n);
};
/** Process what a brew needs from raw stock (the keeper at the station). */
const prepare = (e: any) => { for (const st of e.steps) if (st.process !== "none") { const short = st.dose - have(s, st.material, st.process); if (short > 0) processMaterial(s, st.material, st.process, short); } };
const rawOnly = (e: any) => e.steps.every((st: any) => st.process === "none");
const stats = { brews: 0, lamps: 0, delivered: 0, failedFind: 0, noFuel: 0, journeys: 0, tongues: 0, ringDays: [] as number[], vesselsBought: [] as string[] };
/** Talk: subjects per day that weigh on the village, lift it or do nothing yet, and what they began with. */
const rede = { angst: 0, mut: 0, still: 0 }, redeAnlass = new Map<string, string>();
const wanted = new Map<string, number>();
function lampFor(target: number) {
  const front = frontFor(s, target);
  const truth3 = { ...s.world, laws: s.world.laws.filter((l) => l.ring <= 3) };
  const cands = (target >= 4 ? experimentSpace(s.world, 3).filter((e) => e.cond.phase === "night" && brew(truth3, { ...e, cond: { ...e.cond, weather: "clear", moon: "new" } }, { ring: 3 }).effect?.id === "ward") : lampCandidates(s.world, Math.min(target, s.ring))).filter(PROC ? () => true : rawOnly);
  if (target >= 4 && !(globalThis as any).told) { (globalThis as any).told = 1; note(`Grenz-Kandidaten ${cands.length}, davon roh ${cands.filter(rawOnly).length}, haltend jetzt ${cands.filter((e) => s.vessels.some((v) => R.lampTest(s, R.potionLike(s, brew(s.world, { ...e, vessel: v, cond: R.conditions(s) }, { ring: s.ring }), { ...e, vessel: v }), v))).length}, Stärke ${nebelOf(s).grenzStaerke}`); }
  const tests = cands.map((e) => ({ e, ok: (v: string) => R.lampTest(s, R.potionLike(s, brew(s.world, { ...e, vessel: v, cond: R.conditions(s) }, { ring: s.ring }), { ...e, vessel: v }), v) }));
  // remember which garden plants the holding fuels need, so the morning sowing grows them (a keeper plans the beds)
  wanted.clear();
  for (const t of tests) if (VESSELS.some((v) => v.ring <= s.ring && t.ok(v.id))) for (const st of t.e.steps) { const m = s.world.materials.find((x) => x.id === st.material); if (m?.plant) wanted.set(m.id, (wanted.get(m.id) ?? 0) + st.dose); }
  // A special run: the Krämer sells the scarce part of a fuel from under the counter
  if (besonders(s) && !tests.some((t) => affordable(t.e) && s.vessels.some((v) => t.ok(v)))) kaufNach(tests.filter((t) => s.vessels.some((v) => t.ok(v))).map((t) => t.e));
  // owned vessel, affordable stock
  const safeNow = (e: any, v: string) => !brew(s.world, { ...e, vessel: v, heat: s.ring >= 1 ? e.heat : "none", cond: R.conditions(s) }, { ring: s.ring }).backfire;
  for (const t of tests) for (const v of s.vessels) if (affordable(t.e) && t.ok(v)) for (const bv of s.vessels) if (safeNow(t.e, bv)) return { e: { ...t.e, vessel: bv }, frame: v };
  return { e: null, buy: tests.filter((t) => affordable(t.e)).flatMap((t) => VESSELS.filter((v) => !s.vessels.includes(v.id) && t.ok(v.id)).map((v) => v.id)) };
}
/** Buys what the cheapest of these recipes still lacks, if coins and the day's supply reach. */
function kaufNach(rezepte: any[]) {
  let best: { ids: string[]; preis: number } | null = null;
  for (const e of rezepte) {
    if (e.steps.some((st: any) => st.process !== "none" && (st.process === "bury" || st.process === "moonlight" || !canProcess(s, st.process)))) continue;
    const need: Record<string, number> = {};
    for (const st of e.steps) need[st.material] = (need[st.material] ?? 0) + st.dose;
    const ids = Object.entries(need).flatMap(([m, x]) => Array.from({ length: Math.max(0, x - (s.stock[m] ?? 0)) }, () => m));
    const preis = ids.reduce((a, id) => a + (R.nachschub(s).some((m) => m.id === id) ? NACHSCHUB.preis[s.world.materials.find((m) => m.id === id)!.rarity] : R.seedPrice(s, id)), 0);
    if (ids.length && preis <= s.coins && ids.filter((id) => R.nachschub(s).some((m) => m.id === id)).length <= R.nachschubRest(s) && (!best || preis < best.preis)) best = { ids, preis };
  }
  if (best) { for (const id of best.ids) R.nachschub(s).some((m) => m.id === id) ? R.buyNachschub(s, id) : R.buySeed(s, id); note(`kauft Zutaten für ${best.preis}`); }
}
/** Needed for tomorrow's lamps: in a special run a keeper does not brew it away for a request while there is little of it. */
const gespart = (e: any) => besonders(s) && e.steps.some((st: any) => wanted.has(st.material) && (s.stock[st.material] ?? 0) - st.dose < 6);
/** Lights lamps until enough hold tonight. Returns whether some are still missing. */
function laternen(): boolean {
  const target = lampenRing(s);
  const need = lampenNoetig(target, s);
  let guard = 0;
  while (guard++ < 8) {
    const night = { ...R.conditions(s), phase: "night" as const };
    const holding = s.lamps.filter((l) => l.ring === target && l.nightsLeft > 0 && R.lampTest(s, l.fuel, l.frame, night, l.ring)).length;
    if (holding >= need) return false;
    let f = lampFor(target);
    // Some fuels burst at dawn (the note says so): wait for the day and look again
    if (!f.e && R.phase(s) === "dawn") { while (R.phase(s) === "dawn") R.advance(s, 10, content); f = lampFor(target); }
    if (!f.e) {
      const buy = [...new Set(f.buy)].map((id) => vesselById(id)).sort((a, b) => a.price - b.price)[0];
      if (buy && R.vesselKauf(s, buy.id) && R.buyVessel(s, buy.id)) { stats.vesselsBought.push(buy.id); note(`kauft ${buy.id}`); continue; }
      stats.noFuel++; note(`kein Brennstoff (Ring ${target}, halten ${holding}/${need}${buy ? `, Gefäß ${buy.id} kostet ${buy.price}` : ""})`); break;
    }
    prepare(f.e);
    { // processing takes time: the hour may have turned, so pick a vessel that is still safe now
      const bv = [f.e.vessel, ...s.vessels].find((v) => s.vessels.includes(v) && !brew(s.world, { ...f.e, vessel: v, heat: s.ring >= 1 ? f.e.heat : "none", cond: R.conditions(s) }, { ring: s.ring }).backfire);
      if (!bv) { note("nach dem Verarbeiten kein sicheres Gefäß"); break; }
      f.e = { ...f.e, vessel: bv };
    }
    const r = R.doBrew(s, { steps: [...f.e.steps], vessel: f.e.vessel, heat: s.ring >= 1 ? f.e.heat : "none" }); stats.brews++;
    if (!r.ok || !r.potion) { note("Brauen schlug fehl " + (r.ok ? "Rückschlag" : r.error) + (process.env.WARUM ? ` ${JSON.stringify(f.e.steps)} ${f.e.vessel} ${f.e.heat} ${JSON.stringify(R.conditions(s))} ${R.phase(s)}` : "")); break; }
    const l = R.lightLamp(s, r.potion.id, f.frame); stats.lamps++;
    if (!l.ok) note("Laterne hält nicht?!");
  }
  return true;
}
function ort() {
  if (SPAET.includes("orte")) besucheOrt(s, content, { patzer: 0, kaempft: false, forscht: false, wund: false }, zufallFuerOrte(s), (n) => R.advance(s, (n * BALANCE.daySeconds) / 1440, content));
}
let lastRing = 0;
/** Fog level each evening. */
const nebelTage: number[] = [];
while (R.day(s) <= maxDays && !s.lost && !nebelOf(s).erinnert) {
  if (process.env.DUMPGRENZE && nebelOf(s).grenze !== "zu") { (await import("node:fs")).writeFileSync("/tmp/lauf-state.json", JSON.stringify(s)); console.log("dumped border day", R.day(s)); break; }
  if (process.env.DUMP && (R.day(s) >= Number(process.env.DUMP) || (process.env.DUMPRING && s.ring >= Number(process.env.DUMPRING)))) { (await import("node:fs")).writeFileSync("/tmp/lauf-state.json", JSON.stringify(s)); console.log("dumped day", R.day(s), "ring", s.ring); break; }
  // morning chores
  if (SPAET.includes("kunst")) kunstMorgen(s);
  if (SPAET.includes("gerede")) geredeTag(s, content);
  for (const k of Object.keys(s.sources)) R.gather(s, k);
  s.beds.forEach((b, i) => { if (!GARTEN || !b.material || K.knospe(s, b.material) === "gezogen" || (s.stock[b.material] ?? 0) < 4) R.harvest(s, i); });
  if (GARTEN) garten();
  // workshop upgrades a keeper buys once the coins are there (more from every source, more nights per lamp)
  if (GARTEN) for (const a of [...AUSBAU].sort((x, y) => priceOf(x.id) - priceOf(y.id))) if (s.coins >= priceOf(a.id) + 8) kaufeAusbau(s, a.id);
  for (const id of ["winde", "docht", "korb"] as const) if (s.coins >= priceOf(id) + 15) kaufeAusbau(s, id);
  // garden: keep every open plant around (seeds from the Krämer), sow the newest and scarcest first
  for (const m of R.seedsForSale(s)) if ((s.stock[m.id] ?? 0) < 2 && !s.beds.some((b) => b.material === m.id) && s.coins >= 20 + R.seedPrice(s, m.id)) R.buySeed(s, m.id);
  const sowable = () => s.world.materials.filter((m) => m.plant && (s.stock[m.id] ?? 0) >= 1 && m.ring <= s.ring).sort((a, b) => b.ring - a.ring || (s.stock[a.id] ?? 0) - (s.stock[b.id] ?? 0));
  for (const id of wanted.keys()) if ((s.stock[id] ?? 0) < 1 && s.coins >= 10 + R.seedPrice(s, id)) R.buySeed(s, id);
  const bedNeed = (id: string) => (wanted.get(id) ?? 0) / (1 + s.beds.filter((x) => x.material === id).length);
  s.beds.forEach((b, i) => {
    const w = sowable().filter((m) => wanted.has(m.id)).sort((a, b2) => bedNeed(b2.id) - bedNeed(a.id))[0];
    const seedM = w ?? sowable().find((m) => !s.beds.some((x) => x.material === m.id)) ?? sowable()[0];
    if (seedM) R.plant(s, i, seedM.id);
  });
  if (nebelOf(s).grenze === "offen") { note("Grenze: Kompass"); kompassFinden(s); }
  else if (nebelOf(s).grenze === "kompass") kompassFinden(s); // daily visit to the fog wall
  const fehlt = laternen();
  // tongues: brew what drives them off, like a keeper who read the hint
  for (const z of [...nebelOf(s).zungen]) {
    const passt = (p: R.Potion) => p.effect === z.effect && p.potency >= z.potency;
    for (const e of s.potions.some(passt) ? [] : experimentSpace(s.world, s.ring).filter(rawOnly)) {
      if (!affordable(e) || !s.vessels.includes(e.vessel)) continue;
      const exp = { ...e, heat: s.ring >= 1 ? e.heat : ("none" as const), cond: R.conditions(s) };
      const o = brew(s.world, exp, { ring: s.ring });
      if (o.backfire || !passt(R.potionLike(s, o, exp))) continue;
      R.doBrew(s, { steps: [...e.steps], vessel: e.vessel, heat: exp.heat }); stats.brews++;
      break;
    }
    const p = s.potions.find(passt);
    if (p && vertreiben(s, z.id, p.id).ok) stats.tongues++; else note(`Zunge bleibt (${z.ort}, ${z.effect} ${z.potency})`);
  }
  // requests
  for (const ar of s.requests.filter((x) => x.status === "open")) {
    const rq = R.requestOf(content, ar)!;
    if (rq.journey && !ar.journeyDone) { if (startJourney(s, content, ar.id).ok) { ort(); arrive(s, content); endJourney(s); stats.journeys++; } }
    if (rq.journey && ["place_item", "find_person", "retrieve_object", "witness"].includes(rq.journey.task) && !ar.journeyDone) continue;
    const space = experimentSpace(s.world, s.ring).filter(rawOnly);
    const useAt = rq.constraints.find((c: any) => c.kind === "useAt") as any;
    let done = false;
    for (const e of space) {
      if (!affordable(e) || !s.vessels.includes(e.vessel) || gespart(e)) continue;
      if (brew(s.world, { ...e, heat: s.ring >= 1 ? e.heat : "none", cond: R.conditions(s) }, { ring: s.ring }).backfire) continue;
      const o = brew({ ...s.world, laws: s.world.laws.filter((l) => l.ring <= s.ring) }, { ...e, cond: R.conditions(s) }, { ring: s.ring });
      if (!R.checkNeeds(s, rq, R.potionLike(s, o, e), "any").ok) continue;
      const b = R.doBrew(s, { steps: [...e.steps], vessel: e.vessel, heat: s.ring >= 1 ? e.heat : "none" }); stats.brews++;
      if (!b.ok || !b.potion || !R.checkNeeds(s, rq, b.potion, "any").ok) continue;
      if (useAt) { let g = 0; while (R.phase(s) !== useAt.time && g++ < 300) R.advance(s, 5, content); }
      const d = R.deliver(s, content, ar.id, b.potion.id);
      if (d.ok) { stats.delivered++; done = true; }
      break;
    }
    if (!done) stats.failedFind++;
  }
  if (besonders(s) && s.potions.length > 4) R.sellPotions(s, s.potions.slice(0, -4).map((p) => p.id));
  // Some fuels burst by day whatever the vessel and are safe only at night: a keeper who saw that brews them then
  if (fehlt) { const d = R.day(s); while (R.phase(s) !== "night" && R.day(s) === d) R.advance(s, 10, content); if (R.phase(s) === "night") laternen(); }
  // The front holds: now there is time for the shelf and the Meisterstücke (never with the lamps' own ingredients)
  if (SPAET.includes("kunst")) { if (!fehlt) kunstTag(s, (id) => wanted.has(id) && (s.stock[id] ?? 0) < 8); kunstAbend(s); }
  nebelTage.push(s.fog);
  // to next dawn
  const d0 = R.day(s); let g = 0;
  while (R.day(s) === d0 && g++ < 1000) { R.advance(s, 10, content); if (GARTEN && g % 6 === 0) s.beds.forEach((b, i) => { const m = b.material; if (m && K.knospe(s, m) === "offen" && R.harvest(s, i)) { note(`Nebelblüte ${m}`); R.plant(s, i, m); } }); }
  for (const { t, r } of laufend(s)) { const n = redeStufe(s, t); rede[n < 0 ? "angst" : n > 0 ? "mut" : "still"]++; const k = `${t}:${r.seit}`; if (!redeAnlass.has(k)) redeAnlass.set(k, r.anlass); }
  if (s.ring !== lastRing) { stats.ringDays.push(R.day(s)); note(`Ring ${s.ring} offen`); lastRing = s.ring; }
}
note(nebelOf(s).erinnert ? "GEWONNEN" : s.lost ? "VERLOREN" : "Zeit um");
console.log(out.filter((l) => !l.includes("kein Brennstoff") || true).slice(-40).join("\n"));
if (GARTEN) console.log(JSON.stringify({ ...werte(s), rang: rang(s), ausbau: s.ausbau?.length, boden: s.beds.map((b) => b.boden ?? 0), erde: K.gartenOf(s).erde }));
console.log(JSON.stringify({ seed, ergebnis: nebelOf(s).erinnert ? "Sieg" : s.lost ? "Verlust" : "Zeit", tag: R.day(s), nebel: nebelTage, ...stats, stuecke: s.kunst?.stuecke.filter((x) => x.fertig !== undefined).map((x) => `${x.id}@${x.fertig}`), expired: s.requests.filter((r) => r.status === "expired").length, failed: s.requests.filter((r) => r.status === "failed").length, housesLost: s.housesLost, coins: s.coins, vessels: s.vessels, grenze: nebelOf(s).grenze, gerede: { ...rede, brauch: s.gerede?.brauch ?? [], anlass: [...redeAnlass].map(([k, a]) => `${k.split(":")[0]}/${a}`) } }));
