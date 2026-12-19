// npm run seeds -- [count] [start]: checks many seeds, prints pass rate, rerolls and the bot's difficulty spread.
import { generateWorld } from "../src/magic/generate.ts";
import { checkWorld } from "../src/magic/scientist.ts";

const count = Number(process.argv[2] ?? 200);
const start = Number(process.argv[3] ?? 1);
const t0 = Date.now();
const steps: number[] = [];
const reasons = new Map<string, number>();
let pass = 0;
for (let s = start; s < start + count; s++) {
  const r = checkWorld(generateWorld(s));
  if (r.ok) { pass++; steps.push(r.botExperiments); }
  for (const x of r.reasons) { const k = x.replace(/law-\d+/, "law").replace(/\(.*\)/, "").trim(); reasons.set(k, (reasons.get(k) ?? 0) + 1); }
}
steps.sort((a, b) => a - b);
const q = (p: number) => steps[Math.min(steps.length - 1, Math.floor(p * steps.length))] ?? 0;
console.log(`${count} Welten in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`Bestanden beim ersten Wurf: ${pass} (${Math.round((pass / count) * 100)} %)`);
console.log(`Bot-Versuche (bestandene): min ${q(0)} · 25% ${q(0.25)} · Median ${q(0.5)} · 75% ${q(0.75)} · max ${q(0.999)}`);
const hist = new Map<number, number>();
for (const v of steps) hist.set(Math.floor(v / 10) * 10, (hist.get(Math.floor(v / 10) * 10) ?? 0) + 1);
for (const [b, n] of [...hist].sort((a, b) => a[0] - b[0])) console.log(`  ${String(b).padStart(3)}-${b + 9}: ${"#".repeat(Math.ceil((n / steps.length) * 60))} ${n}`);
console.log("Ablehnungsgründe:");
for (const [k, n] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`  ${n}× ${k}`);
