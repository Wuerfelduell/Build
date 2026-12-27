import { describe, expect, it } from "vitest";
import { generateWorld, brew, observe, obsKey, stream, describeLaw, TEMPLATES, binOf, type World, type Experiment } from "../src/magic/index.ts";
import { generateCheckedWorld, identifyRing, mutants } from "../src/magic/solver/identify.ts";
import { experimentSpace } from "../src/magic/engine/space.ts";

const cond = { phase: "day", weather: "clear", moon: "new", fog: "thin" } as const;
const exp = (mats: string[], over: Partial<Experiment> = {}): Experiment => ({
  steps: mats.map((material) => ({ material, dose: 1 as const, process: "none" as const })), vessel: "iron", heat: "none", probe: false, cond, ...over,
});
const bare = (w: World, vecs: number[][], laws: World["laws"] = []): World => ({
  ...w, laws, effects: [], materials: vecs.map((vec, i) => ({ id: `m${i}`, name: `M${i}`, vec, tags: [], ring: 0, rarity: "common", source: "" })),
});

describe("generator", () => {
  it("same seed, same world; streams independent", () => {
    expect(JSON.stringify(generateWorld("A"))).toBe(JSON.stringify(generateWorld("A")));
    expect(JSON.stringify(generateWorld("A"))).not.toBe(JSON.stringify(generateWorld("B")));
    const a = stream("x", "laws").next();
    stream("x", "materials").next();
    expect(stream("x", "laws").next()).toBe(a);
  });
  it("worlds follow the grammar", () => {
    for (let s = 1; s <= 25; s++) {
      const w = generateWorld(`T${s}`);
      const visible = w.axes.filter((a) => !a.hidden);
      expect(visible.length).toBeGreaterThanOrEqual(4);
      expect(w.axes.filter((a) => a.hidden)).toHaveLength(1);
      expect(visible.filter((a) => a.wakesAtRing === 0)).toHaveLength(3);
      expect(new Set(visible.map((a) => a.channel)).size).toBe(visible.length);
      expect(w.effects.some((e) => e.effect === "ward" && e.ring === 0)).toBe(true);
      const poles = w.effects.map((e) => `${e.conds[0]!.axis}:${Math.sign(e.conds[0]!.value)}`);
      expect(new Set(poles).size).toBe(poles.length);
      for (const ax of visible.filter((a) => a.wakesAtRing === 0)) for (const sg of [1, -1]) expect(w.materials.some((m) => m.ring === 0 && m.vec[ax.index]! * sg >= 2)).toBe(true);
      const subjects = w.laws.map((l) => TEMPLATES[l.template]!.subject(l.params));
      expect(new Set(subjects).size).toBe(subjects.length);
      for (const l of w.laws) expect(describeLaw(l, w)).toMatch(/\S/);
    }
  }, 120_000); // 25 worlds take ~12 s alone (v5 checks each ring's law set for a lamp), more when the suites run in parallel
});

describe("brew engine", () => {
  const w = generateWorld("E1");
  it("additive base before laws", () => {
    const world = bare(w, [[1, 2, 0, 0, 0, 0, 0], [0, 1, -1, 0, 0, 0, 0]]);
    const o = brew(world, { ...exp(["m0", "m1"]), steps: [{ material: "m0", dose: 2, process: "none" }, { material: "m1", dose: 1, process: "none" }] });
    expect(o.essence.slice(0, 3)).toEqual([2, 5, -1]);
  });
  it("opposition cancels, time gate silences", () => {
    const opp = bare(w, [[3, -1, 0, 0, 0, 0, 0]], [{ id: "x", template: "opposition", stage: "interact", priority: 0, params: { a: 0, b: 1 }, ring: 0, school: "" }]);
    expect(brew(opp, exp(["m0"])).essence.slice(0, 2)).toEqual([2, 0]);
    const gate = bare(w, [[2, 1, 0, 0, 0, 0, 0]], [{ id: "g", template: "timeGate", stage: "environment", priority: 0, params: { target: "axis", law: "", axis: 0, phases: ["night"] }, ring: 0, school: "" }]);
    expect(brew(gate, exp(["m0"])).essence[0]).toBe(0);
    expect(brew(gate, exp(["m0"], { cond: { ...cond, phase: "night" } })).essence[0]).toBe(2);
  });
  it("a gate can switch a whole law off", () => {
    const laws: World["laws"] = [
      { id: "o", template: "opposition", stage: "interact", priority: 0, params: { a: 0, b: 1 }, ring: 0, school: "" },
      { id: "g", template: "timeGate", stage: "environment", priority: 1, params: { target: "law", law: "o", axis: -1, phases: ["night"] }, ring: 0, school: "" },
    ];
    const world = bare(w, [[2, -2, 0, 0, 0, 0, 0]], laws);
    expect(brew(world, exp(["m0"])).essence.slice(0, 2)).toEqual([2, -2]);
    expect(brew(world, exp(["m0"], { cond: { ...cond, phase: "night" } })).essence.slice(0, 2)).toEqual([0, 0]);
  });
  it("probes halve toward zero; capacity backfires", () => {
    const world = bare(w, [[3, 3, 3, 0, 0, 0, 0]]);
    const big = brew(world, exp(["m0"], { vessel: "clay" }), { ring: 0 });
    expect(big.backfire).not.toBeNull();
    const probe = brew(world, exp(["m0"], { vessel: "clay", probe: true }), { ring: 0 });
    expect(probe.essence.slice(0, 3)).toEqual([1, 1, 1]);
    expect(probe.backfire).toBeNull();
  });
  it("observations use coarse bins and masking", () => {
    expect([0, 1, 2, 3, -5].map(binOf)).toEqual([0, 1, 1, 2, 2]);
    const o = brew(w, exp([w.materials[0]!.id]), { ring: 0 });
    const ob = observe(w, exp([w.materials[0]!.id]), o, { ring: 0 });
    expect(ob.readings).toHaveLength(3);
    expect(obsKey(ob)).toContain("|");
    expect(ob.effectName).toBeNull();
  });
  it("is deterministic", () => {
    const e = exp([w.materials[0]!.id, w.materials[1]!.id]);
    expect(brew(w, e)).toEqual(brew(w, e));
  });
});

describe("bot scientist", () => {
  it("builds mutants for every ring-0 law", () => {
    const w = generateWorld("B1");
    const ms = mutants(w, 0);
    for (const l of w.laws.filter((x) => x.ring === 0)) expect(ms.some((m) => m.kind === "law-absent" && m.target === l.id)).toBe(true);
    expect(experimentSpace(w, 0).length).toBeGreaterThan(500);
  });
  it("removes a dead law", () => {
    const w = generateWorld("B1");
    const late = w.materials.find((m) => m.ring === 3)!;
    const dead: World = { ...w, laws: [...w.laws, { id: "dead", template: "threshold", stage: "interact", priority: 50, params: { axis: 0, sign: 1, value: 99, target: 1, delta: 1, signText: "" }, ring: 0, school: "" }] };
    expect(late).toBeDefined();
    expect(identifyRing(dead, 0, { bots: false }).report.removedLaws).toContain("dead");
  });
  it("checked worlds pass and are reproducible", () => {
    const a = generateCheckedWorld("NEBEL-0413");
    expect(a.report.ok).toBe(true);
    expect(a.report.lamp).toBe(true);
    expect(generateCheckedWorld("NEBEL-0413").world.seed).toBe(a.world.seed);
  }, 60000);
});
