// STUB until Codex order 20 arrives (docs: codex-gross/20-dorfszenen.md): same interface, one scene.
import DATEN from "../../content/dorf/szenen.json" with { type: "json" };
import type { Place } from "../dorf/vocab.ts";
import type { GameContent } from "./content.ts";
import { phase, type RunState } from "./run.ts";
export type SzenenZeile = { wer?: string; text?: string; regie?: string };
export type Szene = { id: string; wer: string[]; ort: Place; zeit: string[]; ring: number; spur?: string; zeilen: SzenenZeile[] };
export const SZENEN = DATEN as unknown as readonly Szene[];
export function naechsteSzene(s: RunState, _c: GameContent, ort: Place, anwesend: readonly string[]): Szene | null {
  const g = (s as RunState & { szenen?: { gehoert: string[] } }).szenen;
  return SZENEN.find((x) => x.ort === ort && x.zeit.includes(phase(s)) && !g?.gehoert.includes(x.id) && x.wer.every((w) => anwesend.includes("bewohner:" + w))) ?? null;
}
export function szeneGehoert(s: RunState, _c: GameContent, id: string): string | null {
  const x = s as RunState & { szenen?: { gehoert: string[] } };
  (x.szenen ??= { gehoert: [] }).gehoert.push(id);
  return SZENEN.find((y) => y.id === id)?.zeilen.find((z) => z.regie)?.regie ?? null;
}
