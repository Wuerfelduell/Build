// Speech bubbles in Letzthof: people who are out say something short when the keeper walks past (gespraech.ts zuruf).
// For looks only. One bubble at a time, at most one every few seconds, each person rests a while after speaking.
import Phaser from "phaser";
import { zuruf } from "../game/gespraech.ts";
import type { GameContent } from "../game/content.ts";
import type { RunState } from "../game/run.ts";
import { DEPTH } from "./licht.ts";
import { TILE } from "./karte.ts";

type Wer = { id: string; sprite: Phaser.GameObjects.Image };
const NAH = TILE * 4.5;

export class Plausch {
  private blase: Phaser.GameObjects.Text | null = null;
  private wem: Wer | null = null;
  private bis = 0;
  private naechste = 4000;
  private ruhe = new Map<string, number>();
  constructor(private scene: Phaser.Scene) {}

  update(time: number, s: RunState, c: GameContent, leute: readonly Wer[], keeper: { x: number; y: number } | null, still: boolean) {
    if (this.blase && this.wem) {
      this.blase.setPosition(this.wem.sprite.x, this.wem.sprite.y - this.wem.sprite.displayHeight - 14);
      this.frei(this.blase);
      const fade = this.bis - time;
      this.blase.setAlpha(Math.min(1, fade / 400));
      if (fade <= 0 || !this.wem.sprite.visible) this.weg();
    }
    if (still || !keeper || this.blase || time < this.naechste) return;
    const nah = leute.filter((n) => n.sprite.visible && (this.ruhe.get(n.id) ?? 0) < time && Math.hypot(n.sprite.x - keeper.x, n.sprite.y - keeper.y) < NAH && Math.hypot(n.sprite.x - keeper.x, n.sprite.y - keeper.y) > TILE * 0.8);
    if (!nah.length) { this.naechste = time + 800; return; }
    const n = nah[Math.floor(Math.random() * nah.length)]!;
    const text = zuruf(s, c, n.id, Math.random);
    this.naechste = time + 5000 + Math.random() * 5000;
    this.ruhe.set(n.id, time + 25000);
    if (!text) return;
    this.wem = n;
    this.bis = time + 2600 + text.length * 45;
    this.blase = this.scene.add.text(n.sprite.x, n.sprite.y - n.sprite.displayHeight - 14, text, {
      fontFamily: "\"Pixelify Sans\", Georgia, serif", fontSize: "7px", color: text.startsWith("(") ? "#8aa89b" : "#e8eedf", fontStyle: text.startsWith("(") ? "italic" : "normal",
      backgroundColor: "#0c120ecc", padding: { x: 3, y: 2 }, wordWrap: { width: 110 }, align: "center", resolution: 4,
    }).setOrigin(0.5, 1).setDepth(DEPTH.ui - 1);
    this.frei(this.blase);
  }

  /** Keeps the bubble readable: inside the view, below the HUD, and out from under the guide box and an open panel (DOM over the canvas). */
  private frei(t: Phaser.GameObjects.Text) {
    const cam = this.scene.cameras.main, wv = cam.worldView, canvas = this.scene.game.canvas;
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const k = this.scene.scale.width / r.width / cam.zoom;
    const wx = (px: number) => wv.x + (px - r.left) * k, wy = (py: number) => wv.y + (py - r.top) * k;
    const w = t.displayWidth, h = t.displayHeight;
    let lo = wv.x + 3, hi = wv.right - 3, top = wv.y + 3;
    const hud = document.getElementById("hud")?.getBoundingClientRect();
    if (hud && hud.height) top = Math.max(top, wy(hud.bottom) + 3);
    const y = Math.max(t.y, top + h);
    const guide = document.querySelector<HTMLElement>(".leitfaden")?.getBoundingClientRect();
    if (guide && guide.width && y - h < wy(guide.bottom) && y > wy(guide.top)) lo = Math.max(lo, wx(guide.right) + 3);
    const panel = document.getElementById("panel");
    if (panel && !panel.hidden) { const pr = panel.getBoundingClientRect(); if (pr.width) hi = Math.min(hi, wx(pr.left) - 3); }
    let x = t.x;
    if (hi - lo >= w) x = Math.min(Math.max(x, lo + w / 2), hi - w / 2);
    t.setPosition(x, y);
  }

  weg() { this.blase?.destroy(); this.blase = null; this.wem = null; }
}
