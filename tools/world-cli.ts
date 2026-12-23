// npm run world -- <seed> [ring]: prints a generated world and sample brews.
import { generateWorld, describeLaw, brew, observe, describeObservation, EFFECTS } from "../src/magic/index.ts";
import { describeSignature } from "../src/magic/engine/describe.ts";

const seed = process.argv[2] ?? "NEBEL-0413";
const ring = Number(process.argv[3] ?? 0);
const w = generateWorld(seed);
console.log(`Welt ${seed} (Generator v${w.version}), Ring ${ring}\n\nAchsen:`);
for (const a of w.axes) console.log(`  ${a.hidden ? "(verborgen)" : `${a.poles[1]}/${a.poles[0]}`.padEnd(22)} ${a.archetype.padEnd(10)} ${String(a.channel).padEnd(8)} wach ab Ring ${a.wakesAtRing}`);
console.log("\nWirkungen:");
for (const s of w.effects) console.log(`  R${s.ring} P${s.precedence} ${describeSignature(s, w)}  [${s.signText}]`);
console.log("\nZutaten:");
for (const m of w.materials) console.log(`  R${m.ring} ${m.name.padEnd(18)} ${m.vec.map((v) => (v > 0 ? `+${v}` : v === 0 ? " ·" : `${v}`)).join(" ")}  ${m.tags.join(",")}${m.pure ? " (rein)" : ""}`);
console.log("\nGesetze:");
for (const l of w.laws) console.log(`  R${l.ring} ${l.id.padEnd(4)} ${l.template.padEnd(15)} ${describeLaw(l, w)}`);
console.log(`\nNebelfront Ring 0: ${w.fog.fronts[0]!.join(" ")}`);
console.log(`\nJede Ring-${ring}-Zutat allein in der Tonschale am Tag:`);
for (const m of w.materials.filter((x) => x.ring <= ring)) {
  const exp = { steps: [{ material: m.id, dose: 1 as const, process: "none" as const }], vessel: "clay", heat: "none" as const, probe: false, cond: { phase: "day" as const, weather: "clear" as const, moon: "new" as const, fog: "thin" as const } };
  const o = brew(w, exp, { ring });
  console.log(`  ${m.name.padEnd(18)} ${describeObservation(observe(w, exp, o, { ring, knownEffects: "all" }))}${o.effect ? ` [${EFFECTS[o.effect.id].name}]` : ""}`);
}
