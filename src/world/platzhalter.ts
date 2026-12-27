// Code-generated placeholder art (Seb 2026-12-19: placeholders only for now, easy to swap; areas must look new, not like
// Nebelakten). Real art replaces only this file: the scene knows texture keys ('kachel-<id>', 'hüter', 'leute-<n>',
// 'laterne', 'laterne-an', 'light', 'glow', 'nebel-a', 'nebel-b', 'fund').
// Palette: peat, moss, ochre and slate. Wet, low, northern; no cobblestones, no gaslight city.
import Phaser from "phaser";
import { T, TILE } from "./karte.ts";

const RES = 2; // drawn at double resolution
const S = TILE * RES;

type Paint = (c: CanvasRenderingContext2D, r: () => number) => void;
const base = (col: string): Paint => (c) => { c.fillStyle = col; c.fillRect(0, 0, S, S); };
const speckle = (col: string, n: number, size = 2): Paint => (c, r) => { c.fillStyle = col; for (let i = 0; i < n; i++) c.fillRect(Math.floor(r() * S), Math.floor(r() * S), size, size); };

const TILES: Record<number, Paint[]> = {
  [T.gras]: [base("#2f3a2a"), speckle("#3a4733", 18), speckle("#26301f", 10)],
  [T.weg]: [base("#4d4231"), speckle("#5a4d39", 14), speckle("#3e3427", 12)],
  [T.mauer]: [base("#4b4640"), (c) => { c.fillStyle = "#3a3632"; for (let y = 0; y < S; y += 8) c.fillRect(0, y, S, 1); c.fillStyle = "#57514a"; c.fillRect(4, 10, 8, 6); c.fillRect(20, 2, 8, 5); }],
  [T.dach]: [base("#5a2f28"), (c) => { c.fillStyle = "#4a2620"; for (let y = 2; y < S; y += 6) c.fillRect(0, y, S, 2); }],
  [T.tuer]: [base("#4b4640"), (c) => { c.fillStyle = "#2a1d14"; c.fillRect(8, 4, 16, S - 4); c.fillStyle = "#c79b45"; c.fillRect(20, 18, 2, 2); }],
  [T.beet]: [base("#2b2119"), (c) => { c.fillStyle = "#3a2c20"; for (let y = 3; y < S; y += 8) c.fillRect(2, y, S - 4, 3); }],
  [T.brunnen]: [base("#2f3a2a"), (c) => { c.fillStyle = "#5c5a55"; c.beginPath(); c.arc(S / 2, S / 2, 13, 0, 7); c.fill(); c.fillStyle = "#0d1b22"; c.beginPath(); c.arc(S / 2, S / 2, 8, 0, 7); c.fill(); }],
  [T.zaun]: [base("#2f3a2a"), (c) => { c.fillStyle = "#5b4a35"; c.fillRect(0, 12, S, 3); c.fillRect(0, 20, S, 3); for (let x = 2; x < S; x += 10) c.fillRect(x, 6, 3, 22); }],
  [T.baum]: [base("#2a3325"), (c, r) => { c.fillStyle = "#1a2418"; c.beginPath(); c.arc(S / 2 + (r() - 0.5) * 6, S / 2, 13, 0, 7); c.fill(); c.fillStyle = "#223020"; c.beginPath(); c.arc(S / 2 - 3, S / 2 - 4, 7, 0, 7); c.fill(); }],
  [T.kapelle]: [base("#3e4048"), (c) => { c.fillStyle = "#2f3038"; for (let x = 0; x < S; x += 8) c.fillRect(x, 0, 1, S); c.fillStyle = "#6b6f7a"; c.fillRect(14, 6, 4, 14); c.fillRect(9, 10, 14, 4); }],
  [T.nebel]: [base("#1b201e"), speckle("#232927", 16, 3)],
  [T.pfad]: [base("#3f3a2f"), speckle("#4b4538", 10), (c) => { c.fillStyle = "#57503f"; c.fillRect(6, 8, 7, 5); c.fillRect(18, 20, 8, 5); }],
  [T.ziel]: [base("#3f3a2f"), (c) => { c.fillStyle = "#6a6458"; c.fillRect(10, 4, 12, 24); c.fillStyle = "#8b8270"; c.fillRect(12, 6, 8, 3); }],
  [T.stein]: [base("#1b201e"), (c) => { c.fillStyle = "#4e4d48"; c.beginPath(); c.arc(S / 2, S / 2 + 3, 9, 0, 7); c.fill(); }],
  [T.werkbank]: [base("#4d4231"), (c) => { c.fillStyle = "#6a4b2c"; c.fillRect(2, 10, S - 4, 12); }],
  [T.wasser]: [base("#13252b"), speckle("#1d3640", 10, 3)],
  [T.dielen]: [base("#3a2e22"), (c) => { c.fillStyle = "#2e241a"; for (let y = 7; y < S; y += 8) c.fillRect(0, y, S, 1); c.fillRect(11, 0, 1, 8); c.fillRect(23, 8, 1, 8); c.fillRect(5, 16, 1, 8); c.fillRect(19, 24, 1, 8); }],
  [T.feuer]: [base("#2a2622"), (c) => { c.fillStyle = "#4b4640"; c.fillRect(2, 6, S - 4, S - 8); c.fillStyle = "#151210"; c.fillRect(7, 12, S - 14, S - 16); c.fillStyle = "#c8612a"; c.fillRect(11, 20, 10, 6); c.fillStyle = "#e8a040"; c.fillRect(14, 18, 4, 5); }],
  [T.regal]: [base("#3a2e22"), (c) => { c.fillStyle = "#5a4330"; c.fillRect(3, 0, S - 6, S); c.fillStyle = "#2a2018"; for (let y = 4; y < S; y += 10) c.fillRect(5, y, S - 10, 6); c.fillStyle = "#6a8a70"; c.fillRect(8, 5, 4, 5); c.fillStyle = "#8a6a40"; c.fillRect(16, 15, 5, 5); c.fillStyle = "#7a7088"; c.fillRect(10, 25, 4, 5); }],
  [T.kessel]: [base("#3a2e22"), (c) => { c.fillStyle = "#151210"; c.beginPath(); c.arc(S / 2, S / 2 + 3, 12, 0, 7); c.fill(); c.fillStyle = "#3d3a34"; c.beginPath(); c.arc(S / 2, S / 2 + 2, 10, 0, 7); c.fill(); c.fillStyle = "#4f7a52"; c.beginPath(); c.ellipse(S / 2, S / 2 - 1, 8, 4, 0, 0, 7); c.fill(); c.fillStyle = "#c8612a"; c.fillRect(10, S - 5, 12, 3); }],
  [T.geraet]: [base("#3a2e22"), (c) => { c.fillStyle = "#4a4640"; c.fillRect(4, 6, S - 8, S - 8); c.fillStyle = "#6a665e"; c.fillRect(8, 4, S - 16, 4); c.fillStyle = "#2a2622"; c.fillRect(10, 12, S - 20, S - 18); }],
  [T.messtisch]: [base("#3a2e22"), (c) => { c.fillStyle = "#5e4a34"; c.fillRect(2, 2, S - 4, S - 4); c.fillStyle = "#a8a090"; c.fillRect(8, 8, 6, 2); c.fillRect(10, 6, 2, 8); c.fillStyle = "#6a8a90"; c.fillRect(18, 16, 6, 8); }],
};

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

function seeded(n: number) {
  let s = n * 9301 + 49297;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

/** Figure: 1 tile wide, 2 high, drawn as hood, coat, face. */
function figure(scene: Phaser.Scene, key: string, coat: string, hood: string, extra?: (c: CanvasRenderingContext2D) => void) {
  const c = canvas(S, S * 2);
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(0,0,0,0.35)"; g.beginPath(); g.ellipse(S / 2, S * 2 - 4, 10, 4, 0, 0, 7); g.fill();
  g.fillStyle = coat; g.beginPath(); g.moveTo(S / 2 - 10, S * 2 - 6); g.lineTo(S / 2 + 10, S * 2 - 6); g.lineTo(S / 2 + 6, S - 2); g.lineTo(S / 2 - 6, S - 2); g.fill();
  g.fillStyle = hood; g.beginPath(); g.arc(S / 2, S - 6, 8, 0, 7); g.fill();
  g.fillStyle = "#c9b79a"; g.fillRect(S / 2 - 3, S - 6, 6, 5);
  extra?.(g);
  scene.textures.addCanvas(key, c);
}

function radial(scene: Phaser.Scene, key: string, size: number, stops: [number, string][]) {
  const c = canvas(size, size);
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  scene.textures.addCanvas(key, c);
}

export const LEUTE_FARBEN: [string, string][] = [["#5b3a3a", "#3a2424"], ["#3a4a5b", "#24303a"], ["#4f5b3a", "#333a24"], ["#5b523a", "#3a3424"], ["#4a3a5b", "#2e243a"], ["#3a5b55", "#243a37"]];

export function makeTextures(scene: Phaser.Scene) {
  if (scene.textures.exists("hüter")) return;
  for (const [id, paints] of Object.entries(TILES)) {
    const c = canvas(S, S);
    const g = c.getContext("2d")!;
    const r = seeded(Number(id) + 1);
    for (const p of paints) p(g, r);
    scene.textures.addCanvas(`kachel-${id}`, c);
  }
  figure(scene, "hüter", "#2b2a2e", "#1c1b1f", (g) => { g.fillStyle = "#d8b45a"; g.fillRect(S / 2 + 8, S + 8, 4, 6); });
  figure(scene, "hüter2", "#2e2b22", "#1f1c16", (g) => { g.fillStyle = "#8fb0d8"; g.fillRect(S / 2 + 8, S + 8, 4, 6); });
  LEUTE_FARBEN.forEach(([coat, hood], i) => figure(scene, `leute-${i}`, coat, hood));
  // Lamp post, unlit and lit
  for (const [key, glass] of [["laterne", "#3a3f3a"], ["laterne-an", "#f0d080"]] as const) {
    const c = canvas(S, S * 2);
    const g = c.getContext("2d")!;
    g.fillStyle = "#2a2622"; g.fillRect(S / 2 - 2, 10, 4, S * 2 - 12);
    g.fillStyle = "#1e1b18"; g.fillRect(S / 2 - 7, 2, 14, 12);
    g.fillStyle = glass; g.fillRect(S / 2 - 5, 4, 10, 8);
    scene.textures.addCanvas(key, c);
  }
  {
    const c = canvas(S, S);
    const g = c.getContext("2d")!;
    g.fillStyle = "#b8a77a"; g.beginPath(); g.moveTo(S / 2, 8); g.lineTo(S / 2 + 6, S / 2); g.lineTo(S / 2, S - 8); g.lineTo(S / 2 - 6, S / 2); g.fill();
    scene.textures.addCanvas("fund", c);
  }
  radial(scene, "light", 128, [[0, "rgba(255,255,255,1)"], [0.45, "rgba(255,255,255,0.75)"], [1, "rgba(255,255,255,0)"]]);
  radial(scene, "glow", 64, [[0, "rgba(255,255,255,0.9)"], [1, "rgba(255,255,255,0)"]]);
  radial(scene, "nebel-a", 96, [[0, "rgba(150,170,160,0.55)"], [0.6, "rgba(120,140,130,0.25)"], [1, "rgba(100,120,110,0)"]]);
  radial(scene, "nebel-b", 64, [[0, "rgba(180,190,185,0.45)"], [1, "rgba(140,150,145,0)"]]);
}

export const SCALE = 1 / RES;
