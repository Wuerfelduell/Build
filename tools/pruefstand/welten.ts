import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { GENERATOR_VERSION } from "../../src/magic/grammar/invariants.ts";
import { MATERIAL_POOL } from "../../src/magic/grammar/materials.ts";
import { generateCheckedWorld, solveRing, type CheckedWorld } from "../../src/magic/solver/identify.ts";

// Auch lokale Änderungen am Solver dürfen keine alten Beweise wiederverwenden.
const magic = new URL("../../src/magic/", import.meta.url);
const hash = createHash("sha256");
for (const name of readdirSync(magic, { recursive: true, encoding: "utf8" }).filter(x => x.endsWith(".ts")).sort()) {
  hash.update(name).update(readFileSync(new URL(name, magic)));
}
const key = 'v' + GENERATOR_VERSION + '-p' + MATERIAL_POOL.length + '-' + hash.digest("hex").slice(0, 16);
const dir = new URL("../.cache/pruefstand/", import.meta.url);

export function welten(seed: string): CheckedWorld[] {
  mkdirSync(dir, { recursive: true });
  const file = new URL(`${key}-${seed}.json`, dir);
  try {
    const rings: CheckedWorld[] = JSON.parse(readFileSync(file, "utf8"));
    if (rings.length === 4 && rings.every(x => x.world.seed === seed &&
      x.world.version === GENERATOR_VERSION && typeof x.report.ok === "boolean")) return rings;
  } catch (e) {
    if (!(e instanceof SyntaxError) && (e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  const rings = [generateCheckedWorld(seed)];
  for (let r = 1; r <= 3; r++) rings.push(solveRing(rings[r - 1]!.world, r));
  const tmp = new URL(randomUUID() + ".tmp", dir);
  writeFileSync(tmp, JSON.stringify(rings));
  renameSync(tmp, file);
  return rings;
}
