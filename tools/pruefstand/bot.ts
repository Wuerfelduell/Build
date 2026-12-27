import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { World } from "../../src/magic/types.ts";

function cli(name: "lauf" | "einstieg", world: World, args: string[]) {
  const env = { ...process.env };
  for (const k of ["DUMP", "DUMPRING", "DUMPGRENZE", "WARUM"]) delete env[k];
  const child = spawnSync(process.execPath, [
    "--experimental-transform-types", "--no-warnings", "--import", new URL("./adapter.ts", import.meta.url).href,
    fileURLToPath(new URL(`../${name}-cli.ts`, import.meta.url)), ...args,
  ], { input: JSON.stringify(world), encoding: "utf8", env, maxBuffer: 8 * 1024 ** 2 });
  if (child.error) throw child.error;
  // Ein fehlender Meisterzettel ist ein regulärer Befund der Einstiegs-CLI.
  // Nur in diesem Fall liefert sie trotz Exit 1 eine vollständige Messung.
  const ohneZettel = name === "einstieg" && child.status === 1 && /^Ohne Zettel: 1\./m.test(child.stdout);
  if (child.status !== 0 && !ohneZettel) {
    throw new Error(`${name} für ${world.seed} abgebrochen (${child.signal ?? child.status}): ${child.stderr}`);
  }
  return child.stdout;
}

type Statistik = {
  seed: string; brews: number; lamps: number; delivered: number; failedFind: number; noFuel: number;
  journeys: number; ringDays: number[]; vesselsBought: string[]; expired: number; failed: number;
  housesLost: number; coins: number; vessels: string[]; grenze: string;
};
type Verlauf = {
  opened: (number | null)[]; peakFog: number; minCoins: number; emptyDays: number[];
  victoryDay: number | null; endDay: number; lostPeople: string[]; backfires: number;
};

export function lauf(world: World) {
  const lines = cli("lauf", world, [world.seed, "40"]).trim().split(/\r?\n/);
  const history: Verlauf = JSON.parse(lines.pop()!);
  const stats: Statistik = JSON.parse(lines.pop()!);
  const result = lines.at(-1)?.match(/: (GEWONNEN|VERLOREN|Zeit um)$/)?.[1];
  if (stats.seed !== world.seed || !result || (result === "GEWONNEN") !== (history.victoryDay !== null)) {
    throw new Error(`Unerwartete Bot-Ausgabe für ${world.seed}`);
  }
  const vesselIssues = lines.filter(l => /kein sicheres Gefäß|Gefäß .* kostet/.test(l));
  return { ...stats, ...history, won: result === "GEWONNEN", result, vesselIssues, logLimit: lines.length === 40 };
}

export function einstieg(world: World) {
  const out = cli("einstieg", world, ["1"]);
  const m = out.match(/Zettel (\d+) Zutaten, (\d+)\/(\d+) offene Mengen halten, Vorrat für 3 Laternen (reicht|fehlt .*?) · Zufall: Zeichen ab (-?\d+), Laterne ab (-?\d+)/);
  if (!m) throw new Error(`Einstieg unlesbar: ${out}`);
  return {
    ingredients: Number(m[1]), holds: Number(m[2]), combinations: Number(m[3]),
    stock: Number(m[1]) > 0 && m[4] === "reicht", stockText: Number(m[1]) ? m[4]! : "kein Zettel",
    firstSign: Number(m[5]), firstLamp: Number(m[6]),
  };
}
