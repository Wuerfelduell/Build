// Small life in Letzthof, for looks only: animals that wander and shy away from the keeper, a raven at the fog's edge,
// grass that sways, water that ripples, smoke from the workshop chimney. Nothing here touches the rules.
import Phaser from "phaser";
import { DEPTH } from "./licht.ts";
import { T, TILE, tileAt, type Karte } from "./karte.ts";
import { tex } from "./kunst.ts";

type Tier = {
  img: Phaser.GameObjects.Image; art: string; ziel: { x: number; y: number } | null; warte: number; tempo: number;
  hops: number; nacht: boolean; tag: boolean; flieht: number;
};
type Wipp = { img: Phaser.GameObjects.Image; frames: string[]; ph: number; ms: number; i?: number };

/** Which animals live in Letzthof, and when they are out. Ravens and rats belong to the dark and the fog. */
const TIERE: { art: string; n: number; tag: boolean; nacht: boolean; tempo: number }[] = [
  { art: "huhn", n: 3, tag: true, nacht: false, tempo: 14 },
  { art: "katze", n: 1, tag: true, nacht: true, tempo: 22 },
  { art: "gans", n: 1, tag: true, nacht: false, tempo: 12 },
  { art: "hund", n: 1, tag: true, nacht: false, tempo: 26 },
  { art: "rabe", n: 2, tag: true, nacht: true, tempo: 18 },
  { art: "ratte", n: 2, tag: false, nacht: true, tempo: 30 },
];

export class Leben {
  private tiere: Tier[] = [];
  private wipp: Wipp[] = [];
  private kamine: { x: number; y: number; next: number }[] = [];
  private k?: Karte;
  private frei: (x: number, y: number) => boolean = () => true;

  constructor(private scene: Phaser.Scene) {}

  /** Builds the life of a village map; `frei` says where an animal may stand (not solid, not in the fog). */
  aufbauen(k: Karte, seed: string, props: Phaser.GameObjects.Image[], frei: (x: number, y: number) => boolean) {
    this.abbauen();
    this.k = k;
    this.frei = frei;
    const rnd = new Phaser.Math.RandomDataGenerator([seed + ":leben"]);
    // Grass tufts and ripples, each with its own beat
    for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
      const t = tileAt(k, x, y);
      if (t === T.gras && rnd.frac() < 0.06) this.wippe(x, y, "umwelt_gras", 220 + rnd.frac() * 200, rnd.frac() * 3);
      if (t === T.wasser && rnd.frac() < 0.5) this.wippe(x, y, "umwelt_wasser", 300 + rnd.frac() * 200, rnd.frac() * 3, 0.85);
    }
    // Smoke rises from every chimney
    for (const p of props) if (p.texture.key.endsWith(":kamin_rauch")) this.kamine.push({ x: p.x + 2, y: p.y - p.displayHeight + 3, next: 0 });
    // The animals, scattered over free tiles
    const plätze: { x: number; y: number }[] = [];
    for (let y = 1; y < k.h - 1; y++) for (let x = 1; x < k.w - 1; x++) if (frei(x, y) && (tileAt(k, x, y) === T.gras || tileAt(k, x, y) === T.weg)) plätze.push({ x, y });
    if (!plätze.length) return;
    for (const def of TIERE) for (let i = 0; i < def.n; i++) {
      const at = plätze[Math.floor(rnd.frac() * plätze.length)]!;
      const img = this.scene.add.image((at.x + 0.5) * TILE, (at.y + 0.9) * TILE, tex(this.scene, { a: "fig", f: `tier_${def.art}` })).setOrigin(0.5, 1).setScale(0.5);
      this.tiere.push({ img, art: def.art, ziel: null, warte: rnd.frac() * 4, tempo: def.tempo, hops: 0, nacht: def.nacht, tag: def.tag, flieht: 0 });
    }
  }

  private wippe(x: number, y: number, f: string, ms: number, ph: number, alpha = 1) {
    const frames = [1, 2, 3, 2].map((n) => tex(this.scene, { a: "fx", f: `${f}_0${n}` }));
    const img = this.scene.add.image((x + 0.5) * TILE, (y + 1) * TILE, frames[0]!).setOrigin(0.5, 1).setScale(0.5).setDepth(f === "umwelt_wasser" ? 1 : (y + 1) * TILE - 2).setAlpha(alpha);
    this.wipp.push({ img, frames, ph, ms });
  }

  abbauen() {
    for (const t of this.tiere) t.img.destroy();
    for (const w of this.wipp) w.img.destroy();
    this.tiere = []; this.wipp = []; this.kamine = [];
    this.k = undefined;
  }

  update(time: number, dt: number, keeper: { x: number; y: number } | null, nacht: number) {
    if (!this.k) return;
    for (const w of this.wipp) {
      const i = Math.floor(time / w.ms + w.ph) % w.frames.length;
      if (i !== w.i) { w.i = i; w.img.setTexture(w.frames[i]!); }
    }
    for (const c of this.kamine) {
      if (time < c.next) continue;
      c.next = time + 380 + Math.random() * 260;
      const img = this.scene.add.image(c.x, c.y, "staub").setDepth(DEPTH.fog - 2).setTint(0x8a8f8a).setAlpha(0.5).setScale(0.6);
      this.scene.tweens.add({ targets: img, x: c.x + 10 + Math.random() * 8, y: c.y - 26 - Math.random() * 10, scale: 2.4, alpha: 0, duration: 2600, ease: "Sine.easeOut", onComplete: () => img.destroy() });
    }
    const draußen = (t: Tier) => (nacht > 0.6 ? t.nacht : t.tag);
    for (const t of this.tiere) {
      const sicht = draußen(t);
      t.img.setVisible(sicht);
      if (!sicht) continue;
      t.img.setDepth(t.img.y);
      // Shy: when the keeper comes close, they scurry (ravens flutter) away
      if (keeper && Math.hypot(keeper.x - t.img.x, keeper.y - t.img.y) < 22 && t.flieht <= 0) {
        const ax = t.img.x - keeper.x, ay = t.img.y - keeper.y, d = Math.hypot(ax, ay) || 1;
        const zx = Math.floor((t.img.x + (ax / d) * 40) / TILE), zy = Math.floor((t.img.y - 3 + (ay / d) * 40) / TILE);
        if (this.frei(zx, zy)) { t.ziel = { x: zx, y: zy }; t.flieht = 1.2; }
      }
      t.flieht -= dt;
      if (!t.ziel) {
        t.warte -= dt;
        // Idle: a peck or a look around now and then
        if (Math.random() < dt * 0.6) this.zucke(t);
        if (t.warte <= 0) {
          t.warte = 2 + Math.random() * 5;
          const fx = Math.floor(t.img.x / TILE) + Phaser.Math.Between(-3, 3), fy = Math.floor((t.img.y - 3) / TILE) + Phaser.Math.Between(-2, 2);
          if (this.frei(fx, fy)) t.ziel = { x: fx, y: fy };
        }
        continue;
      }
      const tx = (t.ziel.x + 0.5) * TILE, ty = (t.ziel.y + 0.9) * TILE;
      const dx = tx - t.img.x, dy = ty - t.img.y, d = Math.hypot(dx, dy);
      if (d < 1.5) { t.ziel = null; t.img.setScale(0.5); continue; }
      const v = t.tempo * (t.flieht > 0 ? 2.6 : 1) * dt;
      const nx = t.img.x + (dx / d) * v, ny = t.img.y + (dy / d) * v;
      // Never into the fog or a wall: give up the goal instead
      if (!this.frei(Math.floor(nx / TILE), Math.floor((ny - 3) / TILE))) { t.ziel = null; continue; }
      t.img.setPosition(nx, ny).setFlipX(dx < 0);
      t.hops += dt * (t.flieht > 0 ? 14 : 9);
      t.img.setScale(0.5, 0.5 * (1 + 0.12 * Math.abs(Math.sin(t.hops))));
    }
  }

  private zucke(t: Tier) {
    if (this.scene.tweens.isTweening(t.img)) return;
    this.scene.tweens.add({ targets: t.img, scaleY: 0.44, duration: 90, yoyo: true, ease: "Quad.easeOut" });
  }
}
