import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import ts from "typescript";
import { afterAll, expect, it } from "vitest";
import { brew, generateWorld } from "../src/magic/index.ts";
import { BASE_COND } from "../src/magic/engine/space.ts";
import { GENERATOR_VERSION } from "../src/magic/grammar/invariants.ts";

const file = new URL("./fixtures/welt-hashes.json", import.meta.url);
const snapshots: Record<string, Record<string, string>> = JSON.parse(readFileSync(file, "utf8"));
const seeds = ["PRUEF-0", "PRUEF-7", "PRUEF-19"];
const hash = (w: unknown) => createHash("sha256").update(JSON.stringify(w)).digest("hex");

const erneuern = !process.env.CI && process.env.WELT_HASH_NEU === String(GENERATOR_VERSION);
const values: Record<string, string> = {};

it.each(seeds)("%s bleibt bytegleich und passt zur Generatorversion", seed => {
  const value = hash(generateWorld(seed));
  expect(hash(generateWorld(seed))).toBe(value);
  values[seed] = value;
  if (erneuern) return;
  const expected = snapshots[GENERATOR_VERSION]?.[seed];
  expect(expected, "Für diese GENERATOR_VERSION fehlen Welt-Hashes. Siehe docs/PRUEFSTAND.md.").toBeDefined();
  expect(value, "Generator geändert, ohne GENERATOR_VERSION zu erhöhen. Version erhöhen und Welt-Hashes erneuern.").toBe(expected);
}, 60_000);

afterAll(() => {
  if (!erneuern) return;
  if (snapshots[GENERATOR_VERSION]) throw new Error("Version schon belegt. Zuerst GENERATOR_VERSION erhöhen.");
  expect(Object.keys(values)).toHaveLength(seeds.length);
  snapshots[GENERATOR_VERSION] = values;
  writeFileSync(file, JSON.stringify(snapshots, null, 2) + "\n");
});

it("brew lässt Welt und Eingabe unberührt", () => {
  const w: ReturnType<typeof generateWorld> = JSON.parse(readFileSync(new URL("./fixtures/spielstand-v3.json", import.meta.url), "utf8")).world;
  const exp = {
    vessel: "clay", cond: BASE_COND, heat: "none" as const, probe: false,
    steps: w.materials.slice(0, 2).map(m => ({ material: m.id, dose: 1 as const, process: "none" as const })),
  };
  const before = hash([w, exp]);
  const first = structuredClone(brew(w, exp));
  expect(hash([w, exp])).toBe(before);
  expect(brew(w, exp)).toEqual(first);
  expect(hash([w, exp])).toBe(before);
});

// Vorhandene parameterlose Sortierungen nutzen den spezifizierten UTF-16-Vergleich.
// Nur diese Ausdrücke sind freigegeben, je einmal und nur in der benannten Datei.
const erlaubt = new Map([
  ["magic/generate/world.ts", ["[...new Set(laws.map((l) => group[l.stage] ?? 0))].sort()"]], // einstellige Schulnummern
  ["magic/templates/stability.ts", ["[p.a, p.b].sort()"]], // kanonischer Schlüssel eines Paars
  ["game/knowledge.ts", ['Object.entries(t).filter(([k]) => k !== "id").sort()']], // Theorieschlüssel
  ["game/content-browser.ts", ["villagerFiles", "requestFiles", "blockFiles"].map(k => `Object.entries(${k}).sort()`)], // Dateipfade
  ["game/nebel.ts", ["[...best.keys()].sort()"]], // Wirkungs-IDs
  ["game/knowledge-general.ts", ["rnd: () => number = Math.random"]], // Lehrbuch-Los nach dem Erfolg, außerhalb der Welt
]);

it("Spielregeln lesen keine Uhr oder Zufallsquelle und sortieren ohne Zufallsvergleich", () => {
  const errors: string[] = [];
  for (const dir of ["magic", "game"]) {
    for (const name of readdirSync("src/" + dir, { recursive: true, encoding: "utf8" })) {
      if (!/\.[cm]?[jt]sx?$/.test(name)) continue;
      const path = dir + "/" + name.replaceAll("\\", "/");
      const source = ts.createSourceFile(path, readFileSync("src/" + path, "utf8"), ts.ScriptTarget.Latest, true);
      const allowed = new Set(erlaubt.get(path));
      const fail = (n: ts.Node) => errors.push(`${path}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${n.getText()}`);
      function visit(n: ts.Node) {
        if (ts.isNewExpression(n) && n.expression.getText() === "Date") fail(n);
        if (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) {
          const key = ts.isPropertyAccessExpression(n) ? n.name.text : n.argumentExpression.getText().replace(/['"]/g, "");
          const ref = n.expression.getText() + "." + key;
          if ((ref === "Math.random" || ref === "Date.now") && !allowed.delete(n.parent.getText())) fail(n);
          if (key === "sort" && ts.isCallExpression(n.parent) && n.parent.expression === n) {
            const cb = n.parent.arguments[0];
            if (!cb) {
              if (!allowed.delete(n.parent.getText())) fail(n.parent);
            } else if (!ts.isArrowFunction(cb) && !ts.isFunctionExpression(cb)) fail(cb);
            else {
              // Auch ein benannter RNG oder ein indirekter Aufruf kann bei jedem Vergleich neu würfeln.
              function check(part: ts.Node) {
                if (ts.isCallExpression(part) && !/^(Number|Math\.abs|.+\.localeCompare)$/.test(part.expression.getText())) fail(part);
                ts.forEachChild(part, check);
              }
              check(cb);
            }
          }
        }
        ts.forEachChild(n, visit);
      }
      visit(source);
    }
  }
  expect(errors).toEqual([]);
});
