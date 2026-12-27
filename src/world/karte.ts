// Maps as plain data (no Phaser): Letzthof around the workshop, and the narrow fog path of an expedition.
// New layout code; the idea of a seeded grid with interactables follows Forge's src/welt/dorf/karte.js.
import { stream } from "../magic/index.ts";
import type { AusbauId } from "../game/ausbau.ts";
import type { StationId } from "../game/stationen.ts";
import { merkmaleFuer } from "../game/nebel.ts";
import { WEGE } from "../game/wege-werte.ts";

export const TILE = 16;

export const T = {
  gras: 0, weg: 1, mauer: 2, dach: 3, tuer: 4, beet: 5, brunnen: 6, zaun: 7, baum: 8, kapelle: 9, nebel: 10, pfad: 11, ziel: 12, stein: 13, werkbank: 14, wasser: 15,
  dielen: 16, feuer: 17, regal: 18, messtisch: 19, geraet: 20, kessel: 21,
} as const;
export type TileId = (typeof T)[keyof typeof T];
export const SOLID = new Set<number>([T.mauer, T.dach, T.brunnen, T.zaun, T.baum, T.kapelle, T.stein, T.werkbank, T.wasser, T.feuer, T.regal, T.messtisch, T.geraet, T.kessel]);

/** Nobody walks here: the solid tiles, and the raised beds with what grows in them (the map itself still counts beds as open ground). */
export const versperrt = (t: number) => SOLID.has(t) || t === T.beet;

export type Spot = {
  readonly kind: "werkstatt" | "beet" | "brunnen" | "kraemer" | "haus" | "laterne" | "kapelle" | "tor" | "ziel" | "fund" | "merkmal" | "station" | "ausgang" | "begegnung" | "moebel" | "abzweig" | "ding";
  /** For kind "ding": which thing of a place in the fog (src/game/staetten.ts). */
  readonly ding?: string;
  /** For kind "station": which station (src/game/stationen.ts). */
  readonly station?: StationId;
  readonly x: number; readonly y: number; // tile coordinates
  readonly index?: number;
  readonly label: string;
  /** For kind "begegnung" (src/game/wege.ts): on the way itself ("w") or at the end of a side arm ("n"); index counts per art. */
  readonly art?: "w" | "n";
  /** For kind "moebel": which upgrade of the workshop stands here (src/game/ausbau.ts). */
  readonly moebel?: AusbauId;
  /** For kind "station" and "moebel": the tiles the station stands on (the art is drawn over them). */
  readonly area?: { x: number; y: number; w: number; h: number };
};

export type Karte = {
  readonly w: number; readonly h: number;
  readonly tiles: number[];
  readonly spots: Spot[];
  readonly start: { x: number; y: number };
  readonly center: { x: number; y: number };
  /** Fog paths: the way from the gate to the destination, and the bands the fog drifts over (mood "schwaden"). */
  readonly weg?: readonly { x: number; y: number }[];
  readonly schwaden?: readonly (readonly { x: number; y: number }[])[];
};

const idx = (k: { w: number }, x: number, y: number) => y * k.w + x;
export const tileAt = (k: Karte, x: number, y: number) => (x < 0 || y < 0 || x >= k.w || y >= k.h ? T.nebel : k.tiles[idx(k, x, y)]!);

function rect(k: { w: number; tiles: number[] }, x0: number, y0: number, w: number, h: number, t: number) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) k.tiles[y * k.w + x] = t;
}
function line(k: { w: number; tiles: number[] }, x0: number, y0: number, x1: number, y1: number, t: number, keep: Set<number>, upFirst = false) {
  let x = x0, y = y0;
  const put = () => { const alt = k.tiles[y * k.w + x]!; if (!keep.has(alt) && alt !== T.beet) k.tiles[y * k.w + x] = t; };
  put();
  if (upFirst) while (y !== y1) { y += Math.sign(y1 - y); put(); }
  while (x !== x1) { x += Math.sign(x1 - x); put(); }
  while (y !== y1) { y += Math.sign(y1 - y); put(); }
}

/** Where beds four to six are dug, from the workshop's middle (the spot; the bed lies below it). Kept free of settlers' houses from the start. */
export const WEITERE_BEETE = [
  { dx: -8, dy: 2, label: "Beet am Brunnen" }, { dx: 8, dy: 3, label: "Beet am Krämerstand" }, { dx: -11, dy: 2, label: "Beet am Hang" },
] as const;

/** Letzthof: workshop in the middle, garden south of it, well west, chapel north, one house per villager on a ring, lamp posts at the edge, gate south. */
export function makeLetzthof(seed: string, houses: number, beds: number, lampSlots = 8, ausbau: readonly string[] = []): Karte {
  const rng = stream(seed, "letzthof-karte");
  const w = 46, h = 38;
  const k = { w, h, tiles: new Array<number>(w * h).fill(T.gras), spots: [] as Spot[] };
  const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
  // Outer trees, denser toward the edge
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x - cx) / (w / 2), (y - cy) / (h / 2));
    if (d > 0.82 && rng.chance(Math.min(0.7, (d - 0.82) * 3))) k.tiles[idx(k, x, y)] = T.baum;
  }
  // Square
  rect(k, cx - 6, cy - 5, 13, 11, T.weg);
  // Workshop (7x4: roof, wall, door at the bottom middle), the bench inside is the door spot
  rect(k, cx - 3, cy - 3, 7, 2, T.dach);
  rect(k, cx - 3, cy - 1, 7, 2, T.mauer);
  k.tiles[idx(k, cx, cy)] = T.tuer;
  k.spots.push({ kind: "werkstatt", x: cx, y: cy + 1, label: "Werkstatt" });
  // Garden beds south of the square, with a fence
  const gy = cy + 7;
  rect(k, cx - 5, gy - 1, 11, 1, T.zaun);
  k.tiles[idx(k, cx, gy - 1)] = T.weg;
  for (let i = 0; i < beds; i++) {
    // The first three behind the fence; the ones dug later lie by the well and by the stall (ausbau.ts beet4 to beet6)
    const o = i < 3 ? { x: cx - 4 + i * 3, y: gy } : { x: cx + WEITERE_BEETE[i - 3]!.dx, y: cy + WEITERE_BEETE[i - 3]!.dy };
    rect(k, o.x, o.y + 1, 2, 2, T.beet);
    k.spots.push({ kind: "beet", x: o.x, y: o.y, index: i, label: i < 3 ? `Beet ${i + 1}` : WEITERE_BEETE[i - 3]!.label });
  }
  if (ausbau.includes("kompost")) {
    rect(k, cx + 4, gy + 1, 2, 1, T.geraet);
    k.spots.push({ kind: "station", station: "kompost", x: cx + 4, y: gy, label: "Komposthaufen", area: { x: cx + 4, y: gy + 1, w: 2, h: 1 } });
  }
  // Well west of the square
  k.tiles[idx(k, cx - 9, cy)] = T.brunnen;
  line(k, cx - 6, cy, cx - 8, cy, T.weg, SOLID);
  k.spots.push({ kind: "brunnen", x: cx - 8, y: cy, label: "Brunnen und Wegrand" });
  // Krämerstand east of the square (a stall: one solid counter tile, the spot in front of it)
  k.tiles[idx(k, cx + 9, cy)] = T.werkbank;
  line(k, cx + 6, cy, cx + 8, cy, T.weg, SOLID);
  k.spots.push({ kind: "kraemer", x: cx + 8, y: cy, label: "Krämerstand" });
  // Chapel north
  rect(k, cx - 2, cy - 12, 5, 4, T.kapelle);
  k.tiles[idx(k, cx, cy - 8)] = T.tuer;
  line(k, cx, cy - 7, cx, cy - 5, T.weg, SOLID);
  k.spots.push({ kind: "kapelle", x: cx, y: cy - 7, label: "Kapelle" });
  // Houses on a ring (skip the south gate and the chapel's angle). Settlers beyond the first twelve get a free spot
  // at the village edge (Codex order 15 brought eight more): see moreHouses.
  const lamps = lampSpots(w, h, cx, cy, lampSlots);
  // (190° used to be the twelfth angle; it put that house on top of the one at 200°)
  const angles = [200, 160, 330, 20, 240, 120, 300, 60, 270, 90, 350].slice(0, houses);
  const places: { x0: number; y0: number }[] = angles.map((deg) => {
    const a = (deg * Math.PI) / 180;
    const hx = Math.round(cx + Math.cos(a) * 15) - 2, hy = Math.round(cy - Math.sin(a) * 11) - 1 + (deg === 270 ? 2 : 0); // 270° stands right behind the garden: its roof must not hide the middle bed
    return { x0: Math.max(2, Math.min(w - 7, hx)), y0: Math.max(2, Math.min(h - 6, hy)) };
  });
  const build = ({ x0, y0 }: { x0: number; y0: number }, i: number, upFirst = false) => {
    rect(k, x0, y0, 4, 2, T.dach);
    rect(k, x0, y0 + 2, 4, 1, T.mauer);
    const door = { x: x0 + 1 + (i % 2), y: y0 + 2 };
    k.tiles[idx(k, door.x, door.y)] = T.tuer;
    line(k, door.x, door.y + 1, cx + Math.sign(door.x - cx) * 3, cy + Math.sign(door.y - cy) * 2, T.weg, SOLID, upFirst);
    k.spots.push({ kind: "haus", x: door.x, y: door.y + 1, index: i, label: `Haus ${i + 1}` });
  };
  places.forEach((p, i) => build(p, i));
  // A new house whose path would end against another house is undone and its place skipped.
  const tried: { x0: number; y0: number }[] = [];
  for (let i = places.length; i < houses; ) {
    const p = moreHouse(k, cx, cy, lamps, places, tried) ?? moreHouse(k, cx, cy, lamps, [], tried);
    if (!p) break;
    const tiles = k.tiles.slice(), spots = k.spots.length;
    const von = { x: cx, y: cy + 2 }, wegZu = (ziel: { x: number; y: number }, durch: (t: number) => boolean) => findPath({ ...k, start: von, center: { x: cx, y: cy } }, von, ziel, durch);
    // Its own door and every door that stood before it: a new house must not wall in an older one.
    const alleOffen = () => k.spots.every((sp) => sp.kind !== "haus" || wegZu(sp, (t) => !SOLID.has(t)).length > 0);
    let ok = false;
    for (const upFirst of [false, true]) {
      build(p, i, upFirst);
      if (alleOffen()) { ok = true; break; }
      k.tiles = tiles.slice(); k.spots.length = spots;
    }
    if (!ok) {
      // Last try: a path that clears trees on its way back to the village.
      build(p, i);
      for (const c of wegZu(k.spots[k.spots.length - 1]!, (t) => !SOLID.has(t) || t === T.baum)) if (k.tiles[idx(k, c.x, c.y)] === T.baum || k.tiles[idx(k, c.x, c.y)] === T.gras) k.tiles[idx(k, c.x, c.y)] = T.weg;
      ok = alleOffen();
      if (!ok) { k.tiles = tiles.slice(); k.spots.length = spots; }
    }
    if (ok) { places.push(p); i++; } else tried.push(p);
  }
  // Gate south and the path to it
  line(k, cx, gy - 1, cx, gy - 1, T.weg, SOLID);
  for (let y = gy + 3; y < h; y++) k.tiles[idx(k, cx + 6, y)] = T.weg;
  line(k, cx + 1, gy - 2, cx + 6, gy + 3, T.weg, SOLID);
  k.spots.push({ kind: "tor", x: cx + 6, y: h - 3, label: "Tor zum Nebel" });
  // Lamp posts on a ring at the fog edge
  for (const [i, { x: lx, y: ly }] of lamps.entries()) {
    if (SOLID.has(k.tiles[idx(k, lx, ly)]!)) k.tiles[idx(k, lx, ly)] = T.gras;
    k.spots.push({ kind: "laterne", x: lx, y: ly, index: i, label: `Laternenpfahl ${i + 1}` });
  }
  return { ...k, start: { x: cx, y: cy + 2 }, center: { x: cx, y: cy } };
}

/** Where the lamp posts stand: a ring at the fog edge. */
function lampSpots(w: number, h: number, cx: number, cy: number, n: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + 0.2;
    return { x: Math.max(1, Math.min(w - 2, Math.round(cx + Math.cos(a) * 19))), y: Math.max(1, Math.min(h - 2, Math.round(cy + Math.sin(a) * 14))) };
  });
}

/**
 * A free spot for one more house (4x3 with a tile of room around it and below the door): on the house ring first,
 * then a little further out or in, never on a path, the square, the garden, a spot, another house or near a lamp post.
 * Fixed order, so the same village grows the same way.
 */
function moreHouse(k: { w: number; h: number; tiles: number[]; spots: Spot[] }, cx: number, cy: number, lamps: readonly { x: number; y: number }[], taken: readonly { x0: number; y0: number }[], skip: readonly { x0: number; y0: number }[] = []): { x0: number; y0: number } | null {
  const free = (x0: number, y0: number) => {
    if (x0 < 2 || y0 < 2 || x0 + 4 > k.w - 2 || y0 + 5 > k.h - 2) return false;
    for (let y = y0 - 1; y <= y0 + 4; y++) for (let x = x0 - 1; x <= x0 + 4; x++) {
      const t = k.tiles[y * k.w + x]!;
      if (t !== T.gras && t !== T.baum) return false;
      if (k.spots.some((sp) => sp.x === x && sp.y === y)) return false;
    }
    if (WEITERE_BEETE.some((o) => x0 <= cx + o.dx + 2 && x0 + 4 >= cx + o.dx && y0 <= cy + o.dy + 3 && y0 + 4 >= cy + o.dy)) return false;
    if (lamps.some((l) => l.x >= x0 - 2 && l.x <= x0 + 5 && l.y >= y0 - 2 && l.y <= y0 + 5)) return false;
    if (skip.some((t) => t.x0 === x0 && t.y0 === y0)) return false;
    if (taken.some((t) => Math.abs(t.x0 - x0) < 5 && Math.abs(t.y0 - y0) < 4)) return false;
    // keep the lane to the gate clear (the column south of the garden)
    if (x0 <= cx + 7 && x0 + 4 >= cx + 5 && y0 > cy + 6) return false;
    return true;
  };
  // Every free place on the map, the one closest to the house ring (15x11) wins; ties go to the first in scan order.
  let best: { x0: number; y0: number } | null = null, bestScore = Infinity;
  for (let y0 = 2; y0 < k.h; y0++) for (let x0 = 2; x0 < k.w; x0++) {
    if (!free(x0, y0)) continue;
    const score = Math.abs(Math.hypot((x0 + 2 - cx) / 15, (y0 + 1 - cy) / 11) - 1);
    if (score < bestScore) { best = { x0, y0 }; bestScore = score; }
  }
  return best;
}

/** Fog radius for a fog level (0 = clear to the edge, 10 = at the workshop door), in tiles of fogDist. */
/** The workshop inside: one room, every station a place of its own (docs/STATIONEN.md). Processing stations stand
 * from the start, covered with cloth until their ring (verarbeiten.ts). */
export function makeWerkstatt(ausbau: readonly string[] = [], bluetenGestell = false): Karte {
  const w = 17, h = 12;
  const k = { w, h, tiles: new Array<number>(w * h).fill(T.dielen), spots: [] as Spot[] };
  rect(k, 0, 0, w, 2, T.mauer);
  rect(k, 0, 0, 1, h, T.mauer); rect(k, w - 1, 0, 1, h, T.mauer); rect(k, 0, h - 1, w, 1, T.mauer);
  const door = { x: 8, y: h - 1 };
  k.tiles[idx(k, door.x, door.y)] = T.tuer;
  k.spots.push({ kind: "ausgang", x: door.x, y: door.y - 1, label: "Hinaus nach Letzthof" });
  const put = (station: StationId, label: string, tile: number, tx: number, ty: number, sx: number, sy: number, tw = 1, th = 1) => {
    rect(k, tx, ty, tw, th, tile);
    k.spots.push({ kind: "station", station, x: sx, y: sy, label, area: { x: tx, y: ty, w: tw, h: th } });
  };
  // Back wall: fire, bench, mortar; right wall: shelf, still, ice chest; left wall: measuring table, fire bowl, soaking tub;
  // front corners: grave box and moon window
  put("feuer", "Feuerstelle", T.feuer, 1, 2, 2, 3, 2, 1);
  put("werkbank", "Werkbank", T.werkbank, 7, 2, 8, 3, 3, 1);
  put("reiferegal", "Reiferegal", T.geraet, 6, 2, 6, 3);
  put("moerser", "Mörser", T.geraet, 12, 2, 12, 3);
  put("regal", "Regal", T.regal, w - 2, 2, w - 3, 3, 1, 2);
  put("destille", "Destille", T.geraet, w - 2, 5, w - 3, 5);
  put("eiskiste", "Eiskiste", T.geraet, w - 2, 7, w - 3, 7);
  put("instrumente", "Messtisch", T.messtisch, 1, 5, 2, 5);
  put("feuerschale", "Feuerschale", T.geraet, 1, 7, 2, 7);
  put("bottich", "Einweichbottich", T.geraet, 4, 2, 4, 3);
  // The brewing kettle stands free in the middle of the room (rezepte.ts)
  put("braukessel", "Braukessel", T.kessel, 8, 6, 8, 7);
  put("mischkelch", "Mischkelch", T.geraet, 10, 7, 10, 8);
  put("grabkiste", "Grabkiste", T.geraet, 1, 9, 2, 9);
  put("mondfenster", "Mondfenster", T.geraet, w - 2, 9, w - 3, 9);
  // What the keeper added over the run (ausbau.ts), each in a place of its own so nothing already there moves
  const stelle = (id: AusbauId, label: string, tx: number, ty: number, sx: number, sy: number, tw = 1) => {
    if (!ausbau.includes(id)) return;
    rect(k, tx, ty, tw, 1, T.geraet);
    k.spots.push({ kind: "moebel", moebel: id, x: sx, y: sy, label, area: { x: tx, y: ty, w: tw, h: 1 } });
  };
  if (bluetenGestell) put("trockengestell", "Trockengestell", T.geraet, 5, 5, 5, 6);
  if (ausbau.includes("lehrling")) put("lehrlingspult", "Pult", T.geraet, 12, 8, 12, 9);
  stelle("schrein", "Kodexschrein", 12, 5, 12, 6);
  stelle("staender", "Laternenständer", 5, 8, 5, 9);
  stelle("bett", "Bett", 3, 10, 4, 9, 2);
  stelle("pinnwand", "Pinnwand", 11, 10, 10, 10);
  stelle("truhe", "Truhe", 13, 10, 13, 9);
  return { ...k, start: { x: door.x, y: door.y - 1 }, center: { x: 8, y: 6 } };
}

export function fogRadius(level: number): number {
  return Math.max(3, 20 - level * 1.7);
}
/** Distance from the centre on Letzthof's ellipse (wider than high), so houses at 15x11 and lamps at 19x14 sit on rings. */
export function fogDist(k: Karte, x: number, y: number): number {
  return Math.hypot((x - k.center.x) / (19 / 14), y - k.center.y);
}

/**
 * Tiles the village fog never swallows: a lane from the square to every lamp post and to the gate, and a little
 * clearing around each. Without them, from fog level 5 on no lamp post could be reached (and the gate even sooner),
 * so the one thing that pushes the fog back would be out of reach. `rand` 0: only the line down the middle of each lane.
 */
export function freieWege(k: Karte, rand = 1): Set<number> {
  const keep = new Set<number>();
  const mark = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < k.w && ny < k.h) keep.add(ny * k.w + nx);
    }
  };
  const passable = (t: number) => !versperrt(t);
  for (const sp of k.spots.filter((x) => x.kind === "laterne" || x.kind === "tor")) {
    for (const t of findPath(k, k.start, sp, passable)) mark(t.x, t.y, rand);
    mark(sp.x, sp.y, 2 * rand);
  }
  return keep;
}

/** Breadth-first path on the grid (4 directions), from and to tile coordinates. Returns tiles excluding the start. */
export function findPath(k: Karte, from: { x: number; y: number }, to: { x: number; y: number }, passable: (t: number, x: number, y: number) => boolean): { x: number; y: number }[] {
  const start = from.y * k.w + from.x, goal = to.y * k.w + to.x;
  const prev = new Int32Array(k.w * k.h).fill(-1);
  prev[start] = start;
  const q = [start];
  for (let i = 0; i < q.length; i++) {
    const c = q[i]!;
    if (c === goal) break;
    const cx = c % k.w, cy = (c - cx) / k.w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= k.w || ny >= k.h) continue;
      const j = ny * k.w + nx;
      if (prev[j] !== -1) continue;
      if (j !== goal && !passable(k.tiles[j]!, nx, ny)) continue;
      prev[j] = c;
      q.push(j);
    }
  }
  if (prev[goal] === -1) return [];
  const out: { x: number; y: number }[] = [];
  for (let i = goal; i !== start; i = prev[i]!) out.push({ x: i % k.w, y: Math.floor(i / k.w) });
  return out.reverse();
}

/**
 * An expedition: a narrow path through fog from the bottom to a destination at the top. Path length grows with the ring.
 * Everything off the path is fog: stepping into it starts a fight. Side arms lead to small clearings (docs/WEGE.md);
 * nobody has to walk them. How many encounters and arms: src/game/wege-werte.ts.
 */
export function makePfad(seed: string, ring: number, task: string): Karte {
  const rng = stream(seed, `pfad-${ring}-${task}`);
  const w = 40, h = 32 + ring * 10;
  const k = { w, h, tiles: new Array<number>(w * h).fill(T.nebel), spots: [] as Spot[] };
  let x = Math.floor(w / 2), y = h - 2;
  const start = { x, y };
  k.tiles[idx(k, x, y)] = T.pfad;
  let dir = 0;
  while (y > 3) {
    // Mostly up, with bends; the margin leaves room for the side arms
    const r = rng.next();
    if (r < 0.2 && x > 9) dir = -1; else if (r < 0.4 && x < w - 10) dir = 1; else if (r < 0.75) dir = 0;
    if (dir && rng.chance(0.65)) x += dir; else y--;
    x = Math.max(9, Math.min(w - 10, x));
    k.tiles[idx(k, x, y)] = T.pfad;
  }
  // Destination clearing
  rect(k, x - 2, 1, 5, 3, T.pfad);
  k.tiles[idx(k, x, 1)] = T.ziel;
  const ziel = { x, y: 2 };
  k.spots.push({ kind: "ziel", ...ziel, label: "Ziel" });
  const offen = (t: number) => t === T.pfad || t === T.ziel;
  const weg = findPath({ ...k, start, center: ziel }, start, ziel, offen);
  const frei = (tx: number, ty: number) => tx > 0 && ty > 0 && tx < w - 1 && ty < h - 1 && k.tiles[idx(k, tx, ty)] === T.nebel;
  const mitte = weg.filter((p) => p.y > 6 && p.y < h - 6);

  // Side arms: a few steps off the way, one bend, a 3x3 clearing. Fog stays between an arm and everything else.
  const arme = stream(seed, `pfad-arme-${ring}`);
  const n = WEGE.arme[Math.min(ring, WEGE.arme.length - 1)]!;
  const abzweige: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const teil = mitte.slice(Math.floor((mitte.length * i) / n), Math.floor((mitte.length * (i + 1)) / n));
    for (const p of arme.shuffle([...teil])) {
      const arm = armVon(p, arme.pick([-1, 1]), arme.int(3, 6), arme.pick([-1, 0, 1]), frei) ?? armVon(p, 1, 3, 0, frei) ?? armVon(p, -1, 3, 0, frei);
      if (!arm) continue;
      for (const q of arm.gang) k.tiles[idx(k, q.x, q.y)] = T.pfad;
      rect(k, arm.ende.x - 1, arm.ende.y - 1, 3, 3, T.pfad);
      k.spots.push({ kind: "begegnung", art: "n", index: abzweige.length, ...arm.ende, label: "Lichtung" });
      abzweige.push(p);
      break;
    }
  }

  // Encounters on the way: someone stands on a little bulge beside the stones, evenly spread along the walk
  const orte = stream(seed, `pfad-begegnungen-${ring}`);
  const weit = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
  const zahl = WEGE.begegnungen[Math.min(ring, WEGE.begegnungen.length - 1)]!;
  const belegt = [...abzweige];
  for (let i = 0; i < zahl; i++) {
    const teil = mitte.slice(Math.floor((mitte.length * i) / zahl), Math.floor((mitte.length * (i + 1)) / zahl));
    const platz = orte.shuffle([...teil]).flatMap((p) => ([-1, 1] as const).filter((d) => frei(p.x + d, p.y) && belegt.every((q) => weit(p, q) > 2)).map((d) => ({ p, x: p.x + d, y: p.y })))[0];
    if (!platz) continue;
    k.tiles[idx(k, platz.x, platz.y)] = T.pfad;
    k.spots.push({ kind: "begegnung", art: "w", index: i, x: platz.x, y: platz.y, label: "Jemand am Weg" });
    belegt.push(platz.p);
  }

  // A few finds along the way and in the arms (materials of the ring)
  const besetzt = (p: { x: number; y: number }) => k.spots.some((s) => weit(s, p) < 2);
  const pathTiles = k.tiles.map((t, i) => (t === T.pfad ? { x: i % w, y: Math.floor(i / w) } : null)).filter((p): p is { x: number; y: number } => !!p && p.y > 5 && p.y < h - 4);
  for (let i = 0; i < WEGE.funde + ring; i++) {
    const p = rng.pick(pathTiles.filter((q) => !besetzt(q)));
    k.spots.push({ kind: "fund", ...p, index: i, label: "etwas am Wegrand" });
  }
  // Landmarks of the ring on the path (src/game/nebel.ts: text and the old keeper's pages): one about halfway,
  // the border path has one per third
  const marks = merkmaleFuer(seed, ring);
  marks.forEach((m, i) => {
    const yAt = (h * (i + 1)) / (marks.length + 1);
    const da = mitte.filter((p) => !besetzt(p));
    const band = da.filter((p) => Math.abs(p.y - yAt) < h / (4 * marks.length + 2));
    k.spots.push({ kind: "merkmal", ...rng.pick(band.length ? band : da), index: m.index, label: m.name });
  });
  // Loose stones beside the way
  for (const p of weg) if (rng.chance(0.06)) { const s = rng.pick([-1, 1]); if (frei(p.x + s, p.y)) k.tiles[idx(k, p.x + s, p.y)] = T.stein; }

  // Where the fog can drift over the stones: short bands clear of encounters, forks and both ends
  const baender: { x: number; y: number }[][] = [];
  const bandZahl = WEGE.schwaden.zahl + Math.floor(ring / 2);
  for (let i = 0; i < bandZahl; i++) {
    const von = Math.floor((mitte.length * i) / bandZahl), bis = Math.floor((mitte.length * (i + 1)) / bandZahl) - WEGE.schwaden.lang;
    const moeglich = Array.from({ length: Math.max(0, bis - von) }, (_, j) => mitte.slice(von + j, von + j + WEGE.schwaden.lang))
      .filter((b) => b.every((p) => !besetzt(p) && abzweige.every((q) => weit(p, q) > 1) && baender.flat().every((q) => weit(p, q) > 3)));
    if (moeglich.length) baender.push(orte.pick(moeglich));
  }

  // The signpost (src/game/staetten.ts): a short arm in the first two thirds of the way, off everything else. Drawn last,
  // from its own stream, so nothing above moved when it came.
  const post = stream(seed, `pfad-wegweiser-${ring}`);
  const fern = (p: { x: number; y: number }) => baender.flat().every((q) => weit(p, q) > 1) && k.spots.every((q) => weit(p, q) > 2) && abzweige.every((q) => weit(p, q) > 1);
  const vorn = post.shuffle(mitte.slice(0, Math.ceil((mitte.length * 2) / 3)).filter(fern)), sonst = post.shuffle(weg.slice(2, -3).filter(fern));
  let steht = false;
  for (const p of [...vorn, ...sonst]) {
    const arm = [-1, 1].flatMap((d) => [3, 2].map((l) => armVon(p, d, l, 0, frei))).find((a) => a);
    if (!arm) continue;
    for (const q of arm.gang) k.tiles[idx(k, q.x, q.y)] = T.pfad;
    rect(k, arm.ende.x - 1, arm.ende.y - 1, 3, 3, T.pfad);
    k.spots.push({ kind: "abzweig", ...arm.ende, label: "Wegweiser" });
    steht = true;
    break;
  }
  // No room for an arm: the post stands right beside the way
  if (!steht) for (const p of [...vorn, ...sonst, ...post.shuffle(weg.slice(2, -3))]) {
    const d = [-1, 1].find((e) => frei(p.x + e, p.y) && frei(p.x + 2 * e, p.y));
    if (!d) continue;
    k.tiles[idx(k, p.x + d, p.y)] = T.pfad;
    k.spots.push({ kind: "abzweig", x: p.x + d, y: p.y, label: "Wegweiser" });
    break;
  }

  k.spots.push({ kind: "tor", x: start.x, y: start.y, label: "Zurück nach Letzthof" });
  return { ...k, start, center: ziel, weg, schwaden: baender };
}

/** A side arm from p: `lang` tiles sideways, `knick` tiles up or down on the way, then a clearing. Null if it would touch anything. */
function armVon(p: { x: number; y: number }, seite: number, lang: number, knick: number, frei: (x: number, y: number) => boolean): { gang: { x: number; y: number }[]; ende: { x: number; y: number } } | null {
  const gang: { x: number; y: number }[] = [];
  for (let i = 1; i <= lang; i++) {
    if (i === 3 && knick) gang.push({ x: p.x + seite * i, y: p.y });
    gang.push({ x: p.x + seite * i, y: p.y + (i >= 3 ? knick : 0) });
  }
  const ende = { x: p.x + seite * (lang + 2), y: p.y + (lang >= 3 ? knick : 0) };
  // Room around the arm (from its second tile on) and around the clearing, so no shortcut opens
  const ok = gang.every((q, i) => [-1, 0, 1].every((dy) => frei(q.x, q.y + dy) || (i === 0 && dy !== 0)));
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!frei(ende.x + dx, ende.y + dy) && !gang.some((q) => q.x === ende.x + dx && q.y === ende.y + dy)) return null;
  return ok ? { gang, ende } : null;
}
