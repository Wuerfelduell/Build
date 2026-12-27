// npm run seeds -- [count] [start]: checks many seeds for ring 0 and prints pass rate, bot scores and reasons.
import { generateWorld } from "../src/magic/generate/world.ts";
import { identifyRing } from "../src/magic/solver/identify.ts";

const count = Number(process.argv[2] ?? 100);
const start = Number(process.argv[3] ?? 1);
const t0 = Date.now();
const ap: number[] = [], sc: number[] = [], fo: number[] = [];
const reasons = new Map<string, number>();
let pass = 0, removed = 0;
for (let s = start; s < start + count; s++) {
  let w; try { w = generateWorld(`S${s}`); } catch (e) { reasons.set(String((e as Error).message), (reasons.get(String((e as Error).message)) ?? 0) + 1); continue; }
  const { report: r } = identifyRing(w, 0);
  removed += r.removedLaws.length;
  if (r.ok) { pass++; ap.push(r.apprentice); sc.push(r.scholar); fo.push(r.fool); }
  for (const x of r.reasons) { const k = x.replace(/L\d+/, "L").replace(/\(.*\)/, "").replace(/: .*/, "").trim(); reasons.set(k, (reasons.get(k) ?? 0) + 1); }
}
const stats = (xs: number[]) => { const v = [...xs].sort((a, b) => a - b); const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))] ?? 0; return `min ${q(0)} · 25% ${q(0.25)} · Median ${q(0.5)} · 75% ${q(0.75)} · max ${q(0.999)}`; };
console.log(`${count} Welten (Ring 0) in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${removed} tote Gesetze entfernt`);
console.log(`Bestanden beim ersten Wurf: ${pass} (${Math.round((pass / count) * 100)} %)`);
console.log(`Lehrling:  ${stats(ap)}`);
console.log(`Gelehrter: ${stats(sc)}`);
console.log(`Narr:      ${stats(fo)}`);
const hist = new Map<number, number>();
for (const v of ap) hist.set(Math.floor(v / 10) * 10, (hist.get(Math.floor(v / 10) * 10) ?? 0) + 1);
for (const [b, n] of [...hist].sort((a, b) => a[0] - b[0])) console.log(`  ${String(b).padStart(3)}-${b + 9}: ${"#".repeat(Math.ceil((n / Math.max(1, ap.length)) * 60))} ${n}`);
console.log("Ablehnungsgründe:");
for (const [k, n] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`  ${n}× ${k}`);
