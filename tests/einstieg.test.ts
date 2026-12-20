import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { newRun, doBrew, resolveNight, lightLamp, deliver } from "../src/game/run.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { ERSTE_SCHRITTE, meisterRezept, pruefeSchritte } from "../src/game/einstieg.ts";
import { naechsterSchritt, nachtVorschau } from "../src/game/leitfaden.ts";
import { lampTest } from "../src/game/run.ts";
import { BALANCE } from "../src/game/balance.ts";

const content = loadContent();

describe("Meisters Erbe", () => {
  for (const seed of ["TEST-1", "PROBE-1", "EIN-3", "EIN-12"]) {
    it(`${seed}: the master's lamp holds every night and his note can be brewed from the start`, () => {
      const world = generateCheckedWorld(seed).world;
      const s = newRun(seed, content, { world });
      expect(s.lamps).toHaveLength(1);
      expect(s.lamps[0]!.nightsLeft).toBe(BALANCE.einstieg.meisterNaechte);
      expect(s.zettel).toBeDefined();
      // Rebrew the note with the right amounts: it gives a fuel that holds tonight (the puzzle is solvable)
      const exp = meisterRezept(s)!;
      for (const m of s.zettel!.materials) expect(s.stock[m] ?? 0).toBeGreaterThan(0);
      expect(s.vessels).toContain(s.zettel!.vessel);
      const r = doBrew(s, { steps: [...exp.steps], vessel: exp.vessel, heat: exp.heat });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(lampTest(s, r.potion!, exp.vessel, { ...r.fact.exp.cond, phase: "night" }, 0)).toBe(true);
      // Night 1: base +1, master's lamp -1
      expect(nachtVorschau(s).delta).toBe(BALANCE.fogBase + BALANCE.fogPerLamp);
    });
  }
  it("the guide points at the note until the keeper lights a lamp, and the report explains the night", () => {
    const world = generateCheckedWorld("TEST-1").world;
    const s = newRun("TEST-1", content, { world });
    const exp = meisterRezept(s)!;
    const r = doBrew(s, { steps: [...exp.steps], vessel: exp.vessel, heat: exp.heat });
    if (!r.ok) throw new Error(r.error);
    s.requests = []; // nothing urgent or deliverable, so the note is the next step
    expect(naechsterSchritt(s, content, "werkstatt").id).toBe("zettel");
    expect(lightLamp(s, r.potion!.id, exp.vessel).ok).toBe(true);
    expect(naechsterSchritt(s, content, "werkstatt").id).not.toBe("zettel");
    const fog = s.fog;
    resolveNight(s, content);
    expect(s.nacht?.lampsHeld).toBe(2);
    expect(s.nacht!.teile.reduce((a, t) => a + t.n, 0)).toBe(s.fog - fog);
  });
});

describe("Erste Schritte", () => {
  it("pays once per step and logs it", () => {
    const world = generateCheckedWorld("TEST-1").world;
    const s = newRun("TEST-1", content, { world });
    expect(pruefeSchritte(s)).toHaveLength(0);
    const coins = s.coins;
    const m = world.materials.find((x) => x.ring === 0)!.id;
    doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay" });
    const got = pruefeSchritte(s);
    expect(got.map((x) => x.schritt.id)).toContain("brau");
    expect(s.coins).toBe(coins + got.length * BALANCE.einstieg.lohn);
    expect(pruefeSchritte(s)).toHaveLength(0);
    expect(ERSTE_SCHRITTE.length).toBeGreaterThanOrEqual(8);
  });
});

describe("Übergeben zur falschen Stunde", () => {
  it("keeps the bottle and the trust, and says when", () => {
    const world = generateCheckedWorld("TEST-1").world;
    const s = newRun("TEST-1", content, { world });
    const req = content.requests.find((r) => r.constraints.some((c) => c.kind === "useAt" && c.time === "night"))!;
    const v = s.villagers[0]!;
    s.requests = [{ id: 500, request: req.id, villager: v.id, symptom: "", day: 1, deadline: null, status: "open", lines: [] }];
    const potion = { id: 777, name: "Probe", exp: {} as never, effect: req.needs.anyOf[0]!, potency: 3, form: "tincture" as const, sides: [], tags: [], sign: "x", day: 1 };
    s.potions.push(potion);
    const r = { potion };
    const trust = v.trust;
    const out = deliver(s, content, 500, r.potion.id);
    expect(out.ok).toBe(false);
    expect(out.text).toContain("Nicht jetzt");
    expect(s.potions.some((p) => p.id === r.potion!.id)).toBe(true);
    expect(v.trust).toBe(trust);
    expect(s.requests[0]!.status).toBe("open");
  });
});

import { lerneAusFehlschlag } from "../src/game/einstieg.ts";
describe("Fehlschlag lehrt", () => {
  it("rules effects out and names the sign by elimination", () => {
    const world = generateCheckedWorld("TEST-1").world;
    const s = newRun("TEST-1", content, { world });
    const effs = world.effects.filter((e) => e.ring === 0).map((e) => e.effect);
    const target = effs[0]!, others = effs.slice(1);
    expect(lerneAusFehlschlag(s, target, "x", [target])).toBeNull(); // the true effect is never ruled out
    const first = lerneAusFehlschlag(s, target, "x", others.slice(0, 1));
    expect(first).toContain("nicht");
    expect(s.knownEffects).not.toContain(target);
    const last = lerneAusFehlschlag(s, target, "x", others);
    expect(last).toContain("Durch Ausschluss");
    expect(s.knownEffects).toContain(target);
  });
});

import { zettelBot } from "../src/game/einstieg.ts";
describe("Zettel-Bot", () => {
  it("following the master's note (amounts found) opens Ring 1 within the first days", () => {
    for (const seed of ["TEST-1", "EIN-7"]) {
      const r = zettelBot(seed, content);
      expect(r.ringDay, `${seed}: ${r.why}`).not.toBeNull();
      expect(r.ringDay!, seed).toBeLessThanOrEqual(5);
    }
  }, 120000);
  it("each new ring's settler leaves a note whose fuel holds, so Ring 2 opens within the first week", () => {
    const r = zettelBot("EIN-0", content, 2, 10);
    expect(r.ringDays.length, r.why).toBe(2);
    expect(r.ringDays[1]!).toBeLessThanOrEqual(8);
  }, 240000);
});

import { zettelHinweis } from "../src/game/einstieg.ts";
describe("Zettel-Hinweis am Laternenpfahl", () => {
  it("points at the smudged amount for the note's ingredients, and at nothing else", () => {
    const s = newRun("TEST-1", content, { world: generateCheckedWorld("TEST-1").world });
    const exp = meisterRezept(s)!;
    const z = s.zettel!;
    const steps = exp.steps.map((st, j) => ({ ...st, dose: (z.doses?.[j] ?? 1) as 1 | 2 | 3 }));
    const hint = zettelHinweis(s, { ...exp, steps });
    if (z.doses?.some((d) => d == null)) expect(hint).toContain("verwischte");
    expect(zettelHinweis(s, { ...exp, steps: [...steps].reverse() })).toBeNull();
  });
});

import { zettelErgaenzen } from "../src/game/einstieg.ts";
describe("Zettel ergänzen", () => {
  it("fills in the smudged amounts once a lamp from the note holds", () => {
    for (const seed of ["TEST-1", "PROBE-1", "EIN-3"]) {
      const s = newRun(seed, content, { world: generateCheckedWorld(seed).world });
      if (!s.zettel!.doses!.some((d) => d == null)) continue;
      const exp = meisterRezept(s)!;
      const r = doBrew(s, { steps: [...exp.steps], vessel: exp.vessel, heat: exp.heat });
      if (!r.ok || !r.potion) throw new Error("brew");
      const out = lightLamp(s, r.potion.id, exp.vessel);
      expect(out.ok).toBe(true);
      expect(out.text).toContain("verwischte Menge");
      expect(s.zettel!.doses).toEqual(exp.steps.map((st) => st.dose));
      expect(zettelErgaenzen(s, exp)).toBeNull();
    }
  });
});

describe("Meisterschritte", () => {
  it("come only after the Erste Schritte and pay once each", async () => {
    const { pruefeMeister } = await import("../src/game/meisterschritte.ts");
    const { ERSTE_SCHRITTE } = await import("../src/game/einstieg.ts");
    const { newRun } = await import("../src/game/run.ts");
    const { loadContent } = await import("../src/dorf/load.ts");
    const { generateCheckedWorld } = await import("../src/magic/solver/identify.ts");
    const { BALANCE } = await import("../src/game/balance.ts");
    const s = newRun("TEST-1", loadContent(), { world: generateCheckedWorld("TEST-1").world });
    s.ring = 1;
    expect(pruefeMeister(s)).toEqual([]);
    s.ersteSchritte = ERSTE_SCHRITTE.map((x) => x.id);
    const coins = s.coins;
    const got = pruefeMeister(s).map((x) => x.schritt.id);
    expect(got).toContain("ring1");
    expect(s.coins).toBe(coins + got.length * BALANCE.meister.lohn);
    expect(pruefeMeister(s)).toEqual([]);
  });
});
