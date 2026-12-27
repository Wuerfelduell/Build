// Which Codex picture goes where (no Phaser, so tests can check every name against the manifests).
// The art comes from the Codex asset orders (docs: /letzte-werkstatt/codex-assets, tools/art); this file only decides
// which frame of which atlas lands on which tile. Map generation stays untouched: same seed, same village.
import { stream } from "../magic/index.ts";
import { station, type StationId } from "../game/stationen.ts";
import type { Schatten } from "./boden.ts";
import { T, WEITERE_BEETE, fogDist, freieWege, tileAt, type Karte, type Spot } from "./karte.ts";

/** Atlases in public/art/atlas (tools/art/atlas.py). */
export const ATLANTEN = { dorf: "kacheln-dorf", nebel: "kacheln-nebel", werk: "werkstatt", fig: "figuren", fx: "effekte", garten: "garten", bau: "bauten" } as const;
export type Atlas = keyof typeof ATLANTEN;
/** A picture: atlas and frame (the PNG's file name without .png). */
export type Bild = { readonly a: Atlas; readonly f: string };
/** Drawn into the ground canvas: at tile (x, y), shifted by dx/dy pixels (art pixels, 16 per tile). */
export type Decal = Bild & { readonly x: number; readonly y: number; readonly dx?: number; readonly dy?: number };
/** A standing thing, drawn as a sprite sorted by its foot: px/py is the bottom centre in art pixels. */
export type Prop = Bild & { readonly px: number; readonly py: number; readonly tint?: number; readonly station?: StationId; readonly haus?: number; readonly gebäude?: "werkstatt" | "kapelle"; /** A thing on these tiles (bush, barrel, grave, cart): one walks round it, see hindernisse. */ readonly auf?: readonly { readonly x: number; readonly y: number }[] };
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

/** House styles (tools/art/bauten.py): every house gets one, in turn, so neighbours never look alike. */
export const BAUARTEN = ["stroh", "fachwerk", "schindel", "moos", "ziegel", "giebel"] as const;
export type Hausstand = "heil" | "frost" | "leer" | "kaputt";
const dorfSalz = (seed: string) => Math.floor(stream(seed, "letzthof-kunst").next() * 1000);
/** House 9 stands right behind the garden: always a low roof, so it hides no bed. */
export const bauartOf = (index: number, seed: string) => index === 8 ? "stroh" : BAUARTEN[(index * 5 + dorfSalz(seed)) % BAUARTEN.length]!;
/** The picture of a house: style by place, door side by index (karte.ts: second or third tile), state by what happened to it. */
export const hausBild = (index: number, seed: string, stand: Hausstand | "licht"): Bild => b("bau", `haus_${bauartOf(index, seed)}_${index % 2 ? "r" : "l"}_${stand}`);
/** Foot of a house in art pixels (bottom centre of its four tiles), from its door spot. */
export const hausFuß = (sp: { x: number; y: number; index?: number }) => ({ px: (sp.x + 1 - (sp.index ?? 0) % 2) * 16, py: sp.y * 16 });
/** Where the smoke leaves a chimney, from the foot of the house. */
export const kaminOf = (index: number, seed: string) => ({ stroh: { x: 17, y: -63 }, moos: { x: 17, y: -63 }, schindel: { x: -17, y: -63 }, ziegel: { x: -17, y: -63 }, fachwerk: { x: 15, y: -59 }, giebel: { x: -17, y: -59 } })[bauartOf(index, seed)];
export const KAMIN_WERKSTATT = { x: 35, y: -96 };

/** Shadows the buildings throw on the ground (boden.ts), in art pixels. */
export function schattenDorf(k: Karte): Schatten[] {
  const out: Schatten[] = [];
  for (const sp of k.spots) {
    if (sp.kind === "haus") { const f = hausFuß(sp); out.push({ x0: f.px - 32, x1: f.px + 32, fuß: f.py, h: 40 }); }
    if (sp.kind === "werkstatt") out.push({ x0: (sp.x + 0.5) * 16 - 56, x1: (sp.x + 0.5) * 16 + 56, fuß: sp.y * 16, h: 56 });
    if (sp.kind === "kapelle") out.push({ x0: (sp.x + 0.5) * 16 - 40, x1: (sp.x + 0.5) * 16 + 40, fuß: (sp.y - 1) * 16, h: 70 });
  }
  return out;
}

const TREES = ["baum_tanne", "baum_tanne", "baum_tanne", "baum_eiche", "baum_eiche", "baum_birke", "baum_kahl"];

/** What stands and lies in Letzthof. The ground itself is painted by boden.ts. */
export function bühneDorf(k: Karte, seed: string, ausbau: readonly string[] = [], rang = 0): Bühne {
  const props: Prop[] = [];
  const t = (x: number, y: number) => tileAt(k, x, y);
  const klein = (f: string, x: number, y: number) => props.push({ ...b("dorf", f), px: (x + 0.5) * 16, py: (y + 1) * 16, auf: [{ x, y }] });
  // A tree is three tiles tall: in front of a door, a lamp post or the gate only something low grows
  const beimBeet = (x: number, y: number) => WEITERE_BEETE.some((o) => { const dx = x - k.center.x - o.dx, dy = y - k.center.y - o.dy; return dx >= -1 && dx <= 2 && dy >= 0 && dy <= 3; });
  const orte = k.spots.filter((s) => s.kind === "haus" || s.kind === "laterne" || s.kind === "tor");
  const verdeckt = (x: number, y: number) => orte.some((s) => Math.abs(s.x - x) <= 1 && y >= s.y && y <= s.y + 2);
  const salt = dorfSalz(seed);
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
    const tile = t(x, y), r = hash(x, y, salt), px = (x + 0.5) * 16, py = (y + 1) * 16;
    if (tile === T.baum && verdeckt(x, y)) props.push({ ...b("dorf", pick(["stumpf_alt", "busch_gruen", "busch_dorn", "fels_klein"], hash(x, y, salt + 7))), px, py });
    else if (tile === T.baum) props.push({ ...b("dorf", pick(TREES, hash(x, y, salt + 7))), px: px + Math.round((r - 0.5) * 8), py: py - Math.round(hash(x, y, salt + 8) * 5) });
    if (tile === T.brunnen) props.push({ ...b("dorf", "brunnen_dach"), px, py });
    if (tile === T.werkbank) props.push({ ...b("dorf", "stand_offen"), px, py });
    if (tile === T.zaun) {
      const z = (nx: number, ny: number) => t(nx, ny) === T.zaun;
      props.push({ ...b("dorf", `zaun_${bit(z(x, y - 1))}${bit(z(x + 1, y))}${bit(z(x, y + 1))}${bit(z(x - 1, y))}`), px, py });
    }
    if (tile === T.gras) {
      const d = fogDist(k, x + 0.5, y + 0.5), rr = hash(x, y, salt + 3);
      const amWeg = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => t(x + dx!, y + dy!) === T.weg);
      if (!amWeg && !beimBeet(x, y) && d > 8 && d < 17 && rr < 0.03) klein(pick(["busch_gruen", "busch_gruen", "busch_beeren", "busch_dorn", "fels_klein", "stumpf_alt"], rr / 0.03), x, y);
    }
  }
  for (const sp of k.spots) {
    if (sp.kind === "haus") props.push({ ...hausBild(sp.index!, seed, "heil"), ...hausFuß(sp), haus: sp.index! });
    if (sp.kind === "werkstatt") props.push({ ...b("bau", "werkstatt_heil"), px: (sp.x + 0.5) * 16, py: sp.y * 16, gebäude: "werkstatt" });
    if (sp.kind === "kapelle") props.push({ ...b("bau", "kapelle_heil"), px: (sp.x + 0.5) * 16, py: (sp.y - 1) * 16, gebäude: "kapelle" });
  }
  // Small things where people work: bucket at the well, goods at the stall, graves behind the chapel, a scarecrow
  const free = (x: number, y: number) => t(x, y) === T.gras;
  const spot = (kind: Spot["kind"]) => k.spots.find((s) => s.kind === kind);
  const at = (f: string, x: number, y: number) => { if (free(x, y)) klein(f, x, y); };
  const well = spot("brunnen"); if (well) { at("eimer", well.x - 1, well.y + 1); at("trog", well.x - 2, well.y - 1); }
  const stall = spot("kraemer"); if (stall) { at("fass", stall.x + 2, stall.y + 1); at("sack", stall.x + 2, stall.y - 1); at("kiste", stall.x + 3, stall.y + 1); }
  const chap = spot("kapelle");
  if (chap) [[3, -1], [4, -2], [5, -1], [4, 0], [6, -2]].forEach(([dx, dy], n) => at(pick(["grab_stein", "grab_kreuz", "grab_alt", "grab_schief", "grab_frisch"], n / 5), chap.x + dx!, chap.y + dy!));
  const beds = k.spots.filter((s) => s.kind === "beet");
  if (beds.length) { const f = beds[0]!; if (free(f.x - 2, f.y + 1) && free(f.x - 2, f.y + 2)) props.push({ ...b("dorf", "vogelscheuche"), px: (f.x - 1.5) * 16, py: (f.y + 3) * 16, auf: [{ x: f.x - 2, y: f.y + 2 }] }); }
  // What the keeper has added to the village (ausbau.ts), and what gathers around a workshop that people talk about
  const hof = spot("werkstatt"), da = (id: string) => ausbau.includes(id);
  const kompost = k.spots.find((s) => s.station === "kompost")?.area; if (kompost) props.push({ ...b("dorf", "kompost"), px: (kompost.x + 1) * 16, py: (kompost.y + 1) * 16 });
  if (da("regentonne") && beds.length > 1) props.push({ ...b("dorf", "regentonne"), px: (beds[0]!.x + 2.5) * 16, py: (beds[0]!.y + 2) * 16, auf: [{ x: beds[0]!.x + 2, y: beds[0]!.y + 1 }] });
  if (da("korb") && well) props.push({ ...b("werk", "moebel_korb"), px: (well.x - 0.5) * 16, py: (well.y + 1) * 16 + 10 });
  if (da("winde") && well) { props.push({ ...b("dorf", "eimer"), px: (well.x - 2) * 16 + 4, py: (well.y + 1) * 16 + 2 }, { ...b("dorf", "kiste"), px: (well.x - 2) * 16 - 8, py: (well.y + 1) * 16 }); }
  if (hof) {
    const mitte = (hof.x + 0.5) * 16, wand = hof.y * 16;
    if (da("bank")) props.push({ ...b("dorf", "bank"), px: mitte + 34, py: wand + 12, auf: [{ x: hof.x + 2, y: hof.y }, { x: hof.x + 3, y: hof.y }] });
    if (rang >= 1) props.push({ ...b("dorf", "holzstapel"), px: mitte - 40, py: wand + 8, auf: [{ x: hof.x - 3, y: hof.y }, { x: hof.x - 2, y: hof.y }] });
    if (rang >= 2) props.push({ ...b("dorf", "karren"), px: mitte - 74, py: wand + 14, auf: [{ x: hof.x - 5, y: hof.y }, { x: hof.x - 4, y: hof.y }] });
    if (rang >= 3) for (const dx of [-15, 15]) props.push({ ...b("werk", "moebel_laterne"), px: mitte + dx, py: wand + 6 });
    if (rang >= 4) props.push({ ...b("fx", "umwelt_fahne_01"), px: mitte + 58, py: wand - 2 });
  }
  const tor = spot("tor"); if (tor && free(tor.x - 1, tor.y - 1)) props.push({ ...b("dorf", "schild_rechts"), px: (tor.x - 0.5) * 16, py: tor.y * 16 });
  for (const h of k.spots.filter((s) => s.kind === "haus")) if (h.index! % 3 === 0) at(pick(["holzstapel", "fass", "regentonne", "hackklotz"], (h.index! / 3) % 1 + hash(h.x, h.y) * 0.99), h.x + 2, h.y - 1);
  return { ground: [], props };
}

/** Tiles of the village taken by small things, as y * w + x. Never in the middle of a lane the fog leaves open, and never a place one uses: there one steps over them. */
export function hindernisse(k: Karte, props: readonly Prop[]): Set<number> {
  const lassen = freieWege(k, 0);
  for (const s of k.spots) lassen.add(s.y * k.w + s.x);
  return new Set(props.flatMap((p) => (p.auf ?? []).map((a) => a.y * k.w + a.x).filter((i) => !lassen.has(i))));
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
export const FUNDSTELLEN = ["kraut", "pilze", "rinde", "beeren", "knochen", "harz", "torf", "kreide", "salz", "glas", "eisen", "muschel", "wollgras", "asche", "glimmer", "fragment"] as const;
export const ZIELE = ["ruin", "grave", "well", "grove", "bog", "shrine", "farm", "camp", "wreck", "bridge", "mill", "cave"] as const;

const offen = (k: Karte, x: number, y: number) => { const t = tileAt(k, x, y); return t === T.pfad || t === T.ziel; };
/** Tiles to the nearest path tile, up to `max` (the fog is thin beside the path and closes further out). */
export function pfadAbstand(k: Karte, max = 6): Float32Array {
  const out = new Float32Array(k.w * k.h).fill(max);
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
    if (!offen(k, x, y)) continue;
    for (let dy = -max; dy <= max; dy++) for (let dx = -max; dx <= max; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < k.w && ny < k.h) out[ny * k.w + nx] = Math.min(out[ny * k.w + nx]!, Math.hypot(dx, dy));
    }
  }
  return out;
}

/** What lies on one tile of a fog path (also used when a fight clears a tile and it becomes path). The ground is boden.ts. */
export function pfadKachel(k: Karte, x: number, y: number, ring: number): Decal[] {
  const tile = tileAt(k, x, y), out: Decal[] = [];
  if (offen(k, x, y) || x < 0 || y < 0 || x >= k.w || y >= k.h) return out;
  if (tile === T.stein) return [{ ...b("nebel", pick(["pfad-deko_steinmaennchen", "pfad-deko_pflock", "pfad-deko_zweigkreuz", "pfad-deko_laternenrest"], hash(x, y, ring))), x, y }];
  // The land the fog swallowed: closer to the path you see more of it
  let nah = 9;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (offen(k, x + dx, y + dy)) nah = Math.min(nah, Math.max(Math.abs(dx), Math.abs(dy)));
  const rr = hash(x, y, ring + 11), p = nah <= 1 ? 0.2 : nah <= 3 ? 0.16 : 0.05;
  // Shifted a little off the grid, but never onto the path
  const weg = (r: number, dx: number, dy: number) => { const v = Math.round((r - 0.5) * 6); return offen(k, x + Math.sign(v) * dx, y + Math.sign(v) * dy) ? -v : v; };
  if (rr < p) out.push({ ...b("nebel", pick(LAND[Math.max(0, Math.min(4, ring))]!, rr / p)), x, y, dx: weg(hash(x, y, ring + 12), 1, 0), dy: weg(hash(x, y, ring + 13), 0, 1) });
  return out;
}

/** Trees and dead trunks beside the paths, by ring: which, and how many of the free tiles carry one. */
const BÄUME: Record<number, { f: string[]; p: number }> = {
  0: { f: ["baum_tanne", "baum_tanne", "baum_eiche", "baum_birke", "baum_kahl"], p: 0.17 },
  1: { f: ["baum_kahl", "baum_kahl", "baum_birke"], p: 0.05 },
  2: { f: ["baum_tanne", "baum_tanne", "baum_tanne", "baum_kahl"], p: 0.27 },
  3: { f: ["baum_kahl"], p: 0.03 },
  4: { f: ["baum_kahl"], p: 0.05 },
};

export function bühnePfad(k: Karte, ring: number, destination?: string): Bühne {
  const ground: Decal[] = [], props: Prop[] = [];
  const wald = BÄUME[Math.max(0, Math.min(4, ring))]!;
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
    ground.push(...pfadKachel(k, x, y, ring));
    // A tree is three tiles tall and two wide: only where it hides no piece of the path
    if (tileAt(k, x, y) !== T.nebel || hash(x, y, ring + 21) >= wald.p) continue;
    let verdeckt = false;
    for (let dy = -3; dy <= 0 && !verdeckt; dy++) for (let dx = -1; dx <= 1; dx++) if (offen(k, x + dx, y + dy) || tileAt(k, x + dx, y + dy) === T.stein) { verdeckt = true; break; }
    if (!verdeckt) props.push({ ...b("dorf", pick(wald.f, hash(x, y, ring + 22))), px: (x + 0.5) * 16, py: (y + 1) * 16 - Math.round(hash(x, y, ring + 23) * 5), tint: ring >= 4 ? 0xb8a8d0 : undefined });
  }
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
export const STATION_BILD: Record<string, { an: string[]; aus: string; nachts?: string[]; fertig?: string }> = {
  feuer: { an: ["feuerstelle_klein_01", "feuerstelle_klein_02", "feuerstelle_klein_03"], nachts: ["feuerstelle_gross_01", "feuerstelle_gross_02", "feuerstelle_gross_03"], aus: "feuerstelle_aus" },
  werkbank: { an: ["werkbank_stufe-1"], aus: "werkbank_stufe-1" },
  moerser: { an: ["moerser_leer"], aus: "moerser_leer", fertig: "moerser_fertig" },
  regal: { an: ["regal_voll"], aus: "regal_leer" },
  destille: { an: ["destille_leer"], aus: "destille_leer", fertig: "destille_fertig" },
  eiskiste: { an: ["eiskiste_leer"], aus: "eiskiste_leer", fertig: "eiskiste_fertig" },
  instrumente: { an: ["messtisch_leer"], aus: "messtisch_leer" },
  feuerschale: { an: ["feuerschale_arbeitet_01", "feuerschale_arbeitet_02"], aus: "feuerschale_leer" },
  bottich: { an: ["einweichbottich_leer"], aus: "einweichbottich_leer", fertig: "einweichbottich_fertig" },
  braukessel: { an: ["kessel_arbeitet_01", "kessel_arbeitet_02"], aus: "kessel_leer" },
  grabkiste: { an: ["grabkiste_leer"], aus: "grabkiste_leer", fertig: "grabkiste_fertig" },
  mondfenster: { an: ["mondfenster_leer"], nachts: ["mondfenster_arbeitet_01", "mondfenster_arbeitet_02"], aus: "mondfenster_leer", fertig: "mondfenster_fertig" },
  reiferegal: { an: ["kraemer_flaschen"], aus: "kraemer_leer" },
  mischkelch: { an: ["kapelle_kelch"], aus: "kapelle_kelch" },
  trockengestell: { an: ["trockengestell_arbeitet_01"], aus: "trockengestell_leer" },
  lehrlingspult: { an: ["lehrlingspult_arbeitet_01", "lehrlingspult_arbeitet_02"], aus: "lehrlingspult_leer" },
};
/** The windows of the workshop: by day, at night, and when nothing but fog stands before them. */
export const FENSTER = ["innen_fenster-tag", "innen_fenster-nacht", "innen_fenster-nebel"] as const;
/** The measuring table fills up with the instruments you own. */
export const messtisch = (n: number) => (n <= 0 ? "messtisch_leer" : `messtisch_${Math.min(3, n)}`);

/** What the workshop looks like at this point of the run: upgrades bought, laws in the codex and in the world, lamps burning, fog blossoms hung up. */
export type WerkstattStand = { readonly ausbau: readonly string[]; readonly kodex: number; readonly laternen: number; readonly blueten: number; readonly alleBlueten: boolean; /** Bottles on the Reiferegal, and the pictures of the finished Meisterstücke (kunst.ts). */ readonly reifend?: number; readonly stuecke?: readonly string[];
  /** Ingredients and bottles in the house, processes with something ready to use, something under the earth, instruments owned, deep night. */
  readonly vorrat?: number; readonly fertig?: ReadonlySet<string>; readonly vergraben?: boolean; readonly instrumente?: number; readonly nacht?: boolean };

/** The picture of a station as things stand (more than one: they take turns). */
export function stationBild(id: StationId, on: boolean, w: WerkstattStand): string[] {
  const def = STATION_BILD[id]!, da = (a: string) => w.ausbau.includes(a);
  if (id === "instrumente") return [messtisch(w.instrumente ?? 0)];
  if (id === "werkbank") return [`werkbank_stufe-${da("werkbank3") ? 3 : da("werkbank2") ? 2 : 1}`];
  if (id === "trockengestell") return [w.alleBlueten ? "trockengestell_fertig" : w.blueten ? def.an[0]! : def.aus];
  if (id === "reiferegal") return [w.reifend ? def.an[0]! : def.aus];
  if (id === "regal") return [(w.vorrat ?? 99) >= 14 ? "regal_voll" : w.vorrat ? "regal_halb" : "regal_leer"];
  if (!on) return [def.aus];
  if (id === "grabkiste" && w.vergraben) return ["grabkiste_arbeitet_01", "grabkiste_arbeitet_02"];
  const p = station(id).process;
  if (def.fertig && p && w.fertig?.has(p)) return [def.fertig];
  return w.nacht && def.nachts || def.an;
}
const LEER: WerkstattStand = { ausbau: [], kodex: 0, laternen: 0, blueten: 0, alleBlueten: false };
const stufe = (anteil: number) => Math.max(0, Math.min(5, anteil > 0 ? Math.max(1, Math.floor(anteil * 5)) : 0));

export function bühneWerkstatt(k: Karte, usable: (id: StationId) => boolean, instruments = 0, stand: WerkstattStand = LEER): Bühne {
  const w = { ...stand, instrumente: instruments };
  const da = (id: string) => w.ausbau.includes(id);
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
  // (the two windows are drawn by the scene: they show the hour and the weather, szene.ts)
  late.push({ ...b("werk", "innen_balken-kraeuter"), x: 14, y: 0, dy: 8 });
  for (const sp of k.spots) {
    if (sp.kind !== "station" || !sp.station || !sp.area) continue;
    const a = sp.area, def = STATION_BILD[sp.station];
    if (!def) continue;
    const on = usable(sp.station);
    const f = stationBild(sp.station, on, w)[0]!;
    // Against a side wall the picture leans on the wall; otherwise it stands centred on its tiles
    const breit = /^(regal_)/.test(f) ? 16 : 32;
    const left = a.x * 16, right = (a.x + a.w) * 16;
    const px = a.x <= 1 ? left + breit / 2 : a.x + a.w >= k.w - 1 ? right - breit / 2 : (left + right) / 2;
    props.push({ ...b("werk", f), px, py: (a.y + a.h) * 16, tint: !on ? 0x5a5a5a : sp.station === "braukessel" && da("kessel") ? 0xffc79a : undefined, station: sp.station });
  }
  // Furniture of the upgrades; shrine and lantern stand show how far the keeper has come
  for (const sp of k.spots) {
    if (sp.kind !== "moebel" || !sp.area) continue;
    const f = ({ schrein: `kodex-schrein_stufe-${stufe(w.kodex)}`, staender: `laternenstaender_stufe-${Math.min(5, w.laternen)}`, bett: "moebel_bett", pinnwand: "pinnwand_voll", truhe: "moebel_truhe" } as Record<string, string>)[sp.moebel!];
    if (f) props.push({ ...b("werk", f), px: (sp.area.x + sp.area.w / 2) * 16, py: (sp.area.y + 1) * 16 });
  }
  if (da("sanduhr")) late.push({ ...b("werk", "moebel_sanduhr"), x: 14, y: 2 });
  if (da("docht")) late.push({ ...b("werk", "moebel_kerze"), x: 10, y: 2 });
  // Finished Meisterstücke hang on the back wall over the bench
  (w.stuecke ?? []).forEach((f, i) => { const x = [7, 8, 9, 10, 12, 13][i]; if (x !== undefined && tileAt(k, x, 1) === T.mauer) late.push({ ...b("werk", f), x, y: 1 }); });
  // A few things that live here
  const put = (f: string, x: number, y: number) => { if (tileAt(k, x, y) === T.dielen && !k.spots.some((s) => s.x === x && s.y === y)) late.push({ ...b("werk", f), x, y }); };
  put("moebel_scheite", 3, 3); put("moebel_korb", 14, 10); put("moebel_hocker", 10, 7); put("moebel_kiste", 6, 10);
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
/** The keeper's frame: standing, or walking frame 1–4 (2: the red keeper, tools/art/zweite_figur.py). */
export function hüterBild(n: 1 | 2, dir: Richtung, schritt: number | null): string {
  const who = n === 1 ? "hueter" : "hueter2";
  return schritt === null ? `${who}_${dir}_stand` : `${who}_${dir}_geh_0${(schritt % 4) + 1}`;
}

/** Every picture this file can name (for the manifest test). */
export function alleNamen(): Bild[] {
  const out: Bild[] = [];
  for (const f of [...TREES, "brunnen_dach", "stand_offen", "vogelscheuche", "schild_rechts", "eimer", "trog", "fass", "sack", "kiste", "holzstapel", "regentonne", "hackklotz", "grab_stein", "grab_kreuz", "grab_alt", "grab_schief", "grab_frisch", "busch_gruen", "busch_beeren", "busch_dorn", "fels_klein", "stumpf_alt"])
    out.push(b("dorf", f));
  for (const art of BAUARTEN) for (const s of ["l", "r"]) for (const st of ["heil", "frost", "leer", "kaputt", "licht"]) out.push(b("bau", `haus_${art}_${s}_${st}`));
  for (const g of ["werkstatt", "kapelle"]) for (const st of ["heil", "frost", "licht"]) out.push(b("bau", `${g}_${st}`));
  for (let m = 0; m < 16; m++) {
    const s = m.toString(2).padStart(4, "0");
    out.push(b("dorf", `zaun_${s}`));
  }
  for (const list of Object.values(LAND)) for (const f of list) out.push(b("nebel", f));
  for (const f of ["pfad-deko_steinmaennchen", "pfad-deko_pflock", "pfad-deko_zweigkreuz", "pfad-deko_laternenrest", merkmalBild.f]) out.push(b("nebel", f));
  for (const z of ZIELE) out.push(b("nebel", `ziel_${z}`));
  for (const f of FUNDSTELLEN) out.push(b("nebel", `fundstelle_${f}_voll`), b("nebel", `fundstelle_${f}_leer`));
  for (const d of Object.values(STATION_BILD)) for (const f of [...d.an, d.aus, ...(d.nachts ?? []), ...(d.fertig ? [d.fertig] : [])]) out.push(b("werk", f));
  for (const f of ["regal_halb", "grabkiste_arbeitet_01", "grabkiste_arbeitet_02", ...FENSTER]) out.push(b("werk", f));
  for (let n = 0; n <= 3; n++) out.push(b("werk", messtisch(n)));
  for (let n = 0; n <= 5; n++) out.push(b("werk", `kodex-schrein_stufe-${n}`), b("werk", `laternenstaender_stufe-${n}`));
  for (const f of ["werkbank_stufe-2", "werkbank_stufe-3", "trockengestell_fertig", "moebel_bett", "pinnwand_voll", "moebel_truhe", "moebel_sanduhr", "moebel_kerze", "moebel_laterne", "moebel_becher", "moebel_teekrug", "moebel_teller", "moebel_schluessel", "moebel_spiegel"]) out.push(b("werk", f));
  for (const f of ["kompost", "bank", "karren"]) out.push(b("dorf", f));
  out.push(b("fx", "umwelt_fahne_01"));
  for (const f of ["innen_tuer-zu", "innen_fenster-nebel", "innen_balken-kraeuter", "dielen-alt_01", "dielen-alt_02", "moebel_fass", "moebel_scheite", "moebel_korb", "moebel_hocker", "moebel_kiste"]) out.push(b("werk", f));
  for (let i = 1; i <= 4; i++) out.push(b("werk", `dielen_0${i}`));
  for (const s of ["ol", "o", "or", "l", "m", "r", "ul", "u", "ur"]) out.push(b("werk", `innenwand-holz_${s}`), b("werk", `teppich_${s}`));
  for (const f of [...Object.values(FIGUR), ...ANDERE_F, ...ANDERE_M, "maedchen", "junge", "witwe", "witwer"]) out.push(b("fig", `leute_${f}`));
  for (const n of [1, 2] as const) for (const d of ["unten", "oben", "links", "rechts"] as const) for (const st of [null, 0, 1, 2, 3]) out.push(b("fig", hüterBild(n, d, st)));
  return out;
}
