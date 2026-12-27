import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { day, newRun, SAVE_VERSION, type RunState } from "../src/game/run.ts";
import { loadRun, saveRun, sichereMorgen, unlesbarBeiseite } from "../src/game/save.ts";

function speicher() {
  const values = new Map<string, string>();
  return {
    setItem(key: string, value: string) { values.set(key, value); },
    getItem(key: string) { return values.get(key) ?? null; },
  };
}

function fixture(version: number) {
  return readFileSync(new URL(`./fixtures/spielstand-v${version}.json`, import.meta.url), "utf8");
}

it("spielt mit dem Lauf-Bot bis Tag 5 und erhält den gesamten Zustand", async () => {
  // Der Bot beginnt neu an Tag 1. Nur die geprüfte Welt kommt aus der
  // Fixture. Der lebende Zustand geht vor dem ersten JSON-Export an saveRun.
  const { world } = JSON.parse(fixture(3)) as RunState;
  let state: RunState | undefined;
  const argv = process.argv;
  const output = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.doMock("../src/magic/solver/identify.ts", async importOriginal => ({
    ...await importOriginal<typeof import("../src/magic/solver/identify.ts")>(),
    generateCheckedWorld: () => ({ world }), solveRing: () => ({ world }),
  }));
  vi.doMock("../src/game/run.ts", async importOriginal => ({
    ...await importOriginal<typeof import("../src/game/run.ts")>(),
    newRun: (...args: Parameters<typeof newRun>) => (state = newRun(...args)),
  }));
  try {
    for (const key of ["DUMP", "DUMPRING", "DUMPGRENZE"]) vi.stubEnv(key, undefined);
    process.argv = [...argv.slice(0, 2), world.seed, "4"];
    await import("../tools/lauf-cli.ts");
  } finally {
    process.argv = argv;
    output.mockRestore();
    vi.unstubAllEnvs();
    vi.doUnmock("../src/game/run.ts");
    vi.doUnmock("../src/magic/solver/identify.ts");
  }
  expect(state).toBeDefined();
  // The bot stops at the first dawn after day 4; a night of brewing can carry it one dawn further
  expect([5, 6]).toContain(day(state!));
  expect(state!.facts.length).toBeGreaterThan(0);
  const storage = speicher();
  saveRun(state!, storage);
  expect(loadRun(storage)).toEqual(state);
}, 120_000); // Vier Spieltage, wie die anderen Bot-Tests mit Reserve für stark belegte Runner.

it.each([3, 4])("lädt den eingefrorenen Spielstand v%i mitsamt Welt und Fortschritt", version => {
  const storage = speicher();
  const raw = fixture(version);
  const old = JSON.parse(raw);
  expect(old.saveVersion).toBe(version);
  expect(old).not.toHaveProperty("recipes");
  if (version === 3) {
    expect(old).not.toHaveProperty("processed");
    expect(old).not.toHaveProperty("pending");
  } else {
    expect(old.pending).toHaveLength(1);
    expect(old.processed).toHaveProperty("eisenspan|grind", 1);
  }
  storage.setItem("letzte-werkstatt:spielstand", raw);
  const migrated = loadRun(storage);
  expect(migrated).toStrictEqual({ processed: {}, pending: [], ...old, recipes: [], saveVersion: SAVE_VERSION });
  saveRun(migrated!, storage);
  expect(loadRun(storage)).toStrictEqual(migrated);
});

it("fällt bei kaputtem Stand auf den letzten Morgen zurück und legt den kaputten beiseite", () => {
  const values = new Map<string, string>(), key = "letzte-werkstatt:spielstand";
  const box = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v); }, removeItem: (k: string) => { values.delete(k); } };
  const s = loadRun({ getItem: () => fixture(4) })!;
  sichereMorgen(s, box);
  expect(loadRun(box), "ohne Stand kein altes Dorf").toBeNull();
  values.set(key, fixture(4).slice(0, 5000));
  expect(loadRun(box)?.seed).toBe(s.seed);
  expect(unlesbarBeiseite(box)).toBe(true);
  expect(loadRun(box)?.seed).toBe(s.seed);
  expect(values.get(`${key}:defekt`)).toHaveLength(5000);
  expect(unlesbarBeiseite(box)).toBe(false);
  // Without a copy of the morning nothing readable is left, but the broken one is kept
  values.clear();
  values.set(key, "{");
  expect(unlesbarBeiseite(box)).toBe(true);
  expect(loadRun(box)).toBeNull();
  expect(values.get(`${key}:defekt`)).toBe("{");
});
