// Request coverage across seeds (Seb: "Am wichtigsten ist es, dass alles lösbar ist").
// Worlds differ per seed (which effects exist, which laws), so a request is not solvable in every world.
// The game only offers solvable ones; this report shows, per request, in how many worlds it can be
// solved at its own ring, and per seed and ring how many requests are on offer (enough to fill the
// workshop's queue?). Checked worlds are cached in tools/.cache/ (slow to make, fast to reuse).
//   npm run anliegen -- [seeds=8] [offset=0]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadContent } from "../src/dorf/load.ts";
import { generateSolvableWorld } from "../src/magic/solver/identify.ts";
import { GENERATOR_VERSION } from "../src/magic/grammar/invariants.ts";
import { MATERIAL_POOL } from "../src/magic/grammar/materials.ts";
import { adaptRequest, newRun, requestOf, solvable } from "../src/game/run.ts";
import { BALANCE } from "../src/game/balance.ts";
import type { World } from "../src/magic/types.ts";

const n = Number(process.argv[2] ?? 8), off = Number(process.argv[3] ?? 0);
const content = loadContent();
const dir = new URL("./.cache/", import.meta.url);
mkdirSync(dir, { recursive: true });

function world(seed: string): World {
  // The pool size is part of the key: a new material reshuffles every world
  const f = new URL(`welt-${GENERATOR_VERSION}-p${MATERIAL_POOL.length}-${seed}.json`, dir);
  if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8")) as World;
  const w = generateSolvableWorld(seed).world;
  writeFileSync(f, JSON.stringify(w));
  return w;
}

const hits = new Map<string, number>(content.requests.map((r) => [r.id, 0]));
const storyReqs = content.requests.filter((r) => r.reveals?.length);
let storyOk = 0, storyBent = 0;
const storyLost: string[] = [];
const short: string[] = [];
for (let i = off; i < off + n; i++) {
  const seed = `ANLIEGEN-${i}`;
  const w = world(seed);
  const row: string[] = [];
  const solvedSomewhere = new Set<string>();
  for (let r = 0; r < 4; r++) {
    const s = newRun(seed, { ...content, requests: [] }, { world: w });
    s.ring = r;
    const open = content.requests.filter((q) => q.ring <= r);
    const ok = open.filter((q) => solvable(s, q));
    for (const q of ok) if (q.ring === r) hits.set(q.id, hits.get(q.id)! + 1);
    for (const q of ok) solvedSomewhere.add(q.id);
    // Story steps bend to the world (adaptRequest); after that each must be solvable at its own ring
    for (const q of storyReqs.filter((x) => x.ring === r)) {
      const adapt = adaptRequest(s, q);
      const eff = requestOf(content, { request: q.id, ...(adapt ? { adapt } : {}) } as never)!;
      if (solvable(s, eff)) { storyOk++; if (adapt) storyBent++; } else storyLost.push(`${seed} ${q.id}`);
    }
    const need = r === 0 ? BALANCE.startRequests + 2 : BALANCE.maxOpenRequests + 2;
    if (ok.length < need) short.push(`${seed} Ring ${r}: nur ${ok.length} lösbar (Ziel ${need})`);
    row.push(`R${r} ${ok.length}/${open.length}`);
  }
  // Story beats: a secret can be learned if its request is solvable in some ring from its own on
  const beats = storyReqs.filter((q) => solvedSomewhere.has(q.id)).length;
  console.log(`${seed}: ${row.join(" · ")} · Geschichte ohne Anpassung ${beats}/${storyReqs.length}`);
}
console.log("\nPro Anliegen: in wie vielen Welten an seinem eigenen Ring lösbar");
for (const q of [...content.requests].sort((a, b) => a.ring - b.ring || a.id.localeCompare(b.id))) {
  const h = hits.get(q.id)!;
  console.log(`  ${h === 0 ? "NIE " : h < n / 2 ? "SELTEN" : "    "} R${q.ring} ${q.id.padEnd(28)} ${h}/${n}  (${q.needs.anyOf.join(", ")})`);
}
if (short.length) console.log(`\nZu wenig Auswahl:\n  ${short.join("\n  ")}`);
console.log(`\nGeschichte: ${storyOk}/${storyReqs.length * n} Schritte lösbar, davon ${storyBent} an die Welt angepasst.`);
if (storyLost.length) console.log(`VERLOREN:\n  ${storyLost.join("\n  ")}`);
// Story steps bend to the world, so only plain requests can be "never"
const never = [...hits].filter(([id, h]) => h === 0 && !content.requests.find((q) => q.id === id)?.reveals?.length);
console.log(never.length ? `\n${never.length} Anliegen in keiner Welt lösbar.` : "\nJedes Anliegen ist in mindestens einer Welt lösbar.");
process.exit(never.length || storyLost.length ? 1 : 0);
