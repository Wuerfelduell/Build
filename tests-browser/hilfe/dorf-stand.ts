import { AUSBAU, hatAusbau, stelleAuf } from "../../src/game/ausbau.ts";
import { gartenOf } from "../../src/game/garten.ts";
import { secondsToNextPhase } from "../../src/game/clock.ts";
import { meisterRezept, pruefeSchritte } from "../../src/game/einstieg.ts";
import { advance, doBrew, lampTest, phase, type RunState } from "../../src/game/run.ts";

/** Für jeden Ablauf ein eigener Ausgangspunkt, jeweils vor der geprüften Handlung. */
export function dorfStaende(start: RunState, ring1: RunState, ring3: RunState): Record<string, RunState> {
  // In PROBE-1 liefert Talg im Morgengrauen eine Flasche zum Handeln und
  // einen Befund zum Beweis des ersten Gesetzes. Die Theorie fehlt noch.
  const talg = structuredClone(start);
  const probe = doBrew(talg, { vessel: "clay", steps: [{ material: "talg", dose: 1, process: "none" }] });
  if (!probe.ok || !probe.potion) throw new Error("PROBE-1: Talg ließ sich nicht abfüllen.");
  pruefeSchritte(talg);

  const licht = structuredClone(start);
  const rezept = meisterRezept(licht);
  if (!rezept) throw new Error("Der Zettel des Meisters fehlt.");
  const brennstoff = doBrew(licht, { ...rezept, steps: [...rezept.steps] });
  if (!brennstoff.ok || !brennstoff.potion || !lampTest(licht, brennstoff.potion, rezept.vessel)) {
    throw new Error("Der Brennstoff würde die erste Nacht nicht halten.");
  }
  pruefeSchritte(licht);

  // Werkbank und Kessel sollen bei denselben Lichtverhältnissen arbeiten.
  const handwerk = structuredClone(ring1);
  if (phase(handwerk) === "dawn") advance(handwerk, secondsToNextPhase(handwerk.time) + 1, null);
  pruefeSchritte(handwerk);

  // Jede Station und jeder Ausbau steht: So prüfen die Fensterbilder auch, was ein Lauf erst spät kauft.
  const ausbau = structuredClone(ring3);
  for (const a of AUSBAU) if (!hatAusbau(ausbau, a.id)) stelleAuf(ausbau, a.id);
  const garten = gartenOf(ausbau), pflanze = ausbau.world.materials.find(m => m.plant)!.id;
  garten.geerntet[pflanze] ??= 1;
  return { talg, licht, handwerk, ausbau };
}
