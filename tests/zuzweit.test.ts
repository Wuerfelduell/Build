// Two keepers against one boss (src/combat/zuzweit.ts).
import { describe, expect, it } from "vitest";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { canAct, enemyResolve, reachableWeapons, rollBoss, startFight, type Attack, type Creature, type Fight } from "../src/combat/fight.ts";
import { KAMPF, ZU_ZWEIT } from "../src/combat/werte.ts";
import { dazu, durch, greife, handle, neueRunde, vereint, type Runde } from "../src/combat/zuzweit.ts";

const w = generateCheckedWorld("LOESBAR-0").world;
const boss = rollBoss(w, 0)!;
const paar = (c: Creature = boss, saat = "paar"): { r: Runde; a: Fight; b: Fight } => {
  const a = startFight(w, 0, c, KAMPF.keeperHp, saat), r = neueRunde(a, "Grün"), b = dazu(r, "Rot", 20, {});
  return { r, a, b };
};
const schlag = { kind: "strike", grade: "good" } as const;
/** Both strike, both take their blows with this defence. */
const runde = (r: Runde, d: "dodge" | "miss" = "dodge") => {
  for (const f of r.dabei) if (f.keeper.hp > 0) handle(r, f, schlag);
  for (const f of [...r.dabei]) { for (const x of r.plan.get(f) ?? []) enemyResolve(f, x, d); durch(r, f); }
};

describe("Boss zu zweit", () => {
  it("shares the creature, not the keepers; the boss grows but keeps its form and its share of life", () => {
    const a = startFight(w, 0, boss, KAMPF.keeperHp, "x"), r = neueRunde(a, "Grün");
    a.creature.hp = Math.round(boss.hpMax * 0.8);
    const anteil = a.creature.hp / a.creature.hpMax;
    const b = dazu(r, "Rot", 20, {});
    expect(b.creature).toBe(a.creature);
    expect(a.creature.hpMax).toBe(Math.round(boss.hpMax * ZU_ZWEIT.leben));
    expect(a.creature.hp / a.creature.hpMax).toBeCloseTo(anteil, 1);
    expect([a.keeper.hp, b.keeper.hp]).toEqual([KAMPF.keeperHp, 20]);
    a.round = 5;
    expect(b.round).toBe(5);
  });
  it("strikes only when both have moved, and ends the round only when both are through", () => {
    const { r, a, b } = paar();
    handle(r, a, schlag);
    expect(r.phase).toBe("wahl");
    const getan = a.stats.dealt;
    handle(r, a, schlag); // a second move in the same round does not count
    expect(a.stats.dealt).toBe(getan);
    handle(r, b, schlag);
    expect(r.phase).toBe("abwehr");
    durch(r, b);
    expect(a.round).toBe(1);
    durch(r, a);
    expect([a.round, b.round, r.phase]).toEqual([2, 2, "wahl"]);
  });
  it("gives the attack to the one it looks at, a side blow to the other; bracing draws its eye", () => {
    const { r, a, b } = paar();
    a.creature.intent = "wueten";
    expect([a.gesehen, b.gesehen]).toEqual([true, false]);
    handle(r, a, schlag);
    handle(r, b, { kind: "wappnen" });
    expect([a.gesehen, b.gesehen]).toEqual([false, true]);
    expect(r.plan.get(a)!.length).toBe(1);
    expect(r.plan.get(b)!.length).toBeGreaterThan(1);
  });
  it("a heavy blow falls on one of them only", () => {
    const { r, a, b } = paar();
    a.creature.charged = true; a.creature.intent = "schwer";
    handle(r, a, schlag); handle(r, b, schlag);
    expect(r.plan.get(a)!.map((x: Attack) => x.kind)).toEqual(["heavy"]);
    expect(r.plan.get(b)).toEqual([]);
  });
  it("one down is not the end: the other fights on alone and can pull them up", () => {
    const { r, a, b } = paar();
    b.keeper.hp = 1;
    handle(r, a, schlag); handle(r, b, schlag);
    enemyResolve(b, { axis: -1, sign: 1, dmg: 9, lead: 500, kind: "normal", drain: false, curve: "linear", gap: 0, unparryable: false }, "miss");
    expect([b.keeper.hp, a.outcome]).toEqual([0, null]);
    durch(r, a); // the fallen one is not waited for
    expect(r.phase).toBe("wahl");
    expect(a.gesehen).toBeUndefined();
    expect(canAct(b, schlag)).not.toBeNull();
    handle(r, a, { kind: "helfen" });
    expect(r.phase).toBe("abwehr");
    durch(r, a);
    expect(b.keeper.hp).toBe(ZU_ZWEIT.aufhelfen.leben);
    expect(canAct(a, { kind: "helfen" })).not.toBeNull();
  });
  it("is lost only when both lie, and lost for both", () => {
    const { r, a, b } = paar();
    a.keeper.hp = b.keeper.hp = 1;
    for (let i = 0; i < 40 && !a.outcome; i++) runde(r, "miss");
    expect([a.outcome, b.outcome]).toEqual(["lost", "lost"]);
  });
  it("a bottle in one hand is not in the other, and one bag is spent", () => {
    const { r, a, b } = paar();
    const x = reachableWeapons(w, 0).find((y) => y.form === "Pulver")!;
    a.keeper.ap = 6;
    expect(greife(r, a, 7)).toBe(true);
    expect(greife(r, b, 7)).toBe(false);
    handle(r, a, { kind: "throw", grade: "good", potion: { id: 7, name: "Pulver", form: x.form, exp: x.exp } });
    expect(b.spent).toEqual([7]);
  });
  it("someone who comes while it strikes is in from the next round", () => {
    const a = startFight(w, 0, boss, KAMPF.keeperHp, "spaet"), r = neueRunde(a, "Grün");
    handle(r, a, schlag);
    const b = dazu(r, "Rot", 24, {});
    expect(r.dabei).toEqual([a]);
    durch(r, a);
    expect(r.dabei).toEqual([a, b]);
    expect(r.phase).toBe("wahl");
  });
  it("can be won, and is one win with both sides' wounds in the books", () => {
    const { r, a, b } = paar();
    for (let i = 0; i < 60 && !a.outcome; i++) runde(r);
    expect([a.outcome, b.outcome]).toEqual(["won", "won"]);
    b.stats.taken = 3;
    expect(vereint(r).stats.taken).toBe(a.stats.taken + 3);
    expect(vereint(r).outcome).toBe("won");
  });
});
