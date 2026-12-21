// Which Codex picture goes where (no Phaser, so tests can check every name against the manifests).
// The art comes from the Codex asset orders (docs: /letzte-werkstatt/codex-assets, tools/art); this file only decides
// which frame of which atlas lands on which tile. Map generation stays untouched: same seed, same village.
import { stream } from "../magic/index.ts";
import type { StationId } from "../game/stationen.ts";
import { T, fogDist, tileAt, type Karte, type Spot } from "./karte.ts";

/** Atlases in public/art/atlas (tools/art/atlas.py). */
export const ATLANTEN = { dorf: "kacheln-dorf", nebel: "kacheln-nebel", werk: "werkstatt", fig: "figuren", fx: "effekte", garten: "garten" } as const;
export type Atlas = keyof typeof ATLANTEN;
/** A picture: atlas and frame (the PNG's file name without .png). */
export type Bild = { readonly a: Atlas; readonly f: string };
/** Drawn into the ground canvas: at tile (x, y), shifted by dx/dy pixels (art pixels, 16 per tile). */
export type Decal = Bild & { readonly x: number; readonly y: number; readonly dx?: number; readonly dy?: number };
/** A standing thing, drawn as a sprite sorted by its foot: px/py is the bottom centre in art pixels. */
export type Prop = Bild & { readonly px: number; readonly py: number; readonly tint?: number; readonly station?: StationId };
export type Bühne = { readonly ground: Decal[]; readonly props: Prop[] };

const b = (a: Atlas, f: string): Bild => ({ a, f });
const hash = (x: number, y: number, salt = 0) => {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const pick = <X>(list: readonly X[], r: number) => list[Math.min(list.length - 1, Math.floor(r * list.length))]!;
const bit = (v: boolean) => (v ? "1" : "0");

// ---------- Letzthof ----------

/** Connected tiles of one type (4-neighbourhood), for roofs and walls: each building gets its own 9-slice. */
function components(k: Karte, types: Set<number>): Map<number, { id: number; minX: number; maxX: number; minY: number; maxY: number }> {
  const out = new Map<number, { id: number; minX: number; maxX: number; minY: number; maxY: number }>();
  let next = 0;
  for (let i = 0; i < k.tiles.length; i++) {
    if (!types.has(k.tiles[i]!) || out.has(i)) continue;
    const t = k.tiles[i]!;
    const c = { id: next++, minX: k.w, maxX: 0, minY: k.h, maxY: 0 };
    const q = [i];
    out.set(i, c);
    while (q.length) {
      const j = q.pop()!, x = j % k.w, y = (j - x) / k.w;
      c.minX = Math.min(c.minX, x); c.maxX = Math.max(c.maxX, x); c.minY = Math.min(c.minY, y); c.maxY = Math.max(c.maxY, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy, n = ny * k.w + nx;
        if (nx < 0 || ny < 0 || nx >= k.w || ny >= k.h || out.has(n) || k.tiles[n] !== t) continue;
        out.set(n, c);
        q.push(n);
      }
    }
  }
  return out;
}

/** 9-slice name suffix of (x, y) inside a box: ol o or / l m r / ul u ur. A box one tile high uses the middle row. */
function slice(x: number, y: number, c: { minX: number; maxX: number; minY: number; maxY: number }) {
  const h = c.minX === c.maxX ? "" : x === c.minX ? "l" : x === c.maxX ? "r" : "";
  const v = c.minY === c.maxY ? "" : y === c.minY ? "o" : y === c.maxY ? "u" : "";
  return v + h || "m";
}

const TREES = ["baum_tanne", "baum_tanne", "baum_tanne", "baum_eiche", "baum_eiche", "baum_birke", "baum_kahl"];

export function bühneDorf(k: Karte, seed: string): Bühne {
  const ground: Decal[] = [], props: Prop[] = [], late: Decal[] = [];
  const t = (x: number, y: number) => tileAt(k, x, y);
  const isWeg = (x: number, y: number) => x >= 0 && y >= 0 && x < k.w && y < k.h && (t(x, y) === T.weg || t(x, y) === T.tuer && t(x, y - 1) !== T.mauer);
  const roofs = components(k, new Set([T.dach]));
  const walls = components(k, new Set([T.mauer]));
  const chapel = components(k, new Set([T.kapelle]));
  /** Wide buildings are the workshop (shingles and stone), the rest are houses (thatch and planks). */
  const big = (c: { minX: number; maxX: number }) => c.maxX - c.minX >= 5;
  const rng = stream(seed, "letzthof-kunst");
  const salt = Math.floor(rng.next() * 1000);
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
    const tile = t(x, y), i = y * k.w + x, r = hash(x, y, salt);
    const grass = () => {
      const edge = fogDist(k, x + 0.5, y + 0.5) > 17;
      ground.push({ ...b("dorf", edge && r < 0.35 ? pick(["gras-dunkel_01", "gras-dunkel_02"], r * 3) : pick(["gras_01", "gras_01", "gras_02", "gras_03", "gras_04"], r)), x, y });
    };
    switch (tile) {
      case T.gras: case T.baum: case T.brunnen: case T.zaun: {
        // Earth spreads into the grass at the corners (corner set: oben-links, oben-rechts, unten-links, unten-rechts)
        const m = bit(isWeg(x - 1, y) || isWeg(x, y - 1) || isWeg(x - 1, y - 1)) + bit(isWeg(x + 1, y) || isWeg(x, y - 1) || isWeg(x + 1, y - 1))
          + bit(isWeg(x - 1, y) || isWeg(x, y + 1) || isWeg(x - 1, y + 1)) + bit(isWeg(x + 1, y) || isWeg(x, y + 1) || isWeg(x + 1, y + 1));
        if (m === "0000" || tile !== T.gras) grass();
        else if (m === "1111") ground.push({ ...b("dorf", pick(["weg_01", "weg_02", "weg_03", "weg_04"], r)), x, y });
        else ground.push({ ...b("dorf", `ue-gras-weg_${m}`), x, y });
        if (tile === T.baum) props.push({ ...b("dorf", pick(TREES, hash(x, y, salt + 7))), px: (x + 0.5) * 16 + (r - 0.5) * 6, py: (y + 1) * 16 });
        if (tile === T.brunnen) props.push({ ...b("dorf", "brunnen_dach"), px: (x + 0.5) * 16, py: (y + 1) * 16 });
        if (tile === T.zaun) {
          const z = (nx: number, ny: number) => t(nx, ny) === T.zaun;
          ground.push({ ...b("dorf", `zaun_${bit(z(x, y - 1))}${bit(z(x + 1, y))}${bit(z(x, y + 1))}${bit(z(x - 1, y))}`), x, y });
        }
        if (tile === T.gras && m === "0000") {
          const d = fogDist(k, x + 0.5, y + 0.5), rr = hash(x, y, salt + 3);
          if (d > 8 && d < 17 && rr < 0.025) ground.push({ ...b("dorf", pick(["busch_gruen", "busch_gruen", "busch_beeren", "busch_dorn", "fels_klein", "stumpf_alt"], rr * 40)), x, y });
        }
        break;
      }
      case T.weg: ground.push({ ...b("dorf", pick(["weg_01", "weg_02", "weg_03", "weg_04"], r)), x, y }); break;
      case T.beet: ground.push({ ...b("dorf", "beet_gehackt"), x, y }); break;
      case T.wasser: ground.push({ ...b("dorf", pick(["wasser_01", "wasser_02", "wasser_03"], r)), x, y }); break;
      case T.werkbank:
        ground.push({ ...b("dorf", pick(["weg_01", "weg_02"], r)), x, y });
        props.push({ ...b("dorf", "stand_offen"), px: (x + 0.5) * 16, py: (y + 1) * 16 });
        break;
      case T.dach: {
        const c = roofs.get(i)!;
        ground.push({ ...b("dorf", `${big(c) ? "schindeldach" : "strohdach"}_${slice(x, y, c)}`), x, y });
        break;
      }
      case T.mauer: case T.tuer: {
        const above = t(x, y - 1);
        if (tile === T.tuer && above !== T.mauer && above !== T.dach) {
          // The chapel door stands below the chapel block
          ground.push({ ...b("dorf", pick(["weg_01", "weg_02"], r)), x, y });
          late.push({ ...b("dorf", above === T.kapelle ? "tuer_kapelle" : "tuer_zu"), x, y, dy: -16 });
          break;
        }
        const c = walls.get(i) ?? walls.get(i - 1) ?? walls.get(i + 1);
        const wide = c ? big(c) : false;
        const kind = wide ? "steinwand" : "holzwand";
        ground.push({ ...b("dorf", `${kind}_${c ? slice(x, y, c) : "m"}`), x, y });
        if (tile === T.tuer) late.push({ ...b("dorf", "tuer_zu"), x, y, dy: -16 });
        else if (c && y === c.maxY && (wide ? Math.abs(x - (c.minX + c.maxX) / 2) === 2 : t(x - 2, y) === T.tuer || t(x + 2, y) === T.tuer))
          late.push({ ...b("dorf", wide ? "fenster_laden" : "fenster_licht"), x, y });
        break;
      }
      case T.kapelle: {
        const c = chapel.get(i)!;
        ground.push({ ...b("dorf", `steinwand_${slice(x, y, c)}`), x, y });
        if (y === c.maxY && Math.abs(x - (c.minX + c.maxX) / 2) === 1.5) late.push({ ...b("dorf", "fenster_kapelle-licht"), x, y, dy: -16 });
        break;
      }
      default: grass();
    }
  }
  // Buildings: chimney on the workshop, tower on the chapel
  const done = new Set<number>();
  for (const [i, c] of roofs) {
    if (done.has(c.id) || !big(c)) continue;
    done.add(c.id);
    void i;
    props.push({ ...b("dorf", "kamin_rauch"), px: (c.maxX - 0.5) * 16, py: (c.minY + 1) * 16 });
  }
  for (const c of new Set(chapel.values())) {
    props.push({ ...b("dorf", "kapelle_turm"), px: ((c.minX + c.maxX) / 2 + 0.5) * 16, py: (c.minY + 2) * 16 });
  }
  // Small things where people work: bucket at the well, goods at the stall, graves behind the chapel, a scarecrow
  const free = (x: number, y: number) => t(x, y) === T.gras;
  const spot = (kind: Spot["kind"]) => k.spots.find((s) => s.kind === kind);
  const at = (f: string, x: number, y: number) => { if (free(x, y)) late.push({ ...b("dorf", f), x, y }); };
  const well = spot("brunnen"); if (well) { at("eimer", well.x - 1, well.y + 1); at("trog", well.x - 2, well.y - 1); }
  const stall = spot("kraemer"); if (stall) { at("fass", stall.x + 2, stall.y + 1); at("sack", stall.x + 2, stall.y - 1); at("kiste", stall.x + 3, stall.y + 1); }
  const chap = spot("kapelle");
  if (chap) [[3, -1], [4, -2], [5, -1], [4, 0], [6, -2]].forEach(([dx, dy], n) => at(pick(["grab_stein", "grab_kreuz", "grab_alt", "grab_schief", "grab_frisch"], n / 5), chap.x + dx!, chap.y + dy!));
  const beds = k.spots.filter((s) => s.kind === "beet");
  if (beds.length) { const f = beds[0]!; if (free(f.x - 2, f.y + 1) && free(f.x - 2, f.y + 2)) props.push({ ...b("dorf", "vogelscheuche"), px: (f.x - 1.5) * 16, py: (f.y + 3) * 16 }); }
  const tor = spot("tor"); if (tor && free(tor.x - 1, tor.y - 1)) props.push({ ...b("dorf", "schild_rechts"), px: (tor.x - 0.5) * 16, py: tor.y * 16 });
  for (const h of k.spots.filter((s) => s.kind === "haus")) if (h.index! % 3 === 0) at(pick(["holzstapel", "fass", "regentonne", "hackklotz"], (h.index! / 3) % 1 + hash(h.x, h.y) * 0.99), h.x + 2, h.y - 1);
  return { ground: [...ground, ...late], props };
}

// ---------- Fog path ----------

/** The landscape that shows at the path's edge, by ring (prompt 06: moor ring 1, forest 1–2, shore 2, ruins 3, fog land 4). */
const LAND: Record<number, string[]> = {
  0: ["wald-deko_farn", "wald-deko_wurzel", "wald-deko_stamm", "wald-deko_tanne"],
  1: ["moor-deko_bult", "moor-deko_wollgras", "moor-deko_totholz", "moor-deko_tuempel", "wald-deko_farn", "wald-deko_wurzel"],
  2: ["wald-deko_dornen", "wald-deko_pilzring", "ufer-deko_schilf", "ufer-deko_treibholz", "ufer-deko_stein-wasser", "wald-deko_tanne"],
  3: ["ruinen-deko_geroell", "ruinen-deko_mauerstumpf", "ruinen-deko_saeule", "ruinen-deko_bogen", "ruinen-deko_kette"],
  4: ["nebelland-deko_stuhl", "nebelland-deko_tuer", "nebelland-deko_spiegel", "nebelland-deko_glocke", "nebelland-deko_treppe", "nebelland-deko_schatten"],
};
const FOG: Record<number, string[]> = {
  0: ["nebel_01", "nebel_01", "nebel_01", "nebel_02", "nebel_03", "nebel_04"],
  1: ["nebel_01", "nebel_01", "nebel_01", "nebel_02", "nebel_03", "nebel_04"],
  2: ["nebel-dicht_01", "nebel-dicht_01", "nebel-dicht_02"],
  3: ["nebel-erdrueckend_01", "nebel-erdrueckend_01", "nebel-erdrueckend_02"],
  4: ["nebel-erdrueckend_01", "nebel-erdrueckend_01", "nebel-erdrueckend_02"],
};
/** Ring 4: the fog follows laws of its own; now and then one of its signs shows in the ground. */
const RING4 = ["ring4_01", "ring4_02", "ring4_03", "ring4_04", "ring4_05", "ring4_06", "ring4_07", "ring4_08", "ring4_09", "ring4_10", "ring4_11", "ring4_12"];
export const FUNDSTELLEN = ["kraut", "pilze", "rinde", "beeren", "knochen", "harz", "torf", "kreide", "salz", "glas", "eisen", "muschel", "wollgras", "asche", "glimmer", "fragment"] as const;
export const ZIELE = ["ruin", "grave", "well", "grove", "bog", "shrine", "farm", "camp", "wreck", "bridge", "mill", "cave"] as const;

/** One fog tile (also used when a fight clears a tile and it becomes path). */
export function pfadKachel(k: Karte, x: number, y: number, ring: number): Decal[] {
  const r = hash(x, y, ring), tile = tileAt(k, x, y);
  const open = (nx: number, ny: number) => { const t = tileAt(k, nx, ny); return t === T.pfad || t === T.ziel; };
  const out: Decal[] = [];
  if (tile === T.pfad || tile === T.ziel) {
    out.push({ ...b("nebel", `pfad_${bit(open(x, y - 1))}${bit(open(x + 1, y))}${bit(open(x, y + 1))}${bit(open(x - 1, y))}`), x, y });
    return out;
  }
  const r4 = hash(x, y, 77);
  out.push({ ...b("nebel", ring >= 4 && r4 < 0.06 ? pick(RING4, r4 / 0.06) : pick(FOG[Math.max(0, Math.min(4, ring))]!, r)), x, y });
  if (tile === T.stein) { out.push({ ...b("nebel", pick(["pfad-deko_steinmaennchen", "pfad-deko_pflock", "pfad-deko_zweigkreuz", "pfad-deko_laternenrest"], r)), x, y }); return out; }
  // Near the path the land the fog swallowed still shows through
  let near = false;
  for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) if (open(x + dx, y + dy)) { near = true; break; }
  const rr = hash(x, y, ring + 11);
  if (near && rr < 0.13) out.push({ ...b("nebel", pick(LAND[Math.max(0, Math.min(4, ring))]!, rr / 0.13)), x, y });
  return out;
}

export function bühnePfad(k: Karte, ring: number, destination?: string): Bühne {
  const ground: Decal[] = [], props: Prop[] = [];
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) ground.push(...pfadKachel(k, x, y, ring));
  const ziel = k.spots.find((s) => s.kind === "ziel");
  if (ziel) {
    const dest = (ZIELE as readonly string[]).includes(destination ?? "") ? destination! : pick(ZIELE, hash(ziel.x, k.h));
    props.push({ ...b("nebel", `ziel_${dest}`), px: (ziel.x + 0.5) * 16, py: ziel.y * 16 });
  }
  return { ground, props };
}

/** The find spot picture for find n on a path (full until taken). */
export const fundBild = (seed: string, n: number, voll: boolean): Bild => b("nebel", `fundstelle_${pick(FUNDSTELLEN, hash(n, seed.length, 5))}_${voll ? "voll" : "leer"}`);
export const merkmalBild: Bild = b("nebel", "grenzstein_wach");

// ---------- The workshop inside ----------

/** Station → picture: in use, and covered (cloth: shown dark). Frames of an animation are listed in order. */
export const STATION_BILD: Record<string, { an: string[]; aus: string }> = {
  feuer: { an: ["feuerstelle_klein_01", "feuerstelle_klein_02", "feuerstelle_klein_03"], aus: "feuerstelle_aus" },
  werkbank: { an: ["werkbank_stufe-1"], aus: "werkbank_stufe-1" },
  moerser: { an: ["moerser_leer"], aus: "moerser_leer" },
  regal: { an: ["regal_voll"], aus: "regal_leer" },
  destille: { an: ["destille_leer"], aus: "destille_leer" },
  eiskiste: { an: ["eiskiste_leer"], aus: "eiskiste_leer" },
  instrumente: { an: ["messtisch_leer"], aus: "messtisch_leer" },
  feuerschale: { an: ["feuerschale_leer"], aus: "feuerschale_leer" },
  bottich: { an: ["einweichbottich_leer"], aus: "einweichbottich_leer" },
  braukessel: { an: ["kessel_arbeitet_01", "kessel_arbeitet_02"], aus: "kessel_leer" },
  grabkiste: { an: ["grabkiste_leer"], aus: "grabkiste_leer" },
  mondfenster: { an: ["mondfenster_leer"], aus: "mondfenster_leer" },
};
/** The measuring table fills up with the instruments you own. */
export const messtisch = (n: number) => (n <= 0 ? "messtisch_leer" : `messtisch_${Math.min(3, n)}`);

export function bühneWerkstatt(k: Karte, usable: (id: StationId) => boolean, instruments = 0): Bühne {
  const ground: Decal[] = [], props: Prop[] = [], late: Decal[] = [];
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
    const tile = tileAt(k, x, y), r = hash(x, y, 3);
    if (tile === T.mauer || tile === T.tuer) {
      const side = x === 0 ? "l" : x === k.w - 1 ? "r" : "";
      const edge = y === 0 ? "o" : y === 1 || y === k.h - 1 ? "u" : "";
      ground.push({ ...b("werk", `innenwand-holz_${edge + side || "m"}`), x, y });
      if (tile === T.tuer) late.push({ ...b("werk", "innen_tuer-zu"), x, y });
    } else ground.push({ ...b("werk", pick(["dielen_01", "dielen_02", "dielen_03", "dielen_04"], r)) /* the grey dielen-alt clash with the warm planks */, x, y });
  }
  // The rug under the kettle, two fog windows and herbs on the beam in the back wall
  const kessel = k.spots.find((s) => s.station === "braukessel")?.area;
  if (kessel) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const name = `${dy < 0 ? "o" : dy > 0 ? "u" : ""}${dx < 0 ? "l" : dx > 0 ? "r" : ""}` || "m";
      late.push({ ...b("werk", `teppich_${name}`), x: kessel.x + dx, y: kessel.y + dy });
    }
  }
  for (const x of [6, 11]) if (tileAt(k, x, 1) === T.mauer) late.push({ ...b("werk", "innen_fenster-nebel"), x, y: 1 });
  late.push({ ...b("werk", "innen_balken-kraeuter"), x: 14, y: 0, dy: 8 });
  for (const sp of k.spots) {
    if (sp.kind !== "station" || !sp.station || !sp.area) continue;
    const a = sp.area, def = STATION_BILD[sp.station];
    if (!def) continue;
    const on = usable(sp.station);
    const f = sp.station === "instrumente" ? messtisch(instruments) : on ? def.an[0]! : def.aus;
    // Against a side wall the picture leans on the wall; otherwise it stands centred on its tiles
    const w = /^(regal_)/.test(f) ? 16 : 32;
    const left = a.x * 16, right = (a.x + a.w) * 16;
    const px = a.x <= 1 ? left + w / 2 : a.x + a.w >= k.w - 1 ? right - w / 2 : (left + right) / 2;
    props.push({ ...b("werk", f), px, py: (a.y + a.h) * 16, tint: on ? undefined : 0x5a5a5a, station: sp.station });
  }
  // A few things that live here
  const put = (f: string, x: number, y: number) => { if (tileAt(k, x, y) === T.dielen && !k.spots.some((s) => s.x === x && s.y === y)) late.push({ ...b("werk", f), x, y }); };
  put("moebel_fass", 6, 2); put("moebel_scheite", 3, 3); put("moebel_korb", 14, 10); put("moebel_hocker", 10, 7); put("moebel_kiste", 6, 10);
  return { ground: [...ground, ...late], props };
}

// ---------- Figures ----------

/** Villager slug → figure (figuren atlas, leute_<name>). Settlers without an entry get one by age and sex. */
export const FIGUR: Record<string, string> = {
  "agnes-ruoff": "hebamme", "ambros-zehnder": "mesner", "gerlinde-haas": "schankwirtin", "hieronymus-strobl": "schulmeister",
  "jost-imhof": "holzfaeller", "kaspar-imhof": "junge", "kunigunde-pfister": "baecker", "leonhard-eisele": "schmied",
  "mechthild-raitz": "maedchen", "ottilie-brandauer": "kraemerin", "walburga-imhof": "baeuerin-jung", "wendelin-faehr": "faehrmann",
  // Settlers from the rings (Codex order 15): Codex's picks, with distinct figures where two would look alike
  "elsbeth-reiter": "waescherin", "veit-reiter": "knecht", "hedwig-saumer": "weberin", "ulrich-karg": "zimmermann",
  "salome-gruber": "totengraeber", "trude-moos": "waise", "anselm-feder": "schneider", "dietrich-gassner": "imker",
};
const ANDERE_F = ["magd", "weberin", "waescherin", "toepferin", "schaeferin", "muellerin", "jaegerin", "gaensehirtin"];
const ANDERE_M = ["knecht", "zimmermann", "kuefer", "seiler", "gerber", "koehler", "imker", "fischer"];
export function figurOf(id: string, def?: { sex?: string; age?: number }): string {
  const slug = id.replace(/^bewohner:/, ""); // villager ids carry the content prefix, FIGUR is keyed by slug
  if (FIGUR[slug]) return `leute_${FIGUR[slug]}`;
  const r = hash(id.length, [...id].reduce((s, c) => s + c.charCodeAt(0), 0));
  const f = def?.sex === "f" || def?.sex === "w";
  const age = def?.age ?? 40;
  if (age < 16) return `leute_${f ? "maedchen" : "junge"}`;
  if (age > 65) return `leute_${f ? "witwe" : "witwer"}`;
  return `leute_${pick(f ? ANDERE_F : ANDERE_M, r)}`;
}

export type Richtung = "unten" | "oben" | "links" | "rechts";
/** The keeper's frame: standing, or walking frame 1–4. Player 2 has only a walk cycle facing down. */
export function hüterBild(n: 1 | 2, dir: Richtung, schritt: number | null): string {
  const who = n === 1 ? "hueter" : "hueter2";
  if (n === 2 && dir !== "unten") return `${who}_${dir}_stand`;
  return schritt === null ? `${who}_${dir}_stand` : `${who}_${dir}_geh_0${(schritt % 4) + 1}`;
}

/** Every picture this file can name (for the manifest test). */
export function alleNamen(): Bild[] {
  const out: Bild[] = [];
  for (const f of [...TREES, "brunnen_dach", "stand_offen", "kamin_rauch", "kapelle_turm", "vogelscheuche", "schild_rechts", "tuer_zu", "tuer_kapelle", "fenster_laden", "fenster_licht", "fenster_kapelle-licht", "eimer", "trog", "fass", "sack", "kiste", "holzstapel", "regentonne", "hackklotz", "grab_stein", "grab_kreuz", "grab_alt", "grab_schief", "grab_frisch", "beet_gehackt", "busch_gruen", "busch_beeren", "busch_dorn", "fels_klein", "stumpf_alt", "gras-dunkel_01", "gras-dunkel_02"])
    out.push(b("dorf", f));
  for (const p of ["gras_0", "weg_0"]) for (let i = 1; i <= 4; i++) out.push(b("dorf", p + i));
  for (let i = 1; i <= 3; i++) out.push(b("dorf", `wasser_0${i}`));
  for (const kind of ["schindeldach", "strohdach", "steinwand", "holzwand"]) for (const s of ["ol", "o", "or", "l", "m", "r", "ul", "u", "ur"]) out.push(b("dorf", `${kind}_${s}`));
  for (let m = 0; m < 16; m++) {
    const s = m.toString(2).padStart(4, "0");
    out.push(b("dorf", `zaun_${s}`), b("nebel", `pfad_${s}`));
    if (s !== "0000" && s !== "1111") out.push(b("dorf", `ue-gras-weg_${s}`));
  }
  for (const list of [...Object.values(LAND), ...Object.values(FOG), RING4]) for (const f of list) out.push(b("nebel", f));
  for (const f of ["pfad-deko_steinmaennchen", "pfad-deko_pflock", "pfad-deko_zweigkreuz", "pfad-deko_laternenrest", merkmalBild.f]) out.push(b("nebel", f));
  for (const z of ZIELE) out.push(b("nebel", `ziel_${z}`));
  for (const f of FUNDSTELLEN) out.push(b("nebel", `fundstelle_${f}_voll`), b("nebel", `fundstelle_${f}_leer`));
  for (const d of Object.values(STATION_BILD)) for (const f of [...d.an, d.aus]) out.push(b("werk", f));
  for (let n = 0; n <= 3; n++) out.push(b("werk", messtisch(n)));
  for (const f of ["innen_tuer-zu", "innen_fenster-nebel", "innen_balken-kraeuter", "dielen-alt_01", "dielen-alt_02", "moebel_fass", "moebel_scheite", "moebel_korb", "moebel_hocker", "moebel_kiste"]) out.push(b("werk", f));
  for (let i = 1; i <= 4; i++) out.push(b("werk", `dielen_0${i}`));
  for (const s of ["ol", "o", "or", "l", "m", "r", "ul", "u", "ur"]) out.push(b("werk", `innenwand-holz_${s}`), b("werk", `teppich_${s}`));
  for (const f of [...Object.values(FIGUR), ...ANDERE_F, ...ANDERE_M, "maedchen", "junge", "witwe", "witwer"]) out.push(b("fig", `leute_${f}`));
  for (const n of [1, 2] as const) for (const d of ["unten", "oben", "links", "rechts"] as const) for (const st of [null, 0, 1, 2, 3]) out.push(b("fig", hüterBild(n, d, st)));
  return out;
}
