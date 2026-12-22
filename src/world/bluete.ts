// Fog blossoms, painted by code: one small flower per plant, its shape and colour fixed by the plant, so it looks the
// same in the bed, on the drying rack and in every world. No Phaser in the painting itself, the UI uses it too.
import type Phaser from "phaser";

const FARBEN = [0xf0dc8c, 0xa9cdf5, 0xeba6c4, 0xc7a8f0, 0x9fe3bd, 0xf2ae78, 0xe8efe4, 0xf07f7f] as const;
const IDS = ["aschenmoos", "reifbeere", "bilsenkraut", "brennnessel", "hagebutte", "holunder", "grabmoos", "wermut", "mohnsaft", "weidenrinde", "tollkirsche", "bleicher-pilz", "aschenwurz", "schierling", "salzkraut", "hopfen"];
const WAHL: Record<string, number> = { aschenmoos: 5, reifbeere: 1, bilsenkraut: 3, brennnessel: 4, hagebutte: 7, holunder: 6, grabmoos: 4, wermut: 6, mohnsaft: 2, weidenrinde: 0, tollkirsche: 3, "bleicher-pilz": 1, aschenwurz: 5, schierling: 6, salzkraut: 1, hopfen: 0 };
export const blueteFarbe = (material: string): number => FARBEN[WAHL[material] ?? 0]!;

/** Petals around the middle, 7x7 art pixels: "#" petal, "o" its shaded edge, "x" the heart. */
const FORMEN = [
  [".......", "..#.#..", ".##o##.", "..oxo..", ".##o##.", "..#.#..", "......."],
  ["...#...", "..###..", ".#o#o#.", "###x###", ".#o#o#.", "..###..", "...#..."],
  [".#...#.", "###.###", ".##o##.", "..oxo..", ".##o##.", "###.###", ".#...#."],
  ["...#...", "...#...", ".#.#.#.", "..oxo..", "###o###", ".#.#.#.", "...#..."],
] as const;
const KNOSPE = [".......", ".......", "...#...", "..##o..", "..##o..", "...g...", "......."] as const;

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const dunkel = (n: number, f: number) => ((n >> 16) * f << 16) | (((n >> 8) & 255) * f << 8) | ((n & 255) * f);
export function maleBluete(ctx: CanvasRenderingContext2D, material: string, offen: boolean, px: number): void {
  const farbe = blueteFarbe(material), form = offen ? FORMEN[Math.max(0, IDS.indexOf(material)) % FORMEN.length]! : KNOSPE;
  form.forEach((zeile, y) => [...zeile].forEach((z, x) => {
    if (z === ".") return;
    ctx.fillStyle = z === "#" ? hex(farbe) : z === "o" ? hex(dunkel(farbe, 0.68)) : z === "x" ? "#fff6d0" : "#4f7a4a";
    ctx.fillRect(x * px, y * px, px, px);
  }));
}

/** The flower as a texture at double resolution, made once per plant and state. */
export function bluetenTextur(scene: Phaser.Scene, material: string, offen: boolean): string {
  const key = `bluete:${material}:${offen ? 1 : 0}`;
  if (scene.textures.exists(key)) return key;
  const c = document.createElement("canvas");
  c.width = c.height = 14;
  maleBluete(c.getContext("2d")!, material, offen, 2);
  scene.textures.addCanvas(key, c);
  return key;
}
/** The flower for a page: a small canvas. */
export function bluetenBild(material: string, offen = true): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 7; c.className = "bluete-bild";
  maleBluete(c.getContext("2d")!, material, offen, 1);
  return c;
}
