// Can every law of a world be written down, proven at the bench and entered into the codex? Plays each ring with full
// shelves: tastes every ingredient alone, then for each law pins the true theory and follows the notebook's own test
// suggestions (pruefversuch) until it is proven. Afterwards nothing may be left unexplained.
//   npm run gesetze -- [worlds=6] [prefix=GESETZ-]
import { loadContent } from "../src/dorf/load.ts";
import { generateSolvableWorld } from "../src/magic/solver/identify.ts";
import { pruefeGesetze, vergleichNennt } from "./gesetze.ts";

const n = Number(process.argv[2] ?? 6), prefix = process.argv[3] ?? "GESETZ-";
const content = loadContent();
let gesetze = 0, schlecht = 0, meist = 0;
for (let i = 0; i < n; i++) {
  const seed = `${prefix}${i}`, cw = generateSolvableWorld(seed);
  if (!cw.ok) { console.log(`${seed}: Welt nicht bestanden, übersprungen`); continue; }
  const r = pruefeGesetze(cw.world, content);
  gesetze += r.gesetze; schlecht += r.offen.length + r.unerklaert.length; meist = Math.max(meist, r.meisteVersuche);
  // Not a fault (the builder can state every law), but worth knowing: random comparisons did not bring these up
  const stumm = cw.world.laws.filter((l) => !vergleichNennt(cw.world, l));
  if (stumm.length) console.log(`${seed}: kein Vergleich nennt ${stumm.map((l) => l.template).join(", ")}`);
  console.log(`${seed}: ${r.gesetze} Gesetze, höchstens ${r.meisteVersuche} Prüfversuche${[...r.offen, ...r.unerklaert].map((x) => `\n  ! ${x}`).join("")}`);
}
console.log(`${gesetze} Gesetze in ${n} Welten, ${schlecht} Probleme, höchstens ${meist} Prüfversuche für eins.`);
if (schlecht) process.exitCode = 1;
