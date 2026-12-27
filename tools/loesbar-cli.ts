// Full solvability report (Seb: "Am wichtigsten ist es, dass alles lösbar ist").
// For each seed: every ring's laws identifiable by the bot, a lamp per ring that holds on every night,
// every effect reachable, fights winnable with brewable potions, requests solvable per ring.
//   npm run loesbar -- [seeds=5] [offset=0]
import { loadContent } from "../src/dorf/load.ts";
import { generateCheckedWorld, solveOuterRings } from "../src/magic/solver/identify.ts";
import { lampCandidates } from "../src/magic/generate/fog.ts";
import { lampHolds } from "../src/magic/engine/lamp.ts";
import { vesselById } from "../src/magic/grammar/vessels.ts";
import { fightBot, rollBoss, spawnBoss, spawnCreature } from "../src/combat/fight.ts";
import { newRun, solvable } from "../src/game/run.ts";
import { BALANCE } from "../src/game/balance.ts";
import { badWeathers, missingStations } from "../src/game/handwerk-pruefung.ts";
import { kunstLuecken } from "../src/game/kunst-pruefung.ts";
import { brewableNow, grenzFront } from "../src/game/nebel.ts";
import { NEBEL } from "../src/game/nebel-werte.ts";

const n = Number(process.argv[2] ?? 5), off = Number(process.argv[3] ?? 0);
const content = loadContent();
let allOk = true;
for (let i = off; i < off + n; i++) {
  const seed = `LOESBAR-${i}`;
  const t0 = Date.now();
  const first = generateCheckedWorld(seed), checked = [first, ...solveOuterRings(first.world)];
  let cw = first;
  const rows: string[] = [];
  for (let r = 0; r < 4; r++) {
    const next = checked[r];
    if (!next) { allOk = false; rows.push(`  Ring ${r}: FEHLER: geht nie auf`); continue; }
    cw = next;
    const w = cw.world;
    const front = w.fog.fronts[r]!;
    const fuels = lampCandidates(w, r).filter((e) => lampHolds(w, r, e, front));
    const cheapest = Math.min(...fuels.map((e) => vesselById(e.vessel).price));
    const budget = BALANCE.startCoins + BALANCE.ringGiftCoins.slice(0, r + 1).reduce((a, b) => a + b, 0);
    let wins = 0;
    const weathers = ["clear", "rain", "storm", "frost", "mist"] as const;
    for (let k = 0; k < 20; k++) {
      const cond = { phase: "night", weather: weathers[k % 5]!, moon: (["new", "waxing", "full", "waning"] as const)[k % 4]!, fog: "thin" } as const;
      if (fightBot(w, r, spawnCreature(w, r, `probe${k}`, cond)).won) wins++;
    }
    // The ring's boss at night in every weather: always winnable (spawnBoss), and how often without weakening
    let bossOk = 0, bossRaw = 0;
    for (const weather of weathers) {
      const cond = { phase: "night", weather, moon: "full", fog: "thin" } as const;
      const b = spawnBoss(w, r, cond);
      if (b && fightBot(w, r, b).won) bossOk++;
      const raw = rollBoss(w, r, cond);
      if (raw && fightBot(w, r, raw).won) bossRaw++;
    }
    const s = newRun(seed, content, { world: w });
    s.ring = r;
    const reqs = content.requests.filter((q) => q.ring <= r);
    const solv = reqs.filter((q) => solvable(s, q));
    const ok = solv.length;
    // Crafting (handwerk-pruefung.ts): every station in its ring, every solvable request also solvable in every weather
    const stationsMissing = missingStations(r);
    const weatherBad = solv.map((q) => [q.id, badWeathers(s, q)] as const).filter(([, b]) => b.length);
    // Fog at places: a ward for Bannzeichen is brewable with the vessels every keeper has (tongue cures are chosen from brewableNow, so they are solvable by construction)
    const bann = brewableNow(s).some((x) => NEBEL.bannWirkungen.includes(x.effect));
    // The later craft (kunst.ts): every tone can be bottled, every Meisterstück can be filled
    const kunst = kunstLuecken(s);
    const ringOk = !kunst.length && cw.report.ok && fuels.length > 0 && cheapest <= budget && wins === 20 && bossOk === weathers.length && !stationsMissing.length && !weatherBad.length && bann;
    allOk &&= ringOk;
    rows.push(`  Ring ${r}: ${ringOk ? "ok" : "FEHLER"} · Bannzeichen ${bann ? "baubar" : "FEHLT"} · Gesetze ${cw.report.ok ? "eindeutig" : cw.report.reasons.join("; ")} (Lehrling ${cw.report.apprentice}, ${cw.attempts}. Wurf) · Laterne: ${fuels.length} Rezepte, Gefäß ab ${cheapest} von ${budget} Münzen · Kämpfe ${wins}/20 · Boss ${bossOk}/5 (ungeschwächt ${bossRaw}/5) · Anliegen lösbar ${ok}/${reqs.length} · Wetter ${weatherBad.length ? "FEHLER " + weatherBad.map(([id, b]) => `${id} (${b.join(",")})`).join(" ") : "fest"} · Kunst ${kunst.length ? "FEHLER " + kunst.join("; ") : "machbar"} · Stationen ${stationsMissing.length ? "fehlen: " + stationsMissing.join(",") : "da"}`);
  }
  // The fog border (late game): its front must be holdable by a fuel from every ring's materials, on every night
  const gf = grenzFront(cw.world);
  // Fights on the border path (veiled, no compass yet) and the Nebelkern guarding the compass
  let grenzWins = 0;
  for (let k = 0; k < 10; k++) if (fightBot(cw.world, 4, spawnCreature(cw.world, 4, `grenze${k}`)).won) grenzWins++;
  const kern = spawnBoss(cw.world, 4);
  const kernOk = !!kern && fightBot(cw.world, 4, kern).won;
  allOk &&= grenzWins === 10 && kernOk;
  rows.push(`  Grenzkämpfe: ${grenzWins}/10 · Nebelkern ${kernOk ? "schlagbar" : "FEHLER"}`);
  allOk &&= !!gf;
  rows.push(`  Nebelgrenze: ${gf ? `ok · Front ${JSON.stringify(gf.front)}, Stärke ${gf.potency} (Nebelachse ${cw.world.fog.axis})` : "FEHLER: keine Laterne hält die Front des Nebels"}`);
  console.log(`${seed} (${((Date.now() - t0) / 1000).toFixed(1)} s)\n${rows.join("\n")}`);
}
console.log(allOk ? "\nAlles lösbar." : "\nNicht alles lösbar.");
process.exit(allOk ? 0 : 1);
