import { describe, expect, it } from "vitest";
import { generateWorld } from "../src/magic/index.ts";
import { enemyPlan, enemyResolve, endRound, judgeDefense, judgeTiming, playerAct, resolveHit, spawnCreature, startFight } from "../src/combat/fight.ts";

const w = generateWorld("KAMPF-1");
const awake = w.axes.filter((a) => !a.hidden && a.wakesAtRing <= 0).map((a) => a.index);

describe("hit resolution (MAGIC.md 18.3)", () => {
  it("opposing doubles, neutral counts once, same sign heals", () => {
    const a = awake[0]!;
    const D = w.axes.map(() => 0); D[a] = 2;
    const T = w.axes.map(() => 0);
    T[a] = -3; expect(resolveHit(w, 0, D, T).damage).toBeGreaterThanOrEqual(4);
    T[a] = 0; expect(resolveHit(w, 0, D, T).damage).toBeGreaterThanOrEqual(2);
    T[a] = 3; const r = resolveHit(w, 0, D, T); expect(r.heal).toBe(2);
  });
  it("timing judges like Nebelakten", () => {
    const zone = { center: 0.6, perfect: 0.045, good: 0.13 };
    expect(judgeTiming(0.6, zone)).toBe("perfect");
    expect(judgeTiming(0.7, zone)).toBe("good");
    expect(judgeTiming(0.9, zone)).toBe("miss");
    expect(judgeTiming(null, zone)).toBe("miss");
    expect(judgeDefense("parry", 50)).toBe("parry");
    expect(judgeDefense("parry", 120)).toBe("miss");
    expect(judgeDefense("dodge", 120)).toBe("dodge");
  });
});

describe("fight", () => {
  it("is deterministic per seed and ends", () => {
    const run = () => {
      const f = startFight(w, 0, spawnCreature(w, 0, "x"), 24, "seed");
      for (let i = 0; i < 60 && !f.outcome; i++) {
        playerAct(f, { kind: "strike", grade: "perfect" });
        for (const a of enemyPlan(f)) enemyResolve(f, a, i % 2 ? "parry" : "miss");
        endRound(f);
      }
      return f;
    };
    const a = run(), b = run();
    expect(a.outcome).not.toBeNull();
    expect(a.log.map((l) => l.text)).toEqual(b.log.map((l) => l.text));
  });
  it("parrying gains concentration and never hurts", () => {
    const f = startFight(w, 0, spawnCreature(w, 0, "y"), 24, "s2");
    const hp = f.keeper.hp, ap = f.keeper.ap;
    for (const a of enemyPlan(f)) enemyResolve(f, a, "parry");
    expect(f.keeper.hp).toBe(hp);
    expect(f.keeper.ap).toBeGreaterThan(ap);
  });
});
