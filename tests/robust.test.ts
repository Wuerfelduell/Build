// Regressions of the bug hunt of 2026-12-22: a browser that refuses to save, people the fog took, trust below its floor.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { BALANCE } from "../src/game/balance.ts";
import { newRun, resolveNight, type RunState } from "../src/game/run.ts";
import { saveRun } from "../src/game/save.ts";

const content = loadContent();
const { world } = JSON.parse(readFileSync(new URL("./fixtures/spielstand-v4.json", import.meta.url), "utf8")) as RunState;
const lauf = () => newRun(world.seed, content, { world: structuredClone(world) });

describe("Speichern", () => {
  it("says no instead of throwing when the browser refuses", () => {
    expect(saveRun(lauf(), { setItem() { throw new Error("QuotaExceededError"); } })).toBe(false);
    expect(saveRun(lauf(), { setItem() {} })).toBe(true);
  });
});

describe("Die Nacht", () => {
  it("closes the requests of people whose house the fog took", () => {
    const s = lauf();
    s.lamps = [];
    s.fog = BALANCE.fogLevelsPerHouse * 2 - 1;
    s.fogCalls = 1;
    const aussen = s.villagers.reduce((a, b) => (b.house > a.house ? b : a));
    s.requests = [{ ...s.requests[0]!, villager: aussen.id, deadline: null, status: "open" }];
    resolveNight(s, content);
    expect(aussen.lost).toBe(true);
    expect(s.requests[0]!.status).toBe("expired");
  });

  it("never lets trust fall below -100", () => {
    const s = lauf();
    const v = s.villagers.find((x) => x.id === s.requests[0]!.villager)!;
    v.trust = -95;
    s.requests = [{ ...s.requests[0]!, deadline: 0, status: "open" }];
    resolveNight(s, content);
    expect(v.trust).toBe(-100);
  });
});
