import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ordner = "public/art/gesichter";
const ausdrücke = ["ruhig", "misstrauisch", "freundlich", "angst", "zorn", "ertappt"];
const bewohner = readdirSync("content/dorf/bewohner")
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.slice(0, -5));
const erwartet = bewohner.flatMap((slug) => ausdrücke.map((ausdruck) => `gesicht_${slug}_${ausdruck}.png`)).sort();

describe("Gesichter von Letzthof", () => {
  it("enthält genau sechs Bilder je Bewohner im Ordner und im Manifest", () => {
    expect(erwartet).toHaveLength(120);
    expect(readdirSync(ordner).filter((name) => name.endsWith(".png")).sort()).toEqual(erwartet);
    const manifest = JSON.parse(readFileSync("public/art/manifest/gesichter.json", "utf8")) as {
      datei: string; ordner: string; b: number; h: number;
    }[];
    expect(manifest.map((bild) => bild.datei).sort()).toEqual(erwartet);
    for (const bild of manifest) {
      expect(bild, bild.datei).toMatchObject({ ordner, b: 40, h: 48 });
    }
  });

  it.each(bewohner)("%s bleibt in der Palette und hat klar getrennte Ausdrücke", (slug) => {
    // pixel.py und pruefen.py prüfen die Zuordnung zwischen Textpixel und PNG.
    const raster = (ausdruck: string) => {
      const pfad = `tools/art/quellen/gesichter/gesicht_${slug}_${ausdruck}.txt`;
      const pixel = readFileSync(pfad, "utf8").split(/\r?\n/).slice(1).join("");
      expect(pixel, pfad).toHaveLength(40 * 48);
      expect(pixel, pfad).not.toMatch(/[Yp]/);
      expect(pixel, pfad).toContain(".");
      return pixel;
    };
    const ruhig = raster("ruhig");
    for (const ausdruck of ausdrücke.slice(1)) {
      const bild = raster(ausdruck);
      let unterschied = 0;
      for (let i = 0; i < ruhig.length; i++) {
        if (ruhig[i] !== bild[i]) unterschied++;
      }
      expect(unterschied, ausdruck).toBeGreaterThanOrEqual(40);
    }
  });

  it.each(erwartet)("%s ist ein PNG mit 40 × 48 Pixeln", (datei) => {
    const png = readFileSync(`${ordner}/${datei}`);
    // PNG-Signatur, Länge und Typ des ersten Chunks (IHDR).
    expect(png.toString("hex", 0, 16)).toBe("89504e470d0a1a0a0000000d49484452");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([40, 48]);
  });
});
