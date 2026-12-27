// German text for laws and signatures (codex lines).
import { EFFECTS } from "../grammar/effects.ts";
import { templateOf } from "../templates/index.ts";
import type { EffectSignature, Law, World } from "../types.ts";

export function describeLaw(law: Law, world: World): string {
  return templateOf(law).describe(law.params, world);
}

export function describeSignature(sig: EffectSignature, world: World): string {
  const c = sig.conds.map((x) => {
    const a = world.axes[x.axis]!;
    if (x.op === "abs>=") return `etwas ${a.poles[1]} oder ${a.poles[0]}`;
    if (x.value === 0) return x.op === ">=" ? `kein ${a.poles[0]}` : `kein ${a.poles[1]}`;
    return `mindestens ${Math.abs(x.value)} ${a.poles[x.value > 0 ? 1 : 0]}`;
  });
  return `${EFFECTS[sig.effect].name}: ${c.join(" und ")}.`;
}
