// Moths: what the village believes, made visible (rules: src/game/gerede.ts). Grey ones are fear, pale golden ones courage.
// They circle the head of whoever believes something; at dusk each word flies from the one who tells it to the one who
// hears it. A keeper who stands near sees it, and so learns who has it from whom. Looks and watching only: what is
// believed was settled by the rules the moment dusk fell, so both halves of a co-op game can draw it for themselves.
import Phaser from "phaser";
import { GEREDE_WERTE as W, type ThemaId } from "../game/gerede-werte.ts";
import type { GameContent } from "../game/content.ts";
import { geredeSehen, laufend, wortGesehen, type Wort } from "../game/gerede.ts";
import { day, phase, type RunState } from "../game/run.ts";
import { TILE } from "./karte.ts";
import { DEPTH } from "./licht.ts";
import { funken } from "./stimmung.ts";

type Wer = { id: string; sprite: Phaser.GameObjects.Image; home: { x: number; y: number } };
type Flug = { t: ThemaId; wort: Wort; img: Phaser.GameObjects.Image; von: Wer; an: Wer; zeit: number; dauer: number; bogen: number; spur: number };

const FARBE = { angst: ["#a79bb8", "#5b5168"], mut: ["#ffe9a6", "#c99a3c"] } as const;
/** Two wing beats each, drawn once: "o" = wing, "x" = body, "k" = dark rim (they must show on snow too). */
const FLUEGEL = [
  [".kk...kk.", "koookoook", "kooxxxook", ".koxxxok.", "..kkxkk..", "....k...."],
  ["..k...k..", ".kok.kok.", ".koxxxok.", ".koxxxok.", "..kkxkk..", "....k...."],
];

function bilder(scene: Phaser.Scene) {
  for (const [art, [hell, dunkel]] of Object.entries(FARBE)) FLUEGEL.forEach((zeilen, i) => {
    const key = `motte-${art}-${i}`;
    if (scene.textures.exists(key)) return;
    const c = scene.textures.createCanvas(key, 9, 6)!, x = c.getContext();
    zeilen.forEach((z, y) => [...z].forEach((p, n) => { if (p !== ".") { x.fillStyle = p === "o" ? hell : p === "x" ? dunkel : "#1a1420"; x.fillRect(n, y, 1, 1); } }));
    c.refresh();
    c.setFilter(Phaser.Textures.FilterMode.NEAREST);
  });
}
const bild = (w: number, time: number, takt: number) => `motte-${w < 0 ? "angst" : "mut"}-${Math.floor(time / takt) % 2}`;

export class Motten {
  private kopf = new Map<string, Phaser.GameObjects.Image>();
  private fluege: Flug[] = [];
  private geflogen = new Set<string>();
  private naechster = 0;
  private schau = 0;
  constructor(private scene: Phaser.Scene, private gelernt: (satz: string) => void) {}

  private ort(n: Wer) {
    return n.sprite.visible ? { x: n.sprite.x, y: n.sprite.y - n.sprite.displayHeight * 0.8 } : { x: (n.home.x + 0.5) * TILE, y: n.home.y * TILE - 4 };
  }

  update(time: number, dt: number, s: RunState, c: GameContent, leute: readonly Wer[], keeper: { x: number; y: number } | null, still: boolean) {
    const da = laufend(s);
    if (!da.length && !this.kopf.size && !this.fluege.length) return;
    bilder(this.scene);
    this.koepfe(time, s, leute);
    if (still || !keeper) return;
    const weit = (x: number, y: number) => Math.hypot(x - keeper.x, y - keeper.y) / TILE;
    if ((this.schau -= dt) <= 0) {
      this.schau = 0.5;
      for (const n of leute) if (n.sprite.visible && weit(n.sprite.x, n.sprite.y) <= W.sicht) geredeSehen(s, c, n.id).forEach(this.gelernt);
    }
    // Words of this evening set off one after the other, also those of an evening the keeper spent indoors
    const ph = phase(s);
    if ((ph === "dusk" || ph === "night") && time > this.naechster && this.fluege.length < 4) {
      const tag = day(s);
      const offen = da.flatMap(({ t, r }) => r.worte.filter((w) => w.tag === tag && !w.gesehen && !this.geflogen.has(`${s.seed}:${t}:${tag}:${w.von}`)).map((wort) => ({ t, wort })));
      const naechstes = offen[0];
      if (naechstes) {
        const { t, wort } = naechstes, von = leute.find((n) => n.id === wort.von), an = leute.find((n) => n.id === wort.an);
        this.geflogen.add(`${s.seed}:${t}:${tag}:${wort.von}`);
        this.naechster = time + 1400;
        if (von && an) {
          const a = this.ort(von), b = this.ort(an);
          const img = this.scene.add.image(a.x, a.y, bild(wort.raus, time, 90)).setDepth(DEPTH.ui - 2).setScale(1.3);
          this.fluege.push({ t, wort, img, von, an, zeit: 0, dauer: Math.max(3, Math.hypot(b.x - a.x, b.y - a.y) / 52), bogen: (this.fluege.length % 2 ? 1 : -1) * (14 + (this.geflogen.size % 5) * 5), spur: 0 });
        }
      }
    }
    for (const f of this.fluege) {
      f.zeit += dt;
      const k = Math.min(1, f.zeit / f.dauer), a = this.ort(f.von), b = this.ort(f.an);
      const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * Math.abs(f.bogen) + Math.sin(time * 0.011 + f.bogen) * 3;
      f.img.setPosition(x + Math.sin(k * Math.PI) * f.bogen, y).setTexture(bild(f.wort.raus, time, 90));
      if ((f.spur -= dt) <= 0) {
        f.spur = 0.16;
        const p = this.scene.add.rectangle(f.img.x, f.img.y, 1, 1, f.wort.raus < 0 ? 0xa79bb8 : 0xffe9a6, 0.7).setDepth(DEPTH.ui - 3);
        this.scene.tweens.add({ targets: p, alpha: 0, y: p.y + 5, duration: 900, onComplete: () => p.destroy() });
      }
      if (!f.wort.gesehen && weit(f.img.x, f.img.y) <= W.sichtWort) wortGesehen(s, c, f.t, f.wort).forEach(this.gelernt);
      if (k >= 1) { funken(this.scene, f.img.x, f.img.y, f.wort.raus < 0 ? 0xa79bb8 : 0xffe9a6, 5); f.img.destroy(); }
    }
    this.fluege = this.fluege.filter((f) => f.zeit < f.dauer);
  }

  /** One moth per head: the strongest thing this person believes. */
  private koepfe(time: number, s: RunState, leute: readonly Wer[]) {
    const da = laufend(s), hat = new Set<string>();
    leute.forEach((n, i) => {
      const w = da.reduce((m, { r }) => { const x = r.glaube[n.id]?.w ?? 0; return Math.abs(x) > Math.abs(m) ? x : m; }, 0);
      if (!w || !n.sprite.visible) return;
      hat.add(n.id);
      let m = this.kopf.get(n.id);
      if (!m) this.kopf.set(n.id, (m = this.scene.add.image(0, 0, bild(w, time, 140)).setDepth(DEPTH.ui - 2)));
      const a = time * 0.0016 + i * 1.7;
      m.setTexture(bild(w, time + i * 50, 140)).setScale(0.7 + Math.abs(w) * 0.2)
        .setPosition(n.sprite.x + Math.cos(a) * 9, n.sprite.y - n.sprite.displayHeight * 0.85 + Math.sin(a * 2) * 4);
    });
    for (const [id, m] of this.kopf) if (!hat.has(id)) { m.destroy(); this.kopf.delete(id); }
  }

  /** The map is rebuilt: nothing hangs over it any more. Words under way count as flown. */
  weg() {
    for (const m of this.kopf.values()) m.destroy();
    this.kopf.clear();
    for (const f of this.fluege) f.img.destroy();
    this.fluege = [];
  }
}
