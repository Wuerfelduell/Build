import { existsSync, readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { BESTIARY } from "../src/combat/wesen.ts";
import { loadContent } from "../src/dorf/load.ts";

const { villagers, requests, blocks, issues } = loadContent();
const ids = new Set(villagers.map(v => v.id));
const secrets = new Set(villagers.flatMap(v => v.secrets.map(s => v.id + "#" + s.id)));
const gespraeche = JSON.parse(readFileSync("content/dorf/gespraeche.json", "utf8"));

it("findet jede Bewohner-ID, auch in Schlüsseln, Signaturzeilen und neuen Inhaltsdateien", () => {
  expect(issues).toEqual([]);
  const missing = [];
  for (const file of readdirSync("content", { recursive: true, encoding: "utf8" })) {
    if (!/\.jsonl?$/.test(file)) continue;
    const raw = readFileSync("content/" + file, "utf8");
    for (const [, ref] of raw.matchAll(/"(bewohner:[^"]*)"/g)) {
      if (!(ref!.includes("#") ? secrets : ids).has(ref!)) missing.push(file + " → " + ref);
    }
  }
  expect(missing).toEqual([]);
});

it("prüft Vorgänger und die Geheimnisse der jeweils richtigen Person", () => {
  const all = new Set(requests.map(r => r.id));
  for (const r of requests) {
    for (const id of r.after ?? []) expect(all.has(id), r.id + " → " + id).toBe(true);
    for (const x of r.reveals ?? []) expect(secrets, r.id).toContain(x.villager + "#" + x.secret);
  }
  for (const v of villagers) {
    expect(secrets).toContain(v.id + "#" + v.standingLie.protects);
    for (const step of Object.values(v.routine ?? {})) {
      if (step.reveals) expect(secrets).toContain(v.id + "#" + step.reveals);
    }
    for (const id of Object.keys(gespraeche[v.id]?.erzaehlt ?? {})) expect(secrets).toContain(v.id + "#" + id);
  }
  for (const b of blocks) if (b.secret) expect(secrets, b.id).toContain(b.villager + "#" + b.secret);
});

it("verknüpft jeden Fadenteil mit einem vorhandenen Geheimnis", () => {
  for (const [name, faden] of Object.entries(gespraeche._faeden)) {
    if (name.startsWith("_")) continue;
    const teile = (faden as { teile: string[] }).teile;
    expect(teile.length, name).toBeGreaterThan(0);
    for (const teil of teile) expect(secrets, name).toContain(teil);
  }
});

it.each(BESTIARY)("findet die vier Kampfbilder für $id", ({ id }) => {
  for (const pose of ["lauern_01", "lauern_02", "getroffen", "zerfall_03"]) {
    const file = `public/art/kampf/kre_${id}_${pose}.png`;
    expect(existsSync(file), file).toBe(true);
  }
});
