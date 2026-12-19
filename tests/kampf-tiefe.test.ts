import { describe, expect, it } from "vitest";
import { generateWorld } from "../src/magic/index.ts";
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import { applyEnvironment, fightTells, reachableWeapons, spawnCreature, spoils, endRound, enemyPlan, enemyResolve, fightBot, intentOf, playerAct, rollBoss, rollCreature, spawnBoss, startFight, type Creature, type PotionLike } from "../src/combat/fight.ts";
import { BESTIARY, bossOfRing, kindsForRing, traitName } from "../src/combat/wesen.ts";
import { KAMPF } from "../src/combat/werte.ts";

const w = generateWorld("KAMPF-1");
const awake = w.axes.filter((a) => !a.hidden && a.wakesAtRing <= 0).map((a) => a.index);

/** A ring-0 creature of a given kind with a known vector. */
function creature(kindId: string, C: number[]): Creature {
  const base = rollCreature(w, 0, "fest", { phase: "night", weather: "clear", moon: "new", fog: "thin" });
  const kind = BESTIARY.find((k) => k.id === kindId)!;
  return { ...base, id: kind.id, name: kind.name, phases: kind.phases, curse: kind.curse ?? null, C, hp: 20, hpMax: 20, capacity: 99, boss: !!kind.boss };
}

describe("bestiary (wesen.ts)", () => {
  it("every ring has creature kinds and a boss; ids are file-safe for the kre_ sprites", () => {
    for (const r of [0, 1, 2, 3]) { expect(kindsForRing(r).length).toBeGreaterThanOrEqual(3); expect(bossOfRing(r)).not.toBeNull(); }
    expect(bossOfRing(4)?.id).toBe("nebelkern");
    for (const k of BESTIARY) {
      expect(k.id).toMatch(/^[a-z-]+$/);
      expect(k.phases[0]!.at).toBe(1);
      for (let i = 1; i < k.phases.length; i++) expect(k.phases[i]!.at).toBeLessThan(k.phases[i - 1]!.at);
    }
    expect(BESTIARY.filter((k) => k.boss).every((k) => k.phases.length >= 3)).toBe(true);
  });
});

describe("phases: no one-shots", () => {
  it("one huge hit never ends a creature with a phase left, and the rest is lost", () => {
    const a = awake[0]!;
    const C = w.axes.map(() => 0); C[a] = 3;
    const f = startFight(w, 0, creature("hohle", C), 24, "phase");
    f.keeper.ap = 6;
    const D = w.axes.map(() => 0); D[a] = -9;
    // A Pulver with a big opposing essence: brew is bypassed by hitting through the smoke-free path via strike + salve
    f.salve = { D, strikes: 3, effect: null };
    playerAct(f, { kind: "strike", grade: "perfect" });
    expect(f.outcome).toBeNull();
    expect(f.creature.phase).toBe(1);
    expect(f.creature.hp).toBe(Math.round(0.4 * 20));
  });
  it("bursting a creature with phases left only breaks a phase", () => {
    const a = awake[0]!;
    const C = w.axes.map(() => 0); C[a] = 2;
    const c = { ...creature("ertrunkene", C), capacity: 3 };
    const f = startFight(w, 0, c, 24, "burst");
    const D = w.axes.map(() => 0); D[a] = -5;
    f.salve = { D, strikes: 3, effect: null };
    playerAct(f, { kind: "strike", grade: "good" });
    expect(f.outcome).toBeNull();
    expect(f.creature.phase).toBe(1);
  });
});

describe("telegraph and statuses", () => {
  it("announces its next move, and gathering leads to a heavy blow", () => {
    const C = w.axes.map(() => 0); C[awake[0]!] = 3;
    const f = startFight(w, 0, creature("hohle", C), 24, "tele");
    expect(intentOf(f)).not.toBeNull();
    f.creature.intent = "sammeln";
    expect(enemyPlan(f)).toEqual([]);
    endRound(f);
    expect(f.creature.intent).toBe("schwer");
    const plan = enemyPlan(f);
    expect(plan.length).toBe(1);
    expect(plan[0]!.kind).toBe("heavy");
    expect(plan[0]!.dmg).toBeGreaterThan(f.creature.dmg);
  });
  it("a calmed creature skips its blows and loses its gathered strength", () => {
    const C = w.axes.map(() => 0); C[awake[0]!] = 3;
    const f = startFight(w, 0, creature("hohle", C), 24, "calm");
    f.creature.intent = "schwer"; f.creature.charged = true; f.creature.status.calm = 1;
    expect(enemyPlan(f)).toEqual([]);
    expect(f.creature.charged).toBe(false);
  });
  it("thinned out, it can't be hit except by smoke; curses stick to the keeper", () => {
    const C = w.axes.map(() => 0); C[awake[0]!] = 3;
    const f = startFight(w, 0, creature("wollkind", C), 24, "dünn");
    f.creature.intent = "schwinden";
    const hp = f.creature.hp;
    playerAct(f, { kind: "strike", grade: "perfect" });
    expect(f.creature.hp).toBe(hp);
    f.creature.intent = "fluch";
    for (const a of enemyPlan(f)) enemyResolve(f, a, "miss");
    expect(f.keeper.curses.klamm).toBe(KAMPF.curseTurns);
    const ap = f.keeper.ap;
    playerAct(f, { kind: "strike", grade: "good" });
    expect(f.keeper.ap).toBe(ap);
  });
  it("thrown potion effects become statuses (Besänftigen)", () => {
    for (const seed of ["LOESBAR-1", "LOESBAR-0", "KAMPF-1"]) {
      const { world } = generateCheckedWorld(seed);
      const calm = reachableWeapons(world, 0).find((x) => x.effect?.id === "calm");
      if (!calm) continue;
      const C = world.axes.map(() => 0); C[world.axes.findIndex((a) => !a.hidden && a.wakesAtRing === 0)] = 9;
      const base = rollCreature(world, 0, "status", { phase: "night", weather: "clear", moon: "new", fog: "thin" });
      const f = startFight(world, 0, { ...base, C, hp: 99, hpMax: 99, capacity: 99 }, 24, "status");
      f.creature.intent = "schlag";
      f.keeper.ap = 6;
      const p: PotionLike = { id: 1, name: "Trank", form: calm.form, exp: calm.exp };
      playerAct(f, { kind: "throw", potion: p, grade: "good" });
      expect(f.creature.status.calm).toBeGreaterThan(0);
      expect(enemyPlan(f)).toEqual([]);
      return;
    }
  });
});

describe("the night shapes creatures through the world's own laws", () => {
  it("a time law adds to creatures at its hour, not at others", () => {
    for (let i = 0; i < 40; i++) {
      const world = generateWorld(`UMWELT-${i}`);
      const law = world.laws.find((l) => l.template === "timeShift" && l.ring === 0);
      if (!law) continue;
      const C = world.axes.map(() => 0);
      const at = applyEnvironment(world, 0, C, { phase: law.params.phase as never, weather: "clear", moon: "new", fog: "thin" });
      expect(at[law.params.axis as number]).toBe(law.params.delta);
      const other = (["dawn", "day", "dusk", "night"] as const).find((p) => p !== law.params.phase && !world.laws.some((l) => l.template === "timeShift" && l.params.phase === p && l.params.axis === law.params.axis))!;
      expect(applyEnvironment(world, 0, C, { phase: other, weather: "clear", moon: "new", fog: "thin" })[law.params.axis as number]).toBe(0);
      return;
    }
  });
});

describe("bosses are winnable with what the ring can brew", () => {
  it("rings 0 and 1, every weather", () => {
    let cw = generateCheckedWorld("LOESBAR-1");
    for (const r of [0, 1]) {
      if (r) cw = solveRing(cw.world, r);
      for (const weather of ["clear", "rain", "storm", "frost", "mist"] as const) {
        const b = spawnBoss(cw.world, r, { phase: "night", weather, moon: "full", fog: "thin" })!;
        expect(b.boss).toBe(true);
        expect(fightBot(cw.world, r, b).won).toBe(true);
      }
      expect(rollBoss(cw.world, r)!.phases.length).toBeGreaterThanOrEqual(3);
    }
    }, 30_000);
});

describe("spoils and the Nebelgrenze", () => {
  it("a beaten creature leaves a material that shares its essence; a boss leaves more", () => {
    const { world } = generateCheckedWorld("LOESBAR-1");
    const c = rollCreature(world, 0, "beute", { phase: "night", weather: "clear", moon: "new", fog: "thin" });
    const drop = spoils(world, c, "k");
    expect(drop.length).toBe(1);
    const m = world.materials.find((x) => x.id === drop[0]![0])!;
    expect(m.vec.some((v, i) => v && c.C[i] && Math.sign(v) === Math.sign(c.C[i]!))).toBe(true);
    expect(spoils(world, c, "k")).toEqual(drop);
    const b = rollBoss(world, 0)!;
    expect(spoils(world, b, "k").reduce((s, [, n]) => s + n, 0)).toBeGreaterThan(1);
  });
  it("border creatures carry the fog axis, veiled until the compass, and stay winnable", () => {
    // LOESBAR-0 solves rings 1-3 in a few rolls (LOESBAR-1 needs ~60 for ring 3 under generator v4).
    let cw = generateCheckedWorld("LOESBAR-0");
    for (const r of [1, 2, 3]) cw = solveRing(cw.world, r);
    const w4 = cw.world;
    const veiled = spawnCreature(w4, 4, "rand");
    expect(veiled.veiled).toBe(true);
    expect(veiled.C[w4.fog.axis]).not.toBe(0);
    expect(fightBot(w4, 4, veiled).won).toBe(true);
    const f = startFight(w4, 4, veiled, 24, "schleier");
    expect(fightTells(f).join(" ")).toContain("Nebel");
    const seen = rollCreature(w4, 4, "rand", { phase: "night", weather: "clear", moon: "new", fog: "thin" }, { kompass: true });
    expect(seen.veiled).toBe(false);
    expect(fightTells(startFight(w4, 4, seen, 24, "kompass")).join(" ")).toContain("Kompass");
    const kern = spawnBoss(w4, 4)!;
    expect(kern.id).toBe("nebelkern");
    expect(fightBot(w4, 4, kern).won).toBe(true);
    }, 90_000);
});

describe("Spielarten", () => {
  it("some creatures come with a trait that changes name, numbers and habits; still winnable", () => {
    expect(traitName("die Ertrunkene", "flinke")).toBe("die flinke Ertrunkene");
    expect(traitName("eine Vergessene", "uralte")).toBe("eine uralte Vergessene");
    const { world } = generateCheckedWorld("LOESBAR-0");
    const cond = { phase: "night", weather: "clear", moon: "new", fog: "thin" } as const;
    const rolled = Array.from({ length: 40 }, (_, i) => rollCreature(world, 0, `art${i}`, cond));
    const withTrait = rolled.filter((c) => c.trait);
    expect(withTrait.length).toBeGreaterThan(3);
    expect(withTrait.length).toBeLessThan(rolled.length);
    const flink = withTrait.find((c) => c.trait === "flink");
    if (flink) expect(flink.attacks).toBeGreaterThan(1);
    for (const c of withTrait) expect(c.name.split(" ").length).toBe(3);
    expect(rollCreature(world, 0, "art3", cond)).toEqual(rolled[3]);
    for (let i = 0; i < 10; i++) expect(fightBot(world, 0, spawnCreature(world, 0, `art${i}`, cond)).won).toBe(true);
  }, 60_000);
});
