// The world side of the village scenes: people walk over, talk line by line, and walking away books nothing.
import { describe, expect, it, vi } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { whereAt } from "../src/dorf/routine.ts";
import { phase, newRun } from "../src/game/run.ts";
import { SZENEN, szenenStand } from "../src/game/szenen.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { Dorfszenen, type Spieler } from "../src/world/dorfszenen.ts";

// No browser here: the scene below stands in for Phaser, bubbles are only their text
vi.mock("../src/world/sprechblase.ts", () => ({ blase: (scene: { add: { text(x: number, y: number, t: string): unknown } }, t: string) => scene.add.text(0, 0, t), setze: () => {} }));

const c = loadContent(), world = generateCheckedWorld("TEST-1").world, TILE = 16;

/** A village on an empty field: every place 6 tiles from the next, everyone stands where their day puts them. */
function buehne() {
  const s = newRun("TEST-1", c, { world, ohneErbe: true });
  s.time = 200;
  const orte = new Map<string, { x: number; y: number }>();
  const platz = (o: string) => { if (!orte.has(o)) orte.set(o, { x: 10 + orte.size * 6, y: 10 }); return orte.get(o)!; };
  const leute = s.villagers.map((v): Spieler => {
    const p = platz(whereAt(c.villagers.find((x) => x.id === v.id)!, phase(s)).at);
    const sprite = { x: (p.x + 0.5) * TILE, y: (p.y + 0.8) * TILE, displayHeight: 32, visible: true, setFlipX() { return this; } };
    return { id: v.id, sprite: sprite as never, path: [], wait: 0, home: p };
  });
  const texte: string[] = [], gehoert: string[] = [];
  const ding = (extra = {}): Record<string, unknown> => new Proxy({ displayWidth: 50, displayHeight: 10, x: 0, y: 0, depth: 0, visible: true, ...extra } as Record<string, unknown>, { get: (t, k, r) => (k in t ? t[k as string] : k === "destroy" ? () => {} : () => r) });
  const scene = { add: { text: (_x: number, _y: number, t: string) => { texte.push(t); return ding(); }, triangle: () => ding() }, cameras: { main: {} }, game: { canvas: { getBoundingClientRect: () => ({ width: 0 }) } }, scale: {} };
  const d = new Dorfszenen<Spieler>(scene as never, (x) => gehoert.push(x));
  const dorf = {
    leute, ort: (_n: Spieler, o: string) => orte.get(o) ?? null, frei: () => true,
    weg: (n: Spieler, z: { x: number; y: number }) => Math.abs(Math.floor(n.sprite.x / TILE) - z.x) + 1,
  };
  // Whoever a scene calls is there at once
  const geh = () => { for (const n of leute) if (n.szene) { n.sprite.x = (n.szene.x + 0.5) * TILE; n.sprite.y = (n.szene.y + 0.8) * TILE; } };
  const bei = (o: string) => { const p = orte.get(o)!; return { x: (p.x + 0.5) * TILE, y: (p.y + 1) * TILE }; };
  const lauf = (sek: number, keeper: { x: number; y: number }, still = false) => { for (let t = 0; t < sek; t += 0.1) { d.update(0.1, s, c, dorf as never, [keeper], still); geh(); } };
  return { s, d, leute, texte, gehoert, bei, lauf, orte };
}
/** A place where a scene can play on the first day. */
function ortMitSzene() {
  for (const o of new Set(SZENEN.map((x) => x.ort))) {
    const b = buehne();
    if (!b.orte.has(o)) continue;
    b.lauf(3, b.bei(o));
    if (b.d.laeuft) return o;
  }
  throw new Error("keine Szene am ersten Tag");
}

describe("Dorfszenen in der Welt", () => {
  const ort = ortMitSzene();
  it("plays every line once and is heard at the end", () => {
    const b = buehne();
    b.lauf(90, b.bei(ort));
    const id = szenenStand(b.s)!.gehoert[0]!, x = SZENEN.find((y) => y.id === id)!;
    expect(b.texte.slice(0, x.zeilen.length)).toEqual(x.zeilen.map((z) => ("regie" in z ? `(${z.regie})` : z.text)));
    expect(b.leute.every((n) => !n.szene || b.d.laeuft)).toBe(true);
  });
  it("counts as heard even when the hour turns while they talk", () => {
    const b = buehne();
    b.lauf(6, b.bei(ort));
    expect(b.d.laeuft).toBe(true);
    b.s.time = 590;
    b.lauf(60, b.bei(ort));
    expect(szenenStand(b.s)?.gehoert.length).toBe(1);
  });
  it("walking away ends it unheard and lets everyone go", () => {
    const b = buehne();
    b.lauf(6, b.bei(ort));
    b.lauf(1, { x: -9999, y: 0 });
    expect(b.d.laeuft).toBe(false);
    expect(b.leute.some((n) => n.szene)).toBe(false);
    expect(szenenStand(b.s)?.gehoert ?? []).toEqual([]);
  });
  it("holds still while the game is paused", () => {
    const b = buehne();
    b.lauf(6, b.bei(ort));
    const n = b.texte.length;
    b.lauf(60, b.bei(ort), true);
    expect(b.texte.length).toBe(n);
  });
  it("co-op: the other half shows the same lines and books nothing", () => {
    const b = buehne(), andere = buehne();
    for (let i = 0; i < 900; i++) { b.lauf(0.1, b.bei(ort)); andere.d.folge(b.d, andere.leute, false); }
    expect(b.texte.length).toBeGreaterThan(0);
    expect(andere.texte).toEqual(b.texte);
    expect(szenenStand(andere.s)).toBeUndefined();
    expect(andere.gehoert).toEqual([]);
  });
  it("nobody lost takes part, and someone lost in the middle ends it", () => {
    const b = buehne();
    b.lauf(6, b.bei(ort));
    const wer = b.leute.find((n) => n.szene)!;
    b.s.villagers.find((v) => v.id === wer.id)!.lost = true;
    b.lauf(0.2, b.bei(ort));
    expect(b.d.laeuft).toBe(false);
  });
});
