import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { GENERATOR_VERSION } from "../src/magic/grammar/invariants.ts";
import { MATERIAL_POOL } from "../src/magic/grammar/materials.ts";
import { messcache } from "./pruefstand/messcache.ts";
import { bericht } from "./pruefstand/bericht.ts";
import type { Messung } from "./pruefstand/pruefen.ts";
import type { Stand } from "./pruefstand/vergleich.ts";

function argumente(args: string[]) {
  const values = args.filter(x => !x.startsWith("--parallel="));
  const options = args.filter(x => x.startsWith("--parallel="));
  const count = Number(values[0] ?? 20), offset = Number(values[1] ?? 0);
  const parallel = Number(options[0]?.split("=")[1] ?? Math.max(1, availableParallelism() - 1));
  if (values.length > 2 || options.length > 1 || !args.every(x => /^(--parallel=)?\d+$/.test(x)) ||
      ![count + offset, parallel].every(Number.isSafeInteger) || count < 1 || parallel < 1) {
    throw new Error("Aufruf: npm run pruefstand -- [Welten ≥ 1] [Offset ≥ 0] [--parallel=N ≥ 1]");
  }
  return { count, offset, parallel: Math.min(count, parallel) };
}

// Ein frischer Worker pro Seed gibt auch die weltbezogenen Caches der Spielregeln frei.
function messen(seed: string): Promise<Messung> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: seed });
    let messung: Messung | undefined;
    worker.once("message", value => { messung = value; });
    worker.once("error", err => reject(new Error(`${seed}: Prüfung abgebrochen`, { cause: err })));
    worker.once("exit", code => {
      if (code || messung?.seed !== seed) reject(new Error(`${seed}: kein Ergebnis (Worker-Code ${code})`));
      else resolve(messung);
    });
  });
}

async function main() {
  const { count, offset, parallel } = argumente(process.argv.slice(2));
  const dir = new URL("../docs/bericht/", import.meta.url);
  const jsonFile = new URL("pruefstand.json", dir);
  const vorher: Stand | undefined = existsSync(jsonFile) ? JSON.parse(readFileSync(jsonFile, "utf8")) : undefined;
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const start = performance.now();
  const welten: Messung[] = [];
  const cache = messcache();
  let next = 0, done = 0, uebernommen = 0;
  console.log(`${count} Welten ab PRUEF-${offset}, ${parallel} Worker, Generator v${GENERATOR_VERSION}`);
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (next < count) {
      const i = next++;
      const seed = `PRUEF-${offset + i}`;
      const saved = cache.lesen(seed);
      const w = saved ?? await messen(seed);
      if (saved) uebernommen++;
      else cache.schreiben(w);
      welten[i] = w;
      console.log(`[${++done}/${count}] ${w.seed}${saved ? " (Cache)" : ""} · ${w.ok ? "lösbar" : "FEHLER"} · ${w.run.result} an Tag ${w.run.endDay}`);
    }
  }));
  const stand = {
    generatorVersion: GENERATOR_VERSION, stoffpool: MATERIAL_POOL.length, datum: new Date().toISOString(), commit,
    parallel, uebernommen, eingaben: cache.key, sekunden: Math.round((performance.now() - start) / 100) / 10, welten,
  };
  const { json, markdown, red } = bericht(stand, vorher);
  mkdirSync(dir, { recursive: true });
  writeFileSync(jsonFile, JSON.stringify(json, null, 2) + "\n");
  writeFileSync(new URL("pruefstand.md", dir), markdown);
  console.log(markdown);
  if (red) process.exitCode = 1;
}

if (isMainThread) await main();
else {
  const { pruefen } = await import("./pruefstand/pruefen.ts");
  parentPort!.postMessage(pruefen(workerData));
}
