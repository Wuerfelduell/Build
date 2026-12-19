// Real-time day clock. The day/night split follows Nebelakten's clock (src/core/Clock.js, as copied into
// Forge's welt): a 10-minute day starting at 06:00. Here the day is cut into the four phases of the magic.
import type { Phase } from "../magic/index.ts";
import { BALANCE } from "./balance.ts";

const PHASES: readonly Phase[] = ["dawn", "day", "dusk", "night"];

export function dayOf(time: number): number {
  return Math.floor(Math.max(0, time) / BALANCE.daySeconds) + 1;
}

/** 0..1 within the current day. */
export function dayFraction(time: number): number {
  return (Math.max(0, time) % BALANCE.daySeconds) / BALANCE.daySeconds;
}

export function phaseOf(time: number): Phase {
  let f = dayFraction(time);
  for (let i = 0; i < PHASES.length; i++) {
    f -= BALANCE.phaseShares[i]!;
    if (f < 0) return PHASES[i]!;
  }
  return "night";
}

/** Seconds of play time until the next phase starts. */
export function secondsToNextPhase(time: number): number {
  const f = dayFraction(time);
  let acc = 0;
  for (const s of BALANCE.phaseShares) { acc += s; if (f < acc - 1e-9) return (acc - f) * BALANCE.daySeconds; }
  return (1 - f) * BALANCE.daySeconds;
}

/** "HH:MM": dawn starts at 05:00, day at 07:00, dusk at 18:00, night at 20:00 (24h over the real day). */
export function clockText(time: number): string {
  const f = dayFraction(time);
  const min = Math.floor((5 * 60 + f * 24 * 60) % (24 * 60));
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** Play seconds per in-game minute. */
export const SECONDS_PER_MINUTE = BALANCE.daySeconds / (24 * 60);

/** Moon phase from the day number: 8-day cycle, 2 days each (MAGIC.md 7.3). */
export function moonOf(day: number): "new" | "waxing" | "full" | "waning" {
  return (["new", "waxing", "full", "waning"] as const)[Math.floor(((day - 1) % 8) / 2)]!;
}
