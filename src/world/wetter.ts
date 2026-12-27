// Weather you can see (Codex order 10, effects atlas): rain with splashes, storm with leaves and lightning, frost as
// drifting snow, mist as slow wisps. Particles live in world space around the camera; only outdoors.
import Phaser from "phaser";
import { DEPTH } from "./licht.ts";
import { tex } from "./kunst.ts";

export type Wetterart = "innen" | "clear" | "rain" | "storm" | "frost" | "mist";
type Teil = { img: Phaser.GameObjects.Image; vx: number; vy: number; spin: number };

const SCALE = 0.5;
/** How far outside the view the particles still fly, in world units. */
const RAND = 30;
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** How many particles of which picture, and how they move (world units per second). */
const ART: Record<Wetterart, { f: string[]; n: number; vx: [number, number]; vy: [number, number]; alpha: number; spin?: number }[]> = {
  innen: [],
  // A few leaves on a still day, so the air is never quite empty
  clear: [{ f: ["wetter_blatt_01", "wetter_blatt_02", "wetter_blatt_03"], n: 4, vx: [-15, -7], vy: [5, 11], alpha: 0.7, spin: 0.9 }],
  rain: [{ f: ["wetter_regen_01", "wetter_regen_02", "wetter_regen_03"], n: 70, vx: [-40, -25], vy: [220, 280], alpha: 0.55 }],
  storm: [
    { f: ["wetter_regen_01", "wetter_regen_02", "wetter_regen_03"], n: 110, vx: [-120, -80], vy: [280, 340], alpha: 0.6 },
    { f: ["wetter_blatt_01", "wetter_blatt_02", "wetter_blatt_03"], n: 8, vx: [-160, -90], vy: [20, 60], alpha: 0.9, spin: 3 },
  ],
  frost: [{ f: ["wetter_schnee_01", "wetter_schnee_02", "wetter_schnee_03"], n: 45, vx: [-12, 12], vy: [14, 26], alpha: 0.75 }],
  mist: [{ f: ["wetter_dunst_01", "wetter_dunst_02"], n: 10, vx: [6, 14], vy: [-1, 1], alpha: 0.35 }],
};

export class Wetter {
  private teile: Teil[] = [];
  private art: Wetterart | "" = "";
  private blitz?: Phaser.GameObjects.Image;
  private nextBlitz = 0;

  constructor(private scene: Phaser.Scene) {}

  /** Call every frame: `art` is today's weather, or "innen" indoors. */
  update(art: Wetterart, dt: number, time: number) {
    if (art !== this.art) this.setze(art);
    const v = this.scene.cameras.main.worldView;
    if (!v.width) return;
    for (const t of this.teile) {
      t.img.x += t.vx * dt; t.img.y += t.vy * dt;
      if (t.spin) t.img.rotation += t.spin * dt;
      // What leaves the view comes back in on the other side, so the weather stays even however the camera moves or jumps
      const x = v.left - RAND + mod(t.img.x - v.left + RAND, v.width + 2 * RAND), y = v.top - RAND + mod(t.img.y - v.top + RAND, v.height + 2 * RAND);
      if (x === t.img.x && y === t.img.y) continue;
      if (t.vy > 100 && y < t.img.y && Math.random() < 0.25) this.spritzer(Phaser.Math.Between(v.left, v.right), Phaser.Math.Between(v.top, v.bottom));
      // (a new place on the other axis, or the same row of drops would come round for ever)
      t.img.setPosition(y < t.img.y ? v.left - RAND + Math.random() * (v.width + 2 * RAND) : x, y);
    }
    if (this.art === "storm" && time > this.nextBlitz) {
      this.nextBlitz = time + 6000 + Math.random() * 9000;
      this.blitz?.destroy();
      this.blitz = this.scene.add.image(Phaser.Math.Between(v.left + 20, v.right - 20), v.top + 10, tex(this.scene, { a: "fx", f: Math.random() < 0.5 ? "wetter_blitz_01" : "wetter_blitz_02" }))
        .setOrigin(0.5, 0).setScale(SCALE).setDepth(DEPTH.dark + 5).setBlendMode(Phaser.BlendModes.ADD);
      this.scene.cameras.main.flash(120, 200, 220, 210);
      this.scene.time.delayedCall(140, () => { this.blitz?.destroy(); this.blitz = undefined; });
    }
  }

  private setze(art: Wetterart) {
    this.art = art;
    for (const t of this.teile) t.img.destroy();
    this.teile = [];
    const v = this.scene.cameras.main.worldView;
    for (const g of ART[art]) for (let i = 0; i < g.n; i++) {
      const img = this.scene.add.image(0, 0, tex(this.scene, { a: "fx", f: g.f[i % g.f.length]! })).setScale(SCALE).setAlpha(g.alpha).setDepth(DEPTH.dark + 2);
      const t = { img, vx: Phaser.Math.FloatBetween(...g.vx), vy: Phaser.Math.FloatBetween(...g.vy), spin: g.spin ? Phaser.Math.FloatBetween(-g.spin, g.spin) : 0 };
      img.setPosition(v.left + Math.random() * Math.max(v.width, 320), v.top + Math.random() * Math.max(v.height, 200));
      this.teile.push(t);
    }
  }

  private spritzer(x: number, y: number) {
    const img = this.scene.add.image(x, y, tex(this.scene, { a: "fx", f: "wetter_spritzer_01" })).setScale(SCALE).setAlpha(0.6).setDepth(y);
    for (const [n, ms] of [[2, 90], [3, 180]] as const) this.scene.time.delayedCall(ms, () => img.active && img.setTexture(tex(this.scene, { a: "fx", f: `wetter_spritzer_0${n}` })));
    this.scene.time.delayedCall(280, () => img.destroy());
  }
}
