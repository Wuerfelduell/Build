// How a person plays a fight, for the measuring tools: strikes sometimes miss, dodges mostly work, parries often.
import { canAct, isMirroring, resolveHit, type Action, type Attack, type Defense, type Fight, type Weapon } from "../src/combat/fight.ts";
import type { Grade } from "../src/combat/werte.ts";
import type { Rng } from "../src/magic/index.ts";

export type Flasche = { id: number; w: Weapon };

export function zug(f: Fight, tasche: readonly Flasche[], rng: Rng): Action {
  const wert = (D: readonly number[]) => { const r = resolveHit(f.world, f.ring, D, f.creature.C); return r.damage - r.heal; };
  const grade: Grade = rng.next() < 0.07 ? "meister" : rng.next() < 0.3 ? "perfect" : rng.next() < 0.8 ? "good" : "miss";
  const wurf = tasche.map((t) => ({ t, v: wert(t.w.D) })).filter((x) => x.v > 3).sort((a, b) => b.v - a.v)[0];
  const wirf: Action | null = wurf ? { kind: "throw", grade, potion: { id: wurf.t.id, name: "Trank", form: wurf.t.w.form, exp: wurf.t.w.exp } } : null;
  if (wirf && !canAct(f, wirf) && !isMirroring(f.creature) && f.creature.intent !== "schwinden") return wirf;
  if (!wurf && !canAct(f, { kind: "schwung", grade })) return { kind: "schwung", grade };
  if (f.creature.intent === "schwinden" || (f.keeper.hp <= 8 && f.lage.last !== "wappnen")) return { kind: "wappnen" };
  return { kind: "strike", grade };
}

export function abwehr(f: Fight, b: Attack, rng: Rng): Defense {
  const fenster = f.lage.gewappnet ? 0.12 : 0, parieren = !b.unparryable && rng.next() < 0.45;
  return parieren ? (rng.next() < 0.6 + fenster ? "parry" : "miss") : rng.next() < 0.78 + fenster ? "dodge" : "miss";
}
