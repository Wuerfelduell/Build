import { fightBot, rollBoss, rollCreature, spawnBoss, spawnCreature } from "../../src/combat/fight.ts";
import { loadContent } from "../../src/dorf/load.ts";
import { BALANCE } from "../../src/game/balance.ts";
import { badWeathers, missingStations } from "../../src/game/handwerk-pruefung.ts";
import { brewableNow, grenzFront } from "../../src/game/nebel.ts";
import { NEBEL } from "../../src/game/nebel-werte.ts";
import { adaptRequest, newRun, requestOf, solvable, type ActiveRequest } from "../../src/game/run.ts";
import { lampHolds } from "../../src/magic/engine/lamp.ts";
import { lampCandidates } from "../../src/magic/generate/fog.ts";
import { MOONS, WEATHERS } from "../../src/magic/grammar/invariants.ts";
import { vesselById } from "../../src/magic/grammar/vessels.ts";
import type { CheckedWorld } from "../../src/magic/solver/identify.ts";
import type { World } from "../../src/magic/types.ts";
import { einstieg, lauf } from "./bot.ts";
import { welten } from "./welten.ts";

const content = loadContent();

function kampf(w: World, r: number) {
  // Gleiche Proben wie loesbar, einschließlich der verschleierten Grenze.
  const border = r === 4;
  const fights = border ? 10 : 20;
  let wins = 0, bosses = 0;
  for (let k = 0; k < fights; k++) {
    const foe = border ? spawnCreature(w, r, `grenze${k}`) : spawnCreature(w, r, `probe${k}`, {
      phase: "night", weather: WEATHERS[k % WEATHERS.length]!, moon: MOONS[k % MOONS.length]!, fog: "thin",
    });
    if (fightBot(w, r, foe).won) wins++;
  }

  // Ungeschwächt zwei statt acht Würfe pro Wetter. Der Nebelkern tritt
  // wie in kampf-cli gegen Tränke aus Ring 3 an.
  const raw = [], rawBoss = [];
  for (const weather of WEATHERS) {
    const cond = { phase: "night", weather, moon: "full", fog: "thin" } as const;
    if (!border || weather === "clear") {
      const boss = spawnBoss(w, r, border ? undefined : cond);
      if (boss && fightBot(w, r, boss).won) bosses++;
    }
    for (let k = 0; k < 2; k++) {
      const foe = rollCreature(w, r, `bericht-${weather}-${k}`, cond);
      const { won, rounds, potions } = fightBot(w, r, foe);
      raw.push({ weather, name: foe.name, won, rounds, potions });
    }
    const boss = rollBoss(w, r, cond);
    if (boss) {
      const { won, rounds, potions } = fightBot(w, Math.min(3, r), boss);
      rawBoss.push({ weather, name: boss.name, won, rounds, potions });
    }
  }
  const bossFights = border ? 1 : WEATHERS.length;
  const reasons = [];
  if (wins < fights) reasons.push(`Kämpfe ${wins}/${fights}`);
  if (bosses < bossFights) reasons.push(`Boss ${bosses}/${bossFights}`);
  return { wins, fights, bosses, bossFights, raw, rawBoss, reasons };
}

function pruefeRing({ world: w, report, attempts }: CheckedWorld, ring: number) {
  const combat = kampf(w, ring);
  const reasons = [...report.reasons, ...combat.reasons];
  if (!report.ok || w.meta.checked !== ring) reasons.push("Ring vom Generator nicht freigegeben");
  const fuels = lampCandidates(w, ring).filter(e => lampHolds(w, ring, e, w.fog.fronts[ring]!));
  const cheapest = fuels.length ? Math.min(...fuels.map(e => vesselById(e.vessel).price)) : null;
  const budget = BALANCE.startCoins + BALANCE.ringGiftCoins.slice(0, ring + 1).reduce((a, b) => a + b, 0);
  if (cheapest === null) reasons.push("Keine haltende Laterne");
  else if (cheapest > budget) reasons.push(`Gefäß kostet ${cheapest} bei ${budget} Münzen`);

  const s = newRun(w.seed, { ...content, requests: [] }, { world: w, ohneErbe: true });
  s.ring = ring;
  const stations = missingStations(ring);
  if (stations.length) reasons.push("Stationen fehlen für " + stations.join(", "));
  const ward = brewableNow(s).some(x => NEBEL.bannWirkungen.includes(x.effect));
  if (!ward) reasons.push("Kein Bannzeichen braubar");

  const open = content.requests.filter(q => q.ring <= ring);
  const solved = open.filter(q => solvable(s, q));
  for (const q of solved) {
    const bad = badWeathers(s, q);
    if (bad.length) reasons.push(`${q.id} bei ${bad.join(", ")} unlösbar`);
  }
  const need = (ring ? BALANCE.maxOpenRequests : BALANCE.startRequests) + 2;
  if (!solved.length) reasons.push("Kein Anliegen lösbar");
  const story = open.filter(q => q.ring === ring && q.reveals?.length).map(q => {
    const adapt = adaptRequest(s, q);
    const effective = requestOf(content, { request: q.id, adapt: adapt ?? undefined } as ActiveRequest)!;
    const ok = solvable(s, effective);
    if (!ok) reasons.push(`Geschichte ${q.id} auch nach Anpassung unlösbar`);
    return { id: q.id, ok, adapt };
  });
  const requests = { total: open.length, solved: solved.map(q => q.id), need, enough: solved.length >= need, story };
  return { ring, ok: !reasons.length, reasons, attempts, report, fuels: fuels.length, cheapest, budget, ward, stations, requests, combat };
}

export function pruefen(seed: string) {
  const checked = welten(seed);
  const world = checked[3]!.world;
  const start = einstieg(checked[0]!.world);
  const run = lauf(world);
  const rings = checked.map(pruefeRing);
  const combat = kampf(world, 4);
  const front = grenzFront(world);
  const reasons = [...combat.reasons];
  if (!front) reasons.push("Keine Laterne hält die Nebelgrenze");
  const border = { ring: 4, ok: !reasons.length, reasons, front, combat };
  const story = rings.flatMap(r => r.requests.story);
  const solved = new Set(rings.flatMap(r => r.requests.solved));
  const history = {
    total: story.length, solved: story.filter(q => q.ok).length, adapted: story.filter(q => q.adapt).length,
    original: story.filter(q => solved.has(q.id)).length,
  };
  return { seed, ok: border.ok && rings.every(r => r.ok), run, start, rings, border, history };
}

export type Messung = ReturnType<typeof pruefen>;
