import { readFileSync, readdirSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";

type Text = { id: string };
const json = (pfad: string) => JSON.parse(readFileSync(pfad, "utf8"));
const seiten: Text[] = json("content/geschichte/seiten.json");
const traeume: Text[] = json("content/geschichte/traeume.json");
const enden: Record<string, Text[]> = json("content/geschichte/enden.json");
const ordner = "public/art/holzschnitte";
const bilder = (texte: Text[], b: number, h: number) => texte.map(({ id }) => ({
  datei: `holz_${id}.png`, schluessel: `holz:${id}`, b, h, ordner,
}));
const soll = [...bilder(seiten, 64, 48), ...bilder(traeume, 64, 48), ...bilder(Object.values(enden).flat(), 128, 80)];

function paeth(links: number, oben: number, ecke: number) {
  const p = links + oben - ecke;
  const a = Math.abs(p - links), b = Math.abs(p - oben), c = Math.abs(p - ecke);
  return a <= b && a <= c ? links : b <= c ? oben : ecke;
}

// pixel.py schreibt RGBA8 ohne Interlacing. Die Zeilenfilter beziehen sich
// immer auf denselben Kanal, für die Deckung genügt deshalb jedes vierte Byte.
function tintenanteil(png: Buffer, b: number, h: number) {
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(png.toString("ascii", 12, 16)).toBe("IHDR");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([b, h]);
  expect([...png.subarray(24, 29)]).toEqual([8, 6, 0, 0, 0]);
  const daten: Buffer[] = [];
  for (let i = 8; i < png.length; ) {
    const n = png.readUInt32BE(i);
    if (png.toString("ascii", i + 4, i + 8) === "IDAT") daten.push(png.subarray(i + 8, i + 8 + n));
    i += n + 12;
  }
  const zeilen = inflateSync(Buffer.concat(daten));
  expect(zeilen.length).toBe(h * (4 * b + 1));
  const alpha = new Uint8Array(b);
  let tinte = 0;
  for (let y = 0; y < h; y++) {
    const start = y * (4 * b + 1);
    const filter = zeilen[start]!;
    if (filter > 4) throw new Error(`Unbekannter PNG-Filter ${filter}`);
    let ecke = 0;
    for (let x = 0; x < b; x++) {
      const links = alpha[x - 1] ?? 0, oben = alpha[x]!;
      const vorwert = [0, links, oben, (links + oben) >> 1, paeth(links, oben, ecke)][filter]!;
      ecke = oben;
      alpha[x] = zeilen[start + 4 * (x + 1)]! + vorwert;
      if (alpha[x] === 0) continue;
      if (alpha[x] !== 255) throw new Error("Halbtransparente Tinte");
      if (b === 64 && (x < 2 || y < 2 || x >= b - 2 || y >= h - 2)) throw new Error("Tinte im Papierrand");
      tinte++;
    }
  }
  return tinte / (b * h);
}

describe("Holzschnitte des alten Meisters", () => {
  it("verknüpft jeden Text genau einmal mit Datei und Manifest", () => {
    expect([seiten.length, traeume.length, Object.values(enden).flat().length]).toEqual([60, 40, 20]);
    const namen = soll.map(bild => bild.datei).sort();
    expect(new Set(namen).size).toBe(120);
    expect(readdirSync(ordner).filter(name => name.endsWith(".png")).sort()).toEqual(namen);
    const manifest: typeof soll = json("public/art/manifest/holzschnitte.json");
    const sortieren = (a: typeof soll[number], b: typeof soll[number]) => a.datei.localeCompare(b.datei);
    expect(manifest.sort(sortieren)).toEqual([...soll].sort(sortieren));
  });

  it("verwendet je Gruppe nur die Druckfarben und höchstens eine Akzentfarbe", () => {
    let mitAkzent = 0;
    for (const { datei, b } of soll) {
      const traum = datei.startsWith("holz_traum-");
      const basis = traum ? ".cC" : b === 128 ? ".ebo" : ".eb";
      const quelle = readFileSync(`tools/art/quellen/holzschnitte/${datei.slice(0, -4)}.txt`, "utf8");
      const farben = new Set(quelle.split(/\r?\n/).slice(1).join(""));
      const extras = [...farben].filter(c => !basis.includes(c));
      expect(extras.length, datei).toBeLessThanOrEqual(1);
      if (extras.length) {
        expect(traum ? "vR" : "Rrym", datei).toContain(extras[0]);
        mitAkzent++;
      }
    }
    expect(mitAkzent).toBeLessThanOrEqual(soll.length / 2);
  });

  it.each(soll)("$datei hat die richtige Größe und Deckung", ({ datei, b, h }) => {
    const anteil = tintenanteil(readFileSync(`${ordner}/${datei}`), b, h);
    expect(anteil).toBeGreaterThanOrEqual(datei.startsWith("holz_r4-") ? 0.02 : 0.04);
    expect(anteil).toBeLessThanOrEqual(0.65);
  });
});
