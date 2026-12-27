// Nur für das Vergleichsprofil im eigenen Prozess. Genau die Entscheidungen der
// Lauf-CLI verwenden. Wie im Prüfstand ersetzen wir nur deren direkte Importe.
import { registerHooks } from "node:module";
import { prepareBrewer } from "../../src/magic/engine/brew.ts";
import { experimentSpace as raum } from "../../src/magic/engine/space.ts";
import { lampCandidates as kandidaten } from "../../src/magic/generate/fog.ts";
import { stream, type Experiment, type World } from "../../src/magic/index.ts";
import { gather as sammeln, phase as uhr, type RunState } from "../../src/game/run.ts";
import type { GameContent } from "../../src/game/content.ts";
import type { Fall } from "./typen.ts";
import { arrive, endJourney, startGrenze } from "../../src/game/journey.ts";
export * from "../../src/game/run.ts";
export * from "../../src/game/nebel.ts";
// Die CLI wartet am Morgen unter Umständen auf "day", selbst wenn die
// Uhr wegen einer Niederlage für immer steht.
export const phase = (s: RunState) => s.lost ? "day" : uhr(s);
export function kompassFinden(s: RunState) {
  if (!startGrenze(s).ok) return;
  arrive(s, inhalt);
  endJourney(s);
}
export { VESSELS, vesselById } from "../../src/magic/index.ts";

let stand: RunState;
let inhalt: GameContent;
let auslassen: () => boolean;
export const loadContent = () => inhalt;
export const newRun = () => stand;
export const generateCheckedWorld = () => ({ world: stand.world });
export const solveOuterRings = () => [{ world: stand.world }];
export const gather = (s: RunState, id: string) => auslassen() ? 0 : sammeln(s, id);

// Die CLI würfelt denselben Versuchsraum bei jeder Flasche erneut aus.
// Eine Welt pro Prozess. Der Prüfweg des Braukerns spart nur die Diagnosespur.
const raeume = new Map<number, Experiment[]>(), brennstoff = new Map<number, Experiment[]>();
export function experimentSpace(w: World, r: number) {
  if (!raeume.has(r)) raeume.set(r, raum(w, r));
  return raeume.get(r)!;
}
export function lampCandidates(w: World, r: number) {
  if (!brennstoff.has(r)) brennstoff.set(r, kandidaten(w, r));
  return brennstoff.get(r)!;
}
const plan = new Map<number, ReturnType<typeof prepareBrewer>>();
export function brew(_w: World, e: Experiment, { ring }: { ring: number }) {
  // Beide Welten der CLI unterscheiden sich nur in späteren, noch schlafenden Gesetzen.
  if (!plan.has(ring)) plan.set(ring, prepareBrewer(stand.world, ring));
  return plan.get(ring)!(e);
}

export async function kenner(s: RunState, c: GameContent, patzer: number, { ohne = [] }: Fall = {}) {
  stand = s;
  inhalt = c;
  const rng = stream(s.seed, "labor/kenner/ernte");
  auslassen = () => patzer > 0 && rng.chance(patzer);
  const cli = new URL("../lauf-cli.ts", import.meta.url);
  const hook = registerHooks({
    resolve(name, ctx, next) {
      if (ctx.parentURL === cli.href && [
        "../src/dorf/load.ts", "../src/game/nebel.ts", "../src/game/run.ts", "../src/magic/solver/identify.ts",
        "../src/magic/index.ts", "../src/magic/engine/space.ts", "../src/magic/generate/fog.ts",
      ].includes(name)) return { url: import.meta.url, shortCircuit: true };
      return next(name, ctx);
    },
  });
  const log = console.log;
  try {
    for (const k of ["LAUF", "STUFE", "GARTEN", "DUMP", "DUMPRING", "DUMPGRENZE", "WARUM"]) delete process.env[k];
    // Regal, Kelch und Meisterstücke hängen für ihn zusammen
    process.env.SPAET = [!ohne.includes("regal") && !ohne.includes("stuecke") && "kunst", !ohne.includes("gerede") && "gerede", !ohne.includes("orte") && "orte"].filter(Boolean).join(",");
    process.argv.splice(2, Infinity, s.seed, "40");
    console.log = () => {};
    await import(cli.href);
  } finally {
    console.log = log;
    hook.deregister();
  }
}
