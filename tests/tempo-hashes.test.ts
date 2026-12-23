import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { measureInChild } from "../tools/tempo-hash.ts";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/tempo-hashes.json", import.meta.url), "utf8")) as {
  seeds: { seed: string; hash: string }[];
};

// Include a seed with expensive early rings as well as late rerolls.
it.each(["TEMPO-1", "TEMPO-3", "TEMPO-6"])("%s bleibt samt Prüfberichten bytegleich", async (seed) => {
  const ref = fixture.seeds.find((r) => r.seed === seed);
  expect(ref).toBeDefined();
  expect((await measureInChild(seed)).hash).toBe(ref!.hash);
}, 180_000);
