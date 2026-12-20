// Ausbau der Werkstatt: things the keeper buys once per world with coins (a coin sink with visible wins).
// They only ever help, so no solvability check depends on them. Prices and amounts live in BALANCE.ausbau.
import { BALANCE } from "./balance.ts";
import type { RunState } from "./run.ts";

export type AusbauId = "korb" | "winde" | "docht" | "kessel";

export type AusbauDef = { readonly id: AusbauId; readonly name: string; readonly text: string; readonly fromRing: number };

export const AUSBAU: readonly AusbauDef[] = [
  { id: "korb", name: "Weidenkorb", text: "Am Brunnen geht das Sammeln doppelt so schnell.", fromRing: 0 },
  { id: "winde", name: "Brunnenwinde", text: "Am Brunnen liegt jeden Morgen mehr bereit.", fromRing: 0 },
  { id: "docht", name: "Gewachste Dochte", text: "Jede neue Laterne brennt eine Nacht länger.", fromRing: 1 },
  { id: "kessel", name: "Kupferboden für den Braukessel", text: "Der Kessel fasst zwei Portionen mehr.", fromRing: 1 },
];

export const priceOf = (id: AusbauId): number => BALANCE.ausbau.price[id];
export const hatAusbau = (s: RunState, id: AusbauId): boolean => (s.ausbau ?? []).includes(id);

/** Buy an upgrade: false when owned, too early or too dear. */
export function kaufeAusbau(s: RunState, id: AusbauId): boolean {
  const def = AUSBAU.find((a) => a.id === id);
  if (!def || hatAusbau(s, id) || s.ring < def.fromRing || s.coins < priceOf(id)) return false;
  s.coins -= priceOf(id);
  (s.ausbau ??= []).push(id);
  return true;
}

export const gatherMinutesOf = (s: RunState): number => (hatAusbau(s, "korb") ? Math.ceil(BALANCE.gatherMinutes / 2) : BALANCE.gatherMinutes);
export const sourceRefillOf = (s: RunState): number => BALANCE.sourceRefill + (hatAusbau(s, "winde") ? BALANCE.ausbau.windeExtra : 0);
export const sourceMaxOf = (s: RunState): number => BALANCE.sourceMax + (hatAusbau(s, "winde") ? BALANCE.ausbau.windeExtra : 0);
export const lampNightsExtra = (s: RunState): number => (hatAusbau(s, "docht") ? BALANCE.ausbau.dochtNaechte : 0);
export const maxBatchOf = (s: RunState): number => BALANCE.kettle.maxBatch + (hatAusbau(s, "kessel") ? BALANCE.ausbau.kesselExtra : 0);
