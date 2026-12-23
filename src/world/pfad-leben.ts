// What lives on a fog path while the keeper walks it (docs/WEGE.md): someone at the wayside, lights, whispers, and the
// path's mood: something listens (stand still), the fog drifts over the stones (wait), or it follows on the way back
// (run). Rules and texts in src/game/wege.ts, numbers in src/game/wege-werte.ts. Everything here is seen coming and
// can be avoided; whoever is caught fights, and can always get away.
import Phaser from "phaser";
import type { RunState } from "../game/run.ts";
import { WEGE } from "../game/wege-werte.ts";
import { WEGE_TEXT, auftakt, begegnungAn, gabe, mitName, slotOffen, wegOf, type Slot } from "../game/wege.ts";
import { T, TILE, tileAt, type Karte, type Spot } from "./karte.ts";
import type { Bild } from "./kunst-wahl.ts";
import { DEPTH, type Lighting } from "./licht.ts";
import { funken } from "./stimmung.ts";
import "./wege.css";

type Kachel = { x: number; y: number };
export type PfadWelt = {
  scene: Phaser.Scene; karte: Karte; s: RunState; lighting: Lighting;
  /** Texture key of a picture (or the placeholder's). */
  bild(b: Bild): string;
  name(): string;
  toast(text: string, kind: "fog" | "voice" | "info" | "danger"): void;
  /** Something reaches the keeper at this tile: jolt, then the fight. */
  ueberfall(at: Kachel): void;
  begegnung(sp: Spot): void;
  /** Redraw the fog blanket after tiles changed. */
  decke(dauer: number): void;
  /** Stop walking to a clicked place (the keeper listens). */
  halt(): void;
  /** Co-op: the same path in the other half, while the other keeper walks it too, and whether this half follows its clock. */
  mit(): PfadLeben | null;
  folgt: boolean;
  /** Back on a path already begun: it does not introduce itself again. */
  still?: boolean;
};

type Band = { kacheln: readonly Kachel[]; bilder: Phaser.GameObjects.Image[]; t: number; zu: boolean };
const LICHT = { gelb: 0xf0c860, blau: 0x70b8f0 } as const;
const gleich = (a: Kachel, b: Kachel) => a.x === b.x && a.y === b.y;
const zwischen = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a);

/** Walking distance from the gate for every open tile (-1: fog). */
export function abstaende(k: Karte): Int32Array {
  const d = new Int32Array(k.w * k.h).fill(-1);
  const q = [k.start.y * k.w + k.start.x];
  d[q[0]!] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i]!, x = c % k.w, y = Math.floor(c / k.w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = (y + dy) * k.w + x + dx, t = tileAt(k, x + dx, y + dy);
      if ((t !== T.pfad && t !== T.ziel) || d[n] !== -1) continue;
      d[n] = d[c]! + 1;
      q.push(n);
    }
  }
  return d;
}

/** Texture of a fog lump (stimmung.ts). */
const ballen = (n: number) => `nebelballen-${n % 4}`;

export class PfadLeben {
  private dinge: Phaser.GameObjects.GameObject[] = [];
  private leute = new Map<Spot, Phaser.GameObjects.Image>();
  private baender: Band[] = [];
  private weite: Int32Array;
  private ruf: HTMLDivElement;
  /** The dark that closes in while something listens (its own layer: also there with simple graphics). */
  private dunkel: HTMLDivElement;
  private zuletzt: { x: number; y: number } | null = null;
  /** Horchen: seconds until the next change; "ruhe" walks, "warnung" stop now, "horcht" don't move. */
  private horch: { phase: "ruhe" | "warnung" | "horcht"; t: number } = { phase: "ruhe", t: 0 };
  private fluesterT = zwischen(WEGE.fluestern);
  /** The chase: how far from the gate the stones still hold (null: nothing follows yet). */
  private front: { weite: number; warte: number; schwaden: Map<number, Phaser.GameObjects.Image>; gemalt: number } | null = null;
  private lage;

  constructor(private w: PfadWelt) {
    const { karte: k, scene } = w;
    this.lage = wegOf(w.s)!;
    this.weite = abstaende(k);
    this.ruf = document.createElement("div");
    this.ruf.className = "pfadruf";
    this.ruf.setAttribute("role", "status");
    this.dunkel = document.createElement("div");
    this.dunkel.className = "pfaddunkel";
    document.getElementById("spiel")!.append(this.dunkel);
    document.body.append(this.ruf);
    for (const sp of k.spots) if (sp.kind === "begegnung") this.stelle(sp);
    this.horch.t = zwischen(WEGE.horchen.pause);
    if (this.lage.lage === "schwaden") (k.schwaden ?? []).forEach((kacheln, i) => {
      const bilder = kacheln.flatMap((p, j) => [0, 1].map((m) => this.merke(scene.add.image((p.x + 0.5 + (m - 0.5) * 1.6) * TILE, (p.y + 0.5) * TILE, ballen(i + j + m)).setAlpha(0).setDepth(DEPTH.fog + 1))));
      this.baender.push({ kacheln, bilder, t: WEGE.schwaden.offen * (0.4 + 0.6 * Math.random()), zu: false });
    });
    const mit = w.mit();
    if (mit) this.gleiche(mit);
    if (!w.still) scene.time.delayedCall(1500, () => { if (this.ruf.isConnected) w.toast(auftakt(this.lage).text, "fog"); });
  }

  get name() { return auftakt(this.lage).name; }

  private merke<O extends Phaser.GameObjects.GameObject>(o: O): O { this.dinge.push(o); return o; }

  /** Whoever or whatever waits at an encounter, and the light over a side arm. */
  private stelle(sp: Spot) {
    const { scene, lighting } = this.w, slot: Slot = { art: sp.art!, index: sp.index! };
    const b = begegnungAn(this.w.s, slot);
    if (!b) return;
    const offen = slotOffen(this.w.s, slot);
    const [a, f] = b.bild.split(":") as [Bild["a"], string];
    const x = (sp.x + 0.5) * TILE, y = (sp.y + 1) * TILE;
    // In a side arm the light lies: what waits there is not shown before the keeper stands in front of it
    if (offen || a !== "fig") {
      const img = this.merke(scene.add.image(x, y - (sp.art === "n" ? 6 : 0), this.w.bild({ a, f })).setOrigin(0.5, 1).setScale(0.5).setDepth(y - 1));
      if (!offen) img.setAlpha(0.55);
      if (b.wo === "luege") img.setVisible(false);
      this.leute.set(sp, img);
      if (a === "fig" && offen) scene.tweens.add({ targets: img, x: x + 0.6, duration: 1700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    }
    const farbe = sp.art === "n" ? this.lage.lichter[sp.index!] : undefined;
    if (farbe && offen) {
      lighting.add({ x, y: y - TILE, radius: 46, intensity: 0.8, color: LICHT[farbe], glowAlpha: 0.4, flicker: 0.5, active: () => slotOffen(this.w.s, slot) });
      // Seen through the fog from the way
      const glanz = this.merke(scene.add.image(x, y - TILE, "glow").setTint(LICHT[farbe]).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.dark + 1).setScale(0.7).setAlpha(0.75));
      scene.tweens.add({ targets: glanz, alpha: 0.4, scale: 0.55, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      glanz.setData("licht", sp);
    } else if (offen) lighting.add({ x, y: y - 6, radius: 26, intensity: 0.6, color: 0xb8d8c8, glowAlpha: 0.22, flicker: 0.3, active: () => slotOffen(this.w.s, slot) });
  }

  // ---------- Two keepers on one path (co-op, docs/KOOP.md): each half draws it, both see the same fog ----------

  /** Takes over the other half's drifting fog and chase. */
  private gleiche(mit: PfadLeben) {
    this.baender.forEach((b, i) => { const v = mit.baender[i]; if (v) { b.t = v.t; if (b.zu !== v.zu) this.schalte(b, v.zu); } });
    if (!mit.front) return;
    this.front ??= { weite: mit.front.weite, warte: mit.front.warte, schwaden: new Map(), gemalt: 0 };
    this.front.weite = mit.front.weite;
  }

  private schalte(b: Band, zu: boolean) {
    const k = this.w.karte;
    b.zu = zu;
    for (const p of b.kacheln) k.tiles[p.y * k.w + p.x] = zu ? T.nebel : T.pfad;
  }

  /** The keeper has met this one: people walk off into the fog, things stay behind. */
  erledigt(sp: Spot, beide = true) {
    const { scene } = this.w;
    if (beide) {
      const mit = this.w.mit(), dort = mit?.w.karte.spots.find((x) => x.kind === "begegnung" && x.art === sp.art && x.index === sp.index);
      if (dort) mit!.erledigt(dort, false);
    }
    const b = begegnungAn(this.w.s, { art: sp.art!, index: sp.index! });
    const img = this.leute.get(sp);
    if (img?.scene) {
      scene.tweens.killTweensOf(img);
      const mensch = b?.bild.startsWith("fig:") || b?.wo === "luege";
      scene.tweens.add({ targets: img, alpha: mensch ? 0 : 0.55, duration: 1400 });
    }
    for (const o of this.dinge) if (o.scene && o.getData("licht") === sp) { scene.tweens.killTweensOf(o); scene.tweens.add({ targets: o, alpha: 0, duration: 500 }); }
    if (beide && this.front) this.weiche(this.zuletzt ? this.kachel(this.zuletzt) : this.w.karte.start);
  }

  private kachel(p: { x: number; y: number }): Kachel { return { x: Math.floor(p.x / TILE), y: Math.floor((p.y - 3) / TILE) }; }
  private sage(text: string, art: "horcht" | "lauf" | "" = "") {
    this.ruf.textContent = text;
    this.ruf.className = `pfadruf ${art} ${text ? "da" : ""}`;
  }

  /** The destination is done: on some paths something now comes after the keeper. */
  rueckweg(beide = true) {
    if (beide) this.w.mit()?.rueckweg(false);
    if (this.lage.lage !== "folgt" || this.front) return;
    const ziel = this.w.karte.spots.find((x) => x.kind === "ziel")!;
    this.front = { weite: this.weite[ziel.y * this.w.karte.w + ziel.x]! + WEGE.folgt.vorsprung, warte: WEGE.folgt.wartet, schwaden: new Map(), gemalt: 0 };
  }

  /** Back at the gate with something behind: it turns around. */
  heim() { if (this.front) this.w.toast(WEGE_TEXT.entkommen, "fog"); }

  /** p: feet of the keeper in world units. Not called while a fight, a page or a pause holds the world. */
  update(dt: number, p: { x: number; y: number }) {
    const bewegt = !!this.zuletzt && Math.hypot(p.x - this.zuletzt.x, p.y - this.zuletzt.y) > 0.05;
    this.zuletzt = { x: p.x, y: p.y };
    const hier = this.kachel(p);
    for (const sp of this.w.karte.spots) {
      if (sp.kind !== "begegnung" || Math.max(Math.abs(sp.x - hier.x), Math.abs(sp.y - hier.y)) > 1 || !slotOffen(this.w.s, { art: sp.art!, index: sp.index! })) continue;
      this.ruhe();
      this.leute.get(sp)?.setVisible(true);
      this.w.halt();
      this.w.begegnung(sp);
      return;
    }
    const mit = this.w.folgt ? this.w.mit() : null;
    if (mit) this.gleiche(mit);
    if (this.lage.lage === "horchen") this.horchen(dt, bewegt, hier);
    if (this.baender.length) this.wehen(dt, hier);
    if (this.front) this.folgen(dt, hier);
    this.fluestern(dt, p);
  }

  // ---------- Something listens ----------

  private ruhe() { if (this.horch.phase !== "ruhe") { this.horch = { phase: "ruhe", t: zwischen(WEGE.horchen.pause) }; this.sage(""); this.dunkel.classList.remove("da"); } }

  private horchen(dt: number, bewegt: boolean, hier: Kachel) {
    const h = this.horch, H = WEGE.horchen;
    // It only comes for someone who walks, never right at the gate or the destination
    const w = this.weite[hier.y * this.w.karte.w + hier.x] ?? 0;
    const ziel = this.w.karte.center;
    if (h.phase === "ruhe" && (!bewegt || w < 4 || Math.abs(ziel.x - hier.x) + Math.abs(ziel.y - hier.y) < 4)) return;
    h.t -= dt;
    if (h.phase === "horcht" && bewegt) {
      this.ruhe();
      this.w.toast(WEGE_TEXT.ertappt, "danger");
      this.w.ueberfall(hier);
      return;
    }
    if (h.t > 0) return;
    if (h.phase === "ruhe") {
      this.horch = { phase: "warnung", t: H.warnung + H.gabe * gabe(this.w.s, "horchen") };
      this.w.halt();
      this.sage(WEGE_TEXT.horcht[Math.floor(Math.random() * WEGE_TEXT.horcht.length)]!, "horcht");
      this.dunkel.classList.add("da");
      this.augen(hier);
    } else if (h.phase === "warnung") this.horch = { phase: "horcht", t: H.dauer };
    else {
      this.ruhe();
      this.w.toast(WEGE_TEXT.vorbei[Math.floor(Math.random() * WEGE_TEXT.vorbei.length)]!, "fog");
    }
  }

  /** Pairs of eyes open around the keeper while it listens. */
  private augen(um: Kachel) {
    const { scene, karte: k } = this.w, dauer = (this.horch.t + WEGE.horchen.dauer) * 1000;
    const orte: Kachel[] = [];
    for (let i = 0; i < 40 && orte.length < 4; i++) {
      const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 3, o = { x: Math.round(um.x + Math.cos(a) * r), y: Math.round(um.y + Math.sin(a) * r * 0.7) };
      if (tileAt(k, o.x, o.y) === T.nebel && orte.every((q) => Math.abs(q.x - o.x) + Math.abs(q.y - o.y) > 2)) orte.push(o);
    }
    for (const o of orte) {
      const auge = (dx: number) => scene.add.image(dx, 0, "staub").setTint(0xe0705f).setScale(0.5, 0.36).setBlendMode(Phaser.BlendModes.ADD);
      const paar = this.merke(scene.add.container((o.x + 0.5) * TILE, (o.y + 0.5) * TILE, [auge(-3), auge(3)]).setDepth(DEPTH.dark + 1).setAlpha(0));
      scene.tweens.add({ targets: paar, alpha: 1, duration: 500, delay: Math.random() * 400 });
      scene.time.delayedCall(dauer, () => { if (paar.scene) scene.tweens.add({ targets: paar, scaleY: 0.05, alpha: 0, duration: 180, onComplete: () => paar.destroy() }); });
    }
  }

  // ---------- The fog drifts over the stones ----------

  private wehen(dt: number, hier: Kachel) {
    const S = WEGE.schwaden;
    for (const b of this.baender) {
      b.t -= dt;
      const nah = !b.zu && b.t < S.warnung;
      const soll = b.zu ? 0.95 : nah ? 0.25 + 0.45 * (1 - b.t / S.warnung) : 0.06;
      b.bilder.forEach((img, i) => { img.setAlpha(img.alpha + (soll - img.alpha) * Math.min(1, dt * 7)); img.setScale(0.7 + 0.3 * img.alpha + 0.03 * Math.sin(b.t * 3 + i)); });
      if (b.t > 0) continue;
      this.schalte(b, !b.zu);
      b.t = b.zu ? S.zu : S.offen;
    }
    for (const b of this.baender) {
      if (b.zu && b.kacheln.some((p) => gleich(p, hier))) { this.w.toast(WEGE_TEXT.schwadeZu, "danger"); this.w.ueberfall(hier); return; }
    }
  }

  // ---------- It follows ----------

  private folgen(dt: number, hier: Kachel) {
    const f = this.front!, k = this.w.karte;
    if (f.warte > 0) { f.warte -= dt; if (f.warte <= 0) { this.sage(WEGE_TEXT.verfolgt, "lauf"); this.w.scene.time.delayedCall(4200, () => { if (this.ruf.classList.contains("lauf")) this.sage(""); }); } return; }
    f.weite -= WEGE.folgt.tempo * dt;
    let neu = false;
    for (let i = 0; i < this.weite.length; i++) {
      if (this.weite[i]! <= f.weite || this.weite[i]! < 1 || f.schwaden.has(i)) continue;
      const x = i % k.w, y = Math.floor(i / k.w);
      k.tiles[i] = T.nebel;
      const img = this.w.scene.add.image((x + 0.5) * TILE, (y + 0.5) * TILE, ballen(i)).setScale(0.95).setAlpha(0).setDepth(DEPTH.fog + 1);
      this.w.scene.tweens.add({ targets: img, alpha: 0.9, duration: 450 });
      f.schwaden.set(i, this.merke(img));
      neu = true;
    }
    f.gemalt += dt;
    if (neu && f.gemalt > 0.9) { f.gemalt = 0; this.w.decke(700); }
    if ((this.weite[hier.y * k.w + hier.x] ?? -1) > f.weite) { this.w.toast(WEGE_TEXT.eingeholt, "danger"); this.w.ueberfall(hier); }
  }

  /** The chase falls back behind the keeper, and the stones between them hold again. */
  private weiche(hier: Kachel) {
    const f = this.front;
    if (!f || f.warte > 0) return;
    const weite = Math.max(f.weite, Math.max(0, this.weite[hier.y * this.w.karte.w + hier.x] ?? 0) + WEGE.folgt.zurueck);
    this.zurueck(weite);
    this.w.mit()?.zurueck(weite);
  }

  private zurueck(weite: number) {
    const f = this.front, k = this.w.karte;
    if (!f) return;
    f.weite = weite;
    const ziel = k.spots.find((x) => x.kind === "ziel")!;
    for (const [i, img] of f.schwaden) if (this.weite[i]! <= f.weite) { k.tiles[i] = i === (ziel.y - 1) * k.w + ziel.x ? T.ziel : T.pfad; img.destroy(); f.schwaden.delete(i); }
    this.w.decke(500);
  }

  /** After a fight at a tile: whatever came is driven off, or at least keeps its distance for a while. */
  nachKampf(at: Kachel, gewonnen: boolean, beide = true) {
    if (beide) this.w.mit()?.nachKampf(at, gewonnen, false);
    for (const b of this.baender) if (b.kacheln.some((p) => gleich(p, at))) {
      this.schalte(b, false);
      // Won: this band never closes again
      b.t = gewonnen ? Infinity : WEGE.schwaden.offen;
      if (gewonnen) for (const img of b.bilder) img.setVisible(false);
    }
    if (!beide) return;
    this.weiche(this.zuletzt ? this.kachel(this.zuletzt) : at);
    this.zuletzt = null;
  }

  // ---------- Whispers ----------

  private fluestern(dt: number, p: { x: number; y: number }) {
    this.fluesterT -= dt;
    if (this.fluesterT > 0) return;
    this.fluesterT = zwischen(WEGE.fluestern);
    const { scene, karte: k } = this.w;
    const seite = Math.random() < 0.5 ? -1 : 1, x = p.x + seite * (3 + Math.random() * 2) * TILE, y = p.y - (Math.random() * 3 - 1) * TILE;
    if (tileAt(k, Math.floor(x / TILE), Math.floor(y / TILE)) !== T.nebel) return;
    const satz = mitName(WEGE_TEXT.fluestern[Math.floor(Math.random() * WEGE_TEXT.fluestern.length)]!, this.w.name());
    const t = this.merke(scene.add.text(x, y, satz, { fontFamily: "\"Pixelify Sans\", Georgia, serif", fontSize: "8px", color: "#c4d6cc", stroke: "#060907", strokeThickness: 2, resolution: 4 }).setOrigin(0.5).setDepth(DEPTH.ui).setAlpha(0));
    scene.tweens.chain({ targets: t, tweens: [{ alpha: 0.85, y: y - 3, duration: 900 }, { alpha: 0.85, duration: 1100 }, { alpha: 0, y: y - 8, duration: 900 }], onComplete: () => t.destroy() });
  }

  /** Sparks where a keepsake or a win was found. */
  funkeln(sp: Spot) { funken(this.w.scene, (sp.x + 0.5) * TILE, sp.y * TILE, 0xe8d890, 14); }

  weg() {
    for (const o of this.dinge) if (o.scene) { this.w.scene.tweens.killTweensOf(o); o.destroy(); }
    this.dinge = [];
    this.ruf.remove();
    this.dunkel.remove();
  }
}
