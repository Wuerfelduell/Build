// What stands at a place in the fog, drawn from the run's state (staetten-karte.ts dingBild): lamps that burn, candles,
// shirts on their line, bells that swing. Looks only; in co-op both halves draw the same state.
import Phaser from "phaser";
import type { RunState } from "../game/run.ts";
import { type DingId, type StattId } from "../game/staetten.ts";
import { TILE, type Karte, type Spot } from "./karte.ts";
import type { Bild } from "./kunst-wahl.ts";
import type { Light, Lighting } from "./licht.ts";
import { dingBild } from "./staetten-karte.ts";
import { funken, rauch } from "./stimmung.ts";

export type StattWelt = {
  scene: Phaser.Scene; karte: Karte; id: StattId; s(): RunState; lighting: Lighting;
  bild(b: Bild): string; hemd(n: number): string;
  /** Co-op: the same place in the other half. */
  mit(): StattBild | null;
};

/** Shirts as small pixel drawings: patched, scorched, wet, embroidered, with three sleeves. "." is nothing. */
const HEMD = [
  "..oo....oo..", ".ommo..ommo.", "ommmmoommmmo", "ommmmmmmmmmo", "osommmmmmoso", "oo.ommmmo.oo", "...ommmmo...", "...ommmmo...", "...omsmso...", "...osmsmo...", "....oooo....",
];
const HEMD_FARBE = [["#c8bfa4", "#9c9378"], ["#b8a890", "#6a5848"], ["#9fb4bc", "#748c98"], ["#d8d0c0", "#b05a50"], ["#b8c0a0", "#8c9478"]] as const;
export function hemdTextur(scene: Phaser.Scene, n: number): string {
  const key = `hemd-${n}`;
  if (scene.textures.exists(key)) return key;
  const c = document.createElement("canvas");
  c.width = 16 * 2; c.height = 13 * 2;
  const g = c.getContext("2d")!, [hell, tief] = HEMD_FARBE[n]!;
  const p = (x: number, y: number, f: string, w = 1, h = 1) => { g.fillStyle = f; g.fillRect((x + 2) * 2, (y + 1) * 2, w * 2, h * 2); };
  // The third sleeve hangs out in front
  HEMD.forEach((z, y) => [...z].forEach((a, x) => { if (a !== ".") p(x, y, a === "o" ? "#2a2822" : a === "s" ? tief : hell); }));
  if (n === 0) { p(4, 5, "#6f7f5c", 2, 2); p(7, 7, "#8a5f4a", 2, 2); }
  if (n === 1) { p(6, 7, "#241a14", 3, 3); p(5, 8, "#4a3424", 1, 2); }
  if (n === 2) { p(4, 11, "#8fb4c8"); p(7, 11, "#8fb4c8"); p(5, 6, "#c8dce4", 1, 3); }
  if (n === 3) for (const [x, y] of [[4, 4], [6, 4], [5, 5], [7, 5], [6, 6]] as const) p(x, y, "#b03c38");
  if (n === 4) { p(5, 5, "#2a2822", 3, 5); p(6, 5, "#cdd4b4", 1, 5); }
  for (const x of [2, 9]) p(x, -1, "#7a5a38", 1, 2);
  scene.textures.addCanvas(key, c);
  return key;
}

type Teil = { sp: Spot; ding: DingId; img: Phaser.GameObjects.Image | null; licht: Light | null; merk: string };

export class StattBild {
  private teile: Teil[] = [];
  private dinge: Phaser.GameObjects.GameObject[] = [];
  /** Until when the bells over there ring (scene time): nobody can answer before. */
  private bis = 0;
  private stand = "";
  private uhren: Phaser.Time.TimerEvent[] = [];

  constructor(private w: StattWelt) {
    for (const sp of w.karte.spots) if (sp.kind === "ding") this.teile.push({ sp, ding: sp.ding!, img: null, licht: null, merk: "" });
    if (w.id === "bleiche") {
      const xs = this.teile.filter((t) => t.ding.startsWith("hemd")).map((t) => (t.sp.x + 0.5) * TILE), y = (this.teile[0]!.sp.y - 1) * TILE - 5;
      const l = Math.min(...xs) - 26, r = Math.max(...xs) + 26;
      for (const x of [l, r]) this.dinge.push(w.scene.add.rectangle(x, y - 3, 2, 26, 0x7a5c40).setOrigin(0.5, 0).setDepth(y + 20));
      this.dinge.push(w.scene.add.rectangle(l, y, r - l, 1, 0xd8ccb0).setOrigin(0, 0).setDepth(y + 19));
    }
    // Every bell in a frame of its own
    if (w.id === "laeuthaus") for (const t of this.teile) if (t.ding.startsWith("glocke")) {
      const { x, y } = this.ort(t);
      for (const dx of [-11, 11]) this.dinge.push(w.scene.add.rectangle(x + dx, y - 25, 2, 25, 0x8a6a48).setOrigin(0.5, 0).setDepth(y - 2));
      this.dinge.push(w.scene.add.rectangle(x - 13, y - 26, 26, 3, 0xa07c54).setOrigin(0, 0).setDepth(y - 2));
    }
    this.update();
  }

  private ort(t: Teil) { return { x: (t.sp.x + 0.5) * TILE, y: t.sp.y * TILE }; }

  update() {
    const s = this.w.s(), stand = JSON.stringify(s.staetten?.[this.w.id] ?? 0);
    if (stand === this.stand) return;
    const erst = !this.stand;
    this.stand = stand;
    for (const t of this.teile) {
      const b = dingBild(s, this.w.id, t.ding), merk = JSON.stringify(b);
      if (merk === t.merk) continue;
      t.merk = merk;
      const { x, y } = this.ort(t), key = b.hemd !== undefined ? this.w.hemd(b.hemd) : b.bild ? this.w.bild(b.bild) : null;
      if (key) {
        // Shirts and bells hang: they swing from their top
        const haengt = b.hemd !== undefined ? 21 : t.ding.startsWith("glocke") ? 23 : 0;
        t.img ??= this.w.scene.add.image(x, y - haengt, key).setOrigin(0.5, haengt ? 0 : 1).setScale(0.5).setDepth(y - 1);
        t.img.setTexture(key).setAlpha(b.alpha ?? 1).setTint(b.tint ?? 0xffffff);
        if (erst && (b.hemd !== undefined || b.bild?.a === "fig")) this.w.scene.tweens.add({ targets: t.img, ...(b.hemd !== undefined ? { angle: { from: -3, to: 3 } } : { x: x + 0.6 }), duration: 1500 + t.sp.x * 90, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      }
      const an = !!b.licht, war = !!t.licht;
      if (t.licht) { this.w.lighting.remove(t.licht); t.licht = null; }
      if (b.licht) t.licht = this.w.lighting.add({ x, y: y - (t.ding.startsWith("lampe") && this.w.id === "wachhaus" ? 26 : 9), radius: b.licht.r, intensity: 0.7, color: b.licht.farbe, glowAlpha: 0.25, flicker: 0.2 });
      if (erst || an === war) continue;
      if (an) funken(this.w.scene, x, y - 14, b.licht!.farbe, 8); else rauch(this.w.scene, x, y - 14, 5);
    }
  }

  get laeutet(): boolean { return this.w.scene.time.now < this.bis; }

  /** Bells swing one after the other (what is rung over there), or just the one the keeper struck. */
  laeute(folge: readonly number[], beide = true) {
    if (beide) this.w.mit()?.laeute(folge, false);
    for (const u of this.uhren) u.remove();
    this.uhren = [];
    const { scene, lighting } = this.w, viele = folge.length > 1, takt = 850, los = viele ? 500 : 0;
    this.bis = scene.time.now + (viele ? los + folge.length * takt : 120);
    folge.forEach((n, i) => this.uhren.push(scene.time.delayedCall(los + i * takt, () => {
      const t = this.teile.find((x) => x.ding === `glocke${n}`);
      if (!t?.img?.scene) return;
      const { x, y } = this.ort(t), farbe = viele ? 0xb0d8ff : 0xffd890;
      scene.tweens.killTweensOf(t.img);
      t.img.setAngle(0);
      scene.tweens.chain({ targets: t.img, tweens: [{ angle: 24, duration: 130 }, { angle: -18, duration: 200 }, { angle: 9, duration: 150 }, { angle: 0, duration: 120 }] });
      const licht = lighting.add({ x, y: y - 8, radius: 46, intensity: 1, color: farbe, glowAlpha: 0.7, flicker: 0 });
      scene.tweens.add({ targets: licht, intensity: 0, radius: 20, glowAlpha: 0, duration: takt * 0.75, onComplete: () => lighting.remove(licht) });
      const ring = scene.add.circle(x, y - 8, 6).setStrokeStyle(1, farbe, 0.9).setDepth(y + 40);
      this.dinge.push(ring);
      scene.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
      funken(scene, x, y - 6, farbe, 5);
    })));
  }

  /** Sparks over a thing that just gave something. */
  funkeln(ding: DingId) { const t = this.teile.find((x) => x.ding === ding); if (t) { const { x, y } = this.ort(t); funken(this.w.scene, x, y - 10, 0xe8d890, 16); } }

  weg() {
    for (const u of this.uhren) u.remove();
    for (const o of [...this.dinge, ...this.teile.map((t) => t.img)]) if (o?.scene) { this.w.scene.tweens.killTweensOf(o); o.destroy(); }
    this.teile = [];
    this.dinge = [];
  }
}
