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
export function malen(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, decals: readonly Decal[], S: number) {
  ctx.imageSmoothingEnabled = false;
  for (const d of decals) {
    if (!hat(scene, d)) continue;
    const fr = scene.textures.getFrame(atlasKey(d.a), d.f);
    ctx.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight,
      d.x * S + (d.dx ?? 0) * RES, d.y * S + (d.dy ?? 0) * RES, fr.cutWidth * RES, fr.cutHeight * RES);
  }
}
