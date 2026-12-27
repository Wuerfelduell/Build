// Manifest (MAGIC.md 9): turn an outcome into what the keeper perceives. Coarse bins per channel, masking,
// effect signs (names only once known), side-effect hints, warnings. The bot sees exactly the same.
import { ARCHETYPES } from "../grammar/archetypes.ts";
import { CHANNEL_WORDS, MASKS, type Channel } from "../grammar/channels.ts";
import { EFFECTS, POTENCY_LABEL, type EffectId } from "../grammar/effects.ts";
import { TUNING } from "../grammar/invariants.ts";
import { vesselById } from "../grammar/vessels.ts";
import type { Experiment, Observation, Outcome, Reading, World } from "../types.ts";
import { isAwake } from "./brew.ts";

export type ObserveOptions = {
  readonly ring?: number;
  /** Channels with an instrument: exact values, never masked. */
  readonly instruments?: readonly Channel[];
  /** Effects the keeper has seen work (10.6); "all" for the bot. */
  readonly knownEffects?: ReadonlySet<EffectId> | "all";
};

export function binOf(v: number): 0 | 1 | 2 {
  const a = Math.abs(v);
  return a === 0 ? 0 : a <= TUNING.faintMax ? 1 : 2;
}

export function observe(world: World, exp: Experiment, o: Outcome, opts: ObserveOptions = {}): Observation {
  const ring = opts.ring ?? 9;
  const inst = new Set(opts.instruments ?? []);
  const raw: Reading[] = world.axes
    .filter((a) => a.channel && isAwake(world, a.index, ring))
    .map((a) => {
      const v = o.essence[a.index]!;
      const r: Reading = { channel: a.channel!, bin: binOf(v), sign: v > 0 ? 1 : v < 0 ? -1 : 0 };
      return inst.has(a.channel!) ? { ...r, exact: v } : r;
    });
  const glass = exp.vessel === "glass";
  const readings = raw.map((r) => {
    const masker = MASKS.find(([, val]) => val === r.channel)?.[0];
    if (!masker || inst.has(r.channel) || (r.channel === "COLOUR" && glass)) return r;
    const m = raw.find((x) => x.channel === masker);
    return m && m.bin === 2 ? { channel: r.channel, bin: 0 as const, sign: 0 as const, masked: true } : r;
  });
  const known = opts.knownEffects === "all" || (o.effect && opts.knownEffects?.has(o.effect.id));
  const sig = o.effect ? world.effects.find((s) => s.effect === o.effect!.id) : undefined;
  return {
    readings,
    effectSign: sig ? sig.signText : null,
    effectName: o.effect && known ? EFFECTS[o.effect.id].name : null,
    potency: o.effect && known ? o.effect.potency : null,
    form: o.form,
    sideHints: o.sideEffects.map(([a, s]) => ARCHETYPES[world.axes[a]!.archetype].side[s > 0 ? 1 : 0]),
    warning: o.warning ? vesselById(exp.vessel).warning : null,
    backfire: o.backfire ? o.backfire.text : null,
    signs: o.signs,
  };
}

/** Stable key of everything structured in an observation (no prose), for comparing worlds. */
export function obsKey(ob: Observation): string {
  const r = ob.readings.map((x) => (x.masked ? `${x.channel}:M` : x.exact !== undefined ? `${x.channel}=${x.exact}` : `${x.channel}:${x.bin}${x.sign > 0 ? "+" : x.sign < 0 ? "-" : ""}`)).join(",");
  return `${r}|${ob.effectSign ?? ""}|${ob.potency ?? ""}|${ob.form}|${ob.sideHints.join(";")}|${ob.warning ? "W" : ""}|${ob.backfire ?? ""}|${ob.signs.join(";")}`;
}

/** German prose for an observation (9.3). */
export function describeObservation(ob: Observation): string {
  if (ob.backfire) return `Fehlschlag! ${ob.backfire}`;
  const parts: string[] = [];
  for (const r of ob.readings) {
    const w = CHANNEL_WORDS[r.channel];
    if (r.masked) { parts.push(`${channelNoun(r.channel)}: überdeckt`); continue; }
    if (r.exact !== undefined) { if (r.exact !== 0) parts.push(`${(r.exact > 0 ? w.pos : w.neg)[binOf(r.exact) - 1]} (genau ${r.exact > 0 ? "+" : ""}${r.exact})`); continue; }
    if (r.bin > 0) parts.push((r.sign > 0 ? w.pos : w.neg)[r.bin - 1]!);
  }
  let s = parts.length ? `${parts.map(cap).join(". ")}.` : "Nichts regt sich. Die Mischung bleibt träge.";
  for (const x of ob.signs) s += ` ${cap(x)}.`;
  if (ob.effectSign) s += ` ${cap(ob.effectSign)}${ob.effectName ? ` (${ob.effectName}${ob.potency ? `, ${POTENCY_LABEL[ob.potency]}` : ""})` : ""}.`;
  for (const h of ob.sideHints) s += ` Nebenwirkung: ${h}.`;
  if (ob.warning) s += ` Vorsicht: ${ob.warning}.`;
  return s;
}

const channelNoun = (c: Channel) => ({ COLOUR: "Farbe", GLOW: "Licht", SOUND: "Klang", SMELL: "Geruch", HEAT: "Wärme", TEXTURE: "Beschaffenheit", MOTION: "Bewegung", SHADOW: "Schatten" })[c];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
