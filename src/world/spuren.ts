// Small traces of being alive, for looks only: footprints in the snow, breath in the cold, steam over the kettle.
// Nothing is drawn with simple graphics.
import Phaser from "phaser";
import { DEPTH } from "./licht.ts";
import { GRAFIK } from "./stimmung.ts";

const MAX = 160;
/** How long a print stays, in milliseconds. */
const DAUER = 26000;

export class Spuren {
  private drucke: { img: Phaser.GameObjects.Image; seit: number }[] = [];
  private naechster = 0;
  private weg = new Map<string, { x: number; y: number; links: boolean }>();

  constructor(private scene: Phaser.Scene) {}

  neu() { for (const d of this.drucke) d.img.destroy(); this.drucke = []; this.naechster = 0; this.weg.clear(); }

  /** Someone is at x, y: after every few steps one print, left and right in turn. */
  gang(wer: string, x: number, y: number) {
    if (GRAFIK.einfach) return;
    const w = this.weg.get(wer);
    if (!w) { this.weg.set(wer, { x, y, links: false }); return; }
    const dx = x - w.x, dy = y - w.y, d = Math.hypot(dx, dy);
    if (d < 6) return;
    this.weg.set(wer, { x, y, links: !w.links });
    if (d > 24) return; // carried off to another place
    const s = w.links ? 1.5 : -1.5, now = this.scene.time.now, quer = Math.abs(dx) > Math.abs(dy);
    const px = Math.round(x - (dy / d) * s), py = Math.round(y - 1 + (dx / d) * s);
    const alt = this.drucke.length >= MAX ? this.drucke[this.naechster]! : null;
    const img = alt?.img ?? this.scene.add.image(0, 0, "__WHITE").setOrigin(0, 0).setTint(0x3c5560).setDepth(0.4);
    img.setPosition(px, py).setDisplaySize(quer ? 3 : 2, quer ? 2 : 3);
    if (alt) { alt.seit = now; this.naechster = (this.naechster + 1) % MAX; } else this.drucke.push({ img, seit: now });
  }

  update(schnee: boolean) {
    if (!this.drucke.length) return;
    if (!schnee || GRAFIK.einfach) { this.neu(); return; }
    const now = this.scene.time.now;
    for (const d of this.drucke) d.img.setAlpha(Math.max(0, 0.6 * (1 - (now - d.seit) / DAUER)));
  }
}

/** A small cloud that rises and thins out: breath in the cold (`richtung` -1, 0, 1: where the face looks), steam over a kettle. */
export function hauch(scene: Phaser.Scene, x: number, y: number, richtung: number, farbe = 0xdfe9ec, stark = 0.4) {
  if (GRAFIK.einfach) return;
  const img = scene.add.image(x + richtung * 3, y, "staub").setDepth(DEPTH.fog - 2).setTint(farbe).setAlpha(stark).setScale(0.35);
  scene.tweens.add({ targets: img, x: x + richtung * 9 + Phaser.Math.Between(-1, 1), y: y - 7 - Math.random() * 4, scale: 1.1, alpha: 0, duration: 1300, ease: "Sine.easeOut", onComplete: () => img.destroy() });
}
