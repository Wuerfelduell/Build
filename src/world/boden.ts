// The ground of Letzthof and of the fog paths, painted pixel by pixel from the map (no Phaser, no DOM: tests can run
// it). One art pixel = one world unit. Instead of stamping the same 16x16 tiles, everything comes from smooth noise in
// world coordinates: paths get worn, wandering edges, the square is cobbled, grass grows in patches, and frost or rain
// change the ground. Only looks: what is walkable is decided by the tiles, and the painted edge follows them closely.
import { T, TILE, tileAt, type Karte } from "./karte.ts";

export type Bodenwetter = "trocken" | "nass" | "frost";
export type Schatten = { readonly x0: number; readonly x1: number; readonly fuß: number; readonly h: number };
export type BodenOpt = {
  readonly salt: number;
  /** Fog path of this ring; undefined = the village. */
  readonly ring?: number;
  readonly wetter?: Bodenwetter;
  /** Buildings that throw a shadow (art pixels). */
  readonly schatten?: readonly Schatten[];
};
export type Fläche = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly data: Uint8ClampedArray<ArrayBuffer> };

// ---------- Colours (tools/art/palette.txt, plus a few steps in between) ----------

const rgb = (hex: string) => { const n = parseInt(hex, 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
const P = {
  k: rgb("060907"), n: rgb("0c120e"), d: rgb("18241c"), l: rgb("24352a"), lm: rgb("2c432f"), m: rgb("34503a"), mM: rgb("41653f"), M: rgb("4f7a45"), g: rgb("79c785"),
  f: rgb("3c4a44"), F: rgb("8aa89b"), w: rgb("d6e3d4"), wF: rgb("b6c9c0"), e: rgb("2b2119"), eb: rgb("3a2e23"), b: rgb("4d4231"), bB: rgb("5b4830"), B: rgb("6a4b2c"), o: rgb("8a6a40"),
  s: rgb("3e3b37"), sS: rgb("55514c"), S: rgb("6b665e"), T: rgb("9b958a"), h: rgb("c9b79a"), H: rgb("8f7a62"), c: rgb("13252b"), cC: rgb("27474f"), cp: rgb("1d343a"), cs: rgb("52706f"), C: rgb("3f6f7a"), v: rgb("4a3d56"), vn: rgb("2c2734"), V: rgb("8c7a9c"), r: rgb("4a2420"), R: rgb("a8483a"),
} as const;
type Farbe = number;

/** Darken a colour (shadow). */
const dunkler = (c: Farbe, k: number) => (0xff000000 | (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k)) >>> 0;

// ---------- Noise ----------

const hash = (x: number, y: number, salt: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** The last cell of each noise (by salt): neighbouring pixels share it, so its corners are hashed once and not per pixel. */
const ZELLEN = 128, zelleKey = new Float64Array(ZELLEN * 4).fill(NaN), zelle = new Float64Array(ZELLEN * 4);
/** Smooth value noise with cells of `z` pixels. */
const rauschen = (x: number, y: number, z: number, salt: number) => {
  const gx = x / z, gy = y / z, i = Math.floor(gx), j = Math.floor(gy), n = (salt & (ZELLEN - 1)) * 4;
  if (zelleKey[n] !== i || zelleKey[n + 1] !== j || zelleKey[n + 2] !== salt || zelleKey[n + 3] !== z) {
    zelleKey[n] = i; zelleKey[n + 1] = j; zelleKey[n + 2] = salt; zelleKey[n + 3] = z;
    zelle[n] = hash(i, j, salt); zelle[n + 1] = hash(i + 1, j, salt); zelle[n + 2] = hash(i, j + 1, salt); zelle[n + 3] = hash(i + 1, j + 1, salt);
  }
  let u = gx - i, v = gy - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = zelle[n]!, b = zelle[n + 1]!, c = zelle[n + 2]!, d = zelle[n + 3]!;
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16 - 0.5);
/** One of the colours by value 0..1; neighbours blend by ordered dither over `breite` of a step. */
const stufe = (farben: readonly Farbe[], wert: number, x: number, y: number, breite = 0.45): Farbe => {
  const i = Math.floor(wert * farben.length + BAYER[(y & 3) * 4 + (x & 3)]! * breite);
  return farben[Math.max(0, Math.min(farben.length - 1, i))]!;
};

/** Irregular stones: nearest of the jittered cell centres. Returns the stone's hash and how deep inside it we are (0 = joint). */
const steinKey = new Float64Array(3 * 5).fill(NaN), stein = new Float64Array(3 * 9);
function pflaster(x: number, y: number, zx: number, zy: number, salt: number): { id: number; tief: number; oben: boolean } {
  const reihe = Math.floor(y / zy);
  let d1 = 1e9, d2 = 1e9, id = 0, sy = 0;
  for (let j = reihe - 1; j <= reihe + 1; j++) {
    const versatz = (j & 1) * zx * 0.5, i0 = Math.floor((x - versatz) / zx);
    // The three stones of this row nearby stay the same for the next pixels
    const r = j - reihe + 1, k = r * 5, n = r * 9;
    if (steinKey[k] !== j || steinKey[k + 1] !== i0 || steinKey[k + 2] !== salt || steinKey[k + 3] !== zx || steinKey[k + 4] !== zy) {
      steinKey[k] = j; steinKey[k + 1] = i0; steinKey[k + 2] = salt; steinKey[k + 3] = zx; steinKey[k + 4] = zy;
      for (let m = 0; m < 3; m++) {
        const i = i0 - 1 + m, h1 = hash(i, j, salt), h2 = hash(i, j, salt + 1);
        stein[n + m * 3] = (i + 0.5 + (h1 - 0.5) * 0.5) * zx + versatz;
        stein[n + m * 3 + 1] = (j + 0.5 + (h2 - 0.5) * 0.4) * zy;
        stein[n + m * 3 + 2] = h1 * 0.61 + h2 * 0.39;
      }
    }
    for (let m = n; m < n + 9; m += 3) {
      const cy = stein[m + 1]!, dx = (x - stein[m]!) / zx, dy = (y - cy) / zy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; id = stein[m + 2]!; sy = cy; } else if (d < d2) d2 = d;
    }
  }
  return { id, tief: d2 - d1, oben: y < sy - zy * 0.18 };
}

// ---------- Small stamps scattered over the ground ----------

/** Letters are palette names; "." stays. */
type Stempel = readonly string[];
const LEG: Record<string, Farbe> = { ...P, "1": P.lm, "2": P.mM, "3": P.eb } as Record<string, Farbe>;
const GRAS: Stempel[] = [["2..2", ".22.", ".12."], ["2.", "22", "1."], [".2.2", "2.2.", "1221"], ["M..", ".M2", "221"], ["2", "2"]];
const HOCH: Stempel[] = [["M...2", ".M.2.", ".M.2.", "2M22.", ".1221"], [".M..", "M.2.", ".22M", "1221"]];
const BLUME: Stempel[] = [[".w.", "wow", ".2.", "12."], ["V..", ".2V", "122"], ["w..w", ".22.", "1221"], [".V.", "V2V", ".21"]];
const LAUB: Stempel[] = [["o.", ".B"], ["B"], ["r.B", ".o."], ["oB"], [".r", "B."]];
const KIES: Stempel[] = [["T", "s"], ["TS", "ss"], ["S"], ["ST.", "sss"], ["S", "e"]];
const KNOCHEN: Stempel[] = [["w.w", ".h.", "T.T"], ["hww", "e.T"], ["www", "wkw", ".w."]];
const PILZE: Stempel[] = [[".R.", "RwR", ".h."], ["oo.", "ohR", ".hh"]];
const SCHILF: Stempel[] = [["B..B", "2.M2", "2.2.", ".22.", "1221"], [".B.", "M2.", ".2M", "122"]];
const RIEDGRAS: Stempel[] = [["o..o", ".oo.", "bBob"], ["2.o", ".2o", "b2b"]];
const SCHERBE: Stempel[] = [["TTS", "SSs", ".kk"], ["TS.", "SSs", "kk."], ["TTTS", "SsSs", ".kkk"]];
const ZEICHEN: Stempel[] = [[".VV.", "V..V", "V..V", ".VV."], ["V.V", ".V.", "V.V"], ["V..", "VV.", "V.V", "VV."]];

/**
 * Scatters stamps: one try per cell of `z` pixels, at a jittered spot, with chance `p(x, y)` (0 = never). Cells are
 * hashed, so a repaint of a small part gives the same picture.
 */
function streuen(px: Uint32Array, r: Rechteck, z: number, salt: number, stempel: readonly Stempel[], p: (x: number, y: number) => number) {
  for (let j = Math.floor(r.y / z) - 1; j <= Math.floor((r.y + r.h) / z); j++) for (let i = Math.floor(r.x / z) - 1; i <= Math.floor((r.x + r.w) / z); i++) {
    const x = Math.floor((i + hash(i, j, salt) * 0.8) * z), y = Math.floor((j + hash(i, j, salt + 1) * 0.8) * z);
    if (hash(i, j, salt + 2) >= p(x, y)) continue;
    const s = stempel[Math.floor(hash(i, j, salt + 3) * stempel.length)]!;
    s.forEach((zeile, dy) => {
      for (let dx = 0; dx < zeile.length; dx++) {
        const c = LEG[zeile[dx]!], X = x + dx - r.x, Y = y + dy - s.length + 1 - r.y;
        if (c !== undefined && X >= 0 && Y >= 0 && X < r.w && Y < r.h) px[Y * r.w + X] = c;
      }
    });
  }
}

type Rechteck = { x: number; y: number; w: number; h: number };

/** A field asked for many times per pixel (its neighbours too): worked out once, with a rim of three pixels around `r`. */
function einmal(r: Rechteck, roh: (x: number, y: number) => number) {
  const b = r.w + 6, h = r.h + 6, werte = new Float64Array(b * h);
  for (let j = 0, n = 0; j < h; j++) for (let i = 0; i < b; i++) werte[n++] = roh(i + r.x - 3, j + r.y - 3);
  return (x: number, y: number) => { const i = x - r.x + 3, j = y - r.y + 3; return i >= 0 && j >= 0 && i < b && j < h ? werte[j * b + i]! : roh(x, y); };
}

/** Bilinear field over the tiles: 1 where `ist` holds, sampled at an art pixel. The map edge continues outward. */
function feld(k: Karte, ist: (t: number, x: number, y: number) => number) {
  const f = new Float32Array(k.w * k.h);
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) f[y * k.w + x] = ist(k.tiles[y * k.w + x]!, x, y);
  const at = (x: number, y: number) => f[Math.max(0, Math.min(k.h - 1, y)) * k.w + Math.max(0, Math.min(k.w - 1, x))]!;
  let li = NaN, lj = NaN, a = 0, b = 0, c = 0, d = 0;
  return (px: number, py: number) => {
    const gx = (px + 0.5) / TILE - 0.5, gy = (py + 0.5) / TILE - 0.5, i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j;
    if (i !== li || j !== lj) { li = i; lj = j; a = at(i, j); b = at(i + 1, j); c = at(i, j + 1); d = at(i + 1, j + 1); }
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
}

/** Paints the ground (or the part `teil`, in tiles). */
export function maleBoden(k: Karte, opt: BodenOpt, teil?: Rechteck): Fläche {
  const r: Rechteck = teil ? { x: teil.x * TILE, y: teil.y * TILE, w: teil.w * TILE, h: teil.h * TILE } : { x: 0, y: 0, w: k.w * TILE, h: k.h * TILE };
  const px = new Uint32Array(r.w * r.h);
  if (opt.ring === undefined) dorf(k, opt, r, px); else pfad(k, opt, opt.ring, r, px);
  return { ...r, data: new Uint8ClampedArray(px.buffer) };
}

// ---------- Letzthof ----------

function dorf(k: Karte, opt: BodenOpt, r: Rechteck, px: Uint32Array) {
  const s = opt.salt, cx = k.center.x, cy = k.center.y, frost = opt.wetter === "frost", nass = opt.wetter === "nass";
  const amPlatz = (x: number, y: number) => Math.abs(x - cx) <= 6 && Math.abs(y - cy) <= 5;
  const weg = feld(k, (t, x, y) => (t === T.weg || t === T.tuer && tileAt(k, x, y - 1) === T.kapelle || t === T.werkbank || amPlatz(x, y) && (t === T.dach || t === T.mauer || t === T.tuer) ? 1 : 0));
  const wald = feld(k, (t) => (t === T.baum ? 1 : 0));
  // The cobbled square around the workshop (karte.ts: 13x11 tiles), worn away toward its rim
  const platz = (x: number, y: number) => {
    const dx = Math.abs((x + 0.5) / TILE - cx - 0.5) - 6.1, dy = Math.abs((y + 0.5) / TILE - cy - 0.5) - 5.1;
    return -Math.max(dx, dy);
  };
  const GRASFARBEN = nass ? [P.d, P.l, P.l, P.lm, P.m] : [P.l, P.lm, P.m, P.m, P.mM];
  const ERDE = nass ? [P.e, P.eb, P.eb, P.b] : [P.eb, P.b, P.b, P.bB];
  const PFLASTER = [P.sS, P.S, P.S, P.sS, P.sS, P.S, P.s, P.H];
  const wegWert = einmal(r, (x, y) => weg(x, y) + (rauschen(x, y, 9, s + 1) - 0.5) * 0.34 + (rauschen(x, y, 4, s + 2) - 0.5) * 0.12);
  const schnee = (x: number, y: number) => rauschen(x, y, 26, s + 20) * 0.65 + rauschen(x, y, 8, s + 21) * 0.35;
  for (let Y = 0; Y < r.h; Y++) for (let X = 0; X < r.w; X++) {
    const x = X + r.x, y = Y + r.y, w = wegWert(x, y);
    let c: Farbe;
    const fern = Math.hypot((x / TILE - cx) / (19 / 14), y / TILE - cy);
    if (w > 0.5) {
      const korn = rauschen(x, y, 14, s + 3) * 0.6 + rauschen(x, y, 5, s + 4) * 0.4;
      c = stufe(ERDE, korn * 0.8 + (w - 0.5) * 0.5, x, y);
      const p = platz(x, y) + (rauschen(x, y, 13, s + 5) - 0.5) * 2.6;
      if (p > 0) {
        const st = pflaster(x, y, 9, 7, s + 6);
        // Stones go missing toward the rim of the square
        if (p > 1.2 || hash(Math.floor(st.id * 9973), 1, s) < p / 1.2) {
          if (st.tief < 0.13) c = nass ? P.c : P.eb;
          else {
            c = PFLASTER[Math.floor(st.id * 97) % PFLASTER.length]!;
            if (st.oben && st.tief > 0.2) c = c === P.H ? P.H : c === P.S ? (Math.floor(st.id * 31) % 3 ? P.S : P.T) : P.S;
            else if (st.tief < 0.24) c = c === P.sS ? P.s : P.sS;
            if (nass) c = dunkler(c, 0.72);
          }
        }
      }
      // Grass hangs over the edge: a dark line under it
      if (wegWert(x, y - 1) <= 0.5) c = P.e;
      else if (wegWert(x, y - 2) <= 0.5) c = dunkler(c, 0.75);
      if (nass && w > 0.62) {
        // Puddles in the hollows, with a light upper rim
        const pf = rauschen(x, y * 1.7, 22, s + 8);
        if (pf > 0.74) c = rauschen(x, (y - 1) * 1.7, 22, s + 8) <= 0.74 ? P.e : pf > 0.8 && hash(x >> 2, y, s + 9) < 0.06 ? P.cs : pf > 0.785 ? P.cp : P.c;
      }
      if (frost) {
        const sn = schnee(x, y);
        if (sn > 0.7) c = schnee(x, y + 1) <= 0.7 ? P.F : P.wF;
        else if (sn > 0.45 && hash(x, y, s + 22) < (sn - 0.45) * 0.9) c = P.F;
      }
    } else {
      const wa = wald(x, y);
      const g = rauschen(x, y, 40, s + 10) * 0.5 + rauschen(x, y, 15, s + 11) * 0.35 + rauschen(x, y, 5, s + 12) * 0.15;
      // Darker toward the forest and under the trees
      const hell = g * 1.25 - 0.12 - wa * 0.45 - Math.max(0, fern - 14) * 0.03;
      c = stufe(GRASFARBEN, hell, x, y, 0.6);
      if (wa > 0.55 && rauschen(x, y, 7, s + 13) > 0.62) c = stufe([P.d, P.e, P.eb], g, x, y);
      if (w > 0.44) c = dunkler(c, 0.8);
      if (frost) {
        const sn = schnee(x, y) + 0.04 - wa * 0.3;
        if (sn > 0.5) c = schnee(x, y + 1) + 0.04 - wa * 0.3 <= 0.5 ? P.F : sn > 0.62 || BAYER[(y & 3) * 4 + (x & 3)]! < (sn - 0.56) * 8 ? P.w : P.wF;
        else if (sn > 0.4 && BAYER[(y & 3) * 4 + (x & 3)]! < (sn - 0.5) * 6) c = P.F;
      }
    }
    px[Y * r.w + X] = c;
  }
  // Raised beds: turned soil in rows inside a frame of split logs
  for (const sp of k.spots) if (sp.kind === "beet") beet(px, r, sp.x * TILE, (sp.y + 1) * TILE, s, frost);
  const frei = (x: number, y: number) => { const t = tileAt(k, Math.floor(x / TILE), Math.floor(y / TILE)); return t === T.gras || t === T.baum; };
  const gras = (x: number, y: number) => frei(x, y) && wegWert(x, y) < 0.42 && !(frost && schnee(x, y) + 0.04 > 0.52);
  const dicht = (x: number, y: number) => rauschen(x, y, 30, s + 30);
  streuen(px, r, 7, s + 40, GRAS, (x, y) => (gras(x, y) ? 0.1 + Math.max(0, dicht(x, y) - 0.4) * 1.3 : 0));
  streuen(px, r, 13, s + 44, HOCH, (x, y) => (gras(x, y) ? Math.max(0, dicht(x, y) - 0.52) * 1.6 : 0));
  streuen(px, r, 12, s + 48, BLUME, (x, y) => (!frost && gras(x, y) && wald(x, y) < 0.2 ? Math.max(0, rauschen(x, y, 34, s + 31) - 0.62) * 1.7 : 0));
  streuen(px, r, 9, s + 52, LAUB, (x, y) => (frei(x, y) ? wald(x, y) * 0.45 : 0.015));
  streuen(px, r, 11, s + 56, KIES, (x, y) => (wegWert(x, y) > 0.56 && platz(x, y) < 0.4 && tileAt(k, Math.floor(x / TILE), Math.floor(y / TILE)) === T.weg ? 0.35 : 0));
  streuen(px, r, 40, s + 60, PILZE, (x, y) => (gras(x, y) ? wald(x, y) * 0.5 : 0));
  // Shadows last, over everything that lies on the ground. The light comes from the upper left.
  const tief = (x: number, y: number, f: number) => { const X = x - r.x, Y = y - r.y; if (X >= 0 && Y >= 0 && X < r.w && Y < r.h) px[Y * r.w + X] = dunkler(px[Y * r.w + X]!, f); };
  for (const b of opt.schatten ?? []) {
    for (let y = b.fuß - b.h; y < b.fuß + 7; y++) for (let x = b.x0; x < b.x1 + 14; x++) {
      const unten = y - b.fuß;
      const rand = b.x1 + 12 - Math.max(0, unten) * 0.5 - Math.max(0, b.fuß - b.h + 12 - y);
      if (x > rand || unten >= 0 && x < b.x0 + 2 + unten || x < b.x1 && unten < 0) continue;
      tief(x, y, 0.58);
    }
  }
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) if (tileAt(k, x, y) === T.baum) {
    const mx = (x + 0.5) * TILE + 4, my = (y + 1) * TILE - 1;
    if (mx + 20 < r.x || mx - 20 > r.x + r.w || my + 8 < r.y || my - 8 > r.y + r.h) continue;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -15; dx <= 15; dx++) if ((dx / 15) ** 2 + (dy / 5) ** 2 < 1) tief(Math.floor(mx + dx), my + dy, 0.66);
  }
}

function beet(px: Uint32Array, r: Rechteck, x0: number, y0: number, salt: number, frost: boolean) {
  const B = 2 * TILE;
  for (let y = -3; y < B + 4; y++) for (let x = -3; x < B + 3; x++) {
    const X = x0 + x - r.x, Y = y0 + y - r.y;
    if (X < 0 || Y < 0 || X >= r.w || Y >= r.h) continue;
    let c: Farbe;
    if (y === B + 3) c = P.k;
    else if (x < 0 || x >= B || y < 0 || y >= B) {
      const längs = y < 0 || y >= B ? x : y, i = x < 0 ? x + 3 : x >= B ? x - B : y < 0 ? y + 3 : y - B;
      c = (längs + 40) % 13 === 0 ? P.e : i === 0 ? P.o : i === 1 ? P.B : P.b;
      if (frost && i === 0) c = P.w;
    } else {
      const reihe = y % 8;
      c = reihe < 2 ? P.e : reihe === 2 ? P.b : reihe < 6 ? P.eb : P.e;
      if (hash(x0 + x, y0 + y, salt + 70) < 0.12) c = reihe < 3 ? P.eb : P.b;
      if (frost && reihe > 1 && reihe < 5 && rauschen(x0 + x, y0 + y, 6, salt + 71) > 0.55) c = P.wF;
    }
    px[Y * r.w + X] = c;
  }
}

// ---------- Fog paths ----------

/** What the land under the fog is made of, by ring: edge of the forest, moor, deep forest with pools, ruins, the forgotten land. */
const LAND: readonly (readonly Farbe[])[] = [
  [P.d, P.l, P.lm, P.m],
  [P.e, P.eb, P.l, P.lm],
  [P.n, P.d, P.l, P.lm],
  [P.s, P.sS, P.f, P.S],
  [P.vn, P.vn, P.v, P.f],
];

function pfad(k: Karte, opt: BodenOpt, ring: number, r: Rechteck, px: Uint32Array) {
  const s = opt.salt, R = Math.max(0, Math.min(4, ring));
  const offen = (x: number, y: number) => { const t = tileAt(k, x, y); return t === T.pfad || t === T.ziel; };
  const weg = feld(k, (_t, x, y) => (offen(x, y) ? 1 : 0));
  // Planks and slabs keep close to the tile; trodden earth wanders a little more. Never far: one step beside it is a fight.
  const streu = R === 1 ? 0.06 : R >= 3 ? 0.14 : 0.24;
  const wert = einmal(r, (x, y) => weg(x, y) + (rauschen(x, y, 8, s + 1) - 0.5) * streu);
  const SCHWELLE = 0.45;
  const wasser = (x: number, y: number) => (R === 1 || R === 2 ? rauschen(x, y * 1.6, 34, s + 5) * 0.75 + rauschen(x, y * 1.6, 11, s + 6) * 0.25 : 0);
  const nass = R === 1 ? 0.64 : 0.74;
  const land = LAND[R]!;
  for (let Y = 0; Y < r.h; Y++) for (let X = 0; X < r.w; X++) {
    const x = X + r.x, y = Y + r.y, w = wert(x, y);
    let c: Farbe;
    if (w > SCHWELLE) {
      const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), korn = rauschen(x, y, 6, s + 3);
      const rand = wert(x, y + 1) <= SCHWELLE || wert(x + 1, y) <= SCHWELLE || wert(x - 1, y) <= SCHWELLE;
      if (R === 1) {
        // A boardwalk over the moor: planks lie across the way
        const quer = (offen(tx - 1, ty) || offen(tx + 1, ty)) && !(offen(tx, ty - 1) || offen(tx, ty + 1));
        const l = quer ? x : y, q = quer ? y : x, brett = Math.floor(l / 5), h = hash(brett, quer ? ty : tx, s + 7);
        c = l % 5 === 4 ? P.k : h < 0.09 ? P.e : l % 5 === 0 ? (h < 0.5 ? P.o : P.H) : h < 0.35 ? P.b : P.B;
        if (l % 5 !== 4 && (q % TILE === 2 || q % TILE === 13) && l % 5 === 2) c = P.s;
      } else if (R >= 3) {
        const st = pflaster(x, y, R === 3 ? 10 : 8, R === 3 ? 8 : 8, s + 8), t = Math.floor(st.id * 97);
        const hell = R === 3 ? [P.S, P.T, P.S, P.H] : [P.T, P.h, P.wF, P.T];
        c = st.tief < 0.14 ? (R === 3 ? P.e : P.vn) : t % 11 === 0 ? (R === 3 ? P.eb : P.v) : hell[t % 4]!;
        if (st.oben && st.tief > 0.22 && t % 11) c = R === 3 ? P.T : P.w;
        else if (st.tief < 0.22 && t % 11 && st.tief >= 0.14) c = R === 3 ? P.sS : P.S;
      } else {
        c = stufe(R === 0 ? [P.b, P.bB, P.B, P.o] : [P.eb, P.b, P.bB, P.B], korn * 0.75 + (w - SCHWELLE) * 0.45, x, y, 0.7);
        // Two faint ruts of all who went before
        if (hash(x >> 1, y >> 2, s + 9) < 0.07) c = P.eb;
      }
      if (wert(x, y - 1) <= SCHWELLE) c = R >= 3 ? P.w : R === 1 ? P.o : P.o;
      else if (rand) c = P.e;
    } else {
      const g = rauschen(x, y, 36, s + 10) * 0.55 + rauschen(x, y, 13, s + 11) * 0.3 + rauschen(x, y, 5, s + 12) * 0.15;
      c = stufe(land, g * 1.2 - 0.1, x, y, 0.7);
      const wa = wasser(x, y) - Math.max(0, w) * 0.5;
      if (wa > nass) c = wasser(x, y - 1) - Math.max(0, w) * 0.5 <= nass ? P.k : wa > nass + 0.09 ? (hash(x >> 2, y, s + 13) < 0.035 ? P.cC : P.c) : P.n;
      if (R === 3) {
        // Floors of rooms that are no longer there
        const st = rauschen(x, y, 44, s + 15) > 0.55 ? pflaster(x, y, 14, 12, s + 14) : null;
        if (st && st.id > 0.3) c = st.tief < 0.1 ? P.s : st.oben ? P.S : P.sS;
      }
      if (R === 4) {
        // The land repeats itself: rings that no one drew
        const ring4 = rauschen(x, y, 52, s + 16) * 12;
        if (ring4 - Math.floor(ring4) < 0.09) c = P.V;
      }
      if (w > SCHWELLE - 0.07) c = P.k;                      // edge line right beside the path
      else if (wert(x, y - 3) > SCHWELLE) c = dunkler(c, 0.6); // the path lies a little higher
    }
    px[Y * r.w + X] = c;
  }
  const abseits = (x: number, y: number) => (wert(x, y) < 0.2 && wasser(x, y) < nass - 0.03 ? 1 : 0);
  if (R === 0 || R === 2) {
    streuen(px, r, 7, s + 40, GRAS, (x, y) => abseits(x, y) * 0.35);
    streuen(px, r, 14, s + 44, HOCH, (x, y) => abseits(x, y) * 0.3);
    streuen(px, r, 9, s + 48, LAUB, (x, y) => (R === 2 ? 0.3 : 0.16) * (wert(x, y) < 0.9 ? 1 : 0.5));
    streuen(px, r, 34, s + 52, PILZE, (x, y) => abseits(x, y) * 0.4);
  }
  if (R === 1) {
    streuen(px, r, 9, s + 40, RIEDGRAS, (x, y) => abseits(x, y) * 0.4);
    streuen(px, r, 12, s + 44, SCHILF, (x, y) => (wert(x, y) < 0.2 && Math.abs(wasser(x, y) - nass) < 0.05 ? 0.8 : 0));
  }
  if (R === 2) streuen(px, r, 12, s + 56, SCHILF, (x, y) => (wert(x, y) < 0.2 && Math.abs(wasser(x, y) - nass) < 0.04 ? 0.7 : 0));
  if (R === 3) streuen(px, r, 13, s + 40, SCHERBE, (x, y) => abseits(x, y) * 0.35);
  if (R === 4) streuen(px, r, 46, s + 40, ZEICHEN, (x, y) => abseits(x, y) * 0.5);
  streuen(px, r, 58, s + 60, KNOCHEN, (x, y) => (R >= 1 ? abseits(x, y) * (0.12 + R * 0.08) : 0));
  if (R === 0 || R === 2) streuen(px, r, 15, s + 64, KIES, (x, y) => (wert(x, y) > 0.7 ? 0.4 : 0));
}
