// Every picture the world names must exist in the Codex manifests and in the atlases the game loads.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ATLANTEN, alleNamen, bühneDorf, bühnePfad, bühneWerkstatt, type Bild } from "../src/world/kunst-wahl.ts";
import { makeLetzthof, makePfad, makeWerkstatt } from "../src/world/karte.ts";

const atlas = Object.fromEntries(Object.entries(ATLANTEN).map(([a, file]) => [a, new Set(Object.keys(JSON.parse(readFileSync(`public/art/atlas/${file}.json`, "utf8")).frames))]));
const missing = (list: readonly Bild[]) => [...new Set(list.filter((b) => !atlas[b.a]!.has(b.f)).map((b) => `${b.a}:${b.f}`))];

describe("Codex-Kunst im Spiel", () => {
  it("jeder benannte Rahmen steht im Atlas", () => {
    expect(missing(alleNamen())).toEqual([]);
  });
  it("Dorf, Werkstatt und Pfade nennen nur vorhandene Bilder", () => {
    for (const seed of ["PROBE-1", "LOESBAR-10", "X"]) {
      const d = bühneDorf(makeLetzthof(seed, 12, 4), seed);
      expect(missing([...d.ground, ...d.props])).toEqual([]);
      for (const ring of [0, 1, 2, 3, 4]) {
        const p = bühnePfad(makePfad(seed, ring, "witness"), ring, "bog");
        expect(missing([...p.ground, ...p.props])).toEqual([]);
      }
    }
    const w = bühneWerkstatt(makeWerkstatt(), () => true, 2);
    expect(missing([...w.ground, ...w.props])).toEqual([]);
    expect(w.props.length).toBeGreaterThanOrEqual(12);
  });
  it("Atlanten passen zu den Manifesten", () => {
    // Atlases cut from another area's manifest (tools/art/atlas.py TEIL): the garden plants come from zutaten
    const teil: Record<string, [string, string]> = { garten: ["zutaten", "pfl_"] };
    // (bauten is drawn whole by tools/art/bauten.py and has no manifest)
    for (const file of Object.values(ATLANTEN).filter((f) => f !== "bauten")) {
      const [quelle, praefix] = teil[file] ?? [file, ""];
      const manifest = (JSON.parse(readFileSync(`public/art/manifest/${quelle}.json`, "utf8")) as { datei: string }[]).filter((e) => e.datei.startsWith(praefix));
      const frames = new Set(Object.keys(JSON.parse(readFileSync(`public/art/atlas/${file}.json`, "utf8")).frames));
      expect(manifest.map((e) => e.datei.replace(/\.png$/, "")).filter((n) => !frames.has(n))).toEqual([]);
    }
  });
});

describe("Codex-Icons", () => {
  it("jedes UI-Zeichen hat ein Codex-Icon", async () => {
    const { letzthofKey } = await import("../src/ui/icons.ts");
    for (const n of ["flask", "lantern", "book", "eye", "hand", "sprout", "lock", "log", "moon", "shield", "coin", "bench"]) expect(letzthofKey(`ui:${n}`), n).not.toBeNull();
    for (const k of ["ves:glass", "ves:clay", "ins:COLOUR", "req:done", "req:failed"]) expect(letzthofKey(k), k).not.toBeNull();
  });
});
