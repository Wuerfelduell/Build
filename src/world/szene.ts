// The walkable world: Letzthof by day and night, and the narrow fog path of an expedition.
// Built after the pattern of Forge's WeltSzene (itself after Nebelakten's WorldScene), new and slim; lighting from
// Nebelakten (licht.ts). Movement is tile collision without physics. In co-op (docs/KOOP.md) each half of the screen has
// its own scene with its own keeper; this one shows the other keeper when both are on the same map.
import { Wegweiser } from "./wegweiser.ts";
import { istNeu, nebensachen } from "../game/einfuehrung.ts";
import { raster } from "../ui/raster.ts";
import { FIGUR, HAELFTE, TASTE, eigene, partner } from "../koop/partner.ts";
import Phaser from "phaser";
import type { Game } from "../ui/app.ts";
import type { App } from "../ui/app.ts";
import { day, matName, phase, type RunState } from "../game/run.ts";
import { BALANCE } from "../game/balance.ts";
import { art } from "../ui/icons.ts";
import { nebelOf } from "../game/nebel.ts";
import { DEPTH, Lighting, lichtLage, nachtGrad, stundenLicht, type Light } from "./licht.ts";
import { maleBoden, type Bodenwetter } from "./boden.ts";
import { dayFraction } from "../game/clock.ts";
import { moonOf } from "../game/clock.ts";
import { station, usable, type StationId } from "../game/stationen.ts";
import { unkey } from "../game/verarbeiten.ts";
import { whereAt } from "../dorf/routine.ts";
import { gabeWartet, gerufen, verdaechtig } from "../game/gespraech.ts";
import { Plausch } from "./plausch.ts";
import { Motten } from "./motten.ts";
import { Dorfszenen } from "./dorfszenen.ts";
import type { Place } from "../dorf/vocab.ts";
import { PfadLeben } from "./pfad-leben.ts";
import { StattBild, hemdTextur } from "./staette-bild.ts";
import { bühneStatt, dingBild, makeStatt } from "./staetten-karte.ts";
import { dingDa, dingName, stattName, type StattId } from "../game/staetten.ts";
import { STAETTEN } from "../game/wege-werte.ts";
import { nebelName, wegOf } from "../game/wege.ts";
import { fertigeStuecke, stueckDef } from "../game/kunst.ts";
import { T, TILE, findPath, fogDist, freieWege, fogRadius, makeLetzthof, makePfad, makeWerkstatt, tileAt, versperrt, type Karte, type Spot } from "./karte.ts";
import { LEUTE_FARBEN, SCALE, makeTextures } from "./platzhalter.ts";
import { kunstDa, malen, oberkante, preloadKunst, tex, texSchnee } from "./kunst.ts";
import { Wetter } from "./wetter.ts";
import { Leben } from "./leben.ts";
import { Spuren, hauch } from "./spuren.ts";
import { Spuk } from "./spuk.ts";
import { Augen, Bildrand, Dunst, Fundflug, GRAFIK, Hinweis, Irrlichter, NebelDecke, funken, rauch, staub, stimmungsTexturen } from "./stimmung.ts";
import { brauchtHilfe } from "../game/folgen.ts";
import { rang } from "../game/ausbau.ts";
import { farbeVon } from "../game/chronik.ts";
import { BLUETEN_JE, bluetenZahl, bodenStufe, knospe, lehrlingAufgabe, nass, pflanzen, reif, wuchsStufe } from "../game/garten.ts";
import { blueteFarbe, bluetenTextur } from "./bluete.ts";
import { KAMIN_WERKSTATT, FENSTER, hausBild, hausFuß, hindernisse, kaminOf, stationBild, pfadAbstand, schattenDorf, bühneDorf, bühnePfad, bühneWerkstatt, figurOf, fundBild, hüterBild, merkmalBild, type Bild, type Bühne, type Richtung, type WerkstattStand } from "./kunst-wahl.ts";

const SPEED = 64; // world units per second
const REACH = 1.6 * TILE;

type Controls = { up: string[]; down: string[]; left: string[]; right: string[]; use: string[] };
const P1_KEYS: Controls = { up: ["W", "UP"], down: ["S", "DOWN"], left: ["A", "LEFT"], right: ["D", "RIGHT"], use: ["E"] };
/** Which keeper this scene plays (the red one in the right half). */
const FIGUR_NR = HAELFTE === 2 ? 2 : 1;

type Player = { n: 1 | 2; sprite: Phaser.GameObjects.Image; dir: Richtung; step: number; keys: Record<keyof Controls, Phaser.Input.Keyboard.Key[]>; path: { x: number; y: number }[]; /** How long (seconds) a walk to a clicked place has not moved on. */ stockt?: number; lastSafe: { x: number; y: number } };
type Npc = { id: string; house: number; sprite: Phaser.GameObjects.Image; path: { x: number; y: number }[]; wait: number; home: Spot; does?: string; fig?: string; step?: number; /** Where they stand when they have arrived (platzFuer). */ platz?: { x: number; y: number; merk: string }; szene?: { x: number; y: number } };

export type SceneHooks = {
  onSpot(spot: Spot, player: 1 | 2): void;
  onFogStep(tile: { x: number; y: number }, player: 1 | 2): void;
  blocking(): boolean;
};

export class WeltSzene extends Phaser.Scene {
  /** What lives on the fog path being walked (pfad-leben.ts), null anywhere else. */
  pfad: PfadLeben | null = null;
  /** The place behind a signpost on screen (docs/WEGE.md "Orte im Nebel"); its mode is "pfad" too: the fog around it bites. */
  statt: StattId | null = null;
  stattBild: StattBild | null = null;
  g!: Game;
  app!: App;
  hooks!: SceneHooks;
  karte!: Karte;
  /** Village tiles taken by bushes, barrels and graves (kunst-wahl.ts hindernisse). */
  private hindernis = new Set<number>();
  private versperrt(t: number, x: number, y: number) { return versperrt(t) || this.hindernis.has(y * this.karte.w + x); }
  private bauBilder: Phaser.GameObjects.GameObject[] = [];
  private bauStand = "";
  /** Painted ground of this map: ring (undefined = village) and noise salt; null = tiled room. */
  /** `unter`: the stones go on under solid things (places in the fog). */
  private bodenArt: { ring?: number; salt: number; unter?: boolean } | null = null;
  private bodenWetter: Bodenwetter = "trocken";
  private bodenDinge: Bühne["ground"] = [];
  private schatten?: ReturnType<typeof schattenDorf>;
  private verschneit = false;
  /** Next tile row to repaint after a change of weather (null: nothing to do). */
  private streifen: number | null = null;
  private dorfBild?: { merk: string; c: HTMLCanvasElement };
  private hausStand = "";
  /** Bright panes over the house pictures, shown when someone is home and awake. */
  private fensterLicht: Phaser.GameObjects.Image[] = [];
  private bauOrt: Karte | null = null;
  mode: "dorf" | "pfad" | "werkstatt" = "dorf";
  players: Player[] = [];
  npcs: Npc[] = [];
  lighting!: Lighting;
  private ground?: Phaser.GameObjects.Image;
  private fogGfx?: Phaser.GameObjects.Graphics;
  private fogPuffs: Phaser.GameObjects.Image[] = [];
  private spotSprites: Phaser.GameObjects.GameObject[] = [];
  private lampLights: Light[] = [];
  private lastFog = -1;
  private lastOrt = "";
  /** Frame-rate sampling for the automatic graphics level. */
  private messung = { t: 0, sum: 0, n: 0 };
  /** Ring last seen (-1 before the first frame), to celebrate an opening. */
  private lastRing = -1;
  /** Fog level, tongues and wards the village blanket was drawn for. */
  private lastZungen = "";
  private bannLichter: Light[] = [];
  /** Until when a gesture (sowing, lighting, gathering) holds the keeper's picture. */
  private gesteBis = 0;
  private lastLamps = "";
  private prompt = document.getElementById("prompt")!;
  private blockedToast = 0;
  /** The villager the keeper stands next to (not only their door), see nearSpot. */
  nearNpc: Npc | null = null;
  private plausch = new Plausch(this);
  /** What the village believes, as moths round the heads and from ear to ear (motten.ts). */
  private motten = new Motten(this, (satz) => this.g.toast(satz, "win"));
  /** Villagers talking to each other near the keeper (dorfszenen.ts). */
  private szenen = new Dorfszenen<Npc>(this, (satz) => { this.g.toast(satz, "voice"); partner()?.g.toast(satz, "voice"); this.g.save(); });
  /** Tile of the villager the keeper stands next to (the talk screen closes when the keeper walks away from there). */
  /** Whether this villager is out on the map (visible), not at home behind the door. */
  draussen(id: string): boolean { return !!this.npcs.find((n) => n.id === id)?.sprite.visible; }
  npcTile(): { x: number; y: number } | null { const n = this.nearNpc; return n ? { x: Math.floor(n.sprite.x / TILE), y: Math.floor((n.sprite.y - 3) / TILE) } : null; }
  /** Place names floating over the map (fade with distance in the village, always on in the workshop). */
  private labels: { text: Phaser.GameObjects.Text; x: number; y: number; always: boolean; reach: number }[] = [];
  /** "!" over villagers (or their door) with an open request; red when it is due tonight. */
  private marks = new Map<string, Phaser.GameObjects.Text>();
  /** Village tiles the fog never takes (lanes to the lamp posts and the gate, see freieWege). */
  private kept = new Set<number>();
  /** How many villagers the village map was built for (a settler moving in rebuilds it). */
  /** What the village was built for: people, beds, upgrades. Anything new rebuilds it. */
  private builtFor = "";
  private dorfStand() { const s = this.g.s; return [s.villagers.length, s.beds.length, (s.ausbau ?? []).length].join(); }
  /** Each bed's look when last drawn ("-" empty, else "<material>:<stage 1..5>"); reset on rebuild. */
  private beetStand: string[] | null = null;
  private beetZusatz = "";
  /** Villagers already lost when last looked (null: look again after a rebuild, without effects). */
  private verloren: Set<string> | null = null;
  /** On-screen pad for player 1 (Game.move), added to the keys. */
  virtual: { dx: number; dy: number } = { dx: 0, dy: 0 };
  /** Codex art loaded (else the code-drawn placeholders). */
  private kunst = false;
  /** Standing things of the current map (trees, stations, the chapel tower), sorted by their foot. */
  private props: Phaser.GameObjects.Image[] = [];
  /** Sprites that cycle frames (fire, kettle). */
  private anim: { img: Phaser.GameObjects.Image; frames: string[]; ms: number }[] = [];
  /** Ring and seed of the path on screen, to repaint a tile a fight cleared. */
  private pfadRing = 0;
  private pfadSeed = "";
  /** Fog tiles cleared on the path on screen, so a second keeper arriving sees the same path. */
  private geräumt: { x: number; y: number }[] = [];
  private pfadGeräumt: { x: number; y: number }[] = [];
  /** Co-op: the other keeper, when on the same map, and since when this scene shows the village (who leads the villagers). */
  private mit?: Phaser.GameObjects.Image;
  private mitLicht?: Light;
  private dorfSeit = 0;
  private wetter?: Wetter;
  /** Atmosphere (stimmung.ts): soft fog blanket, drifting mist, motes, ground mark, screen overlay. */
  private decke!: NebelDecke;
  private dunst!: Dunst;
  private irr!: Irrlichter;
  private hinweis!: Hinweis;
  private wegweiser!: Wegweiser;
  private leben!: Leben;
  private augen!: Augen;
  private spuk!: Spuk;
  private spuren!: Spuren;
  /** Phase of day last shown in the banner. */
  private lastPhase = "";
  /** Fog level the blanket was last drawn for (-1: new map, draw at once). */
  private deckeFog = -1;
  private rand?: Bildrand;
  private fund?: Fundflug;
  private fundStand?: RunState;
  /** Time of the last footstep puff, per player. */
  private schritt = [0, 0];
  /** A fog step is about to become a fight (the screen jolts first). */
  private biss = false;

  constructor() { super("welt"); }

  init(data: { g: Game; app: App; hooks: SceneHooks }) { this.g = data.g; this.app = data.app; this.hooks = data.hooks; }

  preload() { preloadKunst(this); }

  create() {
    makeTextures(this);
    this.kunst = kunstDa(this);
    if (this.kunst) this.wetter = new Wetter(this);
    this.lighting = new Lighting(this, { width: this.scale.width, height: this.scale.height });
    stimmungsTexturen(this);
    this.decke = new NebelDecke(this);
    this.dunst = new Dunst(this);
    this.irr = new Irrlichter(this);
    this.hinweis = new Hinweis(this);
    this.wegweiser = new Wegweiser(this);
    this.leben = new Leben(this);
    this.augen = new Augen(this);
    this.spuk = new Spuk(this);
    this.spuren = new Spuren(this);
    if (this.game.canvas.parentElement) {
      this.rand = new Bildrand(this.game.canvas.parentElement);
      this.fund = new Fundflug(document.body, (k) => art(k, k === "ui:coin" ? "shield" : "flask"));
    }
    this.scale.on("resize", (s: Phaser.Structs.Size) => { this.lighting.resize(s.width, s.height); this.cameras.main.setSize(s.width, s.height); this.fitZoom(); });
    this.cameras.main.setZoom(raster(this.scale.width, this.scale.height)).setBackgroundColor("#121614");
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.tap(p));
    // F: graphics full / simple (stimmung.ts GRAFIK); the choice is kept
    this.input.keyboard?.on("keydown-F", () => {
      if (this.hooks.blocking() || document.querySelector("#panel:not([hidden]), .seite, .titel")) return;
      GRAFIK.setze(GRAFIK.einfach ? "voll" : "einfach", true);
      this.g.toast(GRAFIK.einfach ? "Grafik: einfach (weniger Dunst und Funken). F schaltet um." : "Grafik: voll. F schaltet um.", "info");
    });
    this.showDorf();
  }

  /** The village and the paths keep the walking zoom; the workshop room fills the screen (with room for the HUD). */
  private fitZoom() {
    const cam = this.cameras.main;
    // Always a whole number: the world shares one pixel grid with the UI (ui/raster.ts)
    const u = raster(this.scale.width, this.scale.height);
    if (this.mode !== "werkstatt" || !this.karte) { this.folgt = true; cam.setZoom(u); return; }
    const z = Math.min((this.scale.width - 40) / ((this.karte.w + 1) * TILE), (this.scale.height - 60 * u) / ((this.karte.h + 1) * TILE));
    cam.setZoom(Math.max(u, Math.min(6, Math.floor(z))));
    // The whole room fits: hold it still in the middle (a little below centre, clear of the HUD), else follow the keeper
    const fits = (this.karte.w * TILE * cam.zoom <= this.scale.width) && (this.karte.h * TILE * cam.zoom <= this.scale.height - 120);
    this.folgt = !fits;
    if (fits) { cam.removeBounds(); cam.centerOn((this.karte.w / 2) * TILE, (this.karte.h / 2) * TILE); }
    else {
      cam.setBounds(-TILE * 4, -TILE * 4, (this.karte.w + 8) * TILE, (this.karte.h + 8) * TILE);
    }
  }

  // ---------- Building a map ----------

  private build(k: Karte, bühne?: Bühne, boden?: { ring?: number; seed: string; unter?: boolean }) {
    this.karte = k;
    this.hindernis = this.mode === "dorf" && this.kunst && bühne ? hindernisse(k, bühne.props) : new Set();
    this.szenen.weg();
    this.motten.weg();
    this.pfad?.weg();
    this.pfad = null;
    this.stattBild?.weg();
    this.stattBild = null;
    this.statt = null;
    for (const o of this.props) o.destroy();
    this.props = [];
    this.fensterLicht = [];
    this.schatten = undefined;
    this.verschneit = false;
    this.streifen = null;
    this.hausStand = "";
    this.anim = [];
    const alterBoden = this.ground?.texture.key;
    this.ground?.destroy();
    // The painted ground is as big as the map (7 MB for the village): without this every change of place would keep one
    if (alterBoden) this.textures.remove(alterBoden);
    for (const o of this.spotSprites) o.destroy();
    this.spotSprites = [];
    for (const n of this.npcs) n.sprite.destroy();
    this.npcs = [];
    for (const l of this.labels) l.text.destroy();
    this.labels = [];
    for (const m of this.marks.values()) m.destroy();
    this.marks.clear();
    this.lighting.clear();
    this.lampLights = [];
    this.lastLamps = "";
    const key = `boden-${this.mode}-${Date.now()}`;
    // Painted ground (boden.ts) is one pixel per art pixel; the tiled rooms keep the double size of the drawings
    this.bodenArt = this.kunst && boden ? { ring: boden.ring, unter: boden.unter, salt: [...boden.seed].reduce((h, z) => (h * 31 + z.charCodeAt(0)) % 9973, 7) } : null;
    this.bodenWetter = this.wetterBoden();
    const S = this.bodenArt ? TILE : TILE / SCALE;
    const c = document.createElement("canvas");
    c.width = k.w * S; c.height = k.h * S;
    const ctx = c.getContext("2d", { willReadFrequently: !!this.bodenArt })!;
    if (this.bodenArt) { this.bodenDinge = bühne?.ground ?? []; this.maleGrund(k, ctx); }
    else if (this.kunst && bühne) malen(this, ctx, bühne.ground, S);
    else for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
      const src = this.textures.get(`kachel-${tileAt(k, x, y)}`).getSourceImage() as HTMLCanvasElement;
      ctx.drawImage(src, x * S, y * S);
    }
    this.textures.addCanvas(key, c);
    if (this.kunst && bühne) for (const p of bühne.props) {
      const img = this.add.image(p.px, p.py, tex(this, p)).setOrigin(0.5, 1).setScale(SCALE).setDepth(p.py);
      if (p.tint !== undefined) img.setTint(p.tint);
      if (p.station) img.setData("station", p.station);
      img.setData("bild", { a: p.a, f: p.f });
      if (p.haus !== undefined) img.setData("haus", p.haus);
      if (p.gebäude) img.setData("gebäude", p.gebäude);
      this.props.push(img);
    }
    this.ground = this.add.image(0, 0, key).setOrigin(0).setScale(TILE / S).setDepth(0);
    this.cameras.main.setBounds(-TILE * 4, -TILE * 4, (k.w + 8) * TILE, (k.h + 8) * TILE);
    this.cameras.main.resetFX();
    this.decke.neu();
    this.deckeFog = -1;
    this.lastZungen = "";
    this.bannLichter = [];
    this.leben.abbauen();
    this.augen.weg();
    this.spuk.neu(this.time.now);
    this.spuren.neu();
    this.cameras.main.fadeIn(this.mode === "pfad" ? 1100 : 450, 4, 8, 6);
    this.biss = false;
    this.fitZoom();
  }

  /** Wet ground in rain, snow on frosty days (only in the village; the paths have their own ground). */
  private wetterBoden(): Bodenwetter {
    const w = this.g.s.weather;
    return this.mode !== "dorf" ? "trocken" : w === "frost" ? "frost" : w === "rain" || w === "storm" ? "nass" : "trocken";
  }

  /** Paints the ground and what lies on it into the ground canvas (all of it, or a few tiles). */
  private maleGrund(k: Karte, ctx: CanvasRenderingContext2D, teil?: { x: number; y: number; w: number; h: number }) {
    if (!this.bodenArt) return;
    // Coming back out of the workshop shows the same village: keep its last painting
    const merk = this.mode === "dorf" && !teil ? `${this.bodenArt.salt}|${this.bodenWetter}|${this.bodenDinge.length}|${k.tiles.join("")}` : "";
    if (merk && this.dorfBild?.merk === merk) { ctx.drawImage(this.dorfBild.c, 0, 0); return; }
    const f = maleBoden(this.bodenArt.unter ? { ...k, tiles: k.tiles.map((t) => (t === T.stein ? T.pfad : t)) } : k, { ...this.bodenArt, wetter: this.bodenWetter, schatten: this.mode === "dorf" ? this.schatten ??= schattenDorf(k) : undefined }, teil);
    ctx.putImageData(new ImageData(f.data, f.w, f.h), f.x, f.y);
    const dinge = teil ? this.bodenDinge.filter((d) => d.x >= teil.x - 1 && d.y >= teil.y - 1 && d.x <= teil.x + teil.w && d.y <= teil.y + teil.h && tileAt(k, d.x, d.y) !== T.pfad) : this.bodenDinge;
    malen(this, ctx, dinge, TILE, 1);
    if (merk) {
      const c = document.createElement("canvas");
      c.width = ctx.canvas.width; c.height = ctx.canvas.height;
      c.getContext("2d")!.drawImage(ctx.canvas, 0, 0);
      this.dorfBild = { merk, c };
    }
  }

  /** The weather turned: repaint the ground, and put snow on roofs, trees and fences (or take it off). */
  private updateWetterBoden() {
    const w = this.wetterBoden();
    if (!this.bodenArt || !this.ground) return;
    if (w !== this.bodenWetter) { this.bodenWetter = w; this.streifen = 0; }
    if (this.streifen !== null) {
      // A strip per frame, so the change of weather never makes the game stutter
      const y = this.streifen, h = Math.min(3, this.karte.h - y), t = this.ground.texture as Phaser.Textures.CanvasTexture;
      this.maleGrund(this.karte, (t.getSourceImage() as HTMLCanvasElement).getContext("2d")!, { x: 0, y, w: this.karte.w, h });
      this.streifen = y + h < this.karte.h ? y + h : null;
      if (this.streifen === null || y % 9 === 0) t.refresh();
    }
    const frost = w === "frost";
    if (frost === this.verschneit) return;
    this.verschneit = frost;
    for (const img of this.props) {
      const b = img.getData("bild") as Bild | undefined, g = img.getData("gebäude") as string | undefined;
      if (g) img.setTexture(tex(this, { a: "bau", f: `${g}_${frost ? "frost" : "heil"}` }));
      else if (b && b.a === "dorf") img.setTexture(frost ? texSchnee(this, b) : tex(this, b));
    }
    this.hausStand = "";
  }

  /** Houses show what happened to them: lived in, broken roof, taken by the fog; lit windows once it gets dark. */
  private updateHausBilder() {
    if (!this.kunst) return;
    const s = this.g.s, frost = this.bodenWetter === "frost", f = dayFraction(s.time);
    // Late at night half the village sleeps
    const wach = (i: number) => this.lighting.lage.grad > 0.3 && !(f > 0.82 && (i * 7) % 5 < 3);
    const bewohnt = (i: number) => s.villagers.find((v) => v.house === i);
    const stand = `${frost}|` + s.villagers.map((v) => `${v.house}${v.lost ? "x" : v.bau ? "k" : "h"}${wach(v.house) ? 1 : 0}`).join() + (this.lighting.lage.grad > 0.3);
    if (stand === this.hausStand) return;
    this.hausStand = stand;
    for (const img of this.props) {
      const i = img.getData("haus") as number | undefined;
      if (i === undefined) continue;
      const v = bewohnt(i);
      img.setTexture(tex(this, hausBild(i, s.seed, !v || v.lost ? "leer" : v.bau ? "kaputt" : frost ? "frost" : "heil")));
    }
    for (const l of this.fensterLicht) {
      const i = l.getData("fenster") as number;
      const v = i >= 0 ? bewohnt(i) : undefined;
      l.setVisible(i < 0 ? this.lighting.lage.grad > 0.3 : !!v && !v.lost && !v.bau && wach(i));
    }
  }

  private label(text: string, x: number, y: number, always = false, dim = false, reach = 9, size = 7) {
    const t = this.add.text((x + 0.5) * TILE, y * TILE, text, {
      fontFamily: "\"Pixelify Sans\", Georgia, serif", fontSize: `${size}px`, color: dim ? "#8ea595" : "#d6e3d4", stroke: "#060907", strokeThickness: 2, resolution: 4,
    }).setOrigin(0.5, 1).setDepth(DEPTH.ui).setAlpha(always ? 0.9 : 0);
    this.labels.push({ text: t, x: (x + 0.5) * TILE, y: y * TILE, always, reach });
  }

  private updateLabels() {
    const p = this.players[0];
    if (!p) return;
    for (const l of this.labels) {
      const d = Math.hypot(l.x - p.sprite.x, l.y - p.sprite.y) / TILE;
      // Station names: clear beside the keeper, quiet across the room
      if (l.always) { l.text.setAlpha(Math.max(istNeu(this.g.s) ? 0.8 : 0.5, Math.min(0.95, 1.5 - d * 0.25))); continue; }
      l.text.setAlpha(Math.max(0, Math.min(0.95, (l.reach - d) / Math.min(4, l.reach / 2))));
    }
  }

  /** A picture's texture key, or the placeholder key when the art is missing. */
  private bild(b: Bild, fallback: string) { return this.kunst ? tex(this, b) : fallback; }

  /** A fog wisp from the effects set (four drawings), or the round placeholder puff. */
  private schwade(fallback: string, n: number) { return this.bild({ a: "fx", f: `nebel_schwade_0${(n % 4) + 1}` }, fallback); }

  /** Request markers: over the villager when they are out, over their door when they are inside. */
  private updateMarks() {
    const s = this.g.s, today = day(s);
    const want = new Map<string, boolean>();
    for (const r of s.requests) if (r.status === "open") want.set(r.villager, (want.get(r.villager) ?? false) || (r.deadline !== null && r.deadline <= today));
    // A trust gift waiting (gespraech.ts): a "+" over people without a request
    const asks = new Set(want.keys()), auchDas = nebensachen(s);
    if (auchDas) for (const v of s.villagers) if (!asks.has(v.id) && gabeWartet(s, v.id)) want.set(v.id, false);
    // Someone injured or without a roof the keeper can help today (folgen.ts): a red "+"
    const not = new Set(s.villagers.filter((v) => !v.lost && brauchtHilfe(s, v)).map((v) => v.id));
    for (const id of not) if (!want.has(id)) want.set(id, true);
    // Called by the fog: a pale "!" that matters more than anything else tonight
    const ruf = s.ruf && gerufen(s, s.ruf.villager) ? s.ruf.villager : null;
    if (ruf) want.set(ruf, true);
    // Something odd going on right now that the keeper has not noticed yet: a "?"
    const odd = new Set<string>();
    for (const n of this.npcs) {
      if (!auchDas || want.has(n.id)) continue;
      const def = this.g.c.villagers.find((x) => x.id === n.id);
      // Out on the map, or at home doing it (then the "?" sits over the door: knock to see)
      if (def && verdaechtig(s, def) && (n.sprite.visible || whereAt(def, phase(s)).at === "haus")) { odd.add(n.id); want.set(n.id, false); }
    }
    // Something to say to each other, a few steps further on: a quiet "…"
    const reden = new Set([...this.szenen.hinweis].filter((id) => !want.has(id) && nebensachen(s)));
    for (const id of reden) want.set(id, false);
    for (const [id, m] of this.marks) if (!want.has(id)) {
      // A request settled: the mark bursts into a few golden sparks instead of just vanishing
      if (m.visible && m.text !== "…") funken(this, m.x, m.y - 4, 0xd9c56a, 10);
      m.destroy(); this.marks.delete(id);
    }
    for (const n of this.npcs) {
      const urgent = want.get(n.id);
      if (urgent === undefined) continue;
      const v = s.villagers.find((x) => x.id === n.id);
      if (!v || v.lost) { this.marks.get(n.id)?.setVisible(false); continue; }
      let m = this.marks.get(n.id);
      if (!m) {
        m = this.add.text(0, 0, "!", { fontFamily: "\"Pixelify Sans\", Georgia, serif", fontStyle: "bold", fontSize: "10px", color: "#d9c56a", stroke: "#060907", strokeThickness: 3, resolution: 4 }).setOrigin(0.5, 1).setDepth(DEPTH.ui);
        this.marks.set(n.id, m);
      }
      const zeichen = n.id === ruf ? "!" : asks.has(n.id) ? "!" : odd.has(n.id) ? "?" : reden.has(n.id) ? "…" : "+";
      const farbe = n.id === ruf ? "#b9c8ff" : not.has(n.id) && !asks.has(n.id) ? "#e0705f" : urgent ? "#e0705f" : asks.has(n.id) ? "#d9c56a" : odd.has(n.id) ? "#8aa89b" : reden.has(n.id) ? "#e8eedf" : "#a7e3a0";
      // A Text draws itself anew on every setColor: only when something changed
      if (m.text !== zeichen) m.setText(zeichen);
      if (m.style.color !== farbe) m.setColor(farbe);
      m.setVisible(!this.szenen.redet(n.id));
      const bob = Math.sin(this.time.now / 300) * 1.2;
      if (n.sprite.visible) m.setPosition(n.sprite.x, n.sprite.y - n.sprite.displayHeight - 1 + bob);
      else m.setPosition((n.home.x + 0.5) * TILE, (n.home.y - 1) * TILE + bob);
    }
  }

  private makePlayers(at: { x: number; y: number }) {
    for (const p of this.players) p.sprite.destroy();
    this.players = [];
    const kb = this.input.keyboard!;
    const keysOf = (c: Controls) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.map((name: string) => kb.addKey(name, false))])) as Player["keys"];
    const mk = (n: 1 | 2, tex: string, c: Controls, dx: number) => { // tex: placeholder key
      const x = (at.x + 0.5 + dx) * TILE, y = (at.y + 0.9) * TILE;
      const key = this.bild({ a: "fig", f: hüterBild(FIGUR_NR, "unten", null) }, tex);
      this.players.push({ n, dir: "unten", step: 0, sprite: this.add.image(x, y, key).setOrigin(0.5, 1).setScale(SCALE), keys: keysOf(c), path: [], lastSafe: { x: at.x, y: at.y } });
    };
    // The red keeper starts beside the green one, not on top (on the path there is only the one tile)
    const daneben = FIGUR_NR === 2 && this.mode !== "pfad" && !this.versperrt(tileAt(this.karte, at.x + 1, at.y), at.x + 1, at.y) && !this.inVillageFog(at.x + 1, at.y);
    mk(1, FIGUR_NR === 2 ? "hüter2" : "hüter", P1_KEYS, daneben ? 0.85 : 0); // near enough to reach the same door
    this.mit?.destroy();
    this.mit = undefined;
    this.kam = null;
    for (const p of this.players) this.lighting.add({ x: 0, y: 0, follow: p.sprite, offsetY: -10, radius: this.mode === "pfad" ? 78 : 54, intensity: 0.9, color: FIGUR_NR === 1 ? 0xffc070 : 0xffa080, glowAlpha: 0.18, flicker: 0.12, nacht: this.mode === "pfad" ? 0.35 : 1 });
  }

  showDorf(at?: { x: number; y: number }) {
    if (this.mode !== "dorf" || !this.dorfSeit) this.dorfSeit = Date.now();
    this.mode = "dorf";
    this.plausch.weg();
    const s = this.g.s;
    const k = makeLetzthof(s.seed, s.villagers.length, s.beds.length, undefined, s.ausbau);
    this.builtFor = this.dorfStand();
    this.verloren = null;
    this.beetStand = null;
    this.build(k, this.kunst ? bühneDorf(k, s.seed, s.ausbau, rang(s)) : undefined, { seed: s.seed });
    if (this.kunst) this.baueFenster(k, s.seed);
    const fahne = this.props.find((p) => (p.getData("bild") as Bild | undefined)?.f === "umwelt_fahne_01");
    if (fahne) this.anim.push({ img: fahne, frames: [1, 2, 3, 2].map((n) => tex(this, { a: "fx", f: `umwelt_fahne_0${n}` })), ms: 280 });
    this.kept = freieWege(k);
    for (const sp of k.spots) {
      if (sp.kind === "laterne") {
        const img = this.add.image((sp.x + 0.5) * TILE, (sp.y + 1) * TILE, this.bild({ a: "dorf", f: "pfahl_aus" }, "laterne")).setOrigin(0.5, 1).setScale(SCALE).setDepth((sp.y + 1) * TILE);
        img.setData("slot", sp.index);
        this.spotSprites.push(img);
      }
      // Light falls out of the windows onto the ground before the house
      const daheim = () => this.fensterLicht.length === 0 ? !this.g.s.villagers.find((v) => v.house === sp.index && (v.lost || v.bau)) : this.fensterLicht.some((l) => l.visible && l.getData("fenster") === sp.index);
      if (sp.kind === "haus") { const f = hausFuß(sp); this.lighting.add({ x: f.px, y: f.py - 6, radius: 44, intensity: 0.75, color: 0xffa860, glowAlpha: 0.12, flicker: 0.05, nacht: 1, active: daheim }); }
      if (sp.kind === "werkstatt") for (const dx of [-34, 34]) this.lighting.add({ x: (sp.x + 0.5) * TILE + dx, y: sp.y * TILE - 6, radius: 48, intensity: 0.6, color: 0xffb860, glowAlpha: 0.14, flicker: 0.15, nacht: 1 });
      // An open fog blossom lights its bed in its own colour, so it can be seen from across the village at night
      if (sp.kind === "beet") {
        const blume = (): number | null => { const s = this.g.s, b = s.beds[sp.index ?? 0]; return b?.material && reif(s, b) && knospe(s, b.material) === "offen" ? blueteFarbe(b.material) : null; };
        const licht = this.lighting.add({ x: (sp.x + 1) * TILE, y: (sp.y + 2) * TILE, radius: 40, intensity: 0.45, color: 0xffffff, glowAlpha: 0.16, flicker: 0.08, nacht: 1, active: () => { const f = blume(); if (f !== null) licht.color = f; return f !== null; } });
      }
      if (sp.kind === "kapelle") this.lighting.add({ x: (sp.x + 0.5) * TILE, y: (sp.y - 1) * TILE - 8, radius: 46, intensity: 0.6, color: 0xb0a0e0, glowAlpha: 0.1, flicker: 0.1, nacht: 1 });
    }
    s.villagers.forEach((v, i) => {
      const home = k.spots.find((sp) => sp.kind === "haus" && sp.index === v.house);
      if (!home) return;
      const def = this.g.c.villagers.find((x) => x.id === v.id) as { sex?: string; age?: number } | undefined;
      const sprite = this.add.image((home.x + 0.5) * TILE, (home.y + 0.9) * TILE, this.bild({ a: "fig", f: figurOf(v.id, def) }, `leute-${i % LEUTE_FARBEN.length}`)).setOrigin(0.5, 1).setScale(SCALE);
      this.npcs.push({ id: v.id, house: v.house, sprite, path: [], wait: 2 + i, home, fig: this.kunst ? figurOf(v.id, def) : undefined, step: 0 });
    });
    for (const sp of k.spots) {
      if (sp.kind === "werkstatt") this.label("Werkstatt", sp.x, sp.y - 2.2);
      if (sp.kind === "brunnen") this.label("Brunnen", sp.x - 1, sp.y - 0.4);
      if (sp.kind === "kraemer") this.label("Krämer", sp.x + 1, sp.y - 0.4);
      if (sp.kind === "kapelle") this.label("Kapelle", sp.x, sp.y - 4.6);
      if (sp.kind === "tor") this.label("Tor zum Nebel", sp.x, sp.y);
      if (sp.kind === "station") this.label("Kompost", sp.x + 0.5, sp.y + 0.8, false, true, 3);
      if (sp.kind === "beet" && sp.index === 1) this.label("Garten", sp.x + 0.5, sp.y + 0.2);
      if (sp.kind === "laterne") this.label("Laterne", sp.x, sp.y - 0.9, false, true);
      if (sp.kind === "haus") {
        const v = s.villagers.find((x) => x.house === sp.index);
        const name = v && this.g.c.villagers.find((x) => x.id === v.id)?.name.split(" ")[0];
        if (name) this.label(name, sp.x, sp.y - 3.1, false, true);
      }
    }
    this.makeFog();
    if (this.kunst) this.leben.aufbauen(k, s.seed, this.kamine(k, s.seed), (x, y) => !this.versperrt(tileAt(k, x, y), x, y) && !this.inVillageFog(x, y));
    this.makePlayers(at ?? k.start);
    this.lastFog = -1;
    if (!at || this.lastOrt !== "dorf") this.rand?.ort("Letzthof", `Tag ${day(s)}`);
    this.lastOrt = "dorf";
  }

  /** Chimneys that smoke: the workshop always, a house while someone lives there. */
  private kamine(k: Karte, seed: string) {
    return k.spots.flatMap((sp) => {
      if (sp.kind === "werkstatt") return [{ x: (sp.x + 0.5) * TILE + KAMIN_WERKSTATT.x, y: sp.y * TILE + KAMIN_WERKSTATT.y }];
      if (sp.kind !== "haus") return [];
      const f = hausFuß(sp), c = kaminOf(sp.index!, seed);
      return [{ x: f.px + c.x, y: f.py + c.y, an: () => !!this.g.s.villagers.find((v) => v.house === sp.index && !v.lost && !v.bau) }];
    });
  }

  /** The lit panes of every house, the workshop and the chapel, and the smoke of their chimneys. */
  private baueFenster(k: Karte, seed: string) {
    const licht = (b: Bild, px: number, py: number, i: number) => {
      const img = this.add.image(px, py, tex(this, b)).setOrigin(0.5, 1).setScale(SCALE).setDepth(py + 0.1).setVisible(false);
      img.setData("fenster", i).setData("bild", b);
      this.fensterLicht.push(img); this.props.push(img);
    };
    for (const sp of k.spots) {
      if (sp.kind === "haus") { const f = hausFuß(sp); licht(hausBild(sp.index!, seed, "licht"), f.px, f.py, sp.index!); }
      if (sp.kind === "werkstatt") licht({ a: "bau", f: "werkstatt_licht" }, (sp.x + 0.5) * TILE, sp.y * TILE, -1);
      if (sp.kind === "kapelle") licht({ a: "bau", f: "kapelle_licht" }, (sp.x + 0.5) * TILE, (sp.y - 1) * TILE, -2);
    }
  }

  /** Inside the workshop: bench, fire, shelf and measuring table are places of their own. */
  showWerkstatt() {
    this.mode = "werkstatt";
    const s = this.g.s;
    const k = makeWerkstatt(s.ausbau, Object.keys(s.garten?.geerntet ?? {}).length > 0);
    const ring = this.g.s.ring;
    this.werkStand = "";
    this.build(k, this.kunst ? bühneWerkstatt(k, (id) => usable(id, ring), s.instruments.length, this.werkstattStand()) : undefined);
    if (this.kunst) for (const x of [6, 11]) if (tileAt(k, x, 1) === T.mauer) this.props.push(this.add.image((x + 0.5) * TILE, 2 * TILE, tex(this, { a: "werk", f: FENSTER[0] })).setOrigin(0.5, 1).setScale(SCALE).setDepth(0.2).setData("fenster", x));
    this.updateWerkstatt();
    this.fogGfx?.destroy(); this.fogGfx = undefined;
    for (const p of this.fogPuffs) p.destroy();
    this.fogPuffs = [];
    for (const sp of k.spots) {
      if (sp.station === "feuer") this.lighting.add({ x: (sp.x + 0.5) * TILE, y: (sp.y - 0.5) * TILE, radius: 54, intensity: 0.9, color: 0xff9a4a, glowAlpha: 0.3, flicker: 0.35, active: () => usable("feuer", this.g.s.ring) });
      if (sp.station === "feuerschale") this.lighting.add({ x: (sp.area!.x + 1) * TILE, y: (sp.area!.y + 0.1) * TILE, radius: 34, intensity: 0.7, color: 0xff9a4a, glowAlpha: 0.22, flicker: 0.35, active: () => usable("feuerschale", this.g.s.ring) });
      if (sp.station === "mondfenster") this.lighting.add({ x: (sp.area!.x) * TILE, y: (sp.area!.y + 0.2) * TILE, radius: 32, intensity: 0.5, color: 0xa8c4e8, glowAlpha: 0.12, flicker: 0, nacht: 1, active: () => usable("mondfenster", this.g.s.ring) });
      if (sp.station === "braukessel") this.lighting.add({ x: (sp.x + 0.5) * TILE, y: (sp.y - 0.6) * TILE, radius: 30, intensity: 0.6, color: 0x7fd08a, glowAlpha: 0.22, flicker: 0.2, active: () => usable("braukessel", this.g.s.ring) });
      if (sp.station === "werkbank") this.lighting.add({ x: (sp.x + 0.5) * TILE, y: (sp.y - 0.6) * TILE, radius: 36, intensity: 0.7, color: 0x9fe0a8, glowAlpha: 0.25, flicker: 0.1 });
    }
    for (const sp of k.spots) {
      if (sp.kind === "moebel") { this.label(sp.label, sp.x, sp.area!.y - 0.9, false, true, 3, 6); continue; }
      if (sp.kind !== "station" || !sp.station) continue;
      // Usable stations are always named; covered ones only when the keeper comes close
      const open = usable(sp.station, this.g.s.ring);
      const back = sp.y <= 3;
      const name = sp.station === "bottich" ? "Bottich" : sp.label;
      // Over the picture itself, so the words never lie on what they name
      const bild = this.props.find((p) => p.getData("station") === sp.station), y = bild ? (bild.y - bild.displayHeight + oberkante(this, bild.texture.key) - 1) / TILE : back ? sp.y - 1.15 : sp.y - 0.2;
      this.label(open ? name : `${name} (ab Ring ${station(sp.station).fromRing})`, bild ? bild.x / TILE - 0.5 : sp.x, y, open, !open, 3, 6);
    }
    // The workshop is an island: outside its walls the fog presses close
    this.decke.zeichne(k, (x, y) => {
      const d = Math.max(-x, x - k.w + 1, -y, y - k.h + 1);
      return d <= 0 ? 0 : 0.34 * Math.max(0, 1 - (d - 1) / 6);
    }, 0, 0);
    // Daylight falls through the windows in pale shafts (Codex licht_kegel), gone at night
    if (this.kunst) for (const x of [6, 11]) if (tileAt(k, x, 1) === T.mauer) {
      const kegel = this.add.image((x + 0.5) * TILE, 1.6 * TILE, tex(this, { a: "fx", f: "licht_kegel" })).setOrigin(0.5, 0).setScale(0.5, 0.6).setBlendMode(Phaser.BlendModes.ADD).setTint(0xcfe0d8).setDepth(DEPTH.glow);
      this.props.push(kegel);
      this.anim.push({ img: kegel, frames: [], ms: 0 });
      this.lighting.add({ x: (x + 0.5) * TILE, y: 3.2 * TILE, radius: 26, intensity: 0.35, color: 0xcfe0d8, glowAlpha: 0, flicker: 0, active: () => this.lighting.lage.grad < 0.6 });
    }
    this.makePlayers(k.start);
    this.fitZoom();
    this.rand?.ort("Die Werkstatt");
    this.lastOrt = "werkstatt";
    this.g.where = "werkstatt";
    this.app.renderHud();
  }

  showPfad(seed: string, ring: number, task: string, destination?: string, zurueck = false) {
    // Back from a place on the same path: what fights cleared stays clear
    const frei = zurueck ? this.pfadGeräumt : [];
    this.mode = "pfad";
    const k = makePfad(seed, ring, task);
    this.pfadRing = ring; this.pfadSeed = seed;
    this.geräumt = [];
    this.build(k, this.kunst ? bühnePfad(k, ring, destination) : undefined, { seed, ring });
    this.pfadGeräumt = this.geräumt;
    for (const sp of k.spots) {
      if (sp.kind === "fund") { const img = this.add.image((sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE, this.bild(fundBild(seed, sp.index ?? 0, true), "fund")).setScale(SCALE).setDepth(1); img.setData("fund", sp.index); if (wegOf(this.g.s)?.funde.includes(sp.index ?? 0)) { if (this.kunst) img.setTexture(tex(this, fundBild(seed, sp.index ?? 0, false))); else img.setVisible(false); img.setData("taken", true); } this.spotSprites.push(img); }
      if (sp.kind === "merkmal") { const m = this.add.image((sp.x + 0.5) * TILE, (sp.y + 1) * TILE, this.bild(merkmalBild, "fund")).setOrigin(0.5, 1).setScale(SCALE).setDepth((sp.y + 1) * TILE); if (!this.kunst) m.setTint(0x9fc8b0); this.props.push(m); this.lighting.add({ x: (sp.x + 0.5) * TILE, y: (sp.y + 0.5) * TILE, radius: 22, intensity: 0.45, color: 0xb8d8c8, glowAlpha: 0.2, flicker: 0.4 }); }
      if (sp.kind === "ziel") this.lighting.add({ x: (sp.x + 0.5) * TILE, y: (sp.y - 0.5) * TILE, radius: 30, intensity: 0.5, color: 0x9fc8b0, glowAlpha: 0.3, flicker: 0.3 });
    }
    for (const sp of k.spots) if (sp.kind === "abzweig") {
      const x = (sp.x + 0.5) * TILE, y = (sp.y - 0.35) * TILE; // at the back of the clearing: the keeper in front never hides it
      this.props.push(this.add.image(x, y, this.bild({ a: "dorf", f: "schild_links" }, "fund")).setOrigin(0.5, 1).setScale(SCALE).setDepth(y - 2));
      this.lighting.add({ x, y: y - 12, radius: 40, intensity: 0.6, color: 0xd8c890, glowAlpha: 0.25, flicker: 0.25 });
    }
    this.wolken(k, seed);
    this.pfadNebel();
    const o = this.mitAufKarte();
    if (o) for (const t of o.geräumt) this.clearFog(t, false);
    else for (const t of frei) this.clearFog(t, false);
    this.makePlayers(k.start);
    if (wegOf(this.g.s)) this.pfad = new PfadLeben({
      scene: this, karte: k, s: this.g.s, lighting: this.lighting,
      bild: (b) => this.bild(b, "fund"),
      name: () => nebelName(this.g.s, this.g.c),
      toast: (text, kind) => this.g.toast(text, kind),
      ueberfall: (at) => this.ueberfall(at, 1),
      begegnung: (sp) => this.hooks.onSpot(sp, 1),
      decke: (dauer) => this.pfadNebel(dauer),
      halt: () => { for (const p of this.players) p.path = []; },
      still: zurueck,
      mit: () => this.mitAufKarte()?.pfad ?? null,
      folgt: HAELFTE === 2,
    });
    const grenze = seed.endsWith(":grenze");
    this.rand?.ort(grenze ? "Die Nebelgrenze" : "Der Pfad", grenze ? "Hier endet, was man noch weiß." : ["Am Dorfrand", "Erster Ring", "Zweiter Ring", "Dritter Ring", "Vierter Ring"][Math.max(0, Math.min(4, ring))]! + (this.pfad ? ` · ${this.pfad.name}` : ""));
    this.lastOrt = "pfad";
  }

  /** A few loose wisps on the soft blanket (more read as wallpaper, and each costs fill rate). */
  private wolken(k: Karte, seed: string) {
    this.fogGfx?.destroy();
    this.fogGfx = undefined;
    for (const p of this.fogPuffs) p.destroy();
    this.fogPuffs = [];
    const rnd = new Phaser.Math.RandomDataGenerator([seed]);
    for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
      if (tileAt(k, x, y) !== T.nebel || !rnd.frac() || rnd.frac() > 0.14) continue;
      const img = this.add.image((x + 0.5) * TILE, (y + 0.5) * TILE, this.schwade(rnd.frac() < 0.5 ? "nebel-a" : "nebel-b", Math.floor(rnd.frac() * 4))).setScale(0.5 + rnd.frac() * 0.4).setAlpha(0.3).setDepth(DEPTH.fog);
      img.setData("ox", img.x).setData("ph", rnd.frac() * 6);
      this.fogPuffs.push(img);
    }
  }

  /** A place behind a signpost: a clearing of its own in the fog, with things to use. */
  showStatt(id: StattId) {
    this.mode = "pfad";
    const k = makeStatt(id), ring = STAETTEN.ring[id], seed = `statt:${id}`;
    this.pfadRing = ring; this.pfadSeed = seed;
    this.geräumt = [];
    this.build(k, this.kunst ? bühneStatt(k, id, ring) : undefined, { seed, ring, unter: true });
    this.statt = id;
    this.wolken(k, seed);
    this.pfadNebel();
    const o = this.mitAufKarte();
    if (o) for (const t of o.geräumt) this.clearFog(t, false);
    this.makePlayers(k.start);
    this.stattBild = new StattBild({
      scene: this, karte: k, id, s: () => this.g.s, lighting: this.lighting,
      bild: (b) => this.bild(b, "fund"), hemd: (n) => hemdTextur(this, n), mit: () => this.mitAufKarte()?.stattBild ?? null,
    });
    this.rand?.ort(stattName(id), "Abseits des Wegs");
    this.lastOrt = "statt";
  }

  /** The fog blanket over the path: thick on every fog tile, thicker in the outer rings, solid past the edge. */
  private pfadNebel(dauer = 0) {
    // Thin beside the path (you see what the fog swallowed), closing within a few tiles; thicker in the outer rings
    const k = this.karte, ab = pfadAbstand(k), plus = Math.min(4, this.pfadRing) * 0.03;
    // Past the edge of the map it goes on and closes faster: no seam at the sides, and no edge of the painted ground below the way in
    const weit = (x: number, y: number) => { const ix = Math.max(0, Math.min(k.w - 1, x)), iy = Math.max(0, Math.min(k.h - 1, y)); return ab[iy * k.w + ix]! + 2.5 * Math.hypot(x - ix, y - iy); };
    // What stands behind the stones of a place looms out of the fog instead of drowning in it
    const häuser = this.statt ? this.props.filter((p) => (p.getData("bild") as Bild | undefined)?.a === "bau").map((p) => p.getBounds()) : [];
    const ragt = (x: number, y: number) => häuser.some((h) => (x + 1) * TILE > h.x && x * TILE < h.right && (y + 1) * TILE > h.y && y * TILE < h.bottom);
    this.decke.zeichne(k, (x, y) => { const d = weit(x, y); return d < 0.5 ? 0 : Math.min(0.97, 0.16 + plus + (d - 1) * 0.17) * (ragt(x, y) ? 0.42 : 1); }, 0, dauer);
  }

  /** Village fog: everything beyond fogRadius(level) on the ellipse is veiled; houses inside it are gone. */
  private makeFog() {
    this.fogGfx?.destroy();
    for (const p of this.fogPuffs) p.destroy();
    this.fogPuffs = [];
    this.fogGfx = this.add.graphics().setDepth(DEPTH.fog - 1);
    const k = this.karte;
    // Fewer, fainter wisps along the rim: the soft blanket (stimmung.ts) carries the fog, the wisps only stir it
    for (let i = 0; i < 40; i++) {
      const img = this.add.image(0, 0, this.schwade(i % 2 ? "nebel-a" : "nebel-b", i % 4)).setDepth(DEPTH.fog).setAlpha(0.32);
      img.setData("a", (i / 40) * Math.PI * 2).setData("ph", Math.random() * 6).setData("r", Math.random());
      this.fogPuffs.push(img);
    }
    void k;
  }

  private drawFog() {
    const lvl = this.g.s.fog;
    if (this.mode !== "dorf") return;
    const nb = nebelOf(this.g.s);
    const zk = `${lvl}|${nb.zungen.map((z) => z.ort).join(",")}|${nb.banne.filter((b) => b.naechte > 0).map((b) => b.ort).join(",")}`;
    if (zk === this.lastZungen) return;
    this.lastZungen = zk;
    this.lastFog = lvl;
    const k = this.karte, r = fogRadius(lvl);
    // Fog tongues (nebel.ts): a thick patch on the place and a thin tongue from the rim to it, so you see why it is blocked
    const zungen = nb.zungen.map((z) => this.ortSpot(z.ort)).filter((sp): sp is Spot => !!sp).map((sp) => {
      const cx = k.center.x + 0.5, cy = k.center.y + 0.5, px = sp.x + 0.5, py = sp.y + 0.5;
      const len = Math.hypot((px - cx) / (19 / 14), py - cy) || 1;
      const f = r / len; // where the line from the centre through the place meets the rim
      return { px, py, rx: cx + (px - cx) * Math.max(1, f), ry: cy + (py - cy) * Math.max(1, f) };
    });
    const zunge = (x: number, y: number) => {
      let best = 0;
      for (const z of zungen) {
        const dp = Math.hypot(x - z.px, y - z.py);
        best = Math.max(best, Math.max(0, 0.55 - Math.max(0, dp - 1) * 0.3));
        // distance to the segment place -> rim
        const vx = z.rx - z.px, vy = z.ry - z.py, l2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((x - z.px) * vx + (y - z.py) * vy) / l2));
        const ds = Math.hypot(x - (z.px + vx * t), y - (z.py + vy * t));
        best = Math.max(best, Math.max(0, 0.4 - ds * 0.35));
      }
      return best;
    };
    // Soft blanket instead of square blocks: thin at the rim, thick further out; the kept lanes stay a light haze
    this.decke.zeichne(k, (x, y) => {
      const d = fogDist(k, x + 0.5, y + 0.5) - r;
      const zg = zungen.length ? zunge(x + 0.5, y + 0.5) : 0;
      if (d < -0.5) return zg;
      if (this.kept.has(y * k.w + x)) return Math.max(zg, d > 0 ? 0.2 : 0);
      return Math.max(zg, Math.min(0.88, 0.3 + Math.max(0, d) * 0.13));
    }, 0.9, this.deckeFog < 0 ? 0 : 3500);
    this.deckeFog = lvl;
    // Wards (Bannzeichen): a faint golden glow on the guarded place
    for (const l of this.bannLichter) this.lighting.remove(l);
    this.bannLichter = nb.banne.filter((b) => b.naechte > 0).map((b) => this.ortSpot(b.ort)).filter((sp): sp is Spot => !!sp)
      .map((sp) => this.lighting.add({ x: (sp.x + 0.5) * TILE, y: (sp.y + 0.5) * TILE, radius: 24, intensity: 0.5, color: 0xd9c56a, glowAlpha: 0.22, flicker: 0.25 }));
  }

  /** The map spot of a fog place id ("beet:2", "brunnen", "kraemer", "laterne"). */
  private ortSpot(ort: string): Spot | undefined {
    const [kind, n] = ort.split(":");
    const spots = this.karte.spots.filter((sp) => sp.kind === kind);
    return n === undefined ? spots[0] : spots.find((sp) => sp.index === Number(n)) ?? spots[0];
  }

  private inVillageFog(x: number, y: number) {
    if (this.mode !== "dorf" || fogDist(this.karte, x + 0.5, y + 0.5) <= fogRadius(this.g.s.fog)) return false;
    return !(x >= 0 && y >= 0 && x < this.karte.w && y < this.karte.h && this.kept.has(y * this.karte.w + x));
  }

  // ---------- Co-op ----------

  /** The other keeper's scene, if it shows the same map right now. */
  private mitAufKarte(): WeltSzene | null {
    const o = partner()?.szene();
    return o && o.mode === this.mode && (this.mode !== "pfad" || o.pfadSeed === this.pfadSeed) ? o : null;
  }

  /** Draws the other keeper where they stand in their own scene, with their lamp. */
  private zeigeMit() {
    const o = this.mitAufKarte()?.players[0]?.sprite;
    if (!o?.scene) {
      this.mit?.setVisible(false);
      if (this.mitLicht) { this.lighting.remove(this.mitLicht); this.mitLicht = undefined; }
      return;
    }
    // Texture keys are per game; the frame's name ("k:fig:<name>") is what both share
    const f = /^k:fig:(.+)$/.exec(o.texture.key)?.[1];
    const key = f ? tex(this, { a: "fig", f }) : FIGUR_NR === 1 ? "hüter2" : "hüter";
    this.mit ??= this.add.image(0, 0, key).setOrigin(0.5, 1);
    this.mit.setTexture(key).setVisible(true).setPosition(o.x, o.y).setScale(o.scaleX, o.scaleY).setFlipX(o.flipX).setDepth(o.y);
    // A map change clears all lights; a fresh sprite then brings its light back
    if (!this.mitLicht || this.mitLicht.follow !== this.mit) this.mitLicht = this.lighting.add({ x: 0, y: 0, follow: this.mit, offsetY: -10, radius: this.mode === "pfad" ? 78 : 54, intensity: 0.9, color: FIGUR_NR === 1 ? 0xffa080 : 0xffc070, glowAlpha: 0.18, flicker: 0.12, nacht: this.mode === "pfad" ? 0.35 : 1 });
  }

  /** The other half's village, if that one moves the people (null: this one does). */
  private fuehrt(): WeltSzene | null {
    const o = HAELFTE && this.mode === "dorf" ? this.mitAufKarte() : null;
    return !o || o.dorfSeit > this.dorfSeit || (o.dorfSeit === this.dorfSeit && HAELFTE === 1) ? null : o;
  }

  /** Both halves must show the same villagers in the same place: whoever has been in the village longer moves them. */
  private folgeLeuten(): boolean {
    const o = this.fuehrt();
    if (!o) return false;
    for (const n of this.npcs) {
      const v = o.npcs.find((x) => x.id === n.id);
      if (!v?.sprite.scene) continue;
      const f = /^k:fig:(.+)$/.exec(v.sprite.texture.key)?.[1];
      if (f) n.sprite.setTexture(tex(this, { a: "fig", f }));
      n.sprite.setPosition(v.sprite.x, v.sprite.y).setScale(v.sprite.scaleX, v.sprite.scaleY).setFlipX(v.sprite.flipX).setVisible(v.sprite.visible).setDepth(v.sprite.y);
      n.does = v.does;
      n.path = [];
    }
    return true;
  }

  // ---------- The workshop's stations ----------

  private werkStand = "";
  private werkBlick = 0;
  private werkstattStand(): WerkstattStand {
    const s = this.g.s, blueten = bluetenZahl(s);
    return {
      ausbau: s.ausbau ?? [], kodex: s.codex.length / Math.max(1, s.world.laws.length), laternen: s.lamps.length, blueten, alleBlueten: blueten > 0 && blueten >= pflanzen(s).length * BLUETEN_JE,
      reifend: s.kunst?.regal.filter(Boolean).length ?? 0, stuecke: fertigeStuecke(s).map((id) => stueckDef(id).bild),
      vorrat: Object.values(s.stock).filter((n) => n > 0).length + s.potions.length, instrumente: s.instruments.length, vergraben: s.pending.length > 0, nacht: phase(s) === "night",
      fertig: new Set(Object.entries(s.processed).filter(([, n]) => n > 0).map(([k]) => unkey(k).process)),
    };
  }

  /** The stations show what is in them, and the windows what is outside; redrawn when something changed. */
  private updateWerkstatt() {
    if (!this.kunst) return;
    const s = this.g.s, w = this.werkstattStand(), fenster = this.lichtDraußen() < 0.5 ? FENSTER[1] : s.weather === "mist" || s.fog >= 7 ? FENSTER[2] : FENSTER[0];
    const merk = JSON.stringify({ ...w, fertig: [...w.fertig!] }) + fenster + s.ring + lehrlingAufgabe(s);
    if (merk === this.werkStand) return;
    this.werkStand = merk;
    this.anim = this.anim.filter((a) => !a.frames.length);
    for (const img of this.props) {
      if (img.getData("fenster") !== undefined) { img.setTexture(tex(this, { a: "werk", f: fenster })); continue; }
      const id = img.getData("station") as StationId | undefined;
      if (!id) continue;
      const frames = stationBild(id, usable(id, s.ring), w).map((f) => tex(this, { a: "werk", f }));
      img.setTexture(frames[0]!);
      if (frames.length > 1 && !(id === "lehrlingspult" && lehrlingAufgabe(s) === "frei")) this.anim.push({ img, frames, ms: id === "feuer" || id === "feuerschale" ? 160 : id === "mondfenster" ? 900 : 420 });
    }
  }
  /** How light it is outside the windows, 0..1. */
  private lichtDraußen() { return 1 - nachtGrad(this.g.s.time); }

  // ---------- Per frame ----------

  /** Footprints and breath on frosty days, steam over the kettle. */
  private kleinigkeiten(dt: number) {
    const s = this.g.s, p = this.players[0]?.sprite, frost = s.weather === "frost" && this.mode !== "werkstatt";
    const schnee = frost && this.mode === "dorf" && this.kunst;
    if (schnee && p) {
      this.spuren.gang("hüter", p.x, p.y);
      for (const n of this.npcs) if (n.sprite.visible) this.spuren.gang(n.id, n.sprite.x, n.sprite.y);
    }
    this.spuren.update(schnee);
    const seite = (r: Richtung) => (r === "links" ? -1 : r === "rechts" ? 1 : 0);
    if (frost && p && this.players[0]!.dir !== "oben" && Math.random() < dt * 0.45) hauch(this, p.x, p.y - 20, seite(this.players[0]!.dir));
    if (schnee && Math.random() < dt * 1.2) {
      const da = this.npcs.filter((n) => n.sprite.visible && this.cameras.main.worldView.contains(n.sprite.x, n.sprite.y)), n = da[Math.floor(Math.random() * da.length)];
      if (n) hauch(this, n.sprite.x, n.sprite.y - n.sprite.displayHeight * 0.68, n.sprite.flipX ? -1 : 1);
    }
    if (this.mode === "werkstatt" && Math.random() < dt * 2 && usable("braukessel", s.ring)) {
      const k = this.props.find((x) => x.getData("station") === "braukessel");
      if (k) hauch(this, k.x + Phaser.Math.Between(-6, 6), k.y - 24, 0, 0xc8e0cc, 0.45);
    }
  }

  /** Whether the camera goes with the keeper (not in a workshop that fits the screen). */
  private folgt = true;
  /** Where the camera is on its way (middle of the view), and how far it looks ahead; null: jump to the keeper. */
  private kam: { x: number; y: number; vx: number; vy: number } | null = null;
  /**
   * The camera drifts after the keeper and looks a little ahead where they walk. Its own instead of Phaser's follow: that
   * one rounds its position every frame, so it hung ten pixels behind to the right and below and the keeper trembled.
   * Here keeper and camera are rounded together, and the pace does not depend on the frame rate.
   */
  private kamera(dt: number) {
    const p = this.players[0], cam = this.cameras.main;
    if (!p?.sprite.scene) return;
    const s = p.sprite, rx = Math.round(s.x), ry = Math.round(s.y), geht = p.step > 0 && this.mode !== "werkstatt";
    s.setDisplayOrigin(s.width / 2 + (s.x - rx) / s.scaleX, s.height + (s.y - ry) / s.scaleY);
    if (!this.folgt) { this.kam = null; return; }
    const k = this.kam ??= { x: s.x, y: s.y, vx: 0, vy: 0 };
    const vor = 1 - Math.exp(-dt * 1.6), nach = 1 - Math.exp(-dt * 6.3);
    k.vx += ((geht ? (p.dir === "links" ? -22 : p.dir === "rechts" ? 22 : 0) : 0) - k.vx) * vor;
    k.vy += ((geht ? (p.dir === "oben" ? -14 : p.dir === "unten" ? 14 : 0) : 0) - k.vy) * vor;
    k.x += (s.x + k.vx - k.x) * nach;
    k.y += (s.y + k.vy - k.y) * nach;
    // Never further than the map: else the camera would lag behind when the keeper turns round at its edge
    const hw = cam.width / 2, hh = cam.height / 2;
    if (cam.useBounds) { k.x = cam.clampX(k.x - hw) + hw; k.y = cam.clampY(k.y - hh) + hh; }
    cam.setRoundPixels(true).setScroll(Math.round(rx - Math.round(s.x - k.x) - hw), Math.round(ry - Math.round(s.y - k.y) - hh));
  }

  /** Trees, roofs and other tall things thin out while the keeper stands behind them, so one never loses sight of them. */
  private durchblick(dt: number) {
    const p = this.players[0]?.sprite;
    for (const img of this.props) {
      const bild = img.getData("bild") as Bild | undefined;
      if (!bild || bild.a === "fx") continue;
      const w = img.displayWidth, h = img.displayHeight;
      const davor = !!p && h >= 20 && img.depth > p.y && Math.abs(img.x - p.x) < w / 2 - 1 && p.y - 5 > img.y - h && p.y - 12 < img.y - 2;
      const ziel = davor ? (h > 50 ? 0.62 : 0.42) : 1;
      if (img.alpha !== ziel) img.setAlpha(Math.abs(img.alpha - ziel) < 0.02 ? ziel : img.alpha + (ziel - img.alpha) * Math.min(1, dt * 9));
    }
  }

  update(time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    const s = this.g.s;
    const blocked = this.hooks.blocking() || this.g.s.lost || this.biss;
    if (!blocked) for (const p of this.players) this.movePlayer(p, dt);
    for (const p of this.players) p.sprite.setDepth(p.sprite.y);
    if (HAELFTE) this.zeigeMit();
    this.durchblick(dt);
    this.kamera(Math.min(0.25, delta / 1000));
    const erster = this.players[0];
    // Co-op: the path's dangers hold still for both while either one fights or reads, like the clock
    const haelt = !!HAELFTE && (this.g.halte > 0 || !!partner()?.kaempft());
    if (!blocked && !haelt && !this.g.paused && this.pfad && erster) this.pfad.update(dt, { x: erster.sprite.x, y: erster.sprite.y });
    if (this.mode === "dorf" && this.builtFor !== this.dorfStand() && this.players[0]) {
      // Someone moved in (settler on ring open): rebuild the village with one more house, keep the keeper where they stand
      this.showDorf(this.feet(this.players[0]));
    }
    if (this.mode === "dorf") {
      this.drawFog();
      if (!HAELFTE || !this.folgeLeuten()) this.updateNpcs(dt);
      this.updateLamps();
      this.updateHaeuser();
      this.updateWetterBoden();
      this.updateHausBilder();
      this.updateBau();
      this.updateBeete();
      const k = this.karte, r = fogRadius(s.fog);
      for (const img of this.fogPuffs) {
        const a = img.getData("a") + time * 0.00002, rr = (r + 1 + img.getData("r") * 4) * TILE;
        img.setPosition((k.center.x + 0.5) * TILE + Math.cos(a) * rr * (19 / 14), (k.center.y + 0.5) * TILE + Math.sin(a) * rr).setScale(1.2 + Math.sin(time * 0.0005 + img.getData("ph")) * 0.3);
      }
    } else {
      if (this.mode === "werkstatt" && time > this.werkBlick) { this.werkBlick = time + 300; this.updateWerkstatt(); }
      for (const img of this.fogPuffs) img.x = img.getData("ox") + Math.sin(time * 0.0006 + img.getData("ph")) * 6;
    }
    this.lighting.lage = lichtLage(s.time, s.weather, this.mode === "pfad" ? 8 : s.fog, this.mode === "werkstatt");
    // The colour of the hour: moonlight outdoors (little through clouds), always half dark on the path
    if (this.mode !== "werkstatt") {
      const L = this.lighting.lage, mond = { new: 0, waxing: 0.5, waning: 0.5, full: 1 }[moonOf(day(s))] * (s.weather === "clear" || s.weather === "frost" ? 1 : 0.4);
      this.lighting.lage = { ...L, licht: stundenLicht(L.grad, s.weather, mond, dayFraction(s.time) < 0.3, this.mode === "pfad") };
    }
    this.stattBild?.update();
    this.lighting.update(time, GRAFIK.einfach);
    for (const a of this.anim) {
      if (!a.frames.length) { a.img.setAlpha(0.22 * (1 - this.lighting.lage.grad) * (0.9 + 0.1 * Math.sin(time * 0.0009))); continue; }
      a.img.setTexture(a.frames[Math.floor(time / a.ms) % a.frames.length]!);
    }
    this.wetter?.update(this.mode === "werkstatt" ? "innen" : s.weather, dt, time);
    this.kleinigkeiten(dt);
    this.stimmung(time, dt);
    if (this.mode === "dorf") this.leben.update(time, dt, this.players[0] ? { x: this.players[0].sprite.x, y: this.players[0].sprite.y } : null, this.lighting.lage.grad);
    this.updateLabels();
    if (this.mode === "dorf") this.updateMarks();
    if (this.mode === "dorf") {
      const hier = this.players[0] ? { x: this.players[0].sprite.x, y: this.players[0].sprite.y } : null;
      const still = this.hooks.blocking() || this.g.paused || s.lost || this.app.isOpen();
      const o = this.fuehrt();
      if (o) this.szenen.folge(o.szenen, this.npcs, still);
      else {
        // Co-op: people talk when either keeper is near and free to listen
        const p = partner(), mit = p && this.mitAufKarte(), pos = mit?.players[0]?.sprite;
        const da = p && pos && !p.kaempft() && !p.app.isOpen() ? { x: pos.x, y: pos.y } : null;
        const steht = this.hooks.blocking() || this.g.paused || !!s.lost || (!!HAELFTE && this.g.halte > 0);
        this.szenen.update(dt, s, this.g.c, this.dorfwege, [still ? null : hier, da].filter((x) => !!x), steht, still);
      }
      this.motten.update(time, dt, s, this.g.c, this.npcs, hier, still);
      this.plausch.update(time, s, this.g.c, this.npcs, hier, this.hooks.blocking() || this.szenen.laeuft);
    }
    else this.plausch.weg();
    this.updatePrompt();
  }

  private movePlayer(p: Player, dt: number) {
    const down = (ks: Phaser.Input.Keyboard.Key[]) => ks.some((k) => k.isDown);
    const pad = p.n === 1 ? this.virtual : { dx: 0, dy: 0 };
    let dx = Math.sign((down(p.keys.right) ? 1 : 0) - (down(p.keys.left) ? 1 : 0) + pad.dx);
    let dy = Math.sign((down(p.keys.down) ? 1 : 0) - (down(p.keys.up) ? 1 : 0) + pad.dy);
    if (dx || dy) p.path = [];
    else if (p.path.length) {
      const wp = p.path[0]!;
      // The fog has drifted over the way to the clicked place: stop in front of it
      if (this.mode === "pfad" && tileAt(this.karte, wp.x, wp.y) === T.nebel) { p.path = []; this.pose(p, false, dt); return; }
      const tx = (wp.x + 0.5) * TILE, ty = (wp.y + 0.8) * TILE;
      const ddx = tx - p.sprite.x, ddy = ty - p.sprite.y;
      if (Math.hypot(ddx, ddy) < 2) { p.path.shift(); if (!p.path.length) this.arrive(p); return; }
      dx = ddx; dy = ddy;
    }
    if (p.keys.use.some((k) => Phaser.Input.Keyboard.JustDown(k))) { const sp = this.nearSpot(p); if (sp) { this.geste(p, sp); this.hooks.onSpot(sp, p.n); return; } }
    if (!dx && !dy) { this.pose(p, false, dt); return; }
    const len = Math.hypot(dx, dy);
    const vx = (dx / len) * SPEED * dt, vy = (dy / len) * SPEED * dt;
    const amWeg = p.path.length > 0;
    const a = !vx || this.tryMove(p, vx, 0, amWeg), b = !vy || this.tryMove(p, 0, vy, amWeg);
    if (!a && !vy) this.umDieEcke(p, Math.sign(vx), 0, SPEED * dt);
    if (!b && !vx) this.umDieEcke(p, 0, Math.sign(vy), SPEED * dt);
    if (amWeg) { p.stockt = a && b ? 0 : (p.stockt ?? 0) + dt; if (p.stockt > 1.2) { p.stockt = 0; p.path = []; } }
    p.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "links" : "rechts") : dy < 0 ? "oben" : "unten";
    if (this.kunst) this.pose(p, true, dt);
    else if (vx) p.sprite.setFlipX(vx < 0);
  }

  /** The keeper's walk cycle: four frames per direction, about seven steps a second. */
  private pose(p: Player, walking: boolean, dt: number) {
    if (!this.kunst || !p.sprite.scene) return;
    if (!walking && this.time.now < this.gesteBis) return;
    this.gesteBis = 0;
    p.step = walking ? p.step + dt * 7 : 0;
    p.sprite.setTexture(tex(this, { a: "fig", f: hüterBild(FIGUR_NR, p.dir, walking ? Math.floor(p.step) : null) }));
    // Standing still the keeper breathes (a hair taller and back, feet stay put)
    p.sprite.setScale(SCALE, walking ? SCALE : SCALE * (1 + 0.018 * Math.max(0, Math.sin(this.time.now * 0.0021 + p.n))));
  }

  /** The fog bites: a jolt, a red rim, a breath of stillness, then the fight. */
  private ueberfall(at: { x: number; y: number }, n: 1 | 2) {
    if (this.biss) return;
    this.biss = true;
    for (const p of this.players) p.path = [];
    this.cameras.main.shake(260, 0.012);
    this.cameras.main.flash(180, 70, 20, 20);
    this.rand?.biss();
    this.time.delayedCall(320, () => { this.biss = false; this.hooks.onFogStep(at, n); });
  }

  /** Walking straight on with one shoulder against a corner: slip past it, if the way ahead of the feet is open. */
  private umDieEcke(p: Player, dx: number, dy: number, weit: number) {
    if (this.biss) return;
    const f = this.feet(p), x = f.x + dx, y = f.y + dy, t = tileAt(this.karte, x, y);
    if (this.versperrt(t, x, y) || t === T.nebel || this.inVillageFog(x, y)) return;
    if (dx) { const ab = (f.y + 0.5) * TILE + 3 - p.sprite.y; if (Math.abs(ab) > 0.3) this.tryMove(p, 0, Math.sign(ab) * Math.min(weit, Math.abs(ab)), true); }
    else { const ab = (f.x + 0.5) * TILE - p.sprite.x; if (Math.abs(ab) > 0.3) this.tryMove(p, Math.sign(ab) * Math.min(weit, Math.abs(ab)), 0, true); }
  }

  /** One step, if nothing is in the way. `sacht`: the fog stops the keeper instead of biting (the game walks them, not the player). */
  private tryMove(p: Player, vx: number, vy: number, sacht = false): boolean {
    const nx = p.sprite.x + vx, ny = p.sprite.y + vy - 3; // feet
    const k = this.karte;
    // Something was built or dug where the keeper stands: let them walk out of it
    const da = this.feet(p), steckt = this.versperrt(tileAt(k, da.x, da.y), da.x, da.y);
    for (const [ox, oy] of [[-4, -2], [4, -2], [-4, 2], [4, 2]] as const) {
      const tx = Math.floor((nx + ox) / TILE), ty = Math.floor((ny + oy) / TILE);
      const t = tileAt(k, tx, ty);
      if (this.versperrt(t, tx, ty) && !steckt) return false;
      if (this.mode === "dorf" && this.inVillageFog(tx, ty)) {
        if (this.time.now - this.blockedToast > 2500) { this.blockedToast = this.time.now; this.g.toast("Der Nebel steht wie eine Wand. Ohne Auftrag führt kein Weg hinaus.", "fog"); }
        p.path = [];
        return false;
      }
      if (this.mode === "pfad" && t === T.nebel) {
        // Only a shoulder brushes the fog while the feet still have stones before them: no bite, the keeper slips past
        const m = { x: Math.floor((nx + Math.sign(vx) * 4) / TILE), y: Math.floor((ny + Math.sign(vy) * 2) / TILE) };
        if (sacht || tileAt(k, m.x, m.y) !== T.nebel) return false;
        p.path = [];
        this.ueberfall({ x: tx, y: ty }, p.n);
        return false;
      }
    }
    p.sprite.x = nx; p.sprite.y = ny + 3;
    if (this.time.now - this.schritt[p.n - 1]! > (this.mode === "pfad" ? 300 : 240)) {
      this.schritt[p.n - 1] = this.time.now;
      staub(this, p.sprite.x, p.sprite.y, this.mode === "pfad");
    }
    const tx = Math.floor(p.sprite.x / TILE), ty = Math.floor((p.sprite.y - 3) / TILE);
    if (tileAt(k, tx, ty) !== T.nebel) p.lastSafe = { x: tx, y: ty };
    this.updateWhere(p);
    return true;
  }

  /** Where the keeper stands decides what can be done (bench only in the workshop, gathering only outside). */
  private updateWhere(p: Player) {
    if (p.n !== 1 || this.mode !== "dorf") return;
    const ws = this.karte.spots.find((s) => s.kind === "werkstatt")!;
    const tx = p.sprite.x / TILE, ty = p.sprite.y / TILE;
    const before = this.g.where;
    if (this.g.where === "werkstatt" && Math.hypot(tx - ws.x - 0.5, ty - ws.y - 0.5) < 2.2) return;
    const garden = this.karte.spots.filter((s) => s.kind === "beet");
    const inGarden = garden.some((b) => tx >= b.x - 1 && tx <= b.x + 3 && ty >= b.y && ty <= b.y + 3.5);
    this.g.where = inGarden ? "garten" : "dorf";
    if (before !== this.g.where) this.app.renderHud();
  }

  /** A small gesture when the keeper uses a place: a squash, and where there is a drawing for it, the movement
   * (sowing at the beds, lighting at a lamp, drawing water, working at a station). Looks only. */
  private geste(p: Player, sp: Spot) {
    this.tweens.add({ targets: p.sprite, scaleY: SCALE * 0.9, scaleX: SCALE * 1.06, duration: 70, yoyo: true, ease: "Quad.easeOut", onComplete: () => p.sprite.setScale(SCALE) });
    // Reaching a destination or reading a waymark on the path: a pale shimmer
    if (sp.kind === "ziel" || sp.kind === "merkmal") funken(this, (sp.x + 0.5) * TILE, (sp.y + 0.2) * TILE, 0xc8e8d8, 16);
    if (!this.kunst || p.n !== 1) return;
    const art = sp.kind === "beet" ? "saeen" : sp.kind === "laterne" ? "anzuenden" : sp.kind === "brunnen" || sp.kind === "fund" ? "sammeln" : sp.kind === "station" && sp.station && usable(sp.station, this.g.s.ring) ? "brauen" : null;
    if (!art) return;
    const frames = [1, 2, 3].map((n) => tex(this, { a: "fig", f: `${FIGUR}_${art}_0${n}` })).filter((k) => k !== "__MISSING");
    if (!frames.length) return;
    this.gesteBis = this.time.now + frames.length * 140 + 160;
    frames.forEach((f, i) => this.time.delayedCall(i * 140, () => { if (p.sprite.scene && this.time.now < this.gesteBis) p.sprite.setTexture(f); }));
    if (sp.kind === "laterne") this.time.delayedCall(280, () => funken(this, p.sprite.x + 4, p.sprite.y - 14, 0xffd890, 6));
  }

  /** Like pressing E: uses the nearest place of that player. */
  useNearby(n: 1 | 2) {
    const p = this.players.find((q) => q.n === n);
    if (!p || this.hooks.blocking()) return;
    const sp = this.nearSpot(p);
    if (sp) { this.geste(p, sp); this.hooks.onSpot(sp, p.n); }
  }

  feet(p: Player) { return { x: Math.floor(p.sprite.x / TILE), y: Math.floor((p.sprite.y - 3) / TILE) }; }

  nearSpot(p: Player): Spot | null {
    let best: Spot | null = null, bd = REACH;
    for (const sp of this.karte.spots) {
      const d = Math.hypot((sp.x + 0.5) * TILE - p.sprite.x, (sp.y + 0.6) * TILE - p.sprite.y);
      if (d < bd && this.spotActive(sp)) { bd = d; best = sp; }
    }
    // Villagers walking around count as spots of their house
    this.nearNpc = null;
    for (const n of this.npcs) {
      if (!n.sprite.visible) continue;
      // Somebody passing by does not take the door or the post from a keeper who stands right at it
      const d = Math.hypot(n.sprite.x - p.sprite.x, n.sprite.y - p.sprite.y) + (best && best.kind !== "haus" && n !== this.nearNpc ? 6 : 0);
      if (d < bd) { bd = d; best = n.home; this.nearNpc = n; }
    }
    if (this.nearNpc && best !== this.nearNpc.home) this.nearNpc = null;
    return best;
  }

  private spotActive(sp: Spot) {
    if (sp.kind === "fund") return this.spotSprites.some((o) => (o as Phaser.GameObjects.Image).getData?.("fund") === sp.index && (o as Phaser.GameObjects.Image).visible && !(o as Phaser.GameObjects.Image).getData("taken"));
    if (sp.kind === "haus") return !this.g.s.villagers.find((v) => v.house === sp.index)?.lost;
    if (sp.kind === "begegnung") return false; // it speaks first (pfad-leben.ts)
    if (sp.kind === "ding") return !!this.statt && dingDa(this.g.s, this.statt, sp.ding!);
    return true;
  }

  /** An encounter's picture for its page, at double art size. */
  bildLeinwand(b: Bild): HTMLCanvasElement | null {
    const key = this.kunst ? tex(this, b) : "__MISSING";
    if (key === "__MISSING") return null;
    const src = this.textures.get(key).getSourceImage() as HTMLCanvasElement;
    const c = document.createElement("canvas");
    c.width = src.width; c.height = src.height;
    c.getContext("2d")!.drawImage(src, 0, 0);
    return c;
  }

  /** The picture of a thing at this place, for its page (null: it has none of its own). */
  dingBild(d: string): Bild | null { return this.statt ? dingBild(this.g.s, this.statt, d).bild : null; }

  takeFund(index: number, beide = true) {
    if (beide) this.mitAufKarte()?.takeFund(index, false);
    for (const o of this.spotSprites) {
      const img = o as Phaser.GameObjects.Image;
      if (img.getData?.("fund") !== index) continue;
      // With art the find spot stays, emptied; the placeholder simply vanishes
      funken(this, img.x, img.y, 0xe8d890, 12);
      if (this.kunst) img.setTexture(tex(this, fundBild(this.pfadSeed, index, false))).setData("taken", true);
      else img.setVisible(false);
    }
  }

  clearFog(tile: { x: number; y: number }, beide = true) {
    const k = this.karte;
    this.geräumt.push(tile);
    if (beide) this.mitAufKarte()?.clearFog(tile, false);
    k.tiles[tile.y * k.w + tile.x] = T.pfad;
    const c = (this.ground!.texture.getSourceImage() as HTMLCanvasElement).getContext("2d")!;
    if (this.bodenArt) {
      const x0 = Math.max(0, tile.x - 2), y0 = Math.max(0, tile.y - 2);
      this.maleGrund(k, c, { x: x0, y: y0, w: Math.min(k.w, tile.x + 3) - x0, h: Math.min(k.h, tile.y + 3) - y0 });
    } else c.drawImage(this.textures.get(`kachel-${T.pfad}`).getSourceImage() as HTMLCanvasElement, tile.x * (TILE / SCALE), tile.y * (TILE / SCALE));
    (this.ground!.texture as Phaser.Textures.CanvasTexture).refresh?.();
    for (const img of this.fogPuffs) if (Math.abs(img.getData("ox") - (tile.x + 0.5) * TILE) < TILE && Math.abs(img.y - (tile.y + 0.5) * TILE) < TILE) img.setVisible(false).setData("weg", true);
    this.pfadNebel(600);
    funken(this, (tile.x + 0.5) * TILE, (tile.y + 0.5) * TILE, 0xc8e8d8, 14);
  }

  pushBack(n: 1 | 2) {
    const p = this.players.find((q) => q.n === n);
    if (!p) return;
    p.sprite.setPosition((p.lastSafe.x + 0.5) * TILE, (p.lastSafe.y + 0.9) * TILE);
    p.path = [];
  }

  /** Puts the keeper on a tile of the path (a fight goes on after a reload), if one can stand there. */
  stelle(at: { x: number; y: number }) {
    const p = this.players[0], t = tileAt(this.karte, at.x, at.y);
    if (!p || (t !== T.pfad && t !== T.ziel)) return;
    p.sprite.setPosition((at.x + 0.5) * TILE, (at.y + 0.9) * TILE);
    p.lastSafe = { x: at.x, y: at.y };
    p.path = [];
  }

  private updatePrompt() {
    const p = this.players[0];
    if (p) this.app.leftStation(this.feet(p));
    if (!p || this.hooks.blocking()) { this.prompt.hidden = true; return; }
    const sp = this.nearSpot(p);
    if (!sp) { this.prompt.hidden = true; return; }
    let label = sp.ding && this.statt ? dingName(this.g.s, this.statt, sp.ding) : sp.label;
    if (sp.kind === "haus") {
      const v = this.g.s.villagers.find((x) => x.house === sp.index);
      label = this.g.c.villagers.find((x) => x.id === v?.id)?.name ?? label;
      // What the person is doing right now (routine), when you stand next to them
      if (this.nearNpc?.does) label += ` · ${this.nearNpc.does}`;
      // Something odd at this hour that the keeper has not noticed yet (gespraech.ts: talk to note it)
      const def = this.nearNpc && this.g.c.villagers.find((x) => x.id === this.nearNpc!.id);
      if (def && verdaechtig(this.g.s, def)) label += " (?)";
    }
    this.prompt.textContent = `${TASTE.ja}: ${label}`;
    this.prompt.hidden = false;
  }

  /** Tap or click: walk there; on a spot, walk there and use it. */
  private tap(ptr: Phaser.Input.Pointer) {
    if (this.hooks.blocking()) return;
    const p = this.players[0]!;
    const tx = Math.floor(ptr.worldX / TILE), ty = Math.floor(ptr.worldY / TILE);
    const from = this.feet(p);
    const passable = (t: number, x: number, y: number) => !this.versperrt(t, x, y) && t !== T.nebel && !this.inVillageFog(x, y);
    let target = { x: tx, y: ty };
    const spot = this.karte.spots.find((s) => Math.abs(s.x - tx) <= 0 && Math.abs(s.y - ty) <= 1) ?? null;
    // A person walking about: go to them and talk
    const wer = spot ? null : this.npcs.find((n) => n.sprite.visible && Math.abs(n.sprite.x - ptr.worldX) < TILE * 0.7 && ptr.worldY < n.sprite.y + 4 && ptr.worldY > n.sprite.y - n.sprite.displayHeight - 4) ?? null;
    if (spot) target = { x: spot.x, y: spot.y };
    else if (wer) target = { x: Math.floor(wer.sprite.x / TILE), y: Math.floor((wer.sprite.y - 3) / TILE) };
    if (!passable(tileAt(this.karte, target.x, target.y), target.x, target.y) && !spot) return;
    p.path = findPath(this.karte, from, target, passable);
    (p as Player & { goal?: Spot | null }).goal = spot ?? wer?.home ?? null;
    // Already standing there: nothing to walk, use it at once
    if (!p.path.length && (spot || wer) && from.x === target.x && from.y === target.y) this.arrive(p);
  }

  private arrive(p: Player) {
    const goal = (p as Player & { goal?: Spot | null }).goal;
    if (goal) { (p as Player & { goal?: Spot | null }).goal = null; this.geste(p, goal); this.hooks.onSpot(goal, p.n); }
  }

  /** Where a routine place is on the Letzthof map (src/dorf/routine.ts). Places without a building of their own yet
   * (Schänke, Schmiede, Backstube, Friedhof) are a corner of the square for now. */
  private placeTile(n: Npc, place: Place): { x: number; y: number } | null {
    const k = this.karte, c = k.center;
    const spot = (kind: Spot["kind"]) => k.spots.find((sp) => sp.kind === kind);
    const jitter = (p: { x: number; y: number }) => ({ x: p.x + ((n.house * 3) % 3) - 1, y: p.y + 1 + (n.house % 2) });
    switch (place) {
      case "haus": return { x: n.home.x, y: n.home.y };
      case "unterwegs": return null;
      case "werkstatt": case "brunnen": case "kapelle": case "kraemer": case "tor": { const sp = spot(place); return sp ? jitter(sp) : null; }
      case "beet": { const beds = k.spots.filter((sp) => sp.kind === "beet"); const b = beds[n.house % Math.max(1, beds.length)]; return b ? { x: b.x, y: b.y } : null; }
      case "rand": { const posts = k.spots.filter((sp) => sp.kind === "laterne"); const lp = posts[n.house % Math.max(1, posts.length)]; return lp ? { x: lp.x, y: lp.y } : null; }
      case "schaenke": return { x: c.x - 5, y: c.y + 3 };
      case "schmiede": return { x: c.x + 5, y: c.y + 3 };
      case "backstube": return { x: c.x - 5, y: c.y - 3 };
      case "friedhof": { const sp = spot("kapelle"); return sp ? { x: sp.x + 3, y: sp.y } : { x: c.x, y: c.y - 5 }; }
    }
  }

  /** Where the guide's next step happens on this map: the place itself, or the door that leads there. */
  private schrittOrt(): { x: number; y: number; hoch: number } | null {
    const ort = this.g.schrittOrt, p = this.players[0];
    if (!ort || !p || !istNeu(this.g.s) || this.mode === "pfad" || this.hooks.blocking()) return null;
    const drinnen = "station" in ort || ("platz" in ort && ort.platz === "werkstatt");
    const an = (sp: Spot | undefined, hoch: number) => sp ? { x: (sp.x + 0.5) * TILE, y: (sp.y + 0.6) * TILE, hoch } : null;
    if (this.mode === "werkstatt") return an(this.karte.spots.find((x) => drinnen ? x.station === ("station" in ort ? ort.station : "werkbank") : x.kind === "ausgang"), drinnen ? 34 : 22);
    if (drinnen) return an(this.karte.spots.find((x) => x.kind === "werkstatt"), 40);
    if ("person" in ort) {
      const n = this.npcs.find((x) => x.id === ort.person);
      return !n ? null : n.sprite.visible ? { x: n.sprite.x, y: n.sprite.y, hoch: n.sprite.displayHeight + 16 } : an(n.home, 40);
    }
    if (!("platz" in ort)) return null;
    // The nearest of its kind; lamp posts that already burn need nothing
    const da = this.karte.spots.filter((x) => x.kind === ort.platz && !(ort.platz === "laterne" && (this.g.s.lamps[x.index ?? -1]?.nightsLeft ?? 0) > 0));
    const d = (x: Spot) => Math.hypot((x.x + 0.5) * TILE - p.sprite.x, (x.y + 0.6) * TILE - p.sprite.y);
    return an(da.sort((a, b) => d(a) - d(b))[0], ort.platz === "laterne" ? 40 : 26);
  }

  /** Gains (stock, coins, potions) rise over the keeper's head. */
  private fundflug(time: number, s: RunState) {
    if (!this.fund) return;
    // Co-op: what the other keeper just gained rises over their head, not over this one
    if (HAELFTE && (partner()?.letzteTat ?? 0) > (eigene()?.letzteTat ?? 0)) this.fund.vergiss();
    if (this.fundStand !== s) { this.fundStand = s; this.fund.vergiss(); }
    const jetzt = new Map(Object.entries(s.stock));
    jetzt.set("@muenzen", s.coins);
    jetzt.set("@traenke", s.potions.length);
    this.fund.sieh(jetzt, (k) => k === "@traenke" ? "Trank" : matName(s, k));
    this.fund.update(time, () => {
      const p = this.players[0], cam = this.cameras.main, c = this.game.canvas;
      if (!p || !c.isConnected) return null;
      const r = c.getBoundingClientRect(), k = r.width / this.scale.width;
      const x = r.left + (p.sprite.x - cam.worldView.x) * cam.zoom * k, y = r.top + (p.sprite.y - p.sprite.displayHeight * 0.9 - cam.worldView.y) * cam.zoom * k;
      return x < r.left || x > r.right || y < r.top || y > r.bottom ? null : { x, y };
    });
  }

  /** Mist, motes, the ground mark and the screen rim, every frame. */
  private stimmung(time: number, dt: number) {
    const s = this.g.s, nacht = this.lighting.lage.grad, p = this.players[0];
    // Until the player chooses: measure the frame rate a while, and go simple once if it stays low
    if (!GRAFIK.fest && !GRAFIK.einfach && !this.g.paused && !this.hooks.blocking()) {
      this.messung.t += dt;
      if (this.messung.t > 3) { this.messung.sum += this.game.loop.actualFps; this.messung.n++; }
      if (this.messung.t > 8 && this.messung.n > 0) {
        const fps = this.messung.sum / this.messung.n;
        this.messung = { t: -1e9, sum: 0, n: 0 };
        if (fps < 36) { GRAFIK.setze("einfach", false); this.g.toast("Grafik vereinfacht, damit es flüssig läuft. F schaltet um.", "info"); }
      }
    }
    let dicke = 0;
    if (this.mode === "pfad") dicke = 0.4 + Math.min(4, this.pfadRing) * 0.07;
    else if (this.mode === "dorf") dicke = s.weather === "mist" || s.fog >= 5 ? Math.min(0.35, s.fog * 0.025 + (s.weather === "mist" ? 0.2 : 0)) : 0;
    // The fog shader draws the thin mist too; night and lamps colour it through the light map
    this.decke.treibe(time, this.mode === "werkstatt" ? 0 : dicke);
    this.dunst.update(time, this.decke.gezeichnet ? 0 : dicke, nacht);
    if (!this.decke.gezeichnet) this.decke.nacht(nacht);
    // Simple graphics: no fog wisps (the blanket still carries the fog)
    for (const img of this.fogPuffs) img.setVisible(!this.decke.gezeichnet && !GRAFIK.einfach && !img.getData("weg"));
    this.irr.feld = this.mode === "werkstatt" ? new Phaser.Geom.Rectangle(TILE, 2 * TILE, (this.karte.w - 2) * TILE, (this.karte.h - 3) * TILE) : null;
    this.irr.update(time, dt, this.mode, nacht, p ? { x: p.sprite.x, y: p.sprite.y } : undefined);
    const sp = p && !this.hooks.blocking() ? this.nearSpot(p) : null;
    this.hinweis.zeige(sp ? (this.nearNpc ? { x: this.nearNpc.sprite.x, y: this.nearNpc.sprite.y } : { x: (sp.x + 0.5) * TILE, y: (sp.y + 0.85) * TILE }) : null, time);
    this.wegweiser.zeige(this.schrittOrt(), p ? { x: p.sprite.x, y: p.sprite.y } : null, time);
    let nah = 0;
    if (this.mode === "dorf" && p) {
      const k = this.karte, f = this.feet(p);
      nah = Math.max(0, Math.min(1, 1 - (fogRadius(s.fog) - fogDist(k, f.x + 0.5, f.y + 0.5)) / 6));
    }
    this.rand?.lage(this.mode, nacht, nah);
    this.fundflug(time, s);
    this.augen.update(time, this.mode === "pfad" ? Math.max(0.6, nacht) : this.mode === "dorf" ? nacht : 0, () => this.augenOrt());
    if (this.kunst) {
      const ws = this.mode === "dorf" ? this.karte.spots.find((x) => x.kind === "werkstatt") : undefined;
      // (attic window: the left dormer in tools/art/bauten.py)
      this.spuk.update(time, dt, { ort: this.mode, nacht, keeper: p ? { x: p.sprite.x, y: p.sprite.y } : null, imNebel: () => this.augenOrt(), dachfenster: ws ? { x: (ws.x + 0.5) * TILE - 28, y: ws.y * TILE - 43.5 } : null });
    }
    // Finds on the path glint now and then, so they are seen in the dark
    if (this.mode === "pfad" && Math.random() < dt * 0.8) {
      const funde = this.spotSprites.filter((o) => (o as Phaser.GameObjects.Image).getData?.("fund") !== undefined && !(o as Phaser.GameObjects.Image).getData("taken")) as Phaser.GameObjects.Image[];
      const f = funde[Math.floor(Math.random() * funde.length)];
      if (f) funken(this, f.x + Phaser.Math.Between(-3, 3), f.y - 2, 0xf0e0a0, 4);
    }
    // A ring opened: the moment of the run. Gold flash, sparks on every burning lamp, the banner.
    if (this.lastRing >= 0 && s.ring > this.lastRing) {
      this.cameras.main.flash(600, 217, 197, 106);
      this.rand?.ort(`Ring ${s.ring} ist offen`, "Der Nebel weicht ein Stück zurück.");
      for (const l of this.lampLights) funken(this, l.x, l.y, 0xd9c56a, 18);
      const pp = this.players[0];
      if (pp) funken(this, pp.sprite.x, pp.sprite.y - 16, 0xd9c56a, 20);
    }
    this.lastRing = s.ring;
    // A new time of day: its name, quietly (not on the path, where it would hide the way)
    const ph = phase(s);
    if (ph !== this.lastPhase) {
      const first = this.lastPhase === "";
      this.lastPhase = ph;
      const name = { dawn: ["Morgengrauen", `Tag ${day(s)}`], day: ["", ""], dusk: ["Dämmerung", "Der Nebel regt sich."], night: ["Nacht", "Halt die Laternen am Brennen."] }[ph] ?? ["", ""];
      if (!first && name[0] && this.mode !== "pfad") this.rand?.ort(name[0], name[1]);
    }
  }

  /** A spot in the fog just inside the view, for the eyes: on the village rim, or a fog tile near the keeper. */
  private augenOrt(): { x: number; y: number } | null {
    const v = this.cameras.main.worldView, k = this.karte;
    for (let i = 0; i < 24; i++) {
      const x = Math.floor((v.x + 12 + Math.random() * (v.width - 24)) / TILE), y = Math.floor((v.y + 12 + Math.random() * (v.height - 24)) / TILE);
      const fog = this.mode === "dorf" ? this.inVillageFog(x, y) && fogDist(k, x + 0.5, y + 0.5) < fogRadius(this.g.s.fog) + 3 : tileAt(k, x, y) === T.nebel;
      const p = this.players[0];
      if (fog && (!p || Math.hypot((x + 0.5) * TILE - p.sprite.x, (y + 0.5) * TILE - p.sprite.y) > 40)) return { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
    }
    return null;
  }

  /** The map as the scenes between villagers see it. */
  private get dorfwege() {
    const k = this.karte, passable = (t: number, x: number, y: number) => !this.versperrt(t, x, y) && !this.inVillageFog(x, y);
    return {
      leute: this.npcs,
      ort: (n: Npc, place: Place) => this.placeTile(n, place),
      weg: (n: Npc, nach: { x: number; y: number }) => {
        const at = { x: Math.floor(n.sprite.x / TILE), y: Math.floor((n.sprite.y - 3) / TILE) };
        if (at.x === nach.x && at.y === nach.y) return 0;
        const w = findPath(k, at, nach, passable).length;
        return w ? w : null;
      },
      frei: (p: { x: number; y: number }) => p.x > 0 && p.y > 0 && p.x < k.w && p.y < k.h && passable(tileAt(k, p.x, p.y), p.x, p.y),
    };
  }

  /** Villagers follow their routine (content field `routine`): at each time of day they walk to their place. */
  private updateNpcs(dt: number) {
    const s = this.g.s, ph = phase(s), k = this.karte;
    const passable = (t: number, x: number, y: number) => !this.versperrt(t, x, y) && !this.inVillageFog(x, y);
    for (const n of this.npcs) {
      const v = s.villagers.find((x) => x.id === n.id);
      if (!v || v.lost) { n.sprite.setVisible(false); continue; }
      const def = this.g.c.villagers.find((x) => x.id === n.id);
      // Called by the fog tonight (gespraech.ts nachtRuf): asleep on the way to a lamp post at the edge
      const step = gerufen(s, n.id) ? { at: "rand" as Place, does: "schläft im Gehen" } : v.wunde ? { at: "haus" as Place, does: "ruht sich aus" } : def ? whereAt(def, ph) : { at: "haus" as Place, does: "" };
      const target = this.placeTile(n, step.at);
      const goal = n.szene ?? (target ? this.platzFuer(n, target) : { x: n.home.x, y: n.home.y });
      if (!n.path.length) {
        n.wait -= dt;
        if (n.wait <= 0) {
          n.wait = 2 + Math.random() * 3;
          const at = { x: Math.floor(n.sprite.x / TILE), y: Math.floor((n.sprite.y - 3) / TILE) };
          if (Math.hypot(at.x - goal.x, at.y - goal.y) > (n.szene ? 0 : 1)) n.path = findPath(k, at, goal, passable);
          else if (!n.szene && step.at !== "haus" && !gerufen(s, n.id)) this.vertreibeZeit(n, at, goal, passable);
        }
      } else {
        const wp = n.path[0]!;
        const tx = (wp.x + 0.5) * TILE, ty = (wp.y + 0.8) * TILE;
        const ddx = tx - n.sprite.x, ddy = ty - n.sprite.y, d = Math.hypot(ddx, ddy);
        if (d < 1.5) n.path.shift();
        else { n.sprite.x += (ddx / d) * SPEED * 0.6 * dt; n.sprite.y += (ddy / d) * SPEED * 0.6 * dt; n.sprite.setFlipX(ddx < 0); }
      }
      this.npcGang(n, dt);
      n.does = step.does;
      const atHome = Math.hypot(n.sprite.x - (n.home.x + 0.5) * TILE, n.sprite.y - (n.home.y + 0.8) * TILE) < 3;
      // At home or out of sight ("unterwegs"): indoors, not on the map
      n.sprite.setVisible(!!n.szene || !(atHome && (step.at === "haus" || step.at === "unterwegs")));
      n.sprite.setDepth(n.sprite.y);
    }
  }

  /** The free tile nearest to where someone wants to be, so that nobody stands in a bed, in a barrel or in somebody else. */
  private platzFuer(n: Npc, z: { x: number; y: number }): { x: number; y: number } {
    const merk = `${z.x},${z.y}`;
    if (n.platz?.merk === merk) return n.platz;
    const k = this.karte;
    let best = z, weit = Infinity;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = z.x + dx, y = z.y + dy, d = Math.hypot(dx, dy);
      if (d >= weit || x < 1 || y < 1 || x >= k.w - 1 || y >= k.h - 1 || this.versperrt(tileAt(k, x, y), x, y)) continue;
      if (k.spots.some((sp) => sp.x === x && sp.y === y) && d > 0 || this.npcs.some((o) => o !== n && o.platz?.x === x && o.platz.y === y)) continue;
      best = { x, y }; weit = d;
    }
    n.platz = { x: best.x, y: best.y, merk };
    return n.platz;
  }

  /** People who have arrived do not freeze: they shift a step, look the other way, and turn to a keeper who comes close. */
  private vertreibeZeit(n: Npc, at: { x: number; y: number }, um: { x: number; y: number }, frei: (t: number, x: number, y: number) => boolean) {
    const p = this.players[0]?.sprite;
    if (p && Math.hypot(p.x - n.sprite.x, p.y - n.sprite.y) < 2.5 * TILE) { n.sprite.setFlipX(p.x < n.sprite.x); n.wait = 0.6; return; }
    n.wait = 3 + Math.random() * 6;
    if (Math.random() < 0.5) { n.sprite.setFlipX(!n.sprite.flipX); return; }
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(Math.random() * 4)] as [number, number], x = at.x + dx, y = at.y + dy;
    if (Math.hypot(x - um.x, y - um.y) <= 1 && frei(tileAt(this.karte, x, y), x, y) && !this.npcs.some((o) => o !== n && o.sprite.visible && Math.hypot((x + 0.5) * TILE - o.sprite.x, (y + 0.8) * TILE - o.sprite.y) < 12)) n.path = [{ x, y }];
  }

  /** Villagers walking: their own walk frames where Codex order 11 drew them (leute_<typ>_rechts_geh_01 …),
   * otherwise their one picture with a little bounce in the step. */
  private npcGang(n: Npc, dt: number) {
    const walking = n.path.length > 0;
    if (n.fig) {
      const wp = n.path[0];
      const dx = wp ? (wp.x + 0.5) * TILE - n.sprite.x : 0, dy = wp ? (wp.y + 0.8) * TILE - n.sprite.y : 0;
      n.step = walking ? (n.step ?? 0) + dt * 5 : 0;
      const k = Math.floor(n.step ?? 0) % 2 + 1;
      const name = !walking ? n.fig : Math.abs(dx) >= Math.abs(dy) ? `${n.fig}_rechts_geh_0${k}` : dy > 0 ? `${n.fig}_unten_geh_0${k}` : `${n.fig}_oben`;
      const key = tex(this, { a: "fig", f: name });
      if (key !== "__MISSING") {
        n.sprite.setTexture(key).setScale(SCALE, walking ? SCALE : SCALE * (1 + 0.015 * Math.max(0, Math.sin(this.time.now * 0.0019 + n.house * 1.7))));
        if (walking && Math.abs(dx) < Math.abs(dy)) n.sprite.setFlipX(false);
        // Walking away there is only one back view: a small bob carries the step
        if (walking && name.endsWith("_oben")) n.sprite.setScale(SCALE, SCALE * (1 + 0.04 * Math.abs(Math.sin((n.step ?? 0) * Math.PI))));
        return;
      }
      n.sprite.setTexture(tex(this, { a: "fig", f: n.fig }));
    }
    // A little bounce in the step while walking (one picture per villager)
    if (walking) n.sprite.setScale(SCALE * (1 - 0.03 * Math.abs(Math.sin(this.time.now * 0.012 + n.house))), SCALE * (1 + 0.05 * Math.abs(Math.sin(this.time.now * 0.012 + n.house))));
    else n.sprite.setScale(SCALE);
  }

  /** The beds show what grows in them: sown earth, sprouts, and a glint when it is ripe. */
  private updateBeete() {
    if (!this.kunst) return;
    const s = this.g.s;
    // Each bed: "-" empty, else "<material>:<stage>" with stage 1..4 while it grows (by the hour) and 5 when ripe
    const stand = s.beds.map((b) => (b.material ? `${b.material}:${wuchsStufe(s, b)}` : "-"));
    const alt = this.beetStand;
    const spots = this.karte.spots.filter((sp) => sp.kind === "beet");
    // Soil, water and blossoms change the picture too, without the puff of earth
    const zusatz = s.beds.map((b) => `${bodenStufe(b)}${nass(s, b) ? "n" : ""}${b.material && reif(s, b) ? knospe(s, b.material) : ""}`).join();
    if (!alt || stand.join() !== alt.join() || zusatz !== this.beetZusatz) {
      this.beetStand = stand;
      this.beetZusatz = zusatz;
      for (const o of this.spotSprites.filter((o) => (o as Phaser.GameObjects.Image).getData?.("beet") !== undefined)) o.destroy();
      this.spotSprites = this.spotSprites.filter((o) => o.active);
      spots.forEach((sp) => {
        const st = stand[sp.index ?? 0] ?? "-", was = alt?.[sp.index ?? 0];
        const x0 = sp.x * TILE, y0 = (sp.y + 1) * TILE;
        // Better soil is darker, watered soil darker and cooler
        const bed = s.beds[sp.index ?? 0]!, tief = (farbe: number, a: number) => {
          const r = this.add.image(x0, y0, "__WHITE").setOrigin(0).setDisplaySize(2 * TILE, 2 * TILE).setTint(farbe).setAlpha(a).setDepth(0.6);
          r.setData("beet", sp.index); this.spotSprites.push(r);
        };
        if (bodenStufe(bed)) tief(0x120905, 0.17 * bodenStufe(bed));
        if (nass(s, bed)) tief(0x0c1c2e, 0.34);
        if (bed.material && reif(s, bed)) this.bluete(bed.material, x0, y0, sp.index ?? 0);
        if (st !== "-") for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          const put = (f: string, depth: number) => { const img = this.add.image(x0 + dx * TILE, y0 + dy * TILE, tex(this, { a: "dorf", f })).setOrigin(0).setScale(SCALE).setDepth(depth); img.setData("beet", sp.index); this.spotSprites.push(img); return img; };
          put("beet_besaet", 0.5);
          // The plant itself (Codex order 01: pfl_<material>_01..05), else the generic sprouts
          const [mat, stufe] = st.split(":") as [string, string];
          const pflanze = tex(this, { a: "garten", f: `pfl_${mat}_0${stufe}` });
          if (pflanze !== "__MISSING") { const img = this.add.image(x0 + dx * TILE, y0 + dy * TILE, pflanze).setOrigin(0).setScale(SCALE).setDepth(y0 + dy * TILE + TILE); img.setData("beet", sp.index); this.spotSprites.push(img); }
          else if (stufe !== "1") { const sprout = put("garten_sprossen", y0 + dy * TILE + TILE); if (stufe !== "5") sprout.setScale(SCALE * 0.75).setPosition(x0 + dx * TILE + TILE * 0.125, y0 + dy * TILE + TILE * 0.25); }
        }
        if (!alt || was === st) return;
        const cx = x0 + TILE, cy = y0 + TILE;
        if (was === "-" && st !== "-") for (let i = 0; i < 4; i++) staub(this, cx + Phaser.Math.Between(-10, 10), cy + Phaser.Math.Between(-8, 8), false);
        if (st.endsWith(":5")) funken(this, cx, cy - 4, 0xd9c56a, 12);
      });
    }
    // Ripe beds glint now and then, so the keeper sees from afar that there is something to harvest
    if (Math.random() < 0.02) {
      const fertig = spots.filter((sp) => stand[sp.index ?? 0]?.endsWith(":5"));
      const sp = fertig[Math.floor(Math.random() * fertig.length)];
      const bed = sp && s.beds[sp.index ?? 0], blume = bed?.material && reif(s, bed) && knospe(s, bed.material) === "offen" ? blueteFarbe(bed.material) : null;
      if (sp && blume !== null) funken(this, (sp.x + 1) * TILE, (sp.y + 2) * TILE - 4, blume, 8);
      else if (sp) funken(this, sp.x * TILE + Phaser.Math.Between(2, 30), (sp.y + 1) * TILE + Phaser.Math.Between(2, 28), 0xe6d27a, 3);
    }
  }

  /** The fog blossom of a ripe plant: a shut bud, a bud that stirs, or open and glowing. A plant that has given all its blossoms keeps blooming quietly. */
  private bluete(material: string, x0: number, y0: number, bett: number) {
    const k = knospe(this.g.s, material), offen = k === "offen" || k === "gezogen";
    const key = bluetenTextur(this, material, offen);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      if (!offen && (dx + dy) % 2) continue;
      const img = this.add.image(x0 + (dx + 0.5) * TILE, y0 + (dy + 0.5) * TILE - 5, key).setScale(SCALE).setDepth(y0 + dy * TILE + TILE + 0.1);
      img.setData("beet", bett); this.spotSprites.push(img);
      if (k === "regt sich") this.tweens.add({ targets: img, angle: { from: -14, to: 14 }, duration: 420, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      if (k === "offen") this.tweens.add({ targets: img, scale: { from: SCALE, to: SCALE * 1.25 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    }
  }

  /** A house the fog took tonight: its window light gutters out, dark smoke rises, the screen edge bites. */
  private updateHaeuser() {
    const s = this.g.s, jetzt = new Set(s.villagers.filter((v) => v.lost).map((v) => v.id));
    const alt = this.verloren;
    this.verloren = jetzt;
    if (!alt) return;
    for (const v of s.villagers) {
      if (!v.lost || alt.has(v.id)) continue;
      const sp = this.karte.spots.find((x) => x.kind === "haus" && x.index === v.house);
      if (!sp) continue;
      const x = (sp.x + 0.5) * TILE, y = (sp.y - 1) * TILE;
      const tot = this.lighting.add({ x, y, radius: 26, intensity: 0.6, color: 0xffa860, glowAlpha: 0.2, flicker: 0.6 });
      this.tweens.add({ targets: tot, radius: 0, intensity: 0, duration: 1400, ease: "Quad.easeIn", onComplete: () => this.lighting.remove(tot) });
      rauch(this, x, y, 12, 0x66706b);
      if (this.cameras.main.worldView.contains(x, y)) { this.cameras.main.shake(260, 0.004); this.rand?.biss(); }
    }
  }

  /** Houses lost after a missed request (folgen.ts): the broken part of the roof is dark with rubble before it, and shrinks with every part rebuilt. */
  private updateBau() {
    const stand = this.g.s.villagers.map((v) => (v.bau ? `${v.house}:${v.bau.stufe}` : "")).join("|");
    if (stand === this.bauStand && this.bauOrt === this.karte) return;
    this.bauStand = stand;
    this.bauOrt = this.karte;
    for (const o of this.bauBilder) o.destroy();
    this.bauBilder = [];
    for (const v of this.g.s.villagers) {
      const sp = v.bau && this.karte.spots.find((x) => x.kind === "haus" && x.index === v.house);
      if (!v.bau || !sp) continue;
      // The roof lies over the two rows above the wall, four tiles wide; the door is the second or third tile (karte.ts)
      const x0 = sp.x - 1 - (v.house % 2), offen = 4 * (1 - v.bau.stufe / BALANCE.folgen.bauStufen), tiefe = (sp.y + 0.05) * TILE;
      if (!this.kunst) this.bauBilder.push(this.add.rectangle(x0 * TILE, (sp.y - 3) * TILE, offen * TILE, 2 * TILE, 0x0c0b0a, 0.82).setOrigin(0, 0).setDepth(tiefe));
      for (let i = 0; i < Math.ceil(offen); i++) this.bauBilder.push(this.add.image((x0 + i + 0.5) * TILE, (sp.y - 1 + (i % 2) * 0.3) * TILE, this.bild({ a: "nebel", f: "ruinen-deko_geroell" }, "laterne")).setOrigin(0.5, 1).setScale(SCALE).setDepth(tiefe + 1));
    }
  }

  /** Lamp posts: one per lit lamp, in slot order; burning ones light the fog edge. */
  private updateLamps() {
    const s = this.g.s;
    const state = s.lamps.map((l) => `${l.id}:${l.nightsLeft}:${l.lastNight}`).join(",") + (s.lichtfarbe ?? "");
    const farbe = farbeVon(s.lichtfarbe).wert;
    if (state === this.lastLamps) return;
    this.lastLamps = state;
    for (const l of this.lampLights) this.lighting.remove(l);
    this.lampLights = [];
    const posts = this.spotSprites.filter((o) => (o as Phaser.GameObjects.Image).getData?.("slot") !== undefined) as Phaser.GameObjects.Image[];
    posts.forEach((img, i) => {
      const lamp = s.lamps[i];
      const burning = !!lamp && lamp.nightsLeft > 0 && lamp.lastNight !== false;
      img.setTexture(this.bild({ a: "dorf", f: burning ? "pfahl_licht" : "pfahl_aus" }, burning ? "laterne-an" : "laterne"));
      if (!burning) {
        // It went out (not on rebuilding the map): the flame gutters, shrinks and leaves smoke
        if (img.getData("brannte") === true) {
          const tot = this.lighting.add({ x: img.x, y: img.y - 26, radius: 70, intensity: 0.95, color: farbe, glowAlpha: 0.35, flicker: 0.5, nacht: 0.8 });
          this.tweens.add({ targets: tot, radius: 0, intensity: 0, duration: 1100, ease: "Quad.easeIn", onComplete: () => this.lighting.remove(tot) });
          rauch(this, img.x, img.y - 24, 7);
        }
        img.setData("brannte", false);
        return;
      }
      const l = this.lighting.add({ x: img.x, y: img.y - 26, radius: 70, intensity: 0.95, color: farbe, glowAlpha: 0.35, flicker: 0.08, nacht: 0.8 });
      this.lampLights.push(l);
      // Newly lit (not on rebuilding the map): the flame catches with a flare and sparks
      if (img.getData("brannte") === false) {
        l.radius = 8;
        this.tweens.add({ targets: l, radius: 70, duration: 900, ease: "Back.easeOut" });
        funken(this, img.x, img.y - 26, farbe, 14);
      }
      img.setData("brannte", true);
    });
  }
}
