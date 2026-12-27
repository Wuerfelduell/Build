// Can every kind of run be won (Seb: everything must be solvable)? Plays the informed bot of lauf-cli.ts through every
// Umstand, every pair of them that goes together, and every Prüfung (src/game/umstand.ts), several runs at a time.
//   npm run laeufe -- [worlds=4] [einzeln|paare|stufen|alles] [stufe=6] [first world=0]
// "paare" are many runs (about 60 pairs times worlds): two or three worlds are enough to see a rule that locks a run.
// Exit code 1 if a run was not won.
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { PRUEFUNGEN, UMSTAENDE, passenZusammen } from "../src/game/umstand.ts";

const n = Number(process.argv[2] ?? 4), was = process.argv[3] ?? "einzeln", hoch = Number(process.argv[4] ?? PRUEFUNGEN.length), ab = Number(process.argv[5] ?? 0);
const ids = UMSTAENDE.map((u) => u.id);
const paare = ids.flatMap((a, i) => ids.slice(i + 1).filter((b) => passenZusammen(a, b)).map((b) => `${a},${b}`));
const gruppen: { lauf: string; stufe: number }[] = [
  ...(was === "stufen" || was === "alles" ? Array.from({ length: PRUEFUNGEN.length + 1 }, (_, stufe) => ({ lauf: "", stufe })) : []),
  ...(was === "einzeln" || was === "alles" ? ids.map((lauf) => ({ lauf, stufe: hoch })) : []),
  ...(was === "paare" || was === "alles" ? paare.map((lauf) => ({ lauf, stufe: hoch })) : []),
];
type Ergebnis = { ergebnis: string; tag: number; nebel: number[]; housesLost: number };
const spiele = (seed: string, lauf: string, stufe: number) => new Promise<Ergebnis>((ok, fehler) => {
  const p = spawn(process.execPath, ["--experimental-transform-types", "--no-warnings", "tools/lauf-cli.ts", seed, "40"], { env: { ...process.env, LAUF: lauf, STUFE: String(stufe) }, stdio: ["ignore", "pipe", "inherit"] });
  let aus = "";
  p.stdout.on("data", (x) => (aus += x));
  p.on("close", (code) => (code ? fehler(new Error(`${seed} ${lauf} ${stufe}: Code ${code}`)) : ok(JSON.parse(aus.trim().split("\n").at(-1)!))));
});
const auftraege = gruppen.flatMap((g, i) => Array.from({ length: n }, (_, w) => ({ g, i, seed: `LAEUFE-${w + ab}` })));
const alle: Ergebnis[][] = gruppen.map(() => []);
let pos = 0, verloren = 0;
await Promise.all(Array.from({ length: availableParallelism() }, async () => {
  while (pos < auftraege.length) {
    const a = auftraege[pos++]!, r = await spiele(a.seed, a.g.lauf, a.g.stufe);
    alle[a.i]!.push(r);
    if (r.ergebnis !== "Sieg") { verloren++; console.log(`NICHT GEWONNEN: ${a.seed} „${a.g.lauf}“ Prüfung ${a.g.stufe}: ${r.ergebnis} an Tag ${r.tag}`); }
  }
}));
const mittel = (x: number[]) => (x.reduce((a, b) => a + b, 0) / x.length).toFixed(1);
gruppen.forEach((g, i) => {
  const a = alle[i]!;
  console.log(`Prüfung ${g.stufe} ${(g.lauf || "ohne Umstand").padEnd(24)} Siege ${a.filter((r) => r.ergebnis === "Sieg").length}/${a.length} · Tag ${mittel(a.map((r) => r.tag))} · Nebel im Mittel ${mittel(a.flatMap((r) => r.nebel))}, Spitze ${Math.max(...a.flatMap((r) => r.nebel))} · Häuser ${a.reduce((x, r) => x + r.housesLost, 0)}`);
});
process.exitCode = verloren ? 1 : 0;
