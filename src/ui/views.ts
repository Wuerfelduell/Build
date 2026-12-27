import { zeichenNicht } from "../game/einstieg.ts";
import { CHANNEL_LABEL, EFFECTS, POTENCY_LABEL, VESSELS, type Channel } from "../magic/index.ts";
import { REIFE_NAME, reifeStufe } from "../game/kunst.ts";
import { FORM_NAME, type LogEntry, type Potion, type RunState } from "../game/run.ts";
import type { Book, Game } from "./app.ts";
import type { Option } from "./dom.ts";

export type View = { g: Game; refresh(): void; changed(text?: string, kind?: LogEntry["kind"]): void; notify(text: string, kind?: LogEntry["kind"]): void; close(): void; /** Opens a book over the current screen. */ book?(tab: Book): void };
export const channels = (s: RunState): Channel[] => s.world.axes.filter(a => a.channel && !a.hidden && a.wakesAtRing <= s.ring).map(a => a.channel!);
export const channelOptions = (s: RunState): Option[] => channels(s).map(c => [c, CHANNEL_LABEL[c]]);
export const vesselOptions = (s: RunState): Option[] => s.vessels.map(id => [id, VESSELS.find(v => v.id === id)?.name ?? id]);
/** What a bottle is, in the keeper's words: sign or effect, a second one if it has one, and how ripe it is. */
export function potionReading(s: RunState, p: Potion): string {
  const z = p.zweit, st = reifeStufe(p);
  return wirkungText(s, p) + (z ? ` + ${wirkungText(s, { ...p, effect: z.effect, potency: z.potency, sign: z.sign })}` : "") + (st ? ` · ${REIFE_NAME[st]}` : "");
}
function wirkungText(s: RunState, p: Potion) {
  if (p.effect && s.knownEffects.includes(p.effect)) return `${EFFECTS[p.effect].name} · ${POTENCY_LABEL[p.potency]}`;
  const nicht = p.effect ? zeichenNicht(s, p.effect) : [];
  return (p.sign ?? "träge") + (nicht.length ? ` · nicht: ${nicht.map(e => EFFECTS[e].name).join(", ")}` : "");
}
export const potionLabel = (s: RunState, p: Potion) => `${p.name} · ${FORM_NAME[p.form] ?? p.form} · ${potionReading(s, p)}`;
export const potionOptions = (s: RunState): Option[] => s.potions.map(p => [String(p.id), potionLabel(s, p)]);

/** Bottles that are alike in every way (a kettle's batch) as one entry, in the order of the first. */
export function stapel(list: readonly Potion[]): { p: Potion; n: number }[] {
  const m = new Map<string, { p: Potion; n: number }>();
  for (const p of list) {
    const k = JSON.stringify([p.exp.steps, p.exp.vessel, p.exp.heat, p.effect, p.potency, p.form, p.sign, p.reife ?? 0, p.zweit ?? null, p.ton ?? null]), da = m.get(k);
    if (da) da.n++; else m.set(k, { p, n: 1 });
  }
  return [...m.values()];
}
