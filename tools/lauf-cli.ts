// A whole run, played by an informed bot: it knows the world's truth but obeys stock, coins, vessels and time
// (gathers each morning, brews lamp fuel that holds tonight, serves requests at their hour, walks journeys without
// fights, visits the fog wall after the compass). It measures pacing, not difficulty for a human: on which day each
// ring opens, whether the border can be held, where fuel or coins run out.
//   npm run lauf -- [seed=BOT-1] [maxDays=40]
// DUMPGRENZE=1 writes it once the border path opens. DUMP=<day> or DUMPRING=<ring> writes the run state to /tmp/lauf-state.json (load it as the save to look around).
import { loadContent } from "../src/dorf/load.ts";
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import { brew, vesselById, VESSELS } from "../src/magic/index.ts";
import { experimentSpace } from "../src/magic/engine/space.ts";
import { lampCandidates } from "../src/magic/generate/fog.ts";
import * as R from "../src/game/run.ts";
import { have } from "../src/game/verarbeiten.ts";
import { lampenNoetig, lampenRing, nebelOf, kompassFinden, frontFor } from "../src/game/nebel.ts";
import { startJourney, arrive, endJourney } from "../src/game/journey.ts";
import { BALANCE } from "../src/game/balance.ts";

const content = loadContent();
const PROC = process.argv[4] === "proc";
const seed = process.argv[2] ?? "BOT-1";
const maxDays = Number(process.argv[3] ?? 40);
let cw = generateCheckedWorld(seed);
let world = cw.world;
for (let r = 1; r < 4; r++) world = solveRing(world, r).world; // what the background worker does
const s = R.newRun(seed, content, { world });
const out: string[] = [];
const note = (t: string) => out.push(`D${R.day(s)} ${R.phase(s)} fog${s.fog} r${s.ring} $${s.coins}: ${t}`);
const affordable = (e: any) => {
  const need: Record<string, number> = {};
  for (const st of e.steps) need[st.material + "|" + st.process] = (need[st.material + "|" + st.process] ?? 0) + st.dose;
  return Object.entries(need).every(([k, n]) => { const [m, p] = k.split("|"); return have(s, m!, p as any) >= n; });
};
const rawOnly = (e: any) => e.steps.every((st: any) => st.process === "none");
const stats = { brews: 0, lamps: 0, delivered: 0, failedFind: 0, noFuel: 0, journeys: 0, ringDays: [] as number[], vesselsBought: [] as string[] };
function lampFor(target: number) {
  const front = frontFor(s, target);
  const truth3 = { ...s.world, laws: s.world.laws.filter((l) => l.ring <= 3) };
  const cands = (target >= 4 ? experimentSpace(s.world, 3).filter((e) => e.cond.phase === "night" && brew(truth3, { ...e, cond: { ...e.cond, weather: "clear", moon: "new" } }, { ring: 3 }).effect?.id === "ward") : lampCandidates(s.world, Math.min(target, s.ring))).filter(PROC ? () => true : rawOnly);
  if (target >= 4 && !(globalThis as any).told) { (globalThis as any).told = 1; note(`Grenz-Kandidaten ${cands.length}, davon roh ${cands.filter(rawOnly).length}, haltend jetzt ${cands.filter((e) => s.vessels.some((v) => R.lampTest(s, R.potionLike(s, brew(s.world, { ...e, vessel: v, cond: R.conditions(s) }, { ring: s.ring }), { ...e, vessel: v }), v))).length}, Stärke ${nebelOf(s).grenzStaerke}`); }
  const tests = cands.map((e) => ({ e, ok: (v: string) => R.lampTest(s, R.potionLike(s, brew(s.world, { ...e, vessel: v, cond: R.conditions(s) }, { ring: s.ring }), { ...e, vessel: v }), v) }));
  // owned vessel, affordable stock
  const safeNow = (e: any, v: string) => !brew(s.world, { ...e, vessel: v, heat: s.ring >= 1 ? e.heat : "none", cond: R.conditions(s) }, { ring: s.ring }).backfire;
  for (const t of tests) for (const v of s.vessels) if (affordable(t.e) && t.ok(v)) for (const bv of s.vessels) if (safeNow(t.e, bv)) return { e: { ...t.e, vessel: bv }, frame: v };
  return { e: null, buy: tests.flatMap((t) => VESSELS.filter((v) => !s.vessels.includes(v.id) && t.ok(v.id)).map((v) => v.id)) };
}
let lastRing = 0;
while (R.day(s) <= maxDays && !s.lost && !nebelOf(s).erinnert) {
  if (process.env.DUMPGRENZE && nebelOf(s).grenze !== "zu") { (await import("node:fs")).writeFileSync("/tmp/lauf-state.json", JSON.stringify(s)); console.log("dumped border day", R.day(s)); break; }
  if (process.env.DUMP && (R.day(s) >= Number(process.env.DUMP) || (process.env.DUMPRING && s.ring >= Number(process.env.DUMPRING)))) { (await import("node:fs")).writeFileSync("/tmp/lauf-state.json", JSON.stringify(s)); console.log("dumped day", R.day(s), "ring", s.ring); break; }
  // morning chores
  for (const k of Object.keys(s.sources)) R.gather(s, k);
  s.beds.forEach((b, i) => { R.harvest(s, i); });
  s.beds.forEach((b, i) => { const seedM = s.world.materials.find((m) => m.plant && (s.stock[m.id] ?? 0) > 1 && m.ring <= s.ring); if (seedM) R.plant(s, i, seedM.id); });
  if (nebelOf(s).grenze === "offen") { note("Grenze: Kompass"); kompassFinden(s); }
  else if (nebelOf(s).grenze === "kompass") kompassFinden(s); // daily visit to the fog wall
  // lamps
  const target = lampenRing(s);
  const need = lampenNoetig(target);
  let guard = 0;
  while (guard++ < 8) {
    const night = { ...R.conditions(s), phase: "night" as const };
    const holding = s.lamps.filter((l) => l.ring === target && l.nightsLeft > 0 && R.lampTest(s, l.fuel, l.frame, night, l.ring)).length;
    if (holding >= need) break;
    const f = lampFor(target);
    if (!f.e) {
      const buy = [...new Set(f.buy)].map((id) => vesselById(id)).sort((a, b) => a.price - b.price)[0];
      if (buy && s.coins >= buy.price && R.buyVessel(s, buy.id)) { stats.vesselsBought.push(buy.id); note(`kauft ${buy.id}`); continue; }
      stats.noFuel++; note(`kein Brennstoff (Ring ${target}, halten ${holding}/${need}${buy ? `, Gefäß ${buy.id} kostet ${buy.price}` : ""})`); break;
    }
    const r = R.doBrew(s, { steps: [...f.e.steps], vessel: f.e.vessel, heat: s.ring >= 1 ? f.e.heat : "none" }); stats.brews++;
    if (!r.ok || !r.potion) { note("Brauen schlug fehl " + (r.ok ? "Rückschlag" : r.error)); break; }
    const l = R.lightLamp(s, r.potion.id, f.frame); stats.lamps++;
    if (!l.ok) note("Laterne hält nicht?!");
  }
  // requests
  for (const ar of s.requests.filter((x) => x.status === "open")) {
    const rq = R.requestOf(content, ar)!;
    if (rq.journey && !ar.journeyDone) { if (startJourney(s, content, ar.id).ok) { arrive(s, content); endJourney(s); stats.journeys++; } }
    if (rq.journey && ["place_item", "find_person", "retrieve_object", "witness"].includes(rq.journey.task) && !ar.journeyDone) continue;
    const space = experimentSpace(s.world, s.ring).filter(rawOnly);
    const useAt = rq.constraints.find((c: any) => c.kind === "useAt") as any;
    let done = false;
    for (const e of space) {
      if (!affordable(e) || !s.vessels.includes(e.vessel)) continue;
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
  // to next dawn
  const d0 = R.day(s); let g = 0;
  while (R.day(s) === d0 && g++ < 1000) R.advance(s, 10, content);
  if (s.ring !== lastRing) { stats.ringDays.push(R.day(s)); note(`Ring ${s.ring} offen`); lastRing = s.ring; }
}
note(nebelOf(s).erinnert ? "GEWONNEN" : s.lost ? "VERLOREN" : "Zeit um");
console.log(out.filter((l) => !l.includes("kein Brennstoff") || true).slice(-40).join("\n"));
console.log(JSON.stringify({ seed, ...stats, expired: s.requests.filter((r) => r.status === "expired").length, failed: s.requests.filter((r) => r.status === "failed").length, housesLost: s.housesLost, coins: s.coins, vessels: s.vessels, grenze: nebelOf(s).grenze }));
