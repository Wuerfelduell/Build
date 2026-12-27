import { expect, it } from "vitest";
import { generateCheckedWorld, solveOuterRings, solveRing } from "../src/magic/solver/identify.ts";

// In about 1 of 30 worlds ring 2 left no lamp for ring 3 whatever was rolled there, and the last ring never opened.
const ring0 = generateCheckedWorld("TEMPO-2").world;

it("würfelt Ring 2 neu, wenn der letzte Ring sonst nie aufginge", () => {
  // Three tries per ring are too few here: ring 3 fails behind the first ring 2
  const r1 = solveRing(ring0, 1, 1).world, r2 = solveRing(r1, 2, 1).world;
  expect(solveRing(r2, 3, 1).report.ok).toBe(false);

  const order: number[] = [];
  const rings = solveOuterRings(ring0, { maxAttempts: 1, onRing: (_, r) => order.push(r) });
  expect(order).toEqual([1, 2, 3]);
  expect(rings.every((x) => x.report.ok)).toBe(true);
  const last = rings.at(-1)!.world;
  expect(last.meta.checked).toBe(3);
  expect(last.meta.salts![2]).toBeGreaterThan(r2.meta.salts![2]!);
  // What was final before stays as it was, and ring 2 as reported is the ring 2 behind which ring 3 opens
  for (const ring of [0, 1, 2]) {
    const of = (w: typeof last) => w.materials.filter((m) => m.ring <= ring);
    expect(of(last)).toEqual(of(ring < 2 ? r2 : rings[1]!.world));
  }
}, 60_000);

it("lässt einen Ring stehen, den der Meister schon kennt", () => {
  const r2 = solveRing(solveRing(ring0, 1, 1).world, 2, 1).world;
  const last = solveOuterRings(r2, { maxAttempts: 1, seen: 2 }).at(-1)!;
  expect(last.report.ok).toBe(true);
  expect(last.world.meta.salts!.slice(0, 3)).toEqual(r2.meta.salts!.slice(0, 3));
}, 60_000);
