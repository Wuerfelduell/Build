import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { brew, prepareBrewer } from "../src/magic/engine/brew.ts";
import { experimentSpace } from "../src/magic/engine/space.ts";
import { generateWorld } from "../src/magic/generate/world.ts";
import * as random from "../src/magic/rng.ts";
import { generateSolvableWorld } from "../src/magic/solver/identify.ts";

it("zieht auch bei wiederholten Gesetzesprüfungen in derselben Reihenfolge", () => {
  // A skipped draw in a private stream may leave the final world unchanged. Include the
  // stream instance, not only its name, because repeated rolls restart the same streams.
  const hash = createHash("sha256");
  const stream = random.stream;
  let streams = 0, draws = 0;
  const spy = vi.spyOn(random, "stream").mockImplementation((seed, name, version = 0) => {
    const source = stream(seed, name, version);
    const id = ++streams;
    hash.update(JSON.stringify([id, seed, name, version]) + "\n");
    return random.makeRng(() => {
      const value = source.next();
      hash.update(`${id} ${value}\n`);
      draws++;
      return value;
    });
  });
  try {
    generateSolvableWorld("TEMPO-3", { rings: 2, axes: 5 });
  } finally {
    spy.mockRestore();
  }
  // Recorded on fc4ab3d, before the first optimization.
  expect(streams).toBe(93);
  expect(draws).toBe(153_988);
  expect(hash.digest("hex")).toBe("435ef15d9454197030075878f37129c7aa983428b4a721e91c363092ac793e8c");
}, 120_000);

it("behält die öffentliche Brauspur und berechnet ohne Spur dasselbe Ergebnis", () => {
  const world = generateWorld("TEMPO-3");
  const hash = createHash("sha256");
  for (const ring of [0, 1, 2, 3]) {
    const check = prepareBrewer(world, ring);
    const space = experimentSpace(world, ring);
    // A stride coprime to the four phases exercises phase changes within the same plan.
    for (let i = 0; i < space.length; i += 17) {
      const experiment = space[i]!;
      const full = brew(world, experiment, { ring });
      hash.update(JSON.stringify(full) + "\n");
      expect(check(experiment), `Ring ${ring}, Versuch ${i}`).toEqual({ ...full, trace: [] });
    }
  }
  // 1,503 complete outcomes including trace, from the public brew on fc4ab3d.
  expect(hash.digest("hex")).toBe("12b5101099be5e885dbcfcacbe9e3e024929edcf23da939fe2948ec0901f3f58");
});
