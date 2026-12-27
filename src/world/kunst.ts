// Codex art in the Phaser world: loads the atlases (public/art/atlas, built by tools/art/atlas.py) and hands out
// frames at the scene's double resolution, so they slot in where the placeholders were (platzhalter.ts).
import Phaser from "phaser";
import { ATLANTEN, type Atlas, type Bild, type Decal } from "./kunst-wahl.ts";

const RES = 2;
const atlasKey = (a: Atlas) => `atlas-${a}`;

export function preloadKunst(scene: Phaser.Scene) {
  const base = `${import.meta.env.BASE_URL}art/atlas/`;
  for (const [a, file] of Object.entries(ATLANTEN)) scene.load.atlas(atlasKey(a as Atlas), `${base}${file}.png`, `${base}${file}.json`);
}

/** True once the atlases are there (a missing file leaves the placeholders in place). */
export function kunstDa(scene: Phaser.Scene): boolean {
  return (Object.keys(ATLANTEN) as Atlas[]).every((a) => scene.textures.exists(atlasKey(a)));
}

export function hat(scene: Phaser.Scene, bild: Bild): boolean {
  return scene.textures.exists(atlasKey(bild.a)) && scene.textures.get(atlasKey(bild.a)).has(bild.f);
}

/** The frame as its own texture at double size, nearest neighbour; the key is cached ("k:<atlas>:<frame>"). */
export function tex(scene: Phaser.Scene, bild: Bild): string {
  const key = `k:${bild.a}:${bild.f}`;
  if (scene.textures.exists(key)) return key;
  if (!hat(scene, bild)) return "__MISSING";
  const fr = scene.textures.getFrame(atlasKey(bild.a), bild.f);
  const c = document.createElement("canvas");
  c.width = fr.cutWidth * RES; c.height = fr.cutHeight * RES;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, c.width, c.height);
  scene.textures.addCanvas(key, c);
  return key;
}

/** Draws decals into a ground canvas (tile size `S` at double resolution): top-left at the tile, shifted by dx/dy art
 * pixels (a 16×32 door drawn with dy −16 reaches one tile up). */
export function malen(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, decals: readonly Decal[], S: number, res = RES) {
  ctx.imageSmoothingEnabled = false;
  for (const d of decals) {
    if (!hat(scene, d)) continue;
    const fr = scene.textures.getFrame(atlasKey(d.a), d.f);
    ctx.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight,
      d.x * S + (d.dx ?? 0) * res, d.y * S + (d.dy ?? 0) * res, fr.cutWidth * res, fr.cutHeight * res);
  }
}

/**
 * The same picture after a frosty night: snow lies two or three pixels deep on everything that has open sky above it.
 * Made once from the drawing itself, so every tree, fence and lamp post can wear it without art of its own.
 */
export function texSchnee(scene: Phaser.Scene, bild: Bild): string {
  const key = `s:${bild.a}:${bild.f}`;
  if (scene.textures.exists(key)) return key;
  const von = tex(scene, bild);
  if (von === "__MISSING") return von;
  const src = scene.textures.get(von).getSourceImage() as HTMLCanvasElement;
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, 0, 0);
  const w = c.width / RES, h = c.height / RES, d = g.getImageData(0, 0, c.width, c.height).data;
  const da = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * RES * c.width + x * RES) * 4 + 3]! > 40;
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    if (!da(x, y) || da(x, y - 1)) continue;
    // Not on thin things (ropes, twigs) and not at the foot
    let dick = 0;
    while (dick < 8 && da(x, y + dick)) dick++;
    if (dick < 3 || y > h - 5) continue;
    const tief = 1 + ((x * 7 + y * 3) % 3 === 0 ? 0 : 1) + (dick > 6 ? 1 : 0);
    for (let i = 0; i < tief; i++) { g.fillStyle = i === tief - 1 ? "#8aa89b" : i === 0 ? "#d6e3d4" : "#b6c9c0"; g.fillRect(x * RES, (y + i) * RES, RES, RES); }
  }
  scene.textures.addCanvas(key, c);
  return key;
}

const oben = new Map<string, number>();
/** Empty rows above the drawing in its picture, in art pixels. */
export function oberkante(scene: Phaser.Scene, key: string): number {
  const alt = oben.get(key);
  if (alt !== undefined) return alt;
  const c = scene.textures.get(key).getSourceImage() as HTMLCanvasElement, d = c.getContext?.("2d")?.getImageData(0, 0, c.width, c.height).data;
  const i = d ? d.findIndex((a, n) => n % 4 === 3 && a > 40) : 0, y = Math.max(0, Math.floor(i / 4 / c.width / RES));
  oben.set(key, y);
  return y;
}
