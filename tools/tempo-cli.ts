// npm run tempo -- [seeds=10] [--festhalten]. Only the first run may create the reference.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fork } from "node:child_process";
import { generateSolvableWorld } from "../src/magic/solver/identify.ts";
import { tempoHash } from "./tempo-hash.ts";

const fixture = new URL("../tests/fixtures/tempo-hashes.json", import.meta.url);
type Measurement = { seed: string; hash: string; ms: number; cpuMs?: number; rings: number[] };
type Reference = { node: string; jobs: number; seeds: Measurement[] };

function measure(seed: string): Measurement {
  const rings: number[] = [];
  const cpu = process.cpuUsage();
  const start = performance.now();
  let prev = start;
  const result = generateSolvableWorld(seed, {}, undefined, () => {
    const now = performance.now();
    rings.push(now - prev);
    prev = now;
  });
  const ms = performance.now() - start;
  const { user, system } = process.cpuUsage(cpu);
  return { seed, hash: tempoHash(result), ms, cpuMs: (user + system) / 1000, rings };
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)]! + sorted[Math.floor(values.length / 2)]!) / 2;
}

const seconds = (ms: number) => (ms / 1000).toFixed(3) + " s";

async function main() {
  const args = process.argv.slice(2);
  const record = args.includes("--festhalten");
  const positional = args.filter((arg) => arg !== "--festhalten");
  const n = Number(positional[0] ?? 10);
  const jobs = Math.min(n, Number(process.env.TEMPO_JOBS ?? 1));
  if (positional.length > 1 || !Number.isSafeInteger(n) || !Number.isSafeInteger(jobs) || jobs < 1)
    throw new Error("npm run tempo -- [positive Seed-Anzahl] [--festhalten]");
  if (record && existsSync(fixture)) throw new Error("Referenz existiert bereits. Überschreiben verweigert.");
  const ref: Reference | undefined = record ? undefined : JSON.parse(readFileSync(fixture, "utf8"));
  const baseline = new Map(ref?.seeds.map((x) => [x.seed, x]));
  const seeds = Array.from({ length: n }, (_, i) => "TEMPO-" + (i + 1));
  if (ref && seeds.some((s) => !baseline.has(s))) throw new Error("Referenz fehlt für mindestens einen Seed.");
  console.log(`Node ${process.version}, ${jobs} parallele Läufe. Referenz: ${ref ? ref.node + ", " + ref.jobs + " parallel" : "neu"}`);
  const results: Measurement[] = [];
  const checkpoint = new URL("../tools/.cache/tempo/", import.meta.url);
  if (record) mkdirSync(checkpoint, { recursive: true });
  function check(row: Measurement) {
    results.push(row);
    if (record) writeFileSync(new URL(row.seed + ".json", checkpoint), JSON.stringify(row));
    const expected = baseline.get(row.seed)?.hash;
    const ok = record || row.hash === expected;
    console.log(`${row.seed}  ${seconds(row.ms)}  Ringe 0–3: ${row.rings.map(seconds).join(" / ")}  ${record ? row.hash : ok ? "OK" : "FEHLER"}`);
    if (!ok) {
      console.error(`${row.seed} FEHLER: ${row.hash} statt ${expected}`);
      process.exitCode = 1;
    }
  }

  // Optional parallel runs use independent V8 instances. Measure inside each worker, never divide by jobs.
  const todo = seeds.filter((seed) => {
    const file = new URL(seed + ".json", checkpoint);
    if (!record || !process.env.TEMPO_RESUME || !existsSync(file)) return true;
    check(JSON.parse(readFileSync(file, "utf8")));
    return false;
  });
  if (jobs === 1) {
    for (const seed of todo) check(measure(seed));
  } else {
    async function run() {
      while (todo.length) {
        const seed = todo.shift()!;
        const row = await new Promise<Measurement>((resolve, reject) => {
          const child = fork(new URL(import.meta.url), [seed]);
          let result: Measurement | undefined;
          child.on("error", reject);
          child.on("message", (msg) => { result = msg as Measurement; });
          child.on("exit", (code) => {
            if (code === 0 && result) resolve(result);
            else reject(new Error(seed + " abgebrochen"));
          });
        });
        check(row);
      }
    }
    await Promise.all(Array.from({ length: jobs }, run));
  }
  results.sort((a, b) => Number(a.seed.slice(6)) - Number(b.seed.slice(6)));
  if (record) {
    mkdirSync(new URL(".", fixture), { recursive: true });
    const data: Reference = { node: process.version, jobs, seeds: results };
    writeFileSync(fixture, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
  }
  function stats(label: string, value: (row: Measurement) => number, rows = results) {
    const times = rows.map(value);
    const mid = median(times);
    const factor = ref ? median(rows.map((r) => value(baseline.get(r.seed)!))) / mid : 1;
    console.log(`${label}: Median ${seconds(mid)}, Min ${seconds(Math.min(...times))}, Max ${seconds(Math.max(...times))}, Faktor ${factor.toFixed(2)}`);
  }
  stats("Gesamt", (r) => r.ms);
  if (n > 10) stats("Erste 10", (r) => r.ms, results.slice(0, 10));
  const paired = results.filter((r) => r.cpuMs !== undefined && baseline.get(r.seed)?.cpuMs !== undefined);
  if (paired.length) {
    const before = median(paired.map((r) => baseline.get(r.seed)!.cpuMs!));
    const after = median(paired.map((r) => r.cpuMs!));
    console.log(`CPU (${paired.length} Paare): Median ${seconds(before)} → ${seconds(after)}, Faktor ${(before / after).toFixed(2)}`);
  }
  results[0]!.rings.forEach((_, i) => stats("Ring " + i, (r) => r.rings[i]!));
}

if (process.send) {
  process.send(measure(process.argv[2]!));
} else {
  main().catch((err) => { console.error("FEHLER:", err.message); process.exitCode = 1; });
}
