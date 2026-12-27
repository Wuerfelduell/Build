import { nebelStaende } from "./hilfe/nebel-stand.ts";
import { dorfStaende } from "./hilfe/dorf-stand.ts";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { welten } from "../tools/pruefstand/welten.ts";
import { loadContent } from "../src/dorf/load.ts";
import { advance, newRun, type RunState } from "../src/game/run.ts";
import { saveRun } from "../src/game/save.ts";

const cache = "tests-browser/.cache";
mkdirSync(cache, { recursive: true });
const hash = createHash("sha256");
for (const dir of ["src", "content", "tools/pruefstand"]) {
  for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()) {
    const file = dir + "/" + name;
    if (statSync(file).isFile()) hash.update(file).update("\0").update(readFileSync(file));
  }
}
for (const datei of ["tools/lauf-cli.ts", "tests-browser/vorbereiten.ts", "tests-browser/hilfe/dorf-stand.ts",
  "tests-browser/hilfe/nebel-stand.ts", "tests-browser/hilfe/nebel-bot.ts"]) hash.update(readFileSync(datei));
const key = hash.digest("hex");
const manifest = cache + "/staende.json";
if (!existsSync(manifest) || JSON.parse(readFileSync(manifest, "utf8")).key !== key) {
  const c = loadContent();
  // Der bestehende Prüfstand verwendet generateCheckedWorld und solveOuterRings
  // für alle vier Ringe. Damit startet kein konkurrierender Ring-Worker.
  const start = newRun("PROBE-1", c, { world: welten("PROBE-1")[3]!.world });
  const morgen = structuredClone(start);
  advance(morgen, 600, c);
  const nebel = nebelStaende(welten("PRUEF-2")[3]!.world);
  const runs: Record<string, RunState> = { start, morgen, ...nebel, ...dorfStaende(start, nebel.ring1!, nebel.ring3!) };
  const staende: Record<string, Record<string, string>> = {};
  for (const [name, s] of Object.entries(runs)) {
    const daten: Record<string, string> = {};
    if (!saveRun(s, { setItem(k, v) { daten[k] = v; } })) throw Error("Speichern von " + name);
    staende[name] = daten;
  }
  writeFileSync(manifest, JSON.stringify({ key, staende }));
}
