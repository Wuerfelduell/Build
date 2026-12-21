import { createHash } from "node:crypto";
import type { generateSolvableWorld } from "../src/magic/solver/identify.ts";

// Plain JSON data. Keep even the property order (specified by JSON.stringify) under test.
export function tempoHash(result: ReturnType<typeof generateSolvableWorld>): string {
  return createHash("sha256").update(JSON.stringify(result)).digest("hex");
}
