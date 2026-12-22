// A speech bubble over someone's head, kept readable: inside the view, below the HUD, clear of the guide box and an open
// window. Used by the small talk in passing (plausch.ts) and the scenes between villagers (dorfszenen.ts).
import Phaser from "phaser";
import { DEPTH } from "./licht.ts";

export function blase(scene: Phaser.Scene, text: string, breite = 110): Phaser.GameObjects.Text {
  const still = text.startsWith("(");
  return scene.add.text(0, 0, text, {
    fontFamily: "\"Pixelify Sans\", Georgia, serif", fontSize: "7px", color: still ? "#8aa89b" : "#e8eedf", fontStyle: still ? "italic" : "normal",
    backgroundColor: "#0c120ecc", padding: { x: 3, y: 2 }, wordWrap: { width: breite }, align: "center", resolution: 4,
  }).setOrigin(0.5, 1).setDepth(DEPTH.ui - 1);
}

/**
 * Moves the bubble to (x, y) = the middle of its lower edge, or as close as the free part of the screen allows.
 * On a phone the guide box fills the width: then the bubble goes under it, and below `fuss` (the speaker's feet).
 * True: it hangs below the speaker.
 */
export function setze(scene: Phaser.Scene, t: Phaser.GameObjects.Text, x: number, y: number, fuss = y): boolean {
  t.setPosition(x, y);
  const cam = scene.cameras.main, wv = cam.worldView, canvas = scene.game.canvas;
  const r = canvas.getBoundingClientRect();
  if (!r.width) return false;
  const k = scene.scale.width / r.width / cam.zoom;
  const wx = (px: number) => wv.x + (px - r.left) * k, wy = (py: number) => wv.y + (py - r.top) * k;
  const w = t.displayWidth, h = t.displayHeight;
  let lo = wv.x + 3, hi = wv.right - 3, top = wv.y + 3;
  const hud = document.getElementById("hud")?.getBoundingClientRect();
  if (hud && hud.height) top = Math.max(top, wy(hud.bottom) + 3);
  let by = Math.max(y, top + h), unten = false;
  // The books stand upright at the right edge of a phone
  const buch = document.querySelector<HTMLElement>(".hotbar")?.getBoundingClientRect();
  if (buch && buch.height > buch.width && by - h < wy(buch.bottom) && by > wy(buch.top)) hi = Math.min(hi, wx(buch.left) - 3);
  const guide = document.querySelector<HTMLElement>(".leitfaden")?.getBoundingClientRect();
  if (guide && guide.width && by - h < wy(guide.bottom) && by > wy(guide.top)) {
    const daneben = Math.max(lo, wx(guide.right) + 3);
    if (hi - daneben >= w) lo = daneben;
    else { by = Math.max(wy(guide.bottom), fuss) + 5 + h; unten = true; }
  }
  const panel = document.getElementById("panel");
  if (panel && !panel.hidden) { const pr = panel.getBoundingClientRect(); if (pr.width) hi = Math.min(hi, wx(pr.left) - 3); }
  t.setPosition(hi - lo >= w ? Math.min(Math.max(x, lo + w / 2), hi - w / 2) : x, by);
  return unten;
}
