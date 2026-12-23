// Processing at stations (Seb: "Crafting ausbauen", stations as real places). A raw ingredient is ground, burnt, steeped,
// distilled, frozen, buried or moonlit at its own station in the workshop; the processed ingredient goes into the
// inventory and the bench uses it as a step with that process. The magic engine is unchanged: a step still carries
// its process, only now the keeper has to make it first. Numbers in BALANCE.processing.
import { PROCESSES_BY_RING, PROCESS_LABEL, type Process } from "../magic/index.ts";
import { processTimeOf } from "./ausbau.ts";
import { BALANCE } from "./balance.ts";
import { advance, day, log, matName, phase, type RunState } from "./run.ts";
import { SECONDS_PER_MINUTE } from "./clock.ts";

export type Processed = Exclude<Process, "none">;
export const pkey = (material: string, process: Processed) => `${material}|${process}`;
export const unkey = (k: string) => { const [material, process] = k.split("|") as [string, Processed]; return { material, process }; };

/** Is the station for this process usable in the current ring? (Same rings as the magic's experiment space.) */
export function canProcess(s: RunState, process: Processed): boolean {
  return (PROCESSES_BY_RING[Math.min(s.ring, PROCESSES_BY_RING.length - 1)] ?? []).includes(process);
}

/** How much of a step's ingredient is there: raw stock for "none", processed stock otherwise. */
export function have(s: RunState, material: string, process: Process): number {
  return process === "none" ? s.stock[material] ?? 0 : s.processed[pkey(material, process)] ?? 0;
}
export function take(s: RunState, material: string, process: Process, n: number): void {
  if (process === "none") s.stock[material] = (s.stock[material] ?? 0) - n;
  else s.processed[pkey(material, process)] = (s.processed[pkey(material, process)] ?? 0) - n;
}

export type ProcessResult = { ok: boolean; text: string };

/** Process n raw units of a material at its station. Buried things are ready at the next dawn; moonlight only works at night. */
export function processMaterial(s: RunState, material: string, process: Processed, n: number): ProcessResult {
  const P = BALANCE.processing[process];
  if (s.lost) return { ok: false, text: "Die Werkstatt ist verloren." };
  if (!canProcess(s, process)) return { ok: false, text: "Diese Station ist noch verhängt." };
  if (n < 1 || (s.stock[material] ?? 0) < n) return { ok: false, text: `Zu wenig ${matName(s, material)}.` };
  if (process === "moonlight" && phase(s) !== "night") return { ok: false, text: "Mondlicht gibt es nur nachts." };
  s.stock[material]! -= n;
  if (process === "bury") {
    s.pending.push({ material, process, n, readyDay: day(s) + 1 });
    advance(s, P.minutes * SECONDS_PER_MINUTE, null);
    return { ok: true, text: `${n}× ${matName(s, material)} vergraben. Morgen früh ist es so weit.` };
  }
  s.processed[pkey(material, process)] = (s.processed[pkey(material, process)] ?? 0) + n;
  advance(s, P.minutes * n * processTimeOf(s) * SECONDS_PER_MINUTE, null);
  return { ok: true, text: `${n}× ${matName(s, material)}, ${PROCESS_LABEL[process]}.` };
}

/** At dawn: buried things are dug up. */
export function digUp(s: RunState): void {
  const ready = s.pending.filter((p) => p.readyDay <= day(s));
  for (const p of ready) s.processed[pkey(p.material, p.process)] = (s.processed[pkey(p.material, p.process)] ?? 0) + p.n;
  if (ready.length) log(s, `In der Grabkiste ist etwas fertig: ${ready.map((p) => `${p.n}× ${matName(s, p.material)}`).join(", ")}.`, "info");
  s.pending = s.pending.filter((p) => p.readyDay > day(s));
}
