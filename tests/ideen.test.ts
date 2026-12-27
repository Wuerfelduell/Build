import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { addTheory, doBrew, newRun, phase, theoryStatus } from "../src/game/run.ts";
import { theoryKey } from "../src/game/knowledge.ts";
import { ideasFrom } from "../src/game/vermuten.ts";
import { generateCheckedWorld, generateSolvableWorld } from "../src/magic/solver/identify.ts";
import { vergleichNennt } from "../tools/gesetze.ts";

const content = loadContent();

describe("theory ideas from a comparison", () => {
  it("suggests a time-of-day theory when only the phase differs, and never a refuted one at once", () => {
    let checked = 0;
    for (const seed of ["TEST-1", "LOESBAR-0", "BOT-2", "BOT-3", "BOT-4", "BOT-5"]) {
      const world = generateCheckedWorld(seed).world;
      const s = newRun(seed, content, { world });
      for (const m of world.materials.filter((x) => x.ring === 0)) {
        s.stock[m.id] = 20;
        const at = (ph: string) => { const t0 = s.time; for (let k = 0; k < 600; k += 5) { s.time = t0 + k; if (phase(s) === ph) return; } };
        at("day"); const a = doBrew(s, { steps: [{ material: m.id, dose: 2, process: "none" }], vessel: "clay" });
        at("night"); const b = doBrew(s, { steps: [{ material: m.id, dose: 2, process: "none" }], vessel: "clay" });
        if (a.ok && b.ok && (a.outcome.backfire || b.outcome.backfire)) continue;
        if (!a.ok || !b.ok) continue;
        const ideas = ideasFrom(a.fact, b.fact, [], (t) => theoryStatus(s, { ...t, id: -1 } as never).status !== "widerlegt");
        const differ = a.fact.obs.readings.some((r, i) => !r.masked && !b.fact.obs.readings[i]!.masked && (r.bin !== b.fact.obs.readings[i]!.bin || r.sign !== b.fact.obs.readings[i]!.sign));
        if (differ) {
          if (!ideas.length) continue;
          for (const t of ideas) { expect(["gate", "shift"]).toContain(t.kind); s.theories.length = 0; const th = addTheory(s, t); expect(theoryStatus(s, th).status).not.toBe("widerlegt"); }
          s.theories.length = 0; for (const t of ideas) addTheory(s, t);
          const nochmal = ideasFrom(a.fact, b.fact, s.theories).map(theoryKey);
          for (const t of ideas) expect(nochmal).not.toContain(theoryKey(t));
          s.theories.length = 0;
          checked++;
        } else expect(ideas).toEqual([]);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("finds a comparison that names the law, for nearly every law of a world", () => {
    const { world } = generateSolvableWorld("IDEE-6");
    // Before a finding rules anything out. In the notebook the refuted guesses drop out and make room for more
    const mit = world.laws.filter((l) => vergleichNennt(world, l));
    expect(mit.length / world.laws.length).toBeGreaterThan(0.75);
  }, 30_000);

  it("takes the two sides of a pair for the same guess", () => {
    expect(theoryKey({ kind: "opposition", a: "SOUND", b: "GLOW" })).toBe(theoryKey({ kind: "opposition", a: "GLOW", b: "SOUND" }));
    expect(theoryKey({ kind: "gesetz", form: "tabu", slots: { t1: "salt", t2: "ash" } })).toBe(theoryKey({ kind: "gesetz", form: "tabu", slots: { t1: "ash", t2: "salt" } }));
    expect(theoryKey({ kind: "gesetz", form: "verschiebung", slots: { process: "burn", a: "SOUND", b: "GLOW" } })).not.toBe(theoryKey({ kind: "gesetz", form: "verschiebung", slots: { process: "burn", a: "GLOW", b: "SOUND" } }));
  });
});
