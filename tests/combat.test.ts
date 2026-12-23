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

import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { fightBot } from "../src/combat/fight.ts";
import { makePfad, findPath, T, tileAt } from "../src/world/karte.ts";

describe("everything is solvable: fights and paths", () => {
  it("every spawned creature can be beaten with potions brewable in its ring", () => {
    const { world } = generateCheckedWorld("LOESBAR-1");
    for (let i = 0; i < 25; i++) {
      const c = spawnCreature(world, 0, `t${i}`);
      expect(fightBot(world, 0, c).won).toBe(true);
    }
  });
  it("the second escape always works", () => {
    const f = startFight(w, 0, spawnCreature(w, 0, "flee"), 24, "flee-seed");
    for (let i = 0; i < 2 && !f.outcome; i++) playerAct(f, { kind: "flee" });
    expect(f.outcome).toBe("fled");
  });
  it("every fog path leads from the gate to the destination without touching fog", () => {
    for (let i = 0; i < 300; i++) {
      for (const ring of [0, 1, 2, 3]) {
        const k = makePfad(`PFAD-${i}`, ring, "place_item");
        const goal = k.spots.find((s) => s.kind === "ziel")!;
        const way = findPath(k, k.start, goal, (t) => t !== T.nebel && t !== T.stein);
        expect(way.length, `PFAD-${i} ring ${ring}`).toBeGreaterThan(0);
        expect(way.every((p) => tileAt(k, p.x, p.y) !== T.nebel)).toBe(true);
      }
    }
  });
});

import { makeLetzthof, SOLID } from "../src/world/karte.ts";
describe("Letzthof map", () => {
  it("every spot is reachable from the start", () => {
    for (let i = 0; i < 100; i++) {
      const k = makeLetzthof(`DORF-${i}`, 4 + (i % 17), 3);
      for (const sp of k.spots) {
        const way = findPath(k, k.start, sp, (t) => !SOLID.has(t));
        expect(way.length > 0 || (sp.x === k.start.x && sp.y === k.start.y), `DORF-${i} ${sp.kind} ${sp.index ?? ""}`).toBe(true);
      }
    }
  });
  it("has a house for each of the twenty settlers", () => {
    for (let i = 0; i < 100; i++) {
      const k = makeLetzthof(`DORF-${i}`, 20, 3);
      const haeuser = k.spots.filter((s) => s.kind === "haus");
      expect(haeuser.length, `DORF-${i}`).toBe(20);
      // no house built over another: every door still stands
      for (const h of haeuser) expect(tileAt(k, h.x, h.y - 1), `DORF-${i} Haus ${h.index}`).toBe(T.tuer);
    }
  });
});
