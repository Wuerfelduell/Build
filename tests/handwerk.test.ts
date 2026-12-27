import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { newRun, doBrew } from "../src/game/run.ts";
import { brewBatch, noteRecipe, recipeNeeds, batchBlocker, conditionChanges, missingFor, processForRecipe, type Recipe } from "../src/game/rezepte.ts";
import { missingStations } from "../src/game/handwerk-pruefung.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { BALANCE } from "../src/game/balance.ts";
import { loadRun } from "../src/game/save.ts";

const content = loadContent();
const world = generateCheckedWorld("TEST-1").world;

/** A ring-0 brew that bottles something (no backfire). */
function goodBrew(s: ReturnType<typeof newRun>) {
  for (const m of world.materials.filter((x) => x.ring === 0)) {
    const r = doBrew(s, { steps: [{ material: m.id, dose: 1, process: "none" }], vessel: "iron" });
    if (r.ok && r.potion) return { r, m: m.id };
  }
  throw new Error("kein Gebräu ohne Rückschlag");
}

describe("Rezeptbuch und Braukessel", () => {
  it("writes a potion down once and lays it out with the same steps", () => {
    const s = newRun("TEST-1", content, { world });
    const { r } = goodBrew(s);
    if (!r.ok || !r.potion) throw new Error();
    const a = noteRecipe(s, r.potion.id, "Erster Versuch");
    expect(a.ok).toBe(true);
    expect(s.recipes).toHaveLength(1);
    expect(noteRecipe(s, r.potion.id).ok).toBe(false);
    expect(s.recipes[0]!.steps).toEqual(r.potion.exp.steps);
    expect(conditionChanges(s, s.recipes[0]!).length).toBeGreaterThanOrEqual(0);
  });
  it("the kettle is cold in ring 0 and brews n equal portions from ring 1, taking n times the stock", () => {
    const s = newRun("TEST-1", content, { world });
    const { r, m } = goodBrew(s);
    if (!r.ok || !r.potion) throw new Error();
    const rec = noteRecipe(s, r.potion.id).recipe!;
    expect(batchBlocker(s, rec, 2)).toMatch(/kalt/);
    s.ring = 1;
    s.stock[m] = 10;
    const before = s.potions.length, t0 = s.time;
    const res = brewBatch(s, rec.id, 3);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const same = s.potions.slice(before);
    expect(s.stock[m]).toBe(10 - 3);
    if (res.outcome.backfire) { expect(same).toHaveLength(0); return; }
    expect(same).toHaveLength(3);
    expect(new Set(same.map((p) => p.id)).size).toBe(3);
    expect(same.every((p) => p.effect === same[0]!.effect && p.potency === same[0]!.potency)).toBe(true);
    expect(s.time - t0).toBeGreaterThan(0);
  });
  it("three kettles of two in a row never give two bottles the same name", () => {
    const s = newRun("TEST-1", content, { world });
    const { r, m } = goodBrew(s);
    if (!r.ok || !r.potion) throw new Error();
    const rec = noteRecipe(s, r.potion.id).recipe!;
    s.ring = 1; s.stock[m] = 20;
    for (let i = 0; i < 3; i++) brewBatch(s, rec.id, 2);
    expect(s.potions.length).toBeGreaterThan(1);
    expect(new Set(s.potions.map((p) => p.name)).size).toBe(s.potions.length);
  });
  it("refuses a batch without enough stock and says what is missing", () => {
    const s = newRun("TEST-1", content, { world });
    const { r, m } = goodBrew(s);
    if (!r.ok || !r.potion) throw new Error();
    const rec = noteRecipe(s, r.potion.id).recipe!;
    s.ring = 1; s.stock[m] = 1;
    expect(recipeNeeds(s, rec, BALANCE.kettle.maxBatch)[0]!.need).toBe(BALANCE.kettle.maxBatch);
    expect(brewBatch(s, rec.id, 2).ok).toBe(false);
    expect(s.stock[m]).toBe(1);
  });
  it("a processing station makes exactly what a recipe still lacks", () => {
    const s = newRun("TEST-1", content, { world });
    s.ring = 1;
    const m = world.materials.find((x) => x.ring === 0)!.id;
    s.stock[m] = 10;
    const rec: Recipe = { id: 999, name: "Gemahlen", steps: [{ material: m, dose: 2, process: "grind" }], vessel: "iron", heat: "none", made: { phase: "day", weather: "clear", moon: "new", fog: "thin" }, effect: null, potency: 0, form: "tincture", sign: null, day: 1 };
    s.recipes.push(rec);
    expect(missingFor(s, rec, 3, "grind")).toEqual([{ material: m, missing: 6 }]);
    expect(processForRecipe(s, rec.id, 3, "grind").ok).toBe(true);
    expect(missingFor(s, rec, 3, "grind")).toEqual([]);
    expect(s.stock[m]).toBe(4);
    expect(processForRecipe(s, rec.id, 3, "grind").ok).toBe(false);
  });
  it("every process a ring's recipes may use has its station in that ring", () => {
    for (let ring = 0; ring < 4; ring++) expect(missingStations(ring)).toEqual([]);
  });
  it("loads a version-4 save with an empty recipe book", () => {
    const s = newRun("TEST-1", content, { world });
    const old = { ...s, saveVersion: 4 } as Record<string, unknown>;
    delete old.recipes;
    const back = loadRun({ getItem: () => JSON.stringify(old) });
    expect(back?.recipes).toEqual([]);
  });
});
