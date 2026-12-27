import { readFileSync } from "node:fs";
import type { World } from "../../src/magic/types.ts";
import { setzen } from "./stellen.ts";
import type { Fall, Spieler, Werte } from "./typen.ts";

export type Auftrag = { world: World; spieler: Spieler; patzer: number; werte: Werte; fall?: Fall };
const { world, spieler, patzer, werte, fall }: Auftrag = JSON.parse(readFileSync(0, "utf8"));
setzen(werte);
const { starte } = await import("./start.ts");
const { loadContent } = await import("../../src/dorf/load.ts");
const { protokoll } = await import("./verlauf.ts");
const c = loadContent(), s = starte(world, c, fall);
const p = protokoll(s, c, spieler, patzer);
if (spieler === "kenner") {
  await (await import("./kenner.ts")).kenner(s, c, patzer, fall);
} else {
  const { sicht } = await import("./sicht.ts");
  const { spiele } = await import("./spieler.ts");
  spiele(sicht(s, c, fall), spieler, world.seed, patzer, p.notiz, fall);
}
console.log(JSON.stringify(p.ergebnis()));
