// Nur im Kindprozess (--import). Die Original-CLIs haben keine Exporte. Ihre
// direkten Importe erhalten die geprüfte Welt, alle Spielmodule bleiben original.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { day, newRun as start, type RunState } from "../../src/game/run.ts";
import { nebelOf } from "../../src/game/nebel.ts";
import { zaehlerOf } from "../../src/game/statistik.ts";
import { stream as zufall } from "../../src/magic/rng.ts";
import type { World } from "../../src/magic/types.ts";
export * from "../../src/game/run.ts";

const world: World = JSON.parse(readFileSync(0, "utf8"));
const einstieg = process.argv[1]!.endsWith("einstieg-cli.ts");
const cli = new URL(einstieg ? "../einstieg-cli.ts" : "../lauf-cli.ts", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === cli.href && [
      "../src/game/run.ts", "../src/magic/solver/identify.ts", "../src/magic/rng.ts",
    ].includes(specifier)) return { url: import.meta.url, shortCircuit: true };
    return next(specifier, context);
  },
});

// lauf-cli liest von allen vier Generatoraufrufen nur .world und spielt erst
// nach dem letzten. einstieg-cli nennt seine Seeds EIN-n, auch für den Zufallsbot.
export const generateCheckedWorld = () => ({ world });
export const solveRing = () => ({ world });
export const stream = (_seed: string, name: string, version?: number) => zufall(world.seed, name, version);

function beobachten<T extends object, K extends keyof T>(obj: T, key: K, record: (value: T[K]) => void) {
  let value = obj[key];
  Object.defineProperty(obj, key, {
    enumerable: true, configurable: true, get: () => value,
    set(next: T[K]) { value = next; record(next); },
  });
}

export function newRun(_seed: string, content: Parameters<typeof start>[1], opts?: Parameters<typeof start>[2]): RunState {
  const s = start(world.seed, content, { ...opts, world });
  if (einstieg) return s;

  // Die CLI druckt nur die letzten 40 Meldungen. Auch die Spitze vor dem
  // Nebelabzug bei einer Ringöffnung und der Tag des Grenzpfads zählen.
  const opened: (number | null)[] = [day(s), null, null, null, null];
  const empty = new Set<number>();
  let peakFog = s.fog, minCoins = s.coins, victoryDay: number | null = null;
  beobachten(s, "fog", n => { peakFog = Math.max(peakFog, n); });
  beobachten(s, "coins", n => {
    minCoins = Math.min(minCoins, n);
    if (!n) empty.add(day(s));
  });
  beobachten(s, "ring", r => { opened[r] ??= day(s); });
  const fog = nebelOf(s);
  beobachten(fog, "grenze", stufe => { if (stufe === "offen") opened[4] = day(s); });
  beobachten(fog, "erinnert", won => { if (won) victoryDay = day(s); });
  process.once("beforeExit", () => {
    console.log(JSON.stringify({
      opened, peakFog, minCoins, emptyDays: [...empty], victoryDay, endDay: day(s),
      lostPeople: s.villagers.filter(v => v.lost).map(v => v.id),
      backfires: zaehlerOf(s).backfires ?? 0,
      ...(process.env.PRUEF_SPIELSTAND ? { state: s } : {}),
    }));
  });
  return s;
}
