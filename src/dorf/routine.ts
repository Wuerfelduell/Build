// Daily routines: where a villager is at a time of day (field `routine` in content/dorf/bewohner).
// Plain data for the world: it walks the person to the spot of that place. A person without a routine
// for a time of day falls back to what the village did before routines: out by day, home otherwise.
import type { RoutineStep, Villager } from "./schema.ts";
import type { TimeOfDay } from "./vocab.ts";

const FALLBACK: Readonly<Record<TimeOfDay, RoutineStep>> = {
  dawn: { at: "haus", does: "" },
  day: { at: "brunnen", does: "" },
  dusk: { at: "haus", does: "" },
  night: { at: "haus", does: "" },
};

export function whereAt(v: Villager, time: TimeOfDay): RoutineStep {
  return v.routine?.[time] ?? FALLBACK[time];
}

/** Everyone at one place at a time of day (for "who is at the well at dawn?"). */
export function whoIsAt(villagers: readonly Villager[], time: TimeOfDay, place: RoutineStep["at"]): Villager[] {
  return villagers.filter((v) => whereAt(v, time).at === place);
}
