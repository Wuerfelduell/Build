// node --experimental-transform-types --no-warnings tools/ereignisse-probe.ts [Seed] [Tage] [--serie]
import { loadContent } from "../src/dorf/load.ts";
import { TIMES, EFFECTS } from "../src/dorf/vocab.ts";
import { BALANCE } from "../src/game/balance.ts";
import { antworten, entscheide, EREIGNISSE, ereignisMorgen, pruefeEreignis } from "../src/game/ereignisse.ts";
import { newRun, settle, wetterAm, type RunState } from "../src/game/run.ts";
import { PHASE_LABEL, stream } from "../src/magic/index.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";

const args = process.argv.slice(2);
const [seed = "LETZTHOF", dauer = "20"] = args.filter(x => x !== "--serie");
const tage = Number(dauer);
if (!Number.isSafeInteger(tage) || tage < 1) throw Error("Tage müssen eine positive ganze Zahl sein.");
const c = loadContent();
const { world } = generateCheckedWorld("TEST-1");
const start = newRun("TEST-1", c, { world });
const haeufigkeit = new Map(EREIGNISSE.map(e => [e.id, 0]));
const vertrauen = (s: RunState) => s.villagers.reduce((n, v) => n + v.trust, 0);

function probe(seed: string, druck: boolean) {
  const s: RunState = { ...structuredClone(start), seed };
  // Nur die Ereignisse sollen die Bilanz verändern. Testvorrat für alle Antwortarten,
  // kein Brauen, kein Nachtzuwachs, keine überfälligen Anliegen oder Ringgeschenke.
  s.requests = [];
  s.lamps = [];
  s.potions = EFFECTS.map(effect => ({ ...start.lamps[0]!.fuel, id: s.nextId++, effect, name: "Probefläschchen" }));
  const rng = stream(seed, "probe-antworten");
  let summe = 0;
  const schreibe = (t: string) => { if (druck) console.log(t); };
  for (let d = 1; d <= tage; d++) {
    s.time = (d - 1) * BALANCE.daySeconds;
    s.weather = wetterAm(s, d);
    if ([3, 6, 9].includes(d)) {
      s.ring++;
      s.nacht = { day: d, ringOpened: s.ring, fogBefore: s.fog, fogAfter: s.fog, teile: [],
        lampsHeld: 0, lampsFlickered: 0, burnedOut: 0, lost: [], expired: 0 };
      settle(s, c);
      schreibe(`\nTag ${d} · Ring ${s.ring} öffnet sich.`);
    }
    s.secretsKnown = c.villagers.filter(v => v.ring <= s.ring).flatMap(v => v.secrets.map(g => v.id + "#" + g.id));
    const vorher = vertrauen(s);
    for (const t of ereignisMorgen(s, c)) schreibe(`\nTag ${d} · Morgenbericht\n${t}`);
    let anteil = 0;
    for (const [i, zeit] of TIMES.entries()) {
      const laenge = BALANCE.phaseShares[i]!;
      s.time = (d - 1 + anteil + laenge / 2) * BALANCE.daySeconds;
      anteil += laenge;
      const e = pruefeEreignis(s, c);
      if (!e) continue;
      if (e.zeit !== zeit) throw Error("Falsche Tageszeit bei " + e.id);
      if (!druck) haeufigkeit.set(e.id, haeufigkeit.get(e.id)! + 1);
      const optionen = antworten(s, c, e);
      const { wahl } = rng.pick(optionen.filter(x => x.offen));
      const r = entscheide(s, c, wahl.id);
      if (!r.ok) throw Error(e.id + " – " + r.text);
      schreibe(`\nTag ${d} · ${PHASE_LABEL[zeit]} · ${e.titel}\n${e.text}`);
      for (const a of optionen) schreibe(`${a.wahl === wahl ? "→" : " "} ${a.wahl.text}${a.offen ? "" : " (" + a.warum + ")"}`);
      schreibe([r.text, r.zeilen.join(" · ")].filter(Boolean).join("\n"));
    }
    summe += vertrauen(s) - vorher;
  }
  return [s.coins - start.coins, s.fog - start.fog, summe];
}

const beschriftung = ["Münzen", "Nebel", "Vertrauen"];
const bilanz = (zahlen: number[]) => zahlen.map((x, i) => beschriftung[i] + " " + (x > 0 ? "+" : "") + x.toLocaleString("de-AT", { maximumFractionDigits: 3 })).join(" · ");
console.log(`Probelauf ${seed} · ${tage} Tage\nTestwelt TEST-1, je ein Fläschchen pro Wirkung und bekannte Geheimnisse der anwesenden Leute.`);
console.log("\nBilanz · " + bilanz(probe(seed, true)));
if (args.includes("--serie")) {
  const n = 200;
  const summe = [0, 0, 0];
  for (let i = 0; i < n; i++) probe(seed + "-" + i, false).forEach((x, j) => { summe[j]! += x; });
  const mittel = summe.map(x => x / n);
  console.log(`\n${n} Läufe zu je ${tage} Tagen · Mittel pro Lauf · ${bilanz(mittel)}`);
  console.log("| Ereignis | Läufe |\n|---|---:|");
  for (const e of EREIGNISSE) console.log(`| ${e.titel} | ${haeufigkeit.get(e.id)} |`);
  if ([...haeufigkeit.values()].includes(0) || mittel[0]! < 0 || mittel[0]! > 12 || Math.abs(mittel[1]!) > 1) {
    console.error("Mindestens ein Ereignis fehlt oder die Bilanz liegt außerhalb der Vorgaben.");
    process.exitCode = 1;
  }
}
