// Nebelakten-style turn: announced attacks with their blows, heavy blows that can't be parried, the counter-strike.
import { describe, expect, it } from "vitest";
import { generateWorld } from "../src/magic/index.ts";
import { endRound, enemyPlan, enemyResolve, intentOf, judgeTiming, makeZone, plannedBlows, playerAct, reachableWeapons, rollCreature, startFight, zugHinweis, type Creature } from "../src/combat/fight.ts";
import { BESTIARY } from "../src/combat/wesen.ts";
import { KAMPF, RING_CURVES, RING_CURVES_SANFT } from "../src/combat/werte.ts";

const w = generateWorld("KAMPF-1");
const awake = w.axes.filter((a) => !a.hidden && a.wakesAtRing <= 0).map((a) => a.index);
function creature(kindId: string, C: number[]): Creature {
  const base = rollCreature(w, 0, "fest", { phase: "night", weather: "clear", moon: "new", fog: "thin" });
  const kind = BESTIARY.find((k) => k.id === kindId)!;
  return { ...base, id: kind.id, name: kind.name, phases: kind.phases, curse: kind.curse ?? null, C, hp: 20, hpMax: 20, capacity: 99, boss: !!kind.boss, strike: kind.strike };
}
const C3 = () => { const C = w.axes.map(() => 0); C[awake[0]!] = 3; return C; };

describe("Ansage wie in Nebelakten", () => {
  it("the telegraph names the attack and shows exactly the blows that come", () => {
    const f = startFight(w, 0, creature("ertrunkene", C3()), 24, "ansage");
    f.creature.intent = "schlag";
    const t = intentOf(f)!;
    expect(t.attack).toBe("Nasser Griff");
    const plan = enemyPlan(f);
    expect(t.blows.length).toBe(plan.length);
    expect(t.blows.map((b) => b.dmg)).toEqual(plan.map((a) => a.dmg));
  });
  it("a drunk essence of the same pole shows that it takes the blow in", () => {
    const f = startFight(w, 0, creature("ertrunkene", C3()), 24, "trank");
    f.creature.intent = "schlag";
    const [a] = plannedBlows(f).attacks;
    f.keeper.K[a!.axis] = a!.sign * 4; f.keeper.kTurns = 2;
    expect(intentOf(f)!.blows[0]!.note).toBe("fängt");
    expect(intentOf(f)!.blows[0]!.dmg).toBe(0);
  });
  it("the announced damage is what lands, also behind Wappnen", () => {
    for (const wappnen of [false, true]) {
      const f = startFight(w, 0, creature("ertrunkene", C3()), 24, "wappnen");
      f.creature.intent = "schlag";
      if (wappnen) playerAct(f, { kind: "wappnen" });
      const sagt = intentOf(f)!.blows.reduce((s, b) => s + b.dmg, 0);
      for (const a of enemyPlan(f)) enemyResolve(f, a, "miss");
      expect(24 - f.keeper.hp).toBe(sagt);
    }
  });
  it("the heavy blow can't be parried, only dodged, and the telegraph says so", () => {
    const f = startFight(w, 0, creature("hohle", C3()), 24, "schwer");
    f.creature.intent = "schwer"; f.creature.charged = true;
    expect(intentOf(f)!.tags.join(" ")).toContain("nicht parierbar");
    const [a] = enemyPlan(f);
    expect(a!.unparryable).toBe(true);
    const hp = f.keeper.hp;
    enemyResolve(f, a!, "parry");
    expect(f.keeper.hp).toBeLessThan(hp);
  });
  it("every blow parried: a counter-strike at the end of the round", () => {
    const f = startFight(w, 0, creature("ertrunkene", C3()), 24, "riposte");
    f.creature.intent = "schlag";
    for (const a of enemyPlan(f)) enemyResolve(f, a, "parry");
    const hp = f.creature.hp;
    endRound(f);
    expect(f.stats.ripostes).toBe(1);
    expect(f.creature.hp).toBeLessThan(hp);
  });
  it("ordinary creatures close their rings gently, the blows are in order and never overlap", () => {
    for (let i = 0; i < 20; i++) {
      const f = startFight(w, 0, creature("ertrunkene", C3()), 24, `kurve${i}`);
      f.creature.intent = "schlag";
      for (const a of plannedBlows(f).attacks) { expect(RING_CURVES_SANFT).toContain(a.curve); expect(a.lead).toBeGreaterThanOrEqual(KAMPF.ringLeadMin); }
    }
    for (const fn of Object.values(RING_CURVES)) { expect(fn(0)).toBeCloseTo(0, 1); expect(fn(1)).toBeCloseTo(1, 5); }
  });
  it("a red core in the middle of the gold is a master hit", () => {
    const z = makeZone(() => 0.5);
    expect(judgeTiming(z.center, z)).toBe("meister");
    expect(judgeTiming(z.center + z.perfect * 0.9, z)).toBe("perfect");
  });
});

describe("neue Bewegungen", () => {
  it("Wüten: more, weaker blows in a quick salvo; Gebunden stops it", () => {
    const f = startFight(w, 0, creature("hunger", C3()), 24, "wut");
    f.creature.intent = "schlag";
    const plain = plannedBlows(f).attacks;
    f.creature.intent = "wueten";
    const wut = plannedBlows(f).attacks;
    expect(wut.length).toBe(plain.length + KAMPF.wuetenExtra);
    expect(Math.max(...wut.map((a) => a.dmg))).toBeLessThanOrEqual(Math.max(...plain.map((a) => a.dmg)));
    f.creature.status.bind = 2;
    expect(plannedBlows(f).attacks.length).toBeLessThan(wut.length);
  });
  it("Zehren: a blow that lands takes Sammlung; Verstummt stops it", () => {
    const f = startFight(w, 0, creature("nachhallding", C3()), 24, "zehr");
    f.creature.intent = "zehren"; f.keeper.ap = 5;
    expect(intentOf(f)!.tags.join(" ")).toContain("Sammlung");
    for (const a of enemyPlan(f)) enemyResolve(f, a, "miss");
    expect(f.keeper.ap).toBeLessThan(5);
    f.creature.status.silence = 2;
    expect(plannedBlows(f).attacks.every((a) => !a.steal)).toBe(true);
  });
  it("Spiegeln: a thrown potion flies back and leaves the creature whole; Enthüllt sees through it", () => {
    const wp = reachableWeapons(w, 0).find((x) => x.form === "Pulver");
    if (!wp) return;
    const f = startFight(w, 0, creature("spiegelmann", C3()), 24, "spiegel");
    f.creature.intent = "spiegeln"; f.keeper.ap = 6;
    const hp = f.creature.hp;
    playerAct(f, { kind: "throw", potion: { id: 1, name: "Trank", form: wp.form, exp: wp.exp }, grade: "good" });
    expect(f.creature.hp).toBe(hp);
    expect(f.log.at(-1)!.text).toContain("zurück");
    f.creature.status.reveal = 2;
    expect(intentOf(f)!.tags.join(" ")).not.toContain("zurück");
  });
  it("a fight ended by a parry's counter counts as style", () => {
    const f = startFight(w, 0, creature("ertrunkene", C3()), 24, "stil");
    f.creature.phase = f.creature.phases.length - 1; f.creature.hp = 1; f.creature.intent = "schlag";
    for (const a of enemyPlan(f)) enemyResolve(f, a, "parry");
    expect(f.outcome).toBe("won");
    expect(f.stats.finish).toBe("konter");
  });
});

describe("Was für oder gegen einen Zug spricht", () => {
  const f0 = (id: string) => startFight(w, 0, creature(id, C3()), 24, "hinweis");
  it("a crust halves the strike, and the full swing breaks it", () => {
    const f = f0("hohle");
    f.creature.intent = "haut";
    expect(zugHinweis(f, "strike")).toEqual({ text: "Kruste: wirkt halb", gut: false });
    expect(zugHinweis(f, "schwung")!.gut).toBe(true);
    expect(intentOf(f)!.tags.join(" ")).toContain("nur halb");
  });
  it("nothing but smoke holds on a creature that has thinned out", () => {
    const f = f0("wollkind");
    f.creature.intent = "schwinden";
    expect(zugHinweis(f, "strike")!.text).toBe("geht hindurch");
    expect(zugHinweis(f, "throw", "Pulver")!.text).toBe("geht hindurch");
    expect(zugHinweis(f, "throw", "Rauch")).toBeNull();
  });
  it("gives nothing away that the keeper cannot see", () => {
    const f = f0("gesichtslos");
    f.creature.intent = "schwinden";
    expect(zugHinweis(f, "strike")).toBeNull();
    const g = f0("hohle");
    g.creature.intent = "haut"; g.keeper.curses.taub = 2;
    expect(zugHinweis(g, "strike")).toBeNull();
  });
  it("the echo of the last move warns before it is made again", () => {
    const f = f0("nachhallding");
    f.creature.intent = "schlag";
    playerAct(f, { kind: "strike", grade: "good" });
    expect(zugHinweis(f, "strike")!.gut).toBe(false);
    expect(zugHinweis(f, "throw", "Pulver")).toBeNull();
  });
});
