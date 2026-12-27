// Small uncanny things in and around Letzthof, for looks only: crows and bats crossing the sky, a figure that stands in
// the fog and watches, someone at the attic window of the workshop. Nothing here can be used, and nothing comes of it.
import Phaser from "phaser";
import { DEPTH } from "./licht.ts";
import { tex } from "./kunst.ts";
import { GRAFIK } from "./stimmung.ts";

type Vogel = { img: Phaser.GameObjects.Image; schatten: Phaser.GameObjects.Image; vx: number; vy: number; ph: number; nacht: boolean };
export type SpukLage = {
  ort: "dorf" | "pfad" | "werkstatt";
  /** 0 day .. 1 night. */
  nacht: number;
  keeper: { x: number; y: number } | null;
  /** A spot inside the fog near the view, or null. */
  imNebel: () => { x: number; y: number } | null;
  /** Middle of the attic window of the workshop (world units), or null. */
  dachfenster: { x: number; y: number } | null;
};

/** Wing positions of a bird as pixels, up and down. */
const FLUG = { kraehe: [["k...k", ".k.k.", "..k.."], [".....", "kk.kk", "..k.."]], fledermaus: [["k.k.k", "kkkkk", "..k.."], [".....", ".kkk.", "k.k.k"]] };

function texturen(scene: Phaser.Scene) {
  if (scene.textures.exists("flug-kraehe-0")) return;
  const malen = (key: string, zeilen: readonly string[]) => {
    const c = document.createElement("canvas");
    c.width = zeilen[0]!.length; c.height = zeilen.length;
    const g = c.getContext("2d")!;
    g.fillStyle = "#060907";
    zeilen.forEach((z, y) => [...z].forEach((ch, x) => { if (ch === "k") g.fillRect(x, y, 1, 1); }));
    scene.textures.addCanvas(key, c);
  };
  for (const [art, bilder] of Object.entries(FLUG)) bilder.forEach((z, i) => malen(`flug-${art}-${i}`, z));
  malen("kopf-am-fenster", [".kk.", "kkkk", ".kk.", "kkkk", "kkkk"]);
}

export class Spuk {
  private vögel: Vogel[] = [];
  private nächsterFlug = 0;
  private gestalt?: { img: Phaser.GameObjects.Image; bis: number; geht: boolean };
  private nächsteGestalt = 0;
  private kopf?: { img: Phaser.GameObjects.Image; bis: number };
  private nächsterKopf = 0;

  constructor(private scene: Phaser.Scene) { texturen(scene); }

  /** New map: everything gone, the first sights come after a while. */
  neu(time: number) {
    for (const v of this.vögel) { v.img.destroy(); v.schatten.destroy(); }
    this.vögel = [];
    this.gestalt?.img.destroy(); this.gestalt = undefined;
    this.kopf?.img.destroy(); this.kopf = undefined;
    this.nächsterFlug = time + 5000 + Math.random() * 14000;
    this.nächsteGestalt = time + 12000 + Math.random() * 25000;
    this.nächsterKopf = time + 15000 + Math.random() * 40000;
  }

  update(time: number, dt: number, l: SpukLage) {
    if (l.ort === "werkstatt") return;
    const v = this.scene.cameras.main.worldView;
    if (!v.width) return;
    if (l.ort === "dorf") this.flug(time, dt, l, v);
    this.figur(time, l);
    this.fenster(time, l);
  }

  private flug(time: number, dt: number, l: SpukLage, v: Phaser.Geom.Rectangle) {
    if (time > this.nächsterFlug) {
      this.nächsterFlug = time + 22000 + Math.random() * 40000;
      const nacht = l.nacht > 0.5, n = GRAFIK.einfach ? 2 : 3 + Math.floor(Math.random() * 4), rechts = Math.random() < 0.5;
      const y0 = v.y + v.height * (0.15 + Math.random() * 0.5), tempo = nacht ? 58 : 44;
      for (let i = 0; i < n; i++) {
        const x = (rechts ? v.x - 20 : v.right + 20) - (rechts ? 1 : -1) * (i * 11 + Math.random() * 8), y = y0 + (Math.random() - 0.5) * 40;
        const art = nacht ? "fledermaus" : "kraehe";
        this.vögel.push({
          img: this.scene.add.image(x, y, `flug-${art}-0`).setDepth(DEPTH.fog + 5),
          schatten: this.scene.add.image(x + 14, y + 46, `flug-${art}-0`).setDepth(1).setAlpha(nacht ? 0 : 0.28),
          vx: (rechts ? 1 : -1) * tempo * (0.9 + Math.random() * 0.2), vy: (Math.random() - 0.5) * 6, ph: Math.random() * 9, nacht,
        });
      }
    }
    this.vögel = this.vögel.filter((b) => {
      b.img.x += b.vx * dt;
      b.img.y += (b.vy + (b.nacht ? Math.sin(time * 0.006 + b.ph) * 26 : Math.sin(time * 0.0016 + b.ph) * 4)) * dt;
      // Crows glide between strokes, bats never rest
      const t = time * (b.nacht ? 0.014 : 0.008) + b.ph, schlag = b.nacht || Math.sin(time * 0.0011 + b.ph) > -0.3 ? Math.floor(t) % 2 : 1;
      const key = `flug-${b.nacht ? "fledermaus" : "kraehe"}-${schlag}`;
      b.img.setTexture(key);
      b.schatten.setTexture(key).setPosition(b.img.x + 14, b.img.y + 46);
      const fort = b.vx > 0 ? b.img.x > v.right + 90 : b.img.x < v.x - 90;
      if (fort) { b.img.destroy(); b.schatten.destroy(); }
      return !fort;
    });
  }

  /** Someone stands in the fog and looks this way. Come closer, and there is only fog. */
  private figur(time: number, l: SpukLage) {
    const g = this.gestalt;
    if (g) {
      if (l.keeper) g.img.setFlipX(l.keeper.x < g.img.x);
      const nah = l.keeper && Math.hypot(l.keeper.x - g.img.x, l.keeper.y - g.img.y) < 62;
      if (!g.geht && (nah || time > g.bis)) {
        g.geht = true;
        this.scene.tweens.add({ targets: g.img, alpha: 0, duration: nah ? 260 : 2200, onComplete: () => { g.img.destroy(); if (this.gestalt === g) this.gestalt = undefined; } });
      }
      return;
    }
    if (time < this.nächsteGestalt) return;
    this.nächsteGestalt = time + 45000 + Math.random() * 60000;
    if (l.ort === "dorf" && l.nacht < 0.5) return;
    const at = l.imNebel();
    if (!at || l.keeper && Math.hypot(at.x - l.keeper.x, at.y - l.keeper.y) < 80) return;
    const f = ["leute_witwe_rechts_geh_01", "leute_totengraeber_rechts_geh_01", "leute_waise_rechts_geh_01", "leute_witwer_rechts_geh_01"][Math.floor(Math.random() * 4)]!;
    let key = tex(this.scene, { a: "fig", f });
    if (key === "__MISSING") key = tex(this.scene, { a: "fig", f: "leute_witwe" });
    if (key === "__MISSING") return;
    const img = this.scene.add.image(at.x, at.y, key).setOrigin(0.5, 1).setScale(0.5).setTintFill(0x101a18).setAlpha(0).setDepth(DEPTH.fog + 2);
    this.scene.tweens.add({ targets: img, alpha: 0.62, duration: 3200, ease: "Sine.easeInOut" });
    this.gestalt = { img, bis: time + 9000 + Math.random() * 7000, geht: false };
  }

  /** At night a head at the attic window of the empty workshop, gone when the keeper comes near. */
  private fenster(time: number, l: SpukLage) {
    const k = this.kopf, w = l.dachfenster;
    if (k) {
      const nah = l.keeper && w && Math.hypot(l.keeper.x - w.x, l.keeper.y - w.y) < 74;
      if (nah || time > k.bis || l.nacht < 0.5) { k.img.destroy(); this.kopf = undefined; }
      return;
    }
    if (!w || time < this.nächsterKopf) return;
    this.nächsterKopf = time + 40000 + Math.random() * 60000;
    if (l.nacht < 0.6 || !l.keeper || Math.hypot(l.keeper.x - w.x, l.keeper.y - w.y) < 100) return;
    const img = this.scene.add.image(w.x, w.y, "kopf-am-fenster").setDepth(w.y + 60).setAlpha(0);
    this.scene.tweens.add({ targets: img, alpha: 0.95, duration: 1500 });
    this.kopf = { img, bis: time + 6000 + Math.random() * 6000 };
  }
}
