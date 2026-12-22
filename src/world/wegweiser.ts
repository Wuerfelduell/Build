// Wegweiser: a small arrow over the place the next step happens at (Schritt.ort, src/game/leitfaden.ts), or at the rim
// of the view while that place is out of sight. Only for a keeper's first days (einfuehrung.ts). Looks only.
import type Phaser from "phaser";
import { DEPTH } from "./licht.ts";

const BILD = [
  "....ooooo....",
  "....oxxxo....",
  "....oxxxo....",
  "....oxxxo....",
  "ooooohxxooooo",
  "oxhxxxxxxxxxo",
  ".oxhxxxxxxxo.",
  "..oxhxxxxxo..",
  "...oxxxxxo...",
  "....oxxxo....",
  ".....oxo.....",
  "......o......",
];

export class Wegweiser {
  private img: Phaser.GameObjects.Image;

  constructor(private scene: Phaser.Scene) {
    if (!scene.textures.exists("wegweiser")) {
      const t = scene.textures.createCanvas("wegweiser", 13, 12)!, ctx = t.getContext();
      BILD.forEach((z, y) => [...z].forEach((c, x) => { if (c !== ".") { ctx.fillStyle = c === "x" ? "#f0c65a" : c === "h" ? "#fff0b8" : "#20140a"; ctx.fillRect(x, y, 1, 1); } }));
      t.refresh();
    }
    this.img = scene.add.image(0, 0, "wegweiser").setDepth(DEPTH.ui + 1).setVisible(false);
  }

  /** `ziel`: foot of the place in world pixels, with how far above it the arrow hangs; null hides it. */
  zeige(ziel: { x: number; y: number; hoch: number } | null, keeper: { x: number; y: number } | null, time: number) {
    if (!ziel || !keeper || Math.hypot(ziel.x - keeper.x, ziel.y - keeper.y) < 20) { this.img.setVisible(false); return; }
    const v = this.scene.cameras.main.worldView, hub = Math.round(Math.sin(time / 220) * 2);
    const x = ziel.x, y = ziel.y - ziel.hoch;
    // The strap at the top and the phone's pad at the bottom cover the rim: keep the arrow clear of them
    const l = v.x + 14, r = v.right - 14, o = v.y + 34, u = v.bottom - 34;
    if (x >= l && x <= r && y >= o && y <= u) { this.img.setVisible(true).setRotation(0).setPosition(Math.round(x), Math.round(y) + hub); return; }
    // Out of sight: where the line from the keeper leaves the view, pointing on
    const dx = x - keeper.x, dy = y - keeper.y;
    const t = Math.min(dx > 0 ? (r - keeper.x) / dx : dx < 0 ? (l - keeper.x) / dx : Infinity, dy > 0 ? (u - keeper.y) / dy : dy < 0 ? (o - keeper.y) / dy : Infinity, 1);
    const w = Math.atan2(dy, dx);
    this.img.setVisible(true).setRotation(w - Math.PI / 2).setPosition(keeper.x + dx * t + Math.cos(w) * hub, keeper.y + dy * t + Math.sin(w) * hub);
  }
}
