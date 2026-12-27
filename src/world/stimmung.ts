// Atmosphere and game feel of the walkable world: a soft fog blanket that follows the fog tiles (instead of square
// blocks), slowly drifting mist, footstep dust, night motes, a screen vignette, a place-name banner, sparks and a
// pulsing mark under the place you can use. Pure looks: nothing here changes the rules.
import Phaser from "phaser";
import "./stimmung.css";
import { DEPTH } from "./licht.ts";
import { TILE, type Karte } from "./karte.ts";
import { schattierer } from "./schattierer.ts";

/** Pale grey-green of the fog ("das Vergessene"). */
export const NEBEL_FARBE = 0x9aaaa2;
/** Canvas pixels per tile of the fog blanket (low, then smoothed: soft edges for free). */
const PRO_KACHEL = 4;
/** How far the blanket reaches past the map edge, in tiles (the camera may look up to 4 tiles beyond). */
const RAND = 8;

let nextKey = 0;

/**
 * Graphics level. "voll" = everything; "einfach" = no drifting mist, fewer motes, no screen rim, no footstep dust,
 * slower grass. Chosen by the player (F) or, until they choose, by measuring the frame rate in the first seconds.
 */
export const GRAFIK = {
  stufe: ((): "voll" | "einfach" => {
    const url = new URLSearchParams(location.search).get("grafik");
    if (url === "einfach" || url === "voll") return url;
    const s = localStorage.getItem("lw-grafik");
    return s === "einfach" ? "einfach" : "voll";
  })(),
  /** The player chose (or the URL did): no automatic switching. */
  fest: new URLSearchParams(location.search).has("grafik") || localStorage.getItem("lw-grafik") !== null,
  get einfach() { return this.stufe === "einfach"; },
  setze(stufe: "voll" | "einfach", fest: boolean) {
    this.stufe = stufe;
    if (fest) { this.fest = true; localStorage.setItem("lw-grafik", stufe); }
  },
};

/** Live short-lived particles (sparks, dust): capped so a burst never piles up. */
let teilchen = 0;
const MAX_TEILCHEN = 90;

/** Small textures made once per scene: a tileable mist, a dust speck, a spark. */
export function stimmungsTexturen(scene: Phaser.Scene) {
  if (!scene.textures.exists("dunst")) {
    const c = rauschen(128, 1234);
    scene.textures.addCanvas("dunst", c)!.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  if (!scene.textures.exists("nebelrauschen")) scene.textures.addCanvas("nebelrauschen", rauschen(128, 77, true))!.setFilter(Phaser.Textures.FilterMode.LINEAR);
  for (let v = 0; v < 4; v++) if (!scene.textures.exists(`nebelballen-${v}`)) scene.textures.addCanvas(`nebelballen-${v}`, ballen(48, 301 + v));
  if (!scene.textures.exists("staub")) {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    const ctx = c.getContext("2d")!;
    const gr = ctx.createRadialGradient(4, 4, 0, 4, 4, 4);
    gr.addColorStop(0, "rgba(255,255,255,0.9)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 8, 8);
    scene.textures.addCanvas("staub", c)!.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  if (!scene.textures.exists("funke")) {
    const c = document.createElement("canvas");
    c.width = c.height = 3;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(1, 0, 1, 3);
    ctx.fillRect(0, 1, 3, 1);
    scene.textures.addCanvas("funke", c);
  }
}

/** Tileable smooth value noise (a few octaves): white with alpha for the drifting mist, or plain grey for the fog shader. */
function rauschen(size: number, seed: number, grau = false): HTMLCanvasElement {
  const rnd = new Phaser.Math.RandomDataGenerator([String(seed)]);
  const octave = (cells: number) => {
    const g = Array.from({ length: cells * cells }, () => rnd.frac());
    const at = (x: number, y: number) => g[((y + cells) % cells) * cells + ((x + cells) % cells)]!;
    return (u: number, v: number) => {
      const x = u * cells, y = v * cells, x0 = Math.floor(x), y0 = Math.floor(y);
      const fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      return a + (b - a) * sy;
    };
  };
  const os = [octave(4), octave(8), octave(16)];
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const n = os[0]!(u, v) * 0.55 + os[1]!(u, v) * 0.3 + os[2]!(u, v) * 0.15;
    const a = Math.max(0, Math.min(1, (n - 0.38) * 2.2));
    const i = (y * size + x) * 4;
    if (grau) { img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(Math.max(0, Math.min(1, (n - 0.5) * 1.9 + 0.5)) * 255); img.data[i + 3] = 255; continue; }
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(a * a * 255);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** A lump of fog that lies on single tiles (it drifts over a path, or follows): dithered like the shader's fog. */
function ballen(size: number, seed: number): HTMLCanvasElement {
  const c = rauschen(size, seed, true), ctx = c.getContext("2d")!, img = ctx.getImageData(0, 0, size, size);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, n = img.data[i]! / 255;
    const r = Math.hypot(x + 0.5 - size / 2, (y + 0.5 - size / 2) * 1.15) / (size / 2);
    const korn = (BAYER[(y % 4) * 4 + (x % 4)]! + 0.5) / 16;
    const dichte = Math.max(0, Math.min(1, (1 - r) * 2.1 - 0.15 + (n - 0.5) * 0.7));
    const hell = Math.floor(n * 4 + korn) / 4;
    img.data[i] = 88 + hell * 42; img.data[i + 1] = 114 + hell * 44; img.data[i + 2] = 110 + hell * 40;
    img.data[i + 3] = Math.floor(dichte * 5 + korn) / 5 * 235;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * The fog blanket: one soft image over the whole map. `dichte(x, y)` says how thick the fog is on a tile (0..1);
 * outside the map it is `aussen`. Rebuilt whenever the fog moves (village level, a cleared path tile).
 */
export class NebelDecke {
  private img?: Phaser.GameObjects.Container;
  private keys: string[] = [];
  private farbe = 0xffffff;
  /** Finishes a running cross-fade at once (the old blanket goes). */
  private räumAuf?: () => void;

  constructor(private scene: Phaser.Scene) {}

  /** Lets the fog drift; `dunst` (0..1) is a thin mist over everything (misty days, the fog paths). */
  treibe(time: number, dunst: number) {
    const s = schattierer(this.scene);
    if (!s) return;
    this.zeichenart();
    s.nebel.zeit = GRAFIK.einfach ? 0 : Math.floor(time / 90) * 0.09; // about eleven steps a second, like a drawn loop
    s.nebel.dunst = dunst;
  }

  /** Simple graphics: the blanket as a plain picture, without the shader (F may switch at any time). */
  private zeichenart() {
    const bild = this.img?.list[0] as Phaser.GameObjects.Image | undefined, art = GRAFIK.einfach ? "MultiPipeline" : "nebel";
    if (bild && bild.pipeline?.name !== art) bild.setPipeline(art);
  }

  /** At night the fog does not glow: it sinks toward green-black and shows only where a light falls on it. */
  nacht(grad: number) {
    const f = nachtFarbe(grad);
    if (f === this.farbe) return;
    this.farbe = f;
    (this.img?.list[0] as Phaser.GameObjects.Image | undefined)?.setTint(f);
  }

  zeichne(k: Karte, dichte: (x: number, y: number) => number, aussen = 1, dauer = 0) {
    const w = (k.w + RAND * 2) * PRO_KACHEL, h = (k.h + RAND * 2) * PRO_KACHEL;
    const roh = document.createElement("canvas");
    roh.width = k.w + RAND * 2; roh.height = k.h + RAND * 2;
    const rctx = roh.getContext("2d")!;
    const data = rctx.createImageData(roh.width, roh.height);
    for (let y = -RAND; y < k.h + RAND; y++) for (let x = -RAND; x < k.w + RAND; x++) {
      const inside = x >= 0 && y >= 0 && x < k.w && y < k.h;
      const d = Math.max(0, Math.min(1, inside ? dichte(x, y) : Math.max(aussen, dichte(x, y))));
      const i = ((y + RAND) * roh.width + (x + RAND)) * 4;
      data.data[i] = 154; data.data[i + 1] = 170; data.data[i + 2] = 162;
      data.data[i + 3] = Math.round(d * 255);
    }
    rctx.putImageData(data, 0, 0);
    // Scale up smoothly and blur once more: the fog creeps in soft tongues instead of tiles
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.filter = `blur(${PRO_KACHEL * 0.9}px)`;
    ctx.drawImage(roh, 0, 0, w, h);
    const alt = this.img, altKeys = this.keys;
    const key = `nebeldecke-${nextKey++}`;
    this.keys = [key];
    this.scene.textures.addCanvas(key, c)!.setFilter(Phaser.Textures.FilterMode.LINEAR);
    const s = schattierer(this.scene);
    // One image (cut into pieces, the linear filter shows seams); in a container so the cross-fade has one target
    const bild = this.scene.add.image(0, 0, key).setOrigin(0).setScale(TILE / PRO_KACHEL).setTint(this.farbe);
    if (s) { if (!GRAFIK.einfach) bild.setPipeline("nebel"); s.nebel.feld = [(k.w + RAND * 2) * TILE, (k.h + RAND * 2) * TILE]; }
    const grp = this.scene.add.container(-RAND * TILE, -RAND * TILE, [bild]).setDepth(DEPTH.fog - 1);
    this.img = grp;
    this.räumAuf?.();
    const fort = () => { this.räumAuf = undefined; alt?.destroy(); for (const k of altKeys) if (this.scene.textures.exists(k)) this.scene.textures.remove(k); };
    // The fog creeps: the new blanket fades in over the old one (dauer 0 = at once, e.g. a new map)
    if (alt?.visible && dauer > 0) {
      this.räumAuf = fort;
      grp.setAlpha(0);
      this.scene.tweens.add({ targets: grp, alpha: 1, duration: dauer, ease: "Sine.easeInOut", onComplete: () => { if (this.räumAuf === fort) fort(); } });
    } else fort();
  }

  weg() { this.img?.setVisible(false); }

  /** Forget the old blanket on a map change, so the next one appears at once. */
  neu() { this.räumAuf?.(); this.img?.setVisible(false); }

  /** Whether the shader draws the fog (then the extra mist layer is not needed). */
  get gezeichnet() { return schattierer(this.scene) !== null; }
}

/** Tint for fog at night grade 0..1: white by day, a little over half as bright at deep night (stepped, so tint changes are rare). */
export function nachtFarbe(grad: number) {
  const g = Math.round(Math.max(0, Math.min(1, grad)) * 20) / 20;
  const r = Math.round(255 - g * 120), gg = Math.round(255 - g * 108), b = Math.round(255 - g * 112);
  return (r << 16) | (gg << 8) | b;
}

/** Two layers of slowly drifting mist across the view. Thickness 0 hides them. */
export class Dunst {
  private lagen: Phaser.GameObjects.TileSprite[] = [];

  constructor(private scene: Phaser.Scene) {
    // One layer: a full-screen layer costs fill rate on weak graphics chips
    for (const [i, a] of [[0, 1]] as const) {
      const t = scene.add.tileSprite(0, 0, 64, 64, "dunst").setOrigin(0).setDepth(DEPTH.fog + 1 + i).setTint(NEBEL_FARBE).setAlpha(0);
      t.setData("k", a);
      this.lagen.push(t);
    }
  }

  update(time: number, dicke: number, nacht = 0) {
    const v = this.scene.cameras.main.worldView, n = nachtFarbe(nacht);
    const mul = (sh: number) => Math.round((((NEBEL_FARBE >> sh) & 255) * ((n >> sh) & 255)) / 255) << sh;
    const farbe = mul(16) | mul(8) | mul(0);
    this.lagen.forEach((t, i) => {
      if (dicke <= 0.01 || !v.width || GRAFIK.einfach) { t.setVisible(false); return; }
      if (t.tintTopLeft !== farbe) t.setTint(farbe);
      t.setVisible(true).setPosition(v.x - 2, v.y - 2).setSize(v.width + 4, v.height + 4);
      const sc = i ? 0.75 : 1.25; // the far layer is larger and slower
      t.setTileScale(sc);
      // The tile pattern stays put in the world (parallax a little), and drifts with the wind
      t.tilePositionX = (v.x * (i ? 0.85 : 1) + time * (i ? 0.004 : 0.007)) / sc;
      t.tilePositionY = (v.y * (i ? 0.85 : 1) + Math.sin(time * 0.0002 + i) * 6) / sc;
      t.setAlpha(dicke * (t.getData("k") as number) * (0.85 + 0.15 * Math.sin(time * 0.0007 + i * 2)));
    });
  }
}

type Teil = { img: Phaser.GameObjects.Image; x: number; y: number; ph: number; sp: number };

/** Night motes: fireflies in Letzthof, pale will-o'-wisps on the fog path. */
export class Irrlichter {
  private teile: Teil[] = [];
  private art: string = "";
  /** Where motes may be seen (the workshop room); null = anywhere. */
  feld: Phaser.Geom.Rectangle | null = null;

  constructor(private scene: Phaser.Scene) {}

  update(time: number, dt: number, art: "dorf" | "pfad" | "werkstatt" | "keine", nacht: number, ziel?: { x: number; y: number }) {
    const key = art + GRAFIK.stufe;
    if (key !== this.art) {
      this.art = key;
      for (const t of this.teile) t.img.destroy();
      this.teile = [];
      if (art === "keine") return;
      const n = Math.ceil((art === "pfad" ? 9 : art === "werkstatt" ? 12 : 16) / (GRAFIK.einfach ? 3 : 1));
      const v = this.scene.cameras.main.worldView;
      for (let i = 0; i < n; i++) {
        const img = this.scene.add.image(0, 0, "staub").setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.dark + 1).setTint(art === "pfad" ? 0xc8e8d8 : art === "werkstatt" ? 0xf0e0c0 : 0xd8e070);
        this.teile.push({ img, x: v.x + Math.random() * Math.max(320, v.width), y: v.y + Math.random() * Math.max(200, v.height), ph: Math.random() * 6, sp: 0.5 + Math.random() });
      }
    }
    if (art === "keine") return;
    const v = this.scene.cameras.main.worldView;
    // Fireflies only at night; the wisps on the path are always there, brighter in the dark
    // Dust in the workshop floats in the daylight from the windows
    const sicht = art === "pfad" ? 0.35 + 0.65 * nacht : art === "werkstatt" ? 0.15 + 0.35 * (1 - nacht) : Math.max(0, nacht * 1.4 - 0.4);
    for (const t of this.teile) {
      t.x += Math.sin(time * 0.0006 * t.sp + t.ph) * 8 * dt;
      const k = art === "werkstatt" ? 0.35 : 1;
      t.x -= Math.sin(time * 0.0006 * t.sp + t.ph) * 8 * dt * (1 - k);
      t.y += Math.cos(time * 0.0005 * t.sp + t.ph * 2) * 6 * dt * k - (art === "dorf" ? 2 * dt : 0);
      // Wisps drift towards the keeper, slowly, and shy away when close
      if (art === "pfad" && ziel) {
        const dx = ziel.x - t.x, dy = ziel.y - 10 - t.y, d = Math.hypot(dx, dy) || 1;
        const k = d > 40 ? 3 : -6;
        t.x += (dx / d) * k * dt; t.y += (dy / d) * k * dt;
      }
      const r = this.feld ?? v, m = this.feld ? 0 : 30;
      if (r.width && (t.x < r.x - m || t.x > r.right + m || t.y < r.y - m || t.y > r.bottom + m)) {
        t.x = r.x + Math.random() * r.width; t.y = r.y + Math.random() * r.height;
      }
      const blink = 0.5 + 0.5 * Math.sin(time * 0.002 * t.sp + t.ph * 5);
      const sc = art === "pfad" ? 0.9 + blink * 0.4 : art === "werkstatt" ? 0.25 + blink * 0.1 : 0.45 + blink * 0.25;
      t.img.setPosition(t.x, t.y).setScale(sc).setAlpha(sicht * (art === "pfad" ? 0.25 + 0.35 * blink : art === "werkstatt" ? 0.4 + 0.4 * blink : blink * 0.9));
    }
  }
}

/** A small dust puff at the feet (walking), pale fog curls on the path. */
export function staub(scene: Phaser.Scene, x: number, y: number, nebel: boolean) {
  if (GRAFIK.einfach || teilchen >= MAX_TEILCHEN) return;
  teilchen++;
  const img = scene.add.image(x + Phaser.Math.Between(-2, 2), y - 1, "staub").setDepth(y - 1).setTint(nebel ? 0xb8c8c0 : 0x8a7a62).setAlpha(nebel ? 0.45 : 0.35).setScale(0.5);
  scene.tweens.add({ targets: img, y: y - 5, scale: nebel ? 1.6 : 1.1, alpha: 0, duration: nebel ? 700 : 420, ease: "Quad.easeOut", onComplete: () => { img.destroy(); teilchen--; } });
}

/** A burst of sparks (a find picked up, a lamp catching fire). */
export function funken(scene: Phaser.Scene, x: number, y: number, farbe: number, n = 10) {
  if (GRAFIK.einfach) n = Math.ceil(n / 2);
  n = Math.min(n, MAX_TEILCHEN - teilchen);
  for (let i = 0; i < n; i++) {
    teilchen++;
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, r = 8 + Math.random() * 10;
    const img = scene.add.image(x, y, "funke").setDepth(DEPTH.dark + 3).setTint(farbe).setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({ targets: img, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r - 6, alpha: 0, duration: 450 + Math.random() * 300, ease: "Cubic.easeOut", onComplete: () => { img.destroy(); teilchen--; } });
  }
}

/** The soft pulsing mark on the ground under what E would use. */
export class Hinweis {
  private img: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene) {
    this.img = scene.add.image(0, 0, "glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xb8e0b0).setDepth(DEPTH.glow + 1).setVisible(false);
  }

  zeige(at: { x: number; y: number } | null, time: number) {
    if (!at) { this.img.setVisible(false); return; }
    const p = 0.5 + 0.5 * Math.sin(time * 0.005);
    this.img.setVisible(true).setPosition(at.x, at.y).setScale(0.32 + p * 0.06, 0.16 + p * 0.03).setAlpha(0.35 + p * 0.25);
  }
}

/** Screen overlay in the page (not the canvas): vignette, a red pulse when the fog bites, the place-name banner. */
export class Bildrand {
  private rand: HTMLDivElement;
  private banner: HTMLDivElement;
  private bannerTimer = 0;

  constructor(parent: HTMLElement) {
    this.rand = document.createElement("div");
    this.rand.className = "bildrand";
    this.banner = document.createElement("div");
    this.banner.className = "ortsbanner";
    this.banner.setAttribute("aria-live", "polite");
    parent.append(this.rand, this.banner);
  }

  /** "dorf" | "werkstatt" | "pfad", plus how dark it is and how close the fog is (0..1). */
  lage(ort: string, nacht: number, nebelnah: number) {
    this.rand.hidden = GRAFIK.einfach;
    this.rand.dataset.ort = ort;
    this.rand.style.setProperty("--nacht", nacht.toFixed(2));
    this.rand.style.setProperty("--nebelnah", nebelnah.toFixed(2));
    this.rand.classList.toggle("nah", nebelnah > 0.02 || ort === "pfad");
  }

  biss() {
    this.rand.classList.remove("biss");
    void this.rand.offsetWidth;
    this.rand.classList.add("biss");
  }

  ort(titel: string, unter = "") {
    this.banner.replaceChildren();
    const h = document.createElement("strong");
    h.textContent = titel;
    this.banner.append(h);
    if (unter) { const s = document.createElement("span"); s.textContent = unter; this.banner.append(s); }
    this.banner.classList.remove("zeigen");
    void this.banner.offsetWidth;
    this.banner.classList.add("zeigen");
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove("zeigen"), 2600);
  }
}

/**
 * Eyes in the fog: now and then, in the dark, a pair of pale eyes opens at the fog's edge, blinks, and is gone.
 * Nothing comes of it. `wo()` picks a spot in the fog near the view (or null when there is none).
 */
export class Augen {
  private paar?: Phaser.GameObjects.Container;
  private next = 0;

  constructor(private scene: Phaser.Scene) {}

  update(time: number, dunkel: number, wo: () => { x: number; y: number } | null) {
    if (this.paar || time < this.next) return;
    this.next = time + 9000 + Math.random() * 16000;
    if (dunkel < 0.45 || Math.random() < 0.3) return;
    const at = wo();
    if (!at) return;
    const farbe = Math.random() < 0.2 ? 0xe0705f : 0xd8e8d0;
    const auge = (dx: number) => this.scene.add.image(dx, 0, "staub").setTint(farbe).setScale(0.42, 0.3).setBlendMode(Phaser.BlendModes.ADD);
    const paar = this.scene.add.container(at.x, at.y, [auge(-2.6), auge(2.6)]).setDepth(DEPTH.dark + 1).setAlpha(0);
    this.paar = paar;
    const blink = () => this.scene.tweens.add({ targets: paar, scaleY: 0.1, duration: 70, yoyo: true });
    this.scene.tweens.chain({
      targets: paar,
      tweens: [
        { alpha: 0.9, duration: 900, ease: "Sine.easeIn" },
        { alpha: 0.9, duration: 1400, onStart: () => this.scene.time.delayedCall(700, blink) },
        { alpha: 0, duration: 260, ease: "Sine.easeOut" },
      ],
      onComplete: () => { paar.destroy(); this.paar = undefined; },
    });
  }

  weg() { this.paar?.destroy(); this.paar = undefined; }
}

/** What the keeper just got (gathered, harvested, brewed, bought) rises over their head: icon, amount, name. DOM, so the
 *  pixel icons stay sharp. Only gains are shown, a few at a time, the rest summed up. */
export class Fundflug {
  private alt: Map<string, number> | null = null;
  private schlange: { key: string; n: number; name: string; art: "mat" | "trank" | "muenze" }[] = [];
  private naechste = 0;
  constructor(private parent: HTMLElement, private bild: (key: string) => Element) {}

  /** Forget the last count (new world loaded): the next look takes it as given. */
  vergiss() { this.alt = null; this.schlange = []; }

  /** Compare with the last look; gains join the queue. */
  sieh(jetzt: Map<string, number>, name: (key: string) => string) {
    const alt = this.alt;
    this.alt = jetzt;
    if (!alt) return;
    for (const [k, n] of jetzt) {
      const d = n - (alt.get(k) ?? 0);
      if (d <= 0) continue;
      const art = k === "@muenzen" ? "muenze" : k === "@traenke" ? "trank" : "mat";
      const da = this.schlange.find((x) => x.key === k);
      if (da) da.n += d; else this.schlange.push({ key: k, n: d, name: name(k), art });
    }
  }

  /** Let the next one rise over the screen point (x, y), at most one every 0.42 s. */
  update(time: number, wo: () => { x: number; y: number } | null) {
    if (!this.schlange.length || time < this.naechste) return;
    const p = wo();
    if (!p) { this.schlange = []; return; }
    const f = this.schlange.shift()!;
    this.naechste = time + 420;
    const el = document.createElement("div");
    el.className = `fundflug ${f.art}`;
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.setAttribute("aria-hidden", "true");
    const key = f.art === "muenze" ? "ui:coin" : f.art === "trank" ? "ui:flask" : `mat:${f.key}`;
    el.append(this.bild(key));
    const t = document.createElement("span");
    t.textContent = f.art === "muenze" ? `+${f.n}` : `+${f.n} ${f.name}`;
    el.append(t);
    this.parent.append(el);
    window.setTimeout(() => el.remove(), 1700);
  }
}

/** A few grey puffs rise and spread (a flame dies, a house goes dark). */
export function rauch(scene: Phaser.Scene, x: number, y: number, n = 6, farbe = 0x8a948e) {
  if (GRAFIK.einfach) n = Math.ceil(n / 2);
  n = Math.min(n, MAX_TEILCHEN - teilchen);
  for (let i = 0; i < n; i++) {
    teilchen++;
    const img = scene.add.image(x + Phaser.Math.Between(-3, 3), y, "staub").setDepth(DEPTH.dark + 1).setTint(farbe).setAlpha(0).setScale(0.4);
    scene.tweens.add({
      targets: img, delay: i * 90, duration: 1600 + Math.random() * 600, ease: "Sine.easeOut",
      y: y - 18 - Math.random() * 14, x: img.x + Phaser.Math.Between(-6, 6), scale: 1.3 + Math.random() * 0.5,
      alpha: { from: 0.55, to: 0 },
      onComplete: () => { img.destroy(); teilchen--; },
    });
  }
}
