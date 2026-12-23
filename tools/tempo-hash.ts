import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import type { generateSolvableWorld } from "../src/magic/solver/identify.ts";

// Plain JSON data. Keep even the property order (specified by JSON.stringify) under test.
export function tempoHash(result: ReturnType<typeof generateSolvableWorld>): string {
  return createHash("sha256").update(JSON.stringify(result)).digest("hex");
}

export type Measurement = { seed: string; hash: string; ms: number; cpuMs?: number; rings: number[] };

// Keep Vitest responsive to worker messages even while a long seed runs synchronously.
export function measureInChild(seed: string): Promise<Measurement> {
  return new Promise((resolve, reject) => {
    const child = fork(new URL("./tempo-cli.ts", import.meta.url), [seed], {
      execArgv: ["--experimental-transform-types", "--no-warnings"],
    });
    let result: Measurement | undefined;
    child.on("error", reject);
    child.on("message", (msg) => { result = msg as Measurement; });
    child.on("exit", (code) => {
      if (code === 0 && result?.seed === seed) resolve(result);
      else reject(new Error(seed + " abgebrochen"));
    });
  });
}
