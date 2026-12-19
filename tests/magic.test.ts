import { describe, expect, it } from "vitest";
import { generateWorld, brew, obsKey, stream, TEMPLATES, describeLaw, type World } from "../src/magic/index.ts";
import { checkWorld, generateCheckedWorld, alternatives } from "../src/magic/scientist.ts";

const exp = (mats: string[], over: Partial<{ vessel: string; process: "keiner" | "mahlen" | "kochen" | "ziehen"; time: "morgen" | "tag" | "abend" | "nacht" }> = {}) => ({
  ingredients: mats.map((mat) => ({ mat, dose: 1 as const })),
  vessel: over.vessel ?? "ton",
  process: over.process ?? "keiner",
  time: over.time ?? "tag",
});

describe("generator", () => {
  it("same seed, same world", () => {
    expect(JSON.stringify(generateWorld(42))).toBe(JSON.stringify(generateWorld(42)));
  });
  it("different seeds differ", () => {
    expect(JSON.stringify(generateWorld(1))).not.toBe(JSON.stringify(generateWorld(2)));
  });
  it("sub-streams are independent", () => {
    const a = stream(5, "laws").next();
    stream(5, "materials").next();
    expect(stream(5, "laws").next()).toBe(a);
  });
  it("worlds are well formed", () => {
    for (let s = 1; s <= 50; s++) {
      const w = generateWorld(s);
      expect(w.axes.length).toBeGreaterThanOrEqual(4);
      expect(w.axes.length).toBeLessThanOrEqual(6);
      const effects = w.axes.flatMap((a) => [a.pos.effect, a.neg.effect]);
      expect(new Set(effects).size).toBe(effects.length);
      expect(new Set(w.materials.map((m) => m.id)).size).toBe(w.materials.length);
      for (const m of w.materials) for (const v of m.props) expect(Math.abs(v)).toBeLessThanOrEqual(3);
      // every pole reachable from ring 0
      const start = w.materials.filter((m) => m.ring === 0);
      for (let a = 0; a < w.axes.length; a++) for (const sg of [1, -1]) expect(start.some((m) => m.props[a]! * sg >= 2)).toBe(true);
      const subjects = w.laws.map((l) => TEMPLATES[l.template]!.subject(l.params));
      expect(new Set(subjects).size).toBe(subjects.length);
      for (const l of w.laws) expect(describeLaw(l, w)).toMatch(/\S/);
    }
  });
});

describe("brew engine", () => {
  const w = generateWorld(7);
  it("is deterministic", () => {
    const e = exp([w.materials[0]!.id, w.materials[1]!.id]);
    expect(brew(w, e)).toEqual(brew(w, e));
  });
  it("without laws it is the dose-weighted sum", () => {
    const bare: World = { ...w, laws: [] };
    const [a, b] = w.materials;
    const o = brew(bare, { ...exp([]), ingredients: [{ mat: a!.id, dose: 2 }, { mat: b!.id, dose: 1 }] });
    expect(o.vector).toEqual(a!.props.map((v, i) => v * 2 + b!.props[i]!));
    expect(o.trace).toEqual([]);
  });
  it("instruments add exact readings", () => {
    const o = brew(w, exp([w.materials[0]!.id]), { instruments: [0] });
    expect(o.observation.readings[0]).toBe(o.vector[0]);
  });
  it("opposition cancels the weaker side", () => {
    const world: World = { ...w, laws: [{ id: "x", template: "opposition", stage: "interact", params: { a: 0, b: 1 }, ring: 0, school: "" }],
      materials: [{ id: "m1", name: "M1", props: [3, -1, 0, 0], tags: [], ring: 0, where: "" }], axes: w.axes.slice(0, 4) };
    expect(brew(world, exp(["m1"])).vector).toEqual([2, 0, 0, 0]);
  });
  it("time law 'nur' silences the axis outside its hour", () => {
    const world: World = { ...w, laws: [{ id: "x", template: "time", stage: "environment", params: { time: "nacht", axis: 0, mode: "nur" }, ring: 0, school: "" }],
      materials: [{ id: "m1", name: "M1", props: [2, 1, 0, 0], tags: [], ring: 0, where: "" }], axes: w.axes.slice(0, 4) };
    expect(brew(world, exp(["m1"], { time: "tag" })).vector).toEqual([0, 1, 0, 0]);
    expect(brew(world, exp(["m1"], { time: "nacht" })).vector).toEqual([2, 1, 0, 0]);
  });
  it("observation key ignores nothing visible", () => {
    const o = brew(w, exp([w.materials[2]!.id]));
    expect(obsKey(o.observation)).toContain("|");
  });
});

describe("bot scientist", () => {
  it("alternatives cover every law and material value", () => {
    const w = generateWorld(3);
    const alts = alternatives(w, 0);
    for (const l of w.laws.filter((x) => x.ring === 0)) expect(alts.some((a) => a.kind === "law-absent" && a.target === l.id)).toBe(true);
    expect(alts.filter((a) => a.kind === "material").length).toBeGreaterThan(20);
  });
  it("rejects a world with a dead law", () => {
    const w = generateWorld(3);
    // A catalyst on a material that only exists in ring 3 can never fire in ring 0
    const late = w.materials.find((m) => m.ring === 3)!;
    const dead: World = { ...w, laws: [...w.laws, { id: "dead", template: "catalyst", stage: "interact", params: { mat: late.id, axis: 0 }, ring: 0, school: "" }] };
    const r = checkWorld(dead, { bot: false });
    expect(r.ok).toBe(false);
    expect(r.reasons.join()).toMatch(/dead ist tot/);
  });
  it("checked worlds pass and are reproducible", () => {
    const a = generateCheckedWorld(11);
    expect(a.report.ok).toBe(true);
    expect(a.report.botExperiments).toBeGreaterThan(0);
    expect(JSON.stringify(generateCheckedWorld(11).world)).toBe(JSON.stringify(a.world));
  });
});
