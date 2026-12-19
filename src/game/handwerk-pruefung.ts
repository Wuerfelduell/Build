// Crafting solvability (Seb: "Am wichtigsten ist es, dass alles lösbar ist"). The request check in run.ts assumes
// clear weather; the weather is rolled every dawn, so a request whose only recipe needs clear skies could be lost to a
// week of rain. Here: every request must be solvable in every weather of the ring, and every processed step a recipe
// needs must have its station usable in that ring.
import { brew, WEATHERS, PROCESSES_BY_RING, type Experiment, type Outcome, type Weather } from "../magic/index.ts";
import { experimentSpace } from "../magic/engine/space.ts";
import { checkNeeds, potionLike, type RunState } from "./run.ts";
import type { Request } from "./content.ts";
import { STATIONEN } from "./stationen.ts";

type Reached = Outcome & { readonly _exp: Experiment };
const cache = new Map<string, Reached[]>();

/** The ring's experiment space brewed under one weather (cached per world, ring and weather). */
export function outcomesIn(s: RunState, weather: Weather): Reached[] {
  const key = `${s.world.seed}:${s.world.meta.salts?.join(",") ?? ""}:${s.ring}:${weather}`;
  let v = cache.get(key);
  if (!v) {
    const truth = { ...s.world, laws: s.world.laws.filter((l) => l.ring <= s.ring) };
    v = experimentSpace(s.world, s.ring).map((e) => {
      const exp = { ...e, cond: { ...e.cond, weather } };
      return Object.assign(brew(truth, exp, { ring: s.ring }), { _exp: exp });
    });
    cache.set(key, v);
  }
  return v;
}

/** Can the request be met in this weather (any hour)? Buried steps are not ready for a request due today. */
export function solvableInWeather(s: RunState, r: Request, weather: Weather): boolean {
  const inTime = (e: Experiment) => r.deadlineDays !== 0 || !e.steps.some((st) => st.process === "bury");
  return outcomesIn(s, weather).some((o) => inTime(o._exp) && checkNeeds(s, r, potionLike(s, o, o._exp), "any").ok);
}

/** Weathers that change brews in this ring (only weather laws read the weather). */
export const weathersInPlay = (s: RunState): Weather[] =>
  WEATHERS.filter((w) => w !== "clear" && s.world.laws.some((l) => l.ring <= s.ring && l.template === "weatherLaw" && l.params.weather === w));

/** Weathers in which the request cannot be met (empty: weatherproof). Clear weather is run.ts's own check. */
export function badWeathers(s: RunState, r: Request): Weather[] {
  return weathersInPlay(s).filter((w) => !solvableInWeather(s, r, w));
}

/** Processes the ring's recipes may use whose station is not usable yet (empty: fine). */
export function missingStations(ring: number): string[] {
  const procs = PROCESSES_BY_RING[Math.min(ring, PROCESSES_BY_RING.length - 1)] ?? [];
  return procs.filter((p) => p !== "none" && !STATIONEN.some((st) => st.process === p && st.fromRing <= ring));
}
