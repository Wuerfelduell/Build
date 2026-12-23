import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BESTIARY, TRAITS } from "../src/combat/wesen.ts";

describe("Wesen und Spielarten", () => {
  it("verwendet jede ID nur einmal", () => {
    const ids = [...BESTIARY, ...TRAITS].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(BESTIARY)("$id hat beide Lauerbilder, Treffer und letzten Nebelfetzen", ({ id }) => {
    for (const pose of ["lauern_01", "lauern_02", "getroffen", "zerfall_03"]) {
      const file = `public/art/kampf/kre_${id}_${pose}.png`;
      expect(existsSync(file), file).toBe(true);
    }
  });
});
