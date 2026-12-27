import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { zettelBot } from "../src/game/einstieg.ts";

// Own file: the bot solves two outer rings, which keeps one worker busy for a while.
describe("Ring-Zettel", () => {
  it("each new ring's settler leaves a note whose fuel holds, so Ring 2 opens within the first week", () => {
    const r = zettelBot("EIN-0", loadContent(), 2, 10);
    expect(r.ringDays.length, r.why).toBe(2);
    expect(r.ringDays[1]!).toBeLessThanOrEqual(8);
  }, 240000);
});
