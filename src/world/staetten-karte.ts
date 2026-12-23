// The places in the fog as maps (docs/WEGE.md "Orte im Nebel"): drawn by hand, the same in every world. Plain data, no
// Phaser. "#" fog, "." stones to walk on, "E" the way back; a letter is a solid thing one uses from the tile below it.
// Rules in src/game/staetten.ts.
import { DINGE, bleichRaetsel, geloest, kerzen, reif, type DingId, type StattId } from "../game/staetten.ts";
import type { RunState } from "../game/run.ts";
import { T, type Karte, type Spot } from "./karte.ts";
import { pfadKachel, type Bild, type Bühne, type Decal, type Prop } from "./kunst-wahl.ts";

type Plan = {
  readonly bild: readonly string[];
  /** Letter → thing (staetten.ts DINGE). */
  readonly dinge: Readonly<Record<string, DingId>>;
  /** Pictures around it: bottom centre in tiles. Behind the stones, so nobody walks through them. */
  readonly deko: readonly (Bild & { readonly x: number; readonly y: number; readonly tint?: number })[];
  /** Flat things on the ground, in tiles. */
  readonly boden?: readonly (Bild & { readonly x: number; readonly y: number })[];
};
const bau = (f: string, x: number, y: number, tint?: number) => ({ a: "bau" as const, f, x, y, ...(tint === undefined ? {} : { tint }) });
const neb = (f: string, x: number, y: number) => ({ a: "nebel" as const, f, x, y });
const dorf = (f: string, x: number, y: number) => ({ a: "dorf" as const, f, x, y });
const werk = (f: string, x: number, y: number) => ({ a: "werk" as const, f, x, y });

export const PLAENE: Record<StattId, Plan> = {
  wachhaus: {
    bild: [
      "###################",
      "###################",
      "###################",
      "###################",
      "########T.#########",
      "#####.........#####",
      "###.............###",
      "###.A..B...C..D.###",
      "###.............###",
      "####...........####",
      "#####.K.....G.#####",
      "######.......######",
      "########...########",
      "#########.#########",
      "#########E#########",
    ],
    dinge: { A: "lampe0", B: "lampe1", C: "lampe2", D: "lampe3", K: "buch", G: "bank", T: "tuer" },
    deko: [bau("haus_moos_l_leer", 9.5, 5), dorf("holzstapel", 5.5, 5), dorf("fass", 13.4, 5)],
  },
  bleiche: {
    bild: [
      "###################",
      "###################",
      "####...........####",
      "###.............###",
      "###..A..B..C..D.###",
      "###.............###",
      "###.............###",
      "####......W....####",
      "#####.........#####",
      "#######.....#######",
      "########...########",
      "#########.#########",
      "#########E#########",
    ],
    dinge: { A: "hemd0", B: "hemd1", C: "hemd2", D: "hemd3", W: "waescherin" },
    deko: [neb("moor-deko_totholz", 2.4, 5), neb("moor-deko_wollgras", 16.6, 6), neb("moor-deko_tuempel", 14.8, 9), neb("moor-deko_wollgras", 3.4, 9), neb("moor-deko_bult", 5.5, 10)],
  },
  glashaus: {
    bild: [
      "#################",
      "#################",
      "#################",
      "#################",
      "####.........####",
      "###...........###",
      "###..A..B..C..###",
      "###...........###",
      "####.........####",
      "#####S......#####",
      "#####......######",
      "#######...#######",
      "########.########",
      "########E########",
    ],
    dinge: { A: "topf0", B: "topf1", C: "topf2", S: "schild" },
    deko: [bau("haus_schindel_r_leer", 8.5, 4, 0x9fe0d0), dorf("trog", 4.4, 4), dorf("vogelscheuche", 13.4, 5), neb("wald-deko_farn", 3.2, 9), neb("wald-deko_pilzring", 14.4, 10)],
  },
  beinhaus: {
    bild: [
      "###################",
      "###################",
      "###################",
      "######.......######",
      "#####....A....#####",
      "####...........####",
      "###.............###",
      "###.F....K....B.###",
      "###.............###",
      "###.............###",
      "####..D.....C..####",
      "####...........####",
      "######.......######",
      "########...########",
      "#########.#########",
      "#########E#########",
    ],
    dinge: { A: "kerze0", B: "kerze1", C: "kerze2", D: "kerze3", F: "kerze4", K: "altar" },
    deko: [neb("ziel_cave", 9.5, 3), dorf("grab_alt", 5.4, 4), dorf("grab_schief", 6.4, 3), dorf("grab_stein", 12.6, 3), dorf("grab_kreuz", 13.7, 4), dorf("grab_alt", 2.4, 10), dorf("grab_kreuz", 16.6, 10)],
  },
  naeherin: {
    bild: [
      "###############",
      "###############",
      "#####.....#####",
      "####.......####",
      "###....N....###",
      "###.........###",
      "####.......####",
      "#####.....#####",
      "######...######",
      "#######.#######",
      "#######E#######",
    ],
    dinge: { N: "frau" },
    deko: [neb("wald-deko_stamm", 4.4, 3), neb("wald-deko_dornen", 10.8, 3), neb("pfad-deko_seil-waagrecht", 6, 2), neb("pfad-deko_seil-waagrecht", 7.5, 2), neb("pfad-deko_seil-waagrecht", 9, 2), neb("ufer-deko_schilf", 3.2, 8), neb("ufer-deko_schilf", 11.6, 7)],
  },
  zollhaus: {
    bild: [
      "#################",
      "#################",
      "#################",
      "#################",
      "#####.......#####",
      "####.........####",
      "###...Z..W....###",
      "###...........###",
      "###...........###",
      "####.........####",
      "######.....######",
      "#######...#######",
      "########.########",
      "########E########",
    ],
    dinge: { Z: "zoellner", W: "waage" },
    deko: [bau("haus_fachwerk_l_kaputt", 8.5, 4), neb("ruinen-deko_saeule", 4.2, 5), neb("ruinen-deko_saeule", 12.8, 5), dorf("karren", 13.6, 9), neb("ruinen-deko_kette", 3.4, 9)],
  },
  laeuthaus: {
    bild: [
      "###################",
      "###################",
      "####...........####",
      "###.............###",
      "###..A..B..C..D.###",
      "###.............###",
      "###.............###",
      "####....S...K..####",
      "#####.........#####",
      "#######.....#######",
      "########...########",
      "#########.#########",
      "#########E#########",
    ],
    dinge: { A: "glocke0", B: "glocke1", C: "glocke2", D: "glocke3", S: "seil", K: "balken" },
    deko: [neb("ruinen-deko_bogen", 9.5, 2), neb("ruinen-deko_mauerstumpf", 4.2, 2), neb("ruinen-deko_mauerstumpf", 14.8, 2), neb("ruinen-deko_geroell", 2.4, 7), neb("ruinen-deko_geroell", 16.4, 6)],
  },
  kammer: {
    bild: [
      "###################",
      "###################",
      "###################",
      "###################",
      "###################",
      "###################",
      "####...........####",
      "###.............###",
      "###....A.B.C....###",
      "###.............###",
      "####...........####",
      "######.......######",
      "########...########",
      "#########.#########",
      "#########E#########",
    ],
    dinge: { A: "lampe", B: "buch", C: "zettel" },
    deko: [bau("werkstatt_heil", 9.5, 6, 0xa8b8c8), dorf("bank", 13.5, 6.2), dorf("regentonne", 4.8, 6.2)],
  },
};

/** Fog around every plan, in tiles: the picture stays full of it on wide screens too. Less of it below the way in, so
 * that the camera shows the place and not what lies behind the keeper. */
const SAUM = { x: 14, y: 8, unten: 1 };

/** The map of a place. Things stand on solid tiles; their spot is the tile below. */
export function makeStatt(id: StattId): Karte {
  const p = PLAENE[id], voll = "#".repeat(p.bild[0]!.length + 2 * SAUM.x), rand = "#".repeat(SAUM.x), oben = Array.from({ length: SAUM.y }, () => voll);
  const bild = [...oben, ...p.bild.map((z) => rand + z + rand), ...oben.slice(0, SAUM.unten)], w = voll.length, h = bild.length;
  const tiles: number[] = [], spots: Spot[] = [];
  let start = { x: 0, y: 0 };
  bild.forEach((zeile, y) => [...zeile].forEach((z, x) => {
    if (z === "E") { start = { x, y }; spots.push({ kind: "ausgang", x, y, label: "Zurück auf den Weg" }); }
    const ding = p.dinge[z];
    if (ding) spots.push({ kind: "ding", ding, x, y: y + 1, label: ding });
    tiles.push(z === "#" ? T.nebel : z === "." || z === "E" ? T.pfad : T.stein);
  }));
  return { w, h, tiles, spots: spots.sort((a, b) => (a.ding ? DINGE[id].indexOf(a.ding) : 99) - (b.ding ? DINGE[id].indexOf(b.ding) : 99)), start, center: { x: Math.floor(w / 2), y: Math.floor(h / 2) } };
}

/** What a thing looks like now. `hemd`: a shirt of that kind (drawn in code, szene.ts); `licht`: colour and reach of its light. */
export type DingBild = { readonly bild: Bild | null; readonly hemd?: number; readonly licht?: { readonly farbe: number; readonly r: number }; readonly alpha?: number; readonly tint?: number };
export function dingBild(s: RunState, id: StattId, d: DingId): DingBild {
  const n = Number(d.at(-1)), da = geloest(s, id), st = s.staetten?.[id];
  const warm = { farbe: 0xffc070, r: 44 };
  switch (id) {
    case "wachhaus":
      if (d.startsWith("lampe")) { const an = da || !!st?.an?.includes(n); return { bild: dorf(an ? "pfahl_licht" : "pfahl_aus", 0, 0), ...(an ? { licht: { farbe: 0xffd890, r: 56 } } : {}) }; }
      return d === "buch" ? { bild: werk("kapelle_pult", 0, 0) } : d === "bank" ? { bild: dorf("bank", 0, 0) } : { bild: null, ...(da ? { licht: warm } : {}) };
    case "bleiche":
      if (d === "waescherin") return { bild: { a: "fig", f: "leute_waescherin" } };
      // The four walk off when they have their names back; new washing hangs there afterwards
      return { bild: null, hemd: da ? (bleichRaetsel(s.seed).hemden[n]! + 2) % 5 : bleichRaetsel(s.seed).hemden[n]!, ...(st?.an?.[n] && !da ? { licht: { farbe: 0xb8d8c8, r: 24 } } : {}) };
    case "glashaus": {
      if (d === "schild") return { bild: dorf("schild_links", 0, 0) };
      const t = st?.toepfe?.[n];
      return { bild: werk(!t ? "grabkiste_leer" : reif(s, t) ? "grabkiste_fertig" : "grabkiste_arbeitet_01", 0, 0), ...(t ? { licht: { farbe: { zutat: 0x9fe87a, muenzen: 0xf0c860, haar: 0xe08080 }[t.was], r: 26 } } : {}) };
    }
    case "beinhaus":
      if (d === "altar") return { bild: werk("kapelle_altar", 0, 0), ...(da ? { licht: { farbe: 0xb0a0e0, r: 50 } } : {}) };
      return kerzen(s)[n] ? { bild: werk("moebel_kerze", 0, 0), licht: warm } : { bild: werk("moebel_kerze-aus", 0, 0) };
    case "naeherin": return { bild: { a: "fig", f: "leute_weberin" }, licht: { farbe: 0xb8d8c8, r: 40 } };
    case "zollhaus": return d === "zoellner" ? { bild: { a: "fig", f: "veraendert_langarm" }, licht: warm } : { bild: werk("messtisch_1", 0, 0), alpha: da ? 0.6 : 1 };
    case "laeuthaus":
      if (d === "balken") return { bild: neb("ruinen-deko_relief", 0, 0) };
      if (d === "seil") return { bild: neb("ufer-deko_netzpfahl", 0, 0), alpha: da ? 0.6 : 1 };
      return { bild: neb("nebelland-deko_glocke", 0, 0), tint: [0xffffff, 0xf09080, 0xb0a8a0, 0x90a8d8][n]! };
    case "kammer":
      if (da) return { bild: werk("moebel_hocker", 0, 0) };
      return d === "lampe" ? { bild: werk("moebel_laterne", 0, 0), licht: { farbe: 0x8090ff, r: 40 } } : d === "buch" ? { bild: werk("moebel_buch-offen", 0, 0), licht: warm } : { bild: werk("moebel_feder", 0, 0), licht: { farbe: 0xb8d8c8, r: 30 } };
  }
}

/** Surroundings of a place: the land of its ring in the fog, and what stands around the stones. The things themselves change and are drawn by the scene. */
export function bühneStatt(k: Karte, id: StattId, ring: number): Bühne {
  const p = PLAENE[id], ground: Decal[] = [];
  const deko = p.deko.map((d) => ({ ...d, x: d.x + SAUM.x, y: d.y + SAUM.y }));
  const nah = (x: number, y: number) => deko.some((d) => Math.abs(d.x - x - 0.5) < 3 && y + 1 >= d.y - 5 && y < d.y + 1);
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) if (k.tiles[y * k.w + x] === T.nebel && !nah(x, y)) ground.push(...pfadKachel(k, x, y, ring));
  for (const d of p.boden ?? []) ground.push({ ...d, x: d.x + SAUM.x, y: d.y + SAUM.y });
  return { ground, props: deko.map((d): Prop => ({ a: d.a, f: d.f, px: d.x * 16, py: d.y * 16, ...(d.tint === undefined ? {} : { tint: d.tint }) })) };
}
/** Every picture a place can name (tests/kunst). */
export const stattBilder = (): Bild[] => Object.values(PLAENE).flatMap((p) => [...p.deko, ...(p.boden ?? [])]);
