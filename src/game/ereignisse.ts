// STUB until Codex order 21 arrives (docs: codex-gross/21-dorfereignisse.md): same interface, one event.
import DATEN from "../../content/dorf/ereignisse.json" with { type: "json" };
import type { GameContent } from "./content.ts";
import { log, phase, type RunState } from "./run.ts";
export type Wahl = { id: string; text: string; braucht?: { muenzen?: number; vertrauen?: { wer: string; min: number }; geheimnis?: string; wirkung?: string }; ergebnis: string; wirkt?: unknown[]; spaeter?: unknown };
export type Ereignis = { id: string; titel: string; art: string; ring: number; zeit: string; ort: string; leute: string[]; text: string; wahl: Wahl[] };
export const EREIGNISSE = DATEN as unknown as readonly Ereignis[];
type St = RunState & { ereignisse?: { offen?: string; war: string[] } };
const st = (s: RunState) => ((s as St).ereignisse ??= { war: [] });
export function pruefeEreignis(s: RunState, _c: GameContent): Ereignis | null {
  if (st(s).offen) return null;
  const e = EREIGNISSE.find((x) => x.zeit === phase(s) && !st(s).war.includes(x.id)) ?? null;
  if (e) { st(s).offen = e.id; st(s).war.push(e.id); }
  return e;
}
export const offenesEreignis = (s: RunState): Ereignis | null => EREIGNISSE.find((x) => x.id === (s as St).ereignisse?.offen) ?? null;
export function antworten(s: RunState, _c: GameContent, e: Ereignis): { wahl: Wahl; offen: boolean; warum: string }[] {
  return e.wahl.map((wahl) => {
    const b = wahl.braucht ?? {};
    if (b.muenzen && s.coins < b.muenzen) return { wahl, offen: false, warum: `Kostet ${b.muenzen} Münzen.` };
    if (b.wirkung && !s.potions.some((p) => p.effect === b.wirkung)) return { wahl, offen: false, warum: "Dafür fehlt dir das richtige Fläschchen." };
    return { wahl, offen: true, warum: b.muenzen ? `Kostet ${b.muenzen} Münzen.` : "" };
  });
}
export function entscheide(s: RunState, c: GameContent, wahlId: string, potionId?: number): { ok: boolean; text: string; zeilen: string[] } {
  const e = offenesEreignis(s), a = e && antworten(s, c, e).find((x) => x.wahl.id === wahlId);
  if (!e || !a?.offen) return { ok: false, text: a?.warum ?? "", zeilen: [] };
  if (a.wahl.braucht?.muenzen) s.coins -= a.wahl.braucht.muenzen;
  if (potionId !== undefined) s.potions = s.potions.filter((p) => p.id !== potionId);
  delete st(s).offen;
  log(s, a.wahl.ergebnis, "voice");
  return { ok: true, text: a.wahl.ergebnis, zeilen: ["Wendelin vertraut dir mehr."] };
}
export function ereignisMorgen(_s: RunState, _c: GameContent): string[] { return []; }
