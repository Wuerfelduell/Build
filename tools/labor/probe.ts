import { readFileSync } from "node:fs";
import type { World } from "../../src/magic/types.ts";
import { setzen } from "./stellen.ts";
import type { Spieler, Werte } from "./typen.ts";

export type Auftrag = { world: World; spieler: Spieler; patzer: number; werte: Werte };
const { world, spieler, patzer, werte }: Auftrag = JSON.parse(readFileSync(0, "utf8"));
setzen(werte);
const { newRun } = await import("../../src/game/run.ts");
const { loadContent } = await import("../../src/dorf/load.ts");
const { protokoll } = await import("./verlauf.ts");
const c = loadContent(), s = newRun(world.seed, c, { world });
const p = protokoll(s, c, spieler, patzer);
if (spieler === "kenner") {
  await (await import("./kenner.ts")).kenner(s, c, patzer);
} else {
  const { sicht } = await import("./sicht.ts");
  const { spiele } = await import("./spieler.ts");
  spiele(sicht(s, c), spieler, world.seed, patzer, p.notiz);
}
console.log(JSON.stringify(p.ergebnis()));
