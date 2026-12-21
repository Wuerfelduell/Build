// Anders als die Generatorprüfung hängen Bot und Kampf auch von Balance,
// Inhalten und Node ab. Nur lokal identische Eingaben wiederverwenden.
// Nach einer Unterbrechung müssen so nur die fehlenden Seeds nachlaufen.
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import type { Messung } from "./pruefen.ts";

export function messcache() {
  const dir = new URL("../.cache/messungen/", import.meta.url);
  const hash = createHash("sha256");
  hash.update(JSON.stringify([process.version, process.platform, process.arch, Intl.DateTimeFormat().resolvedOptions().locale]));
  const files = ["package.json", "package-lock.json"];
  for (const root of ["content", "src", "tools"]) {
    for (const entry of readdirSync(root, { encoding: "utf8", recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const path = entry.parentPath + "/" + entry.name;
      if (root !== "tools" || path.endsWith(".ts")) files.push(path);
    }
  }
  for (const path of files.sort()) {
    const data = readFileSync(path);
    hash.update(JSON.stringify([path, data.length])).update(data);
  }
  const key = hash.digest("hex");
  const file = (seed: string) => new URL(`${seed}.json`, dir);
  return {
    key,
    lesen(seed: string): Messung | undefined {
      if (process.env.CI || process.env.PRUEFSTAND_NEU === "1") return;
      try {
        const cache = JSON.parse(readFileSync(file(seed), "utf8"));
        if (cache.key === key && cache.welt?.seed === seed) return cache.welt;
      } catch (e) {
        if (!(e instanceof SyntaxError) && (e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      }
    },
    schreiben(welt: Messung) {
      if (process.env.CI) return;
      mkdirSync(dir, { recursive: true });
      const tmp = new URL(randomUUID() + ".tmp", dir);
      writeFileSync(tmp, JSON.stringify({ key, welt }));
      renameSync(tmp, file(welt.seed));
    },
  };
}
