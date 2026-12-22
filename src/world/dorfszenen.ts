// Scenes between villagers, played in the world (rules and texts: src/game/szenen.ts, content/dorf/szenen.json).
// When the keeper stands near a place where someone has something to say to someone else, the others walk over, turn to
// each other and talk in bubbles. Walking away ends it unheard: the same scene can come again another time.
import Phaser from "phaser";
import { whereAt } from "../dorf/routine.ts";
import type { Place } from "../dorf/vocab.ts";
import type { GameContent } from "../game/content.ts";
import { gerufen } from "../game/gespraech.ts";
import { phase, type RunState } from "../game/run.ts";
import { naechsteSzene, szeneGehoert, type Szene } from "../game/szenen.ts";
import { TILE } from "./karte.ts";
import { blase, setze } from "./sprechblase.ts";

type Punkt = { x: number; y: number };
export type Spieler = {
  id: string; sprite: Phaser.GameObjects.Image; path: Punkt[]; wait: number; home: Punkt;
  /** Where a scene wants this person to stand (tile); updateNpcs walks them there. */
  szene?: Punkt;
};
export type Dorf<N extends Spieler> = {
  leute: readonly N[];
  /** The place of a routine step on the map. */
  ort(n: N, place: Place): Punkt | null;
  /** Can this person walk from where they are to that tile? (steps, or null) */
  weg(n: N, nach: Punkt): number | null;
  frei(p: Punkt): boolean;
};

/** How close (tiles) the keeper must be for a scene to begin, to stay, and how far people come over for it. */
const NAH = 8, FORT = 11, WEIT = 32;
/** Seconds a walk of one tile takes, with room for a corner (szene.ts SPEED). */
const SCHRITT = 0.45;
const lesezeit = (t: string) => 1500 + t.length * 52;
const bewohner = (slug: string) => (slug.startsWith("bewohner:") ? slug : `bewohner:${slug}`);
const feld = (n: Spieler): Punkt => ({ x: Math.floor(n.sprite.x / TILE), y: Math.floor((n.sprite.y - 3) / TILE) });

export class Dorfszenen<N extends Spieler> {
  private jetzt: { szene: Szene; mit: N[]; zeile: number; rest: number; frist: number } | null = null;
  private text: Phaser.GameObjects.Text | null = null;
  private zipfel: Phaser.GameObjects.Triangle | null = null;
  private sprecher: N | null = null;
  private pruefung = 2;
  /** Scenes that could not start (nobody got there) or were left: not again for a while (id -> seconds left). */
  private pause = new Map<string, number>();
  /** People who have something to say to each other further off: a quiet "…" over them (szene.ts updateMarks). */
  readonly hinweis = new Set<string>();

  constructor(private scene: Phaser.Scene, private gehoert: (satz: string) => void) {}

  get laeuft() { return this.jetzt !== null; }
  /** Talking right now: no mark hangs over this head (it would sit in the bubble). */
  redet(id: string) { return !!this.text && !!this.jetzt?.mit.some((n) => n.id === id); }

  /** `keeper`: who could listen (two in co-op). `still`: the game is paused, a window or page is open: everything holds and
   * goes on after. `verdeckt`: only this half shows no bubble, the other one listens on. */
  update(dt: number, s: RunState, c: GameContent, dorf: Dorf<N>, keeper: readonly Punkt[], still: boolean, verdeckt = still) {
    this.platz();
    this.text?.setVisible(!verdeckt);
    this.zipfel?.setVisible(!verdeckt && !!this.sprecher);
    if (still || !keeper.length) return;
    for (const [id, t] of this.pause) if (t <= dt) this.pause.delete(id); else this.pause.set(id, t - dt);
    const j = this.jetzt;
    if (!j) {
      this.pruefung -= dt;
      if (this.pruefung <= 0) { this.pruefung = 1.5; this.suche(s, c, dorf, keeper); }
      return;
    }
    const mitte = j.mit[0]!.sprite;
    if (keeper.every((k) => Math.hypot(mitte.x - k.x, mitte.y - k.y) > FORT * TILE) || j.mit.some((n) => !this.kann(s, n))) { this.abbruch(60); return; }
    if (j.zeile < 0) {
      // Everyone on their way: begin once they stand together
      if (j.mit.every((n) => n.szene && !n.path.length && Math.hypot(feld(n).x - n.szene.x, feld(n).y - n.szene.y) <= 1)) { this.dreh(j.mit); this.zeile(0); }
      else if ((j.frist -= dt) <= 0) this.abbruch(120);
      return;
    }
    j.rest -= dt * 1000;
    const blass = Math.max(0, Math.min(1, j.rest / 250));
    this.text?.setAlpha(blass);
    this.zipfel?.setAlpha(blass * 0.8);
    if (j.rest > 0) return;
    if (j.zeile + 1 < j.szene.zeilen.length) { this.zeile(j.zeile + 1); return; }
    const satz = szeneGehoert(s, c, j.szene.id, true);
    this.ende();
    if (satz) this.gehoert(satz);
  }

  private kann(s: RunState, n: N) {
    const v = s.villagers.find((x) => x.id === n.id);
    return !!v && !v.lost && !v.wunde && !gerufen(s, n.id);
  }

  private suche(s: RunState, c: GameContent, dorf: Dorf<N>, keeper: readonly Punkt[]) {
    this.hinweis.clear();
    const ph = phase(s);
    const def = (n: N) => c.villagers.find((x) => x.id === n.id);
    const da = dorf.leute.filter((n) => this.kann(s, n) && !!def(n));
    const orte = new Map<Place, N[]>();
    for (const n of da) {
      const at = whereAt(def(n)!, ph).at, p = n.sprite.visible && !n.path.length && at !== "haus" && at !== "unterwegs" ? dorf.ort(n, at) : null;
      if (p && Math.hypot(feld(n).x - p.x, feld(n).y - p.y) <= 2) orte.set(at, [...(orte.get(at) ?? []), n]);
    }
    const abstand = (n: N) => Math.min(...keeper.map((k) => Math.hypot(n.sprite.x - k.x, n.sprite.y - k.y))) / TILE;
    const sortiert = [...orte].map(([ort, hier]) => ({ ort, hier: hier.sort((a, b) => abstand(a) - abstand(b)) })).sort((a, b) => abstand(a.hier[0]!) - abstand(b.hier[0]!));
    for (const { ort, hier } of sortiert) {
      const anker = hier[0]!;
      // Who could come: awake and not too far (someone at home steps out of the door, but nobody leaves their bed)
      const kommt = da.filter((n) => (n.sprite.visible || ph !== "night") && Math.hypot(n.sprite.x - anker.sprite.x, n.sprite.y - anker.sprite.y) <= WEIT * TILE);
      const z = naechsteSzene(s, c, ort, kommt.map((n) => n.id));
      if (!z || this.pause.has(z.id)) continue;
      const mit = z.wer.map((w) => kommt.find((n) => n.id === bewohner(w))).filter((n): n is N => !!n);
      const erster = hier.find((n) => mit.includes(n));
      if (!erster || mit.length !== z.wer.length) continue;
      if (abstand(erster) > NAH) { this.hinweis.add(erster.id); continue; }
      const weit = this.stelle(dorf, erster, mit);
      if (weit !== null) {
        this.hinweis.clear();
        this.jetzt = { szene: z, mit: [erster, ...mit.filter((n) => n !== erster)], zeile: -1, rest: 0, frist: 5 + weit * SCHRITT };
        return;
      }
      this.pause.set(z.id, 120);
    }
  }

  /** The first one stays, the others get a tile beside them. Returns the longest way in tiles, null: someone cannot get there. */
  private stelle(dorf: Dorf<N>, erster: N, mit: readonly N[]): number | null {
    let weit = 0;
    const o = feld(erster), belegt = new Set([`${o.x},${o.y}`]), ziel = new Map<N, Punkt>([[erster, o]]);
    for (const n of mit) {
      if (n === erster) continue;
      const rechts = n.sprite.x >= erster.sprite.x ? 1 : -1;
      const platz = [[rechts * 2, 0], [-rechts * 2, 0], [rechts, 1], [-rechts, 1], [rechts, 0], [-rechts, 0], [rechts, -1], [-rechts, -1]]
        .map(([dx, dy]) => ({ x: o.x + dx!, y: o.y + dy! })).find((p) => !belegt.has(`${p.x},${p.y}`) && dorf.frei(p) && dorf.weg(n, p) !== null);
      if (!platz) return null;
      weit = Math.max(weit, dorf.weg(n, platz)!);
      belegt.add(`${platz.x},${platz.y}`);
      ziel.set(n, platz);
    }
    for (const [n, p] of ziel) { n.szene = p; n.path = []; n.wait = 0; }
    return weit;
  }

  private dreh(mit: readonly N[]) {
    for (const n of mit) { const o = mit.find((x) => x !== n)!; n.sprite.setFlipX(o.sprite.x < n.sprite.x); }
  }

  /** Co-op: the other half plays the scene; this one shows the same bubble over its own picture of the same people. */
  folge(o: Dorfszenen<N>, leute: readonly N[], still: boolean) {
    this.hinweis.clear();
    for (const id of o.hinweis) this.hinweis.add(id);
    const j = o.jetzt, hier = this.jetzt;
    if (!j || j.zeile < 0 || hier?.szene.id !== j.szene.id) { if (hier) this.ende(); }
    if (!j || j.zeile < 0) return;
    if (!this.jetzt) this.jetzt = { ...j, mit: j.mit.map((n) => leute.find((x) => x.id === n.id)).filter((n): n is N => !!n), zeile: -1 };
    if (this.jetzt.mit.length !== j.mit.length) { this.jetzt = null; return; }
    if (this.jetzt.zeile !== j.zeile) this.zeile(j.zeile);
    this.platz();
    const blass = Math.max(0, Math.min(1, j.rest / 250));
    this.text?.setVisible(!still).setAlpha(blass);
    this.zipfel?.setVisible(!still && !!this.sprecher).setAlpha(blass * 0.8);
  }

  private zeile(i: number) {
    const j = this.jetzt!, z = j.szene.zeilen[i]!;
    j.zeile = i;
    this.text?.destroy();
    const t = "regie" in z && z.regie ? `(${z.regie})` : (z as { text: string }).text;
    const wer = "wer" in z && z.wer ? bewohner(z.wer) : null;
    this.sprecher = wer ? j.mit.find((n) => n.id === wer) ?? null : null;
    j.rest = lesezeit(t);
    this.text = blase(this.scene, t, 130);
    // The tip of the bubble shows who is speaking, also where the bubble had to move aside
    this.zipfel ??= this.scene.add.triangle(0, 0, 0, 0, 7, 0, 3.5, 4, 0x0c120e).setOrigin(0.5, 0).setDepth(this.text.depth);
    this.platz();
  }

  /** The bubble over the one who speaks; what one only sees stands between them. */
  private platz() {
    const j = this.jetzt;
    if (!this.text || !j) return;
    const wer = this.sprecher ? [this.sprecher] : j.mit;
    const x = wer.reduce((a, n) => a + n.sprite.x, 0) / wer.length, y = Math.min(...wer.map((n) => n.sprite.y - n.sprite.displayHeight)) - 2;
    const unten = setze(this.scene, this.text, x, y, Math.max(...wer.map((n) => n.sprite.y)));
    const t = this.text, halb = t.displayWidth / 2 - 6;
    this.zipfel?.setPosition(Math.max(t.x - halb, Math.min(t.x + halb, x)), unten ? t.y - t.displayHeight : t.y).setScale(1, unten ? -1 : 1).setVisible(!!this.sprecher && t.visible);
  }

  private abbruch(sekunden: number) { if (this.jetzt) this.pause.set(this.jetzt.szene.id, sekunden); this.ende(); }

  private ende() {
    for (const n of this.jetzt?.mit ?? []) delete n.szene;
    this.jetzt = null;
    this.sprecher = null;
    this.text?.destroy();
    this.text = null;
    this.zipfel?.destroy();
    this.zipfel = null;
    this.pruefung = 4;
  }

  /** The map changes: nothing of a scene survives. */
  weg() { this.ende(); this.hinweis.clear(); }
}
