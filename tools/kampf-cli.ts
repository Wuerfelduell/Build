// Combat report for balancing (Seb balances werte.ts and wesen.ts): per ring, how the fight bot does against every
// creature kind and the ring's boss at night, in every weather. Raw rolls, before spawnCreature weakens anything:
// a win rate under 100% means the game had to weaken some of those creatures to keep every fight winnable.
//   npm run kampf -- [seeds=3] [offset=0]
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import { fightBot, rollBoss, rollCreature } from "../src/combat/fight.ts";
import { BESTIARY, kindsForRing } from "../src/combat/wesen.ts";
import type { Conditions } from "../src/magic/index.ts";

const n = Number(process.argv[2] ?? 3), off = Number(process.argv[3] ?? 0);
const WEATHERS = ["clear", "rain", "storm", "frost", "mist"] as const;
type Row = { fights: number; wins: number; rounds: number; potions: number };
const table = new Map<string, Row>();
const add = (k: string, r: ReturnType<typeof fightBot>) => {
  const t = table.get(k) ?? { fights: 0, wins: 0, rounds: 0, potions: 0 };
  t.fights++;
  if (r.won) { t.wins++; t.rounds += r.rounds; t.potions += r.potions; }
  table.set(k, t);
};
for (let i = off; i < off + n; i++) {
  let cw = generateCheckedWorld(`LOESBAR-${i}`);
  for (let r = 0; r < 4; r++) {
    if (r > 0) cw = solveRing(cw.world, r);
    const w = cw.world;
    for (const weather of WEATHERS) {
      const cond: Conditions = { phase: "night", weather, moon: "full", fog: "thin" };
      for (let k = 0; k < 8; k++) { const c = rollCreature(w, r, `bericht-${weather}-${k}`, cond); add(`R${r} ${c.name}`, fightBot(w, r, c)); }
      const boss = rollBoss(w, r, cond);
      if (boss) add(`R${r} BOSS ${boss.name}`, fightBot(w, r, boss));
    }
    if (r === 3) for (const weather of WEATHERS) {
      const end = rollBoss(w, 4, { phase: "night", weather, moon: "full", fog: "thin" });
      if (end) add(`R4 BOSS ${end.name}`, fightBot(w, 3, end));
    }
    console.error(`LOESBAR-${i} Ring ${r} fertig`);
  }
}
console.log("Gegner".padEnd(34), "Siege ", "Runden", "Tränke");
for (const [k, t] of [...table].sort()) console.log(k.padEnd(34), `${t.wins}/${t.fights}`.padEnd(6), (t.rounds / Math.max(1, t.wins)).toFixed(1).padStart(6), (t.potions / Math.max(1, t.wins)).toFixed(1).padStart(6));
console.log(`\nArten: ${BESTIARY.filter((k) => !k.boss).length}, Bosse: ${BESTIARY.filter((k) => k.boss).length}. Arten pro Ring: ${[0, 1, 2, 3].map((r) => kindsForRing(r).length).join("/")}`);
