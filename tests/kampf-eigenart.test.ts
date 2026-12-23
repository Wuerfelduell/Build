// Every creature has one rule of its own (wesen.ts EIGEN_TEXT), and the keeper two moves besides the plain strike.
import { describe, expect, it } from "vitest";
import { generateWorld } from "../src/magic/index.ts";
import { balken, canAct, eigenart, endRound, enemyPlan, enemyResolve, intentOf, judgeDefense, fensterMult, plannedBlows, playerAct, reachableWeapons, rollCreature, startFight, throwCost, type Creature, type Fight, type PotionLike } from "../src/combat/fight.ts";
import { BESTIARY, EIGEN_TEXT, eigenOf, setzeNamen, wem, wen } from "../src/combat/wesen.ts";
import { EIGENART, KAMPF, RHYTHMS, RING_CURVES, WINDOW } from "../src/combat/werte.ts";

const w = generateWorld("KAMPF-1");
const awake = w.axes.filter((a) => !a.hidden && a.wakesAtRing <= 0).map((a) => a.index);
const C3 = () => { const C = w.axes.map(() => 0); C[awake[0]!] = 3; return C; };
function creature(kindId: string, C = C3()): Creature {
  const base = rollCreature(w, 0, "fest", { phase: "night", weather: "clear", moon: "new", fog: "thin" });
  const kind = BESTIARY.find((k) => k.id === kindId)!;
  return { ...base, id: kind.id, name: kind.name, phases: kind.phases, curse: kind.curse ?? null, C, hp: 90, hpMax: 90, capacity: 99, boss: !!kind.boss, strike: kind.strike };
}
const kampf = (id: string, intent: Creature["intent"] = "schlag"): Fight => { const f = startFight(w, 0, creature(id), 24, `eigen-${id}`); f.creature.intent = intent; f.keeper.ap = KAMPF.apMax; return f; };
const runde = (f: Fight, d: "parry" | "dodge" | "miss") => { for (const a of enemyPlan(f)) enemyResolve(f, a, d); endRound(f); };
const wurf = (id: number, form = "Pulver"): PotionLike => { const x = reachableWeapons(w, 0).find((p) => p.form === form)!; return { id, name: "Trank", form: x.form, exp: x.exp }; };

describe("Eigenarten", () => {
  it("every kind has a rule with a text, curves and rhythms exist, and no two kinds of a ring share a rule", () => {
    for (const k of BESTIARY) {
      const e = [k.eigen ?? []].flat();
      expect(e.length, k.id).toBeGreaterThan(0);
      for (const x of e) expect(EIGEN_TEXT[x].text.length).toBeGreaterThan(20);
      for (const c of k.takt?.curves ?? []) expect(RING_CURVES[c], `${k.id} ${c}`).toBeTruthy();
      if (k.takt?.rhythm) expect(RHYTHMS[k.takt.rhythm], k.id).toBeTruthy();
    }
    const einzeln = BESTIARY.filter((k) => typeof k.eigen === "string").map((k) => k.eigen);
    expect(new Set(einzeln).size).toBe(einzeln.length);
    expect(eigenOf({ id: "nebelkern", phase: 3 })).toBe("zaehlen");
  });
  it("Nasse Hände: after a wound the timing bar runs faster, for one round", () => {
    const f = kampf("ertrunkene");
    const ruhig = balken(f, "strike").dur;
    runde(f, "miss");
    expect(balken(f, "strike").dur).toBeLessThan(ruhig);
    f.creature.intent = "schlag"; runde(f, "dodge");
    expect(balken(f, "strike").dur).toBe(ruhig);
  });
  it("Schwerer Kopf: dodging the heavy blow leaves it dazed for the next round", () => {
    const f = kampf("glockenbock", "schwer"); f.creature.charged = true;
    runde(f, "dodge");
    expect(f.creature.status.dazed).toBe(1);
    expect(enemyPlan(f)).toEqual([]);
    endRound(f);
    expect(f.creature.status.dazed).toBeUndefined();
  });
  it("Spröde: a precise strike breaks the crust", () => {
    const f = kampf("ofenkachel", "haut");
    playerAct(f, { kind: "strike", grade: "perfect" });
    expect(f.creature.status.open).toBeGreaterThan(0);
  });
  it("Nachhall: the same move twice does half, another one in between does not", () => {
    const f = kampf("nachhallding");
    playerAct(f, { kind: "strike", grade: "meister" }); const eins = f.stats.dealt;
    playerAct(f, { kind: "strike", grade: "meister" }); expect(f.stats.dealt - eins).toBeLessThan(eins);
    playerAct(f, { kind: "wappnen" }); const vor = f.stats.dealt;
    playerAct(f, { kind: "strike", grade: "meister" }); expect(f.stats.dealt - vor).toBe(eins);
  });
  it("Dein Faden: bottles cost more until a parry tears it", () => {
    const f = kampf("garnwinde");
    expect(throwCost(f, "Pulver")).toBe(KAMPF.throwCost + 1);
    enemyResolve(f, enemyPlan(f)[0]!, "parry");
    expect(throwCost(f, "Pulver")).toBe(KAMPF.throwCost);
  });
  it("Zählt mit: one blow, two, three, one; all parried and it starts again", () => {
    const f = kampf("zaehlende"), n: number[] = [];
    for (let i = 0; i < 4; i++) { f.creature.intent = "schlag"; f.keeper.hp = 24; n.push(plannedBlows(f).attacks.length); runde(f, "dodge"); }
    expect(n).toEqual([1, 2, 3, 1]);
    f.creature.intent = "schlag"; expect(plannedBlows(f).attacks.length).toBe(2);
    runde(f, "parry");
    f.creature.intent = "schlag"; expect(plannedBlows(f).attacks.length).toBe(1);
  });
  it("Kein Gesicht: only the number of blows shows, until a precise strike", () => {
    const f = kampf("gesichtslos", "schwer"); f.creature.charged = true;
    expect(intentOf(f)!.verborgen).toBe(true);
    expect(intentOf(f)!.blows).toEqual([]);
    playerAct(f, { kind: "strike", grade: "perfect" });
    expect(intentOf(f)!.verborgen).toBe(false);
    f.creature.phase = 1; f.lage.offen = false;
    expect(intentOf(f)!.verborgen).toBe(false);
    expect(eigenart(f)).toBeNull();
  });
  it("Dein Grab: three rounds with a wound and you slide in, but it never kills", () => {
    const f = kampf("grabspaten");
    for (let i = 0; i < EIGENART.grab.tief; i++) { f.creature.intent = "schlag"; f.keeper.hp = i === 2 ? 24 : f.keeper.hp; f.keeper.ap = 5; runde(f, "miss"); }
    expect(f.keeper.ap).toBe(0);
    expect(f.lage.zahl).toBe(0);
    f.lage.zahl = EIGENART.grab.tief - 1; f.turn = { blows: 1, parried: 0, hit: true }; f.keeper.hp = 2;
    endRound(f);
    expect(f.keeper.hp).toBe(1);
  });
  it("Pfändet: the hook takes a bottle, a parry brings it back", () => {
    const f = kampf("buettel"); f.lage.tasche = [7];
    runde(f, "miss");
    expect(f.lage.pfand).toEqual([7]);
    expect(canAct(f, { kind: "throw", potion: wurf(7), grade: "good" })).toContain("Haken");
    f.creature.intent = "schlag";
    enemyResolve(f, enemyPlan(f)[0]!, "parry");
    expect(f.lage.pfand).toEqual([]);
  });
  it("Pfändet: only when the last blow lands, not one before it", () => {
    for (const d of ["dodge", "parry"] as const) {
      const f = kampf("buettel"); f.lage.tasche = [7];
      const a = enemyPlan(f)[0]!;
      enemyResolve(f, a, "miss"); enemyResolve(f, a, d); endRound(f);
      expect(f.lage.pfand).toEqual([]);
    }
  });
  it("Dreht sich: every third round its strongest side turns, unless it is anchored", () => {
    const f = kampf("muehlrad"), a = awake[0]!;
    for (let i = 0; i < EIGENART.rad; i++) { f.creature.intent = "schlag"; runde(f, "dodge"); }
    expect(f.creature.C[a]).toBe(-3);
    f.creature.status.anchor = 9;
    for (let i = 0; i < EIGENART.rad; i++) { f.creature.intent = "schlag"; runde(f, "dodge"); }
    expect(f.creature.C[a]).toBe(-3);
  });
  it("Das Wasser steigt: at the top the wave comes, a precise strike pushes it back", () => {
    const f = kampf("flutmutter");
    for (let i = 0; i < EIGENART.pegel; i++) { f.creature.intent = "schlag"; f.creature.charged = false; runde(f, "dodge"); }
    expect(f.creature.intent).toBe("schwer");
    expect(intentOf(f)!.attack).toBe("Flutwelle");
    const g = kampf("flutmutter"); g.lage.zahl = 2;
    playerAct(g, { kind: "strike", grade: "perfect" });
    expect(g.lage.zahl).toBe(1);
  });
  it("a parried echo falls apart, and until then the Stimmlose is half covered", () => {
    const f = kampf("stimmlose"); f.creature.echoes = 1;
    playerAct(f, { kind: "schwung", grade: "good" });
    const gedeckt = f.stats.dealt;
    for (const a of enemyPlan(f)) enemyResolve(f, a, a.kind === "echo" ? "parry" : "dodge");
    expect(f.creature.echoes).toBe(0);
    f.keeper.ap = KAMPF.apMax;
    playerAct(f, { kind: "schwung", grade: "good" });
    expect(f.stats.dealt - gedeckt).toBeGreaterThan(gedeckt);
  });
});

describe("Voller Schwung, Wappnen, Wanken", () => {
  it("Voller Schwung costs Sammlung, breaks a crust and takes the gathered strength; then it stands firm", () => {
    const f = kampf("hohle", "schwer"); f.creature.charged = true;
    playerAct(f, { kind: "schwung", grade: "good" });
    expect(f.keeper.ap).toBe(KAMPF.apMax - KAMPF.schwung.cost);
    expect(f.stats.dealt).toBe(KAMPF.schwung.dmg.good);
    expect(enemyPlan(f)).toEqual([]);
    endRound(f);
    f.keeper.ap = KAMPF.apMax; f.creature.intent = "schlag"; f.creature.charged = false;
    playerAct(f, { kind: "schwung", grade: "good" });
    expect(f.lage.wankt).toBe(false);
    const g = kampf("hohle", "haut");
    playerAct(g, { kind: "schwung", grade: "good" });
    expect(g.stats.dealt).toBe(KAMPF.schwung.dmg.good);
    f.keeper.ap = 1;
    expect(canAct(f, { kind: "schwung", grade: "good" })).not.toBeNull();
  });
  it("Wappnen: wider windows and half the wound, for this round only", () => {
    const f = kampf("ertrunkene");
    const voll = plannedBlows(f).attacks[0]!.dmg;
    playerAct(f, { kind: "wappnen" });
    expect(judgeDefense("parry", WINDOW.parry * 1.3, fensterMult(f))).toBe("parry");
    enemyResolve(f, enemyPlan(f)[0]!, "miss");
    expect(24 - f.keeper.hp).toBeLessThan(voll);
    endRound(f);
    expect(fensterMult(f)).toBe(1);
  });
  it("the heavy blow never takes more than half the keeper's life", () => {
    const C = C3(); C[awake[0]!] = 9;
    const f = startFight(w, 0, { ...creature("hohle", C), dmg: 9 }, 24, "schwer"); f.creature.intent = "schwer";
    expect(plannedBlows(f).attacks[0]!.dmg).toBeLessThanOrEqual(KAMPF.keeperHp / 2);
  });
});

describe("Namen im Satz", () => {
  it("take the right case after a preposition, with and without a trait", () => {
    expect(wen("der flinke Hohle")).toBe("den flinken Hohlen");
    expect(wen("der Spiegelmann")).toBe("den Spiegelmann");
    expect(wen("die uralte Ertrunkene")).toBe("die uralte Ertrunkene");
    expect(wem("die Stimmlose")).toBe("der Stimmlosen");
    expect(wem("das flinke Wollkind")).toBe("dem flinken Wollkind");
    expect(wem("eine Vergessene")).toBe("einer Vergessenen");
    expect(setzeNamen("Eine graue Kruste legt sich über {name}.", "der verblassende Grabspaten")).toBe("Eine graue Kruste legt sich über den verblassenden Grabspaten.");
    expect(setzeNamen("Die Scherben von {name} drehen sich. {Name} lacht.", "der Spiegelmann")).toBe("Die Scherben von dem Spiegelmann drehen sich. Der Spiegelmann lacht.");
  });
});
