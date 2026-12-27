// Night lighting. Lighting copied from Nebelakten (src/world/Lighting.js, via Forge src/welt/engine/Lighting.js) and
// ported to TypeScript, trimmed to what Letzthof needs: a screen-sized darkness texture with soft holes erased by each
// light, plus additive glows underneath. lichtLage follows Nebelakten's lichtPlan.js but reads the four phases of
// this game's clock (dawn, day, dusk, night) instead of Nebelakten's two halves.
// The darkness is a light map: the colour of the hour, coloured lights added to it, multiplied over the picture
// (schattierer.ts), so nights are blue instead of black and a lamp brings the colours back.
import Phaser from "phaser";
import { BALANCE } from "../game/balance.ts";
import { dayFraction } from "../game/clock.ts";
import { schattierer, type Schattierer } from "./schattierer.ts";

export const DEPTH = { glow: 2000, fog: 2100, dark: 2200, ui: 2300 };

export type Lage = { alpha: number; color: number; grad: number; radius: number; kraft: number; schimmer: number;
  /** Colour of the hour: 0x808080 leaves the picture as drawn, brighter lifts it, darker dims it. */
  licht: number;
  /** Rooms keep plain, almost white light without steps. */
  innen: boolean;
};
export type Light = {
  x: number; y: number; radius: number; intensity: number; color: number; glowAlpha: number; flicker: number;
  /** 0..1: how much the light only burns at night (windows). */
  nacht: number;
  follow?: { x: number; y: number }; offsetY: number; active: () => boolean; seed: number; glow: Phaser.GameObjects.Image;
};

const glatt = (t: number) => t * t * (3 - 2 * t);
export const mix = (a: number, b: number, k: number) => {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
export const LICHT_FARBEN = { nacht: 0x05070a, tag: 0x1a1d1a, daemmerung: 0x2a1820, nebel: 0x0e1612, sturm: 0x06080f };

/** The colour of the hour outdoors: cold rose at dawn, plain day, ember dusk, blue night. */
export const STUNDEN = { tag: 0x8a8880, morgen: 0x6a6478, abend: 0x7c5a50, nacht: 0x243454, neumond: 0x1a2640, vollmond: 0x3a4f76, pfadTag: 0x5f6966, pfadNacht: 0x43505f };
const WETTERLICHT: Record<string, [number, number]> = { rain: [0x5c6c72, 0.55], storm: [0x424e5c, 0.7], mist: [0x6e7a74, 0.5], frost: [0x68788a, 0.85] };

/** Outdoor light: `mond` 0 (new) to 1 (full), `morgens` whether the half light is dawn or dusk. */
export function stundenLicht(grad: number, weather: string, mond: number, morgens: boolean, pfad = false): number {
  if (pfad) return mix(STUNDEN.pfadTag, STUNDEN.pfadNacht, grad);
  const nacht = mond > 0.5 ? mix(STUNDEN.nacht, STUNDEN.vollmond, (mond - 0.5) * 2) : mix(STUNDEN.neumond, STUNDEN.nacht, mond * 2);
  let c = mix(STUNDEN.tag, nacht, grad);
  const halb = 1 - Math.abs(2 * grad - 1);
  c = mix(c, morgens ? STUNDEN.morgen : STUNDEN.abend, halb * 0.75);
  const w = WETTERLICHT[weather];
  return w ? mix(c, w[0], w[1] * (1 - grad)) : c;
}

/** Night degree 0 (full day) .. 1 (deep night), smooth across dawn and dusk. */
export function nachtGrad(time: number): number {
  const f = dayFraction(time);
  const [dawn, day, dusk] = BALANCE.phaseShares as readonly number[];
  const a = dawn!, b = a + day!, c = b + dusk!;
  if (f < a) return 1 - glatt(f / a);
  if (f < b) return 0;
  if (f < c) return glatt((f - b) / dusk!);
  return 1;
}

export function lichtLage(time: number, weather: string, fog: number, indoor = false): Lage {
  const grad = nachtGrad(time);
  // Indoors the room stays readable at night: candles and the bench light carry it (0.7 instead of 0.9)
  const nacht = indoor ? 0.7 : 0.9, tag = indoor ? 0.35 : 0.12;
  let alpha = tag + (nacht - tag) * grad + Math.min(0.12, fog * 0.012);
  if (weather === "storm" || weather === "rain") alpha += 0.05;
  if (weather === "mist") alpha += 0.04;
  alpha = Math.min(0.96, Math.max(0, alpha));
  let color = mix(LICHT_FARBEN.tag, LICHT_FARBEN.nacht, grad);
  const daemmer = 1 - Math.abs(2 * grad - 1);
  if (daemmer > 0) color = mix(color, LICHT_FARBEN.daemmerung, daemmer * 0.8);
  if (weather === "mist") color = mix(color, LICHT_FARBEN.nebel, 0.5);
  if (weather === "storm") color = mix(color, LICHT_FARBEN.sturm, 0.5);
  const misty = weather === "mist" || fog >= 6;
  return { alpha, color, grad, radius: misty ? 1.12 : 1, kraft: misty ? 0.85 : 1, schimmer: (misty ? 1.4 : 1) * (indoor ? 1 : 0.4 + 0.6 * grad),
    // (szene.ts refines the outdoor colour with the moon and the place)
    licht: indoor ? mix(0x808080, mix(0, color, 0.5), alpha) : stundenLicht(grad, weather, 0.5, dayFraction(time) < 0.3), innen: indoor };
}

export class Lighting {
  lights: Light[] = [];
  lage: Lage = { alpha: 0.88, color: 0x05070a, grad: 1, radius: 1, kraft: 1, schimmer: 1, licht: 0x808080, innen: false };
  private darkness: Phaser.GameObjects.RenderTexture;
  private size = { w: 0, h: 0 };
  private brush: Phaser.GameObjects.Image;
  private s: Schattierer | null;

  constructor(private scene: Phaser.Scene, size: { width: number; height: number }) {
    // In world space, sized to the camera's world view each frame (the camera is zoomed, so screen space would scale it).
    this.s = schattierer(scene);
    this.darkness = this.karte(Math.max(1, size.width), Math.max(1, size.height));
    this.brush = scene.make.image({ key: "light", add: false }).setOrigin(0.5).setBlendMode(this.s?.plus ?? Phaser.BlendModes.ADD);
  }

  private karte(w: number, h: number) {
    const rt = this.scene.add.renderTexture(0, 0, w, h).setOrigin(0, 0).setDepth(DEPTH.dark);
    if (this.s) rt.setPipeline("lichtstufen").setBlendMode(this.s.mal2);
    else rt.setBlendMode(Phaser.BlendModes.MULTIPLY);
    return rt;
  }

  resize(_width: number, _height: number) { /* follows the camera's world view in update() */ }

  add(opts: Partial<Light> & { x: number; y: number }): Light {
    const l = { radius: 60, intensity: 1, color: 0xffc070, glowAlpha: 0.22, flicker: 0, nacht: 0, offsetY: 0, active: () => true, seed: Math.random() * 1000, ...opts } as Light;
    l.glow = this.scene.add.image(l.x, l.y, "glow").setBlendMode(Phaser.BlendModes.ADD).setTint(l.color).setDepth(DEPTH.glow);
    this.lights.push(l);
    return l;
  }

  remove(l: Light) {
    const i = this.lights.indexOf(l);
    if (i >= 0) this.lights.splice(i, 1);
    l.glow.destroy();
  }

  clear() { for (const l of [...this.lights]) this.remove(l); }

  /** `einfach`: no steps in the light and no glows around the lamps (simple graphics, for weak machines). */
  update(time: number, einfach = false) {
    const view = this.scene.cameras.main.worldView;
    const L = this.lage;
    const vw = Math.ceil(view.width) + 2, vh = Math.ceil(view.height) + 2;
    if (this.size.w !== vw || this.size.h !== vh) {
      this.size = { w: vw, h: vh };
      this.darkness.destroy();
      this.darkness = this.karte(vw, vh);
    }
    const vx = Math.floor(view.x), vy = Math.floor(view.y);
    this.darkness.setPosition(vx, vy);
    // Without the "times two" blend a plain multiply has to do: twice as bright, nothing above the drawing itself
    this.darkness.clear().fill(this.s ? L.licht : mix(0, 0xffffff, Math.min(1, ((L.licht >> 8) & 255) / 128)), 1);
    if (this.s) {
      const art = einfach || L.innen ? "MultiPipeline" : "lichtstufen";
      if (this.darkness.pipeline?.name !== art) this.darkness.setPipeline(art);
    }
    if (this.s) { this.s.licht.feld = [vw, vh]; this.s.licht.versatz = [vx & 1023, vy & 1023]; this.s.licht.stufen = L.innen ? 0 : 12; this.s.licht.grund = L.licht; }
    // How much a light adds: up to full colour indoors, well above it outdoors (the dark is deeper there)
    const hell = (((L.licht >> 16) & 255) + ((L.licht >> 8) & 255) + (L.licht & 255)) / 765;
    const zugabe = Math.max(0, (L.innen ? 0.5 : 0.8) - hell);
    let batch = false;
    for (const l of this.lights) {
      if (l.follow) { l.x = l.follow.x; l.y = l.follow.y + l.offsetY; }
      const k = l.nacht ? 1 - l.nacht * (1 - L.grad) : 1;
      const r = l.radius * L.radius;
      const off = l.x + r * 1.3 < view.x || l.x - r * 1.3 > view.right || l.y + r * 1.3 < view.y || l.y - r * 1.3 > view.bottom;
      const on = k > 0.02 && !off && l.active();
      l.glow.setVisible(on && !einfach);
      if (!on) continue;
      const f = l.flicker ? 1 - l.flicker * (0.5 + 0.5 * Math.sin(time * 0.011 + l.seed) * Math.sin(time * 0.0037 + l.seed * 3)) : 1;
      const rr = r * (0.96 + 0.04 * f);
      l.glow.setPosition(l.x, l.y).setScale((rr * 1.3) / 32).setAlpha(Math.min(1, l.glowAlpha * f * L.schimmer * k));
      if (zugabe <= 0.01) continue;
      if (!batch) { batch = true; this.darkness.beginDraw(); }
      this.brush.setScale((rr * 2) / 128).setAlpha(Math.min(1, l.intensity * f * L.kraft * k * zugabe)).setTint(mix(0xffffff, l.color, L.innen ? 0.25 : 0.7));
      this.darkness.batchDraw(this.brush, l.x - vx, l.y - vy);
    }
    if (batch) this.darkness.endDraw();
  }
}
