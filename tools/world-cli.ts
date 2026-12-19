// npm run world -- <seed>: prints a generated world (axes, materials, laws).
import { generateWorld, describeLaw, BAND_LABEL, brew } from "../src/magic/index.ts";

const seed = Number(process.argv[2] ?? 1);
const w = generateWorld(seed);
console.log(`Welt ${seed} (Generator v${w.version})\n`);
console.log("Achsen:");
for (const a of w.axes) console.log(`  ${a.name.padEnd(12)} [${a.channel}]  + ${a.pos.word} → ${a.pos.effect}   − ${a.neg.word} → ${a.neg.effect}`);
console.log("\nZutaten:");
for (const m of w.materials) console.log(`  R${m.ring} ${m.name.padEnd(18)} ${m.props.map((v) => (v > 0 ? `+${v}` : v === 0 ? " ·" : `${v}`)).join(" ")}  (${m.tags.join(", ")})`);
console.log("\nGesetze:");
for (const l of w.laws) console.log(`  R${l.ring} ${l.id.padEnd(7)} ${l.template.padEnd(13)} ${describeLaw(l, w)}`);
console.log("\nBeispiel: jede Startzutat allein im Tontopf am Tag");
for (const m of w.materials.filter((x) => x.ring === 0)) {
  const o = brew(w, { ingredients: [{ mat: m.id, dose: 1 }], vessel: "ton", process: "keiner", time: "tag" });
  const d = o.observation.dominant;
  console.log(`  ${m.name.padEnd(18)} ${d ? `${w.axes[d[0]]!.name}${d[1] > 0 ? "+" : "−"} ${BAND_LABEL[o.observation.band]} (${o.effect})` : o.observation.murky ? "trüb" : "nichts"}  ${o.trace.join(",")}`);
}
