// Einstieg (first days) pacing, two keepers per world:
//  - a naive one who brews random mixes of the start stock: brews until the first sign, ward and lamp fuel;
//  - one who follows the master's note (einstieg.ts): how many amount combinations of the note hold a lamp tonight,
//    and whether the start stock covers three working lamps (the master's + two own = Ring 1).
//   npm run einstieg -- [seeds=30] [offset=0]
import { loadContent } from "../src/dorf/load.ts";
import { newRun, doBrew, lampTest, conditions } from "../src/game/run.ts";
import { lampHolds } from "../src/magic/engine/lamp.ts";
import { meisterRezept } from "../src/game/einstieg.ts";
import { stream } from "../src/magic/rng.ts";

const n = Number(process.argv[2] ?? 30), off = Number(process.argv[3] ?? 0);
const content = loadContent();
const rows: number[][] = [];
let bad = 0;
for (let i = off; i < off + n; i++) {
  const seed = `EIN-${i}`;
  const s = newRun(seed, content);
  // The note: every amount combination in the note's order, at night in clear weather
  const exp = meisterRezept(s);
  let holds = 0, total = 0, need = 0;
  if (exp && s.zettel) {
    const hidden = s.zettel.materials.map((_, j) => j).filter((j) => s.zettel!.doses?.[j] == null);
    for (let c = 0; c < 3 ** hidden.length; c++) {
      const steps = exp.steps.map((st, j) => { const h = hidden.indexOf(j); return h < 0 ? st : { ...st, dose: (1 + (Math.floor(c / 3 ** h) % 3)) as 1 | 2 | 3 }; });
      total++;
      if (lampHolds(s.world, 0, { ...exp, steps }, s.world.fog.fronts[0]!)) holds++;
    }
    // Stock for two more lamps of the master's fuel
    need = Math.max(...s.zettel.materials.map((m) => 3 * exp.steps.filter((st) => st.material === m).reduce((a, st) => a + st.dose, 0) / (s.stock[m] ?? 1)));
  } else bad++;
  // Naive keeper
  const R = stream(seed, "bot"); const rng = () => R.next();
  const mats = Object.keys(s.stock);
  let firstSign = -1, firstLamp = -1, brews = 0;
  for (let k = 0; k < 40; k++) {
    const pool = mats.filter((m) => (s.stock[m] ?? 0) > 0);
    if (!pool.length) break;
    const cnt = 1 + Math.floor(rng() * Math.min(3, pool.length));
    const pick = [...pool].sort(() => rng() - 0.5).slice(0, cnt);
    const steps = pick.map((m) => ({ material: m, dose: Math.min(s.stock[m]!, 1 + Math.floor(rng() * 2)) as 1 | 2 | 3, process: "none" as const }));
    const r = doBrew(s, { steps, vessel: s.vessels[0]! });
    if (!r.ok) continue;
    brews++;
    if (r.potion?.sign && firstSign < 0) firstSign = brews;
    if (r.potion && firstLamp < 0 && s.vessels.some((v) => lampTest(s, r.potion!, v, { ...conditions(s), phase: "night" }))) firstLamp = brews;
  }
  rows.push([firstSign, firstLamp, holds, total, need]);
  console.log(`${seed}: Zettel ${s.zettel?.materials.length ?? 0} Zutaten, ${holds}/${total} offene Mengen halten, Vorrat für 3 Laternen ${need <= 1 ? "reicht" : `fehlt (${need.toFixed(1)}x)`} · Zufall: Zeichen ab ${firstSign}, Laterne ab ${firstLamp}`);
}
const med = (a: number[]) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : -1; };
console.log(`\nOhne Zettel: ${bad}. Zufall: Zeichen Median ${med(rows.map((r) => r[0]!))}, Laterne nie in ${rows.filter((r) => r[1]! < 0).length}/${rows.length}. Zettel: Vorrat für 3 Laternen reicht in ${rows.filter((r) => r[4]! <= 1).length}/${rows.length}.`);
process.exit(bad ? 1 : 0);
