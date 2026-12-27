// Einstieg für node --build-snapshot. Nur die fertigen Nachschlagetabellen
// der Spielregeln werden geteilt. In diesem Prozess beginnt keine Partie.
import { fertig } from "./frueh.ts";
import { readFileSync } from "node:fs";
import { startupSnapshot } from "node:v8";
import { setzen } from "./stellen.ts";
import { loadContent } from "../../src/dorf/load.ts";
import { newRun, vorwaermen, type RunState } from "../../src/game/run.ts";
import { reachableWeapons } from "../../src/combat/fight.ts";
import { protokoll } from "./verlauf.ts";
import { sicht } from "./sicht.ts";
import { spiele } from "./spieler.ts";
import type { Auftrag } from "./probe.ts";

const c = loadContent();
const w: Auftrag["world"] = JSON.parse(readFileSync(0, "utf8"));
for (let ring = 0; ring < 4; ring++) {
  vorwaermen({ world: w, ring, vessels: [] } as unknown as RunState);
  reachableWeapons(w, ring);
}
const frueh = fertig();
console.log(JSON.stringify(frueh));
startupSnapshot.setDeserializeMainFunction(() => {
  const { world, spieler, patzer, werte }: Auftrag = JSON.parse(readFileSync(0, "utf8"));
  if (spieler === "kenner" || JSON.stringify(world) !== JSON.stringify(w) || Object.keys(werte).some(k => frueh.includes(k)))
    throw new Error("Unpassendes Startabbild");
  setzen(werte);
  const s = newRun(world.seed, c, { world });
  const p = protokoll(s, c, spieler, patzer);
  spiele(sicht(s, c), spieler, world.seed, patzer, p.notiz);
  console.log(JSON.stringify(p.ergebnis()));
});
