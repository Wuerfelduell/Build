// Places in the fog (docs/WEGE.md "Orte im Nebel"): every riddle has exactly one answer, everything can be reached and
// left again, and what a keeper did there is still there on the next path.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { describeLaw } from "../src/magic/index.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { BALANCE } from "../src/game/balance.ts";
import { gehoert } from "../src/game/gehoert.ts";
import { addTheory, newRun, theoryStatus, type Potion, type RunState } from "../src/game/run.ts";
import { STAETTEN } from "../src/game/wege-werte.ts";
import { gabe, lebenMax, wegOf } from "../src/game/wege.ts";
import { DINGE, STATT_IDS, STATT_TEXT, ansicht, beruehre, biegeAb, bleichRaetsel, bretter, dingDa, dingName, geloest, kerzen, kippe, leichteMuenze, nenne, ortZumGerede, ruf, stattOf, wachRaetsel, wahrheiten, wiege, wiegenRest, type Ansicht, type StattId } from "../src/game/staetten.ts";
import { SOLID, T, findPath, makePfad, tileAt } from "../src/world/karte.ts";
import { PLAENE, dingBild, makeStatt, stattBilder } from "../src/world/staetten-karte.ts";
import { ATLANTEN } from "../src/world/kunst-wahl.ts";

const content = loadContent();
const { world } = generateCheckedWorld("LOESBAR-0");
const lauf = (ring = 3): RunState => { const s = newRun("LOESBAR-0", content, { world: structuredClone(world) }); s.ring = ring; s.coins = 50; return s; };
let nr = 900;
/** A new path, a day later, and into the place behind its signpost. */
const hin = (s: RunState, id: StattId) => {
  s.time += BALANCE.daySeconds;
  s.journey = { requestId: nr++, ring: Math.min(s.ring, 3), destination: "well" };
  if (!stattOf(s, id).wege.length) stattOf(s, id).wege.push("bekannt");
  expect(biegeAb(s, id), id).not.toBeNull();
};
const flasche = (id: number): Potion => ({ id, name: `Nr. ${id}`, exp: { steps: [], vessel: "clay", heat: "none", probe: false, cond: {} as never }, effect: null, potency: 0, form: "tincture", sides: [], tags: [], sign: null, day: 1 });
const tu = (s: RunState, id: StattId, d: string, i = 0) => { const a = ansicht(s, content, id, d)!; expect(a.wahl[i]!.geht, `${id} ${d} ${i}`).toBe(true); return a.wahl[i]!.tun(); };
const redet = (s: RunState, t: "glocke", wer: string) => { s.gerede = { ab: 9, runden: { [t]: { seit: 1, anlass: "traum", quelle: wer, glaube: { [wer]: { w: -2, bis: 99 } }, satt: {}, worte: [], gewusst: [wer] } }, brauch: [], reif: {}, bekannt: [t], arten: [], wort: { tag: 0, n: 0 }, vorher: {} }; };
const PERM = [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].flatMap((b) => [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3].map((d) => [a, b, c, d])))).filter((p) => new Set(p).size === 4);

describe("Orte im Nebel: Wegweiser", () => {
  it("every path has one signpost that can be reached and that nobody has to pass", () => {
    for (let i = 0; i < 150; i++) for (const ring of [0, 1, 2, 3, 4]) {
      const k = makePfad(`WEG-${i}`, ring, "witness"), post = k.spots.filter((x) => x.kind === "abzweig");
      expect(post.length).toBe(1);
      const offen = (t: number) => t === T.pfad || t === T.ziel;
      expect(findPath(k, k.start, post[0]!, offen).length).toBeGreaterThan(0);
      expect(findPath(k, k.start, k.center, (t, x, y) => offen(t) && Math.max(Math.abs(post[0]!.x - x), Math.abs(post[0]!.y - y)) > 1).length).toBeGreaterThan(0);
      // Nothing else lies so close that one would use the wrong thing
      expect(k.spots.every((x) => x === post[0] || Math.hypot(x.x - post[0]!.x, x.y - post[0]!.y) > 1.6)).toBe(true);
    }
  });
  it("shows known places and one new one, leads to one place per path, and every place can be found", () => {
    const s = lauf(0);
    s.journey = { requestId: 1, ring: 0, destination: "well" };
    expect(bretter(s).map((b) => b.id)).toEqual(["wachhaus"]);
    s.ring = 3;
    const gefunden: StattId[] = [];
    for (let i = 0; i < 20 && gefunden.length < STATT_IDS.length; i++) {
      s.journey = { requestId: 10 + i, ring: 3, destination: "well" };
      const neu = bretter(s).filter((b) => b.neu);
      expect(neu.length).toBeLessThanOrEqual(1);
      if (!neu.length) break;
      expect(biegeAb(s, neu[0]!.id)!.neu).toBe(true);
      gefunden.push(neu[0]!.id);
      expect(biegeAb(s, neu[0]!.id)!.neu).toBe(false);
      for (const id of STATT_IDS) if (id !== neu[0]!.id) expect(biegeAb(s, id)).toBeNull();
      stattOf(s, neu[0]!.id).geloest ??= 1;
    }
    expect([...gefunden].sort()).toEqual([...STATT_IDS].sort());
  });
  it("what the village talks about names its board and comes first", () => {
    for (let i = 0; i < 6; i++) {
      const s = lauf(i);
      s.journey = { requestId: 1, ring: 3, destination: "well" };
      s.ring = 3;
      expect(bretter(s)[0]!.text).toBe(STATT_TEXT.gabelung.neu);
      expect(ortZumGerede(s, "glocke")).toEqual({ id: "laeuthaus", bekannt: false });
      const wer = s.villagers.find((v) => !v.lost)!.id;
      redet(s, "glocke", wer);
      expect(bretter(s)[0]).toMatchObject({ id: "laeuthaus", neu: true });
      expect(bretter(s)[0]!.text).toContain("Das Läuthaus");
      stattOf(s, "laeuthaus").wege.push("x");
      stattOf(s, "laeuthaus").geloest = 1;
      expect(ortZumGerede(s, "glocke")).toBeNull();
      expect(bretter(s)[0]!.id).not.toBe("laeuthaus");
    }
  });
  it("the last place waits until enough others are finished", () => {
    const s = lauf();
    s.journey = { requestId: 1, ring: 3, destination: "well" };
    for (const id of STATT_IDS) if (id !== "kammer") stattOf(s, id).wege.push("x");
    expect(bretter(s).some((b) => b.id === "kammer")).toBe(false);
    for (const id of STATT_IDS.slice(0, STAETTEN.kammerAb)) stattOf(s, id).geloest = 1;
    expect(bretter(s).some((b) => b.id === "kammer" && b.neu)).toBe(true);
  });
});

describe("Orte im Nebel: Karten", () => {
  it("every thing stands on its map and can be reached and left without touching the fog", () => {
    for (const id of STATT_IDS) {
      const k = makeStatt(id);
      expect(PLAENE[id].bild.every((z) => z.length === PLAENE[id].bild[0]!.length), id).toBe(true);
      expect(k.spots.filter((x) => x.kind === "ding").map((x) => x.ding).sort(), id).toEqual([...DINGE[id]].sort());
      expect(k.spots.filter((x) => x.kind === "ausgang").length).toBe(1);
      for (const sp of k.spots) {
        expect(tileAt(k, sp.x, sp.y), `${id} ${sp.ding}`).toBe(T.pfad);
        if (sp.ding) { expect(SOLID.has(tileAt(k, sp.x, sp.y - 1))).toBe(true); expect(findPath(k, k.start, sp, (t) => t === T.pfad).length, `${id} ${sp.ding}`).toBeGreaterThan(0); }
      }
    }
  });
  it("names only pictures that exist", () => {
    const da = Object.fromEntries(Object.entries(ATLANTEN).map(([a, f]) => [a, new Set(Object.keys(JSON.parse(readFileSync(`public/art/atlas/${f}.json`, "utf8")).frames))]));
    const s = lauf(), alle = stattBilder();
    for (const fertig of [false, true]) for (const id of STATT_IDS) {
      if (fertig) stattOf(s, id).geloest = 1;
      for (const d of DINGE[id]) { const b = dingBild(s, id, d).bild; if (b) alle.push(b); expect(dingName(s, id, d)).not.toMatch(/[{}]|undefined/); }
    }
    expect(alle.filter((b) => !da[b.a]!.has(b.f)).map((b) => `${b.a}:${b.f}`)).toEqual([]);
  });
});

describe("Orte im Nebel: Rätsel", () => {
  it("lamps and shirts: the hints fit one arrangement only, none is superfluous, none gives it away alone", () => {
    for (let i = 0; i < 400; i++) for (const r of [wachRaetsel(`R-${i}`), bleichRaetsel(`R-${i}`)]) {
      const passt = (saetze: typeof r.saetze) => PERM.filter((p) => saetze.every((x) => x.gilt(p)));
      expect(passt(r.saetze)).toEqual([[...r.platz]]);
      expect(r.saetze.length).toBeGreaterThanOrEqual(2);
      for (const x of r.saetze) { expect(passt(r.saetze.filter((y) => y !== x)).length).toBeGreaterThan(1); expect(x.text).not.toMatch(/[{}]|undefined/); }
    }
  });
  it("candles: never lit at the start, and every state leads to five flames", () => {
    for (let i = 0; i < 100; i++) expect(kerzen({ seed: `K-${i}` } as RunState).some((x) => !x)).toBe(true);
    const gesehen = new Set(["1,1,1,1,1"]), q = [[1, 1, 1, 1, 1]];
    for (const z of q) for (let i = 0; i < 5; i++) { const n = kippe(z, i); if (!gesehen.has(String(n))) { gesehen.add(String(n)); q.push(n); } }
    expect(gesehen.size).toBe(32);
  });
  it("scales: two weighings always find the light coin", () => {
    const s = lauf();
    for (let x = 0; x < 9; x++) {
      const seed = Array.from({ length: 500 }, (_, i) => `M-${i}`).find((z) => leichteMuenze(z) === x)!;
      const t: RunState = { ...s, seed, staetten: {}, wege: {} };
      hin(t, "zollhaus");
      const eins = wiege(t, [0, 1, 2], [3, 4, 5])!, ab = eins.e < 0 ? 0 : eins.e > 0 ? 3 : 6;
      const zwei = wiege(t, [ab], [ab + 1])!;
      expect(wiegenRest(t)).toBe(0);
      expect(wiege(t, [0], [1])).toBeNull();
      expect(nenne(t, zwei.e < 0 ? ab : zwei.e > 0 ? ab + 1 : ab + 2)!.zeilen.length).toBeGreaterThan(0);
      expect(geloest(t, "zollhaus")).toBe(true);
    }
  });
  it("bells: the third call holds the cracked one, and no answer is empty", () => {
    for (let i = 0; i < 300; i++) {
      for (const n of [0, 1, 2]) { const r = ruf(`G-${i}`, n); expect(r.ruf.length).toBe(STAETTEN.rufe[n]); expect(r.antwort.length).toBeGreaterThanOrEqual(2); }
      expect(ruf(`G-${i}`, 2).ruf).toContain(2);
      expect(ruf(`G-${i}`, 2).antwort).not.toContain(2);
    }
  });
});

describe("Orte im Nebel: ein Besuch nach dem anderen", () => {
  it("Wachhaus: wrong twice turns it away for this path, the right order opens the bed", () => {
    const s = lauf(), { platz } = wachRaetsel(s.seed), folge = [0, 1, 2, 3].sort((a, b) => platz[a]! - platz[b]!);
    hin(s, "wachhaus");
    for (let i = 0; i < STAETTEN.versuche; i++) for (const n of [...folge].reverse()) beruehre(s, "wachhaus", `lampe${n}`);
    expect(beruehre(s, "wachhaus", "lampe0")!.text).toBe(STATT_TEXT.gesperrt);
    hin(s, "wachhaus");
    s.fog = 5;
    const letzte = folge.map((n) => beruehre(s, "wachhaus", `lampe${n}`)!).at(-1)!;
    expect(letzte.gross).toBe(true);
    expect(s.fog).toBe(5 - STAETTEN.nebel.wachhaus);
    expect(tu(s, "wachhaus", "tuer").heil).toBe(true);
    expect(ansicht(s, content, "wachhaus", "tuer")!.wahl[0]!.geht).toBe(false);
    hin(s, "wachhaus");
    expect(ansicht(s, content, "wachhaus", "tuer")!.wahl[0]!.geht).toBe(true);
  });
  it("Bleiche: one name hangs on one shirt; the right ones make the keeper tougher", () => {
    const s = lauf(), { platz } = bleichRaetsel(s.seed), vorher = lebenMax(s);
    hin(s, "bleiche");
    tu(s, "bleiche", "hemd0", 1); tu(s, "bleiche", "hemd1", 1);
    expect(s.staetten!.bleiche!.an).toEqual([0, 2, 0, 0]);
    expect(ansicht(s, content, "bleiche", "waescherin")!.wahl[0]!.geht).toBe(false);
    platz.forEach((ort, wer) => tu(s, "bleiche", `hemd${ort}`, wer));
    expect(tu(s, "bleiche", "waescherin").gross).toBe(true);
    expect(lebenMax(s)).toBe(vorher + STAETTEN.leben.bleiche);
  });
  it("Glashaus: grows overnight and only while the keeper is away", () => {
    const s = lauf();
    hin(s, "glashaus");
    tu(s, "glashaus", "topf0", 0); tu(s, "glashaus", "topf1", 1);
    expect(tu(s, "glashaus", "topf2", 2).leben).toBe(-STAETTEN.glashaus.leben);
    s.time += BALANCE.daySeconds;
    expect(ansicht(s, content, "glashaus", "topf0")!.wahl.length).toBe(1);
    hin(s, "glashaus");
    for (const n of [0, 1, 2]) expect(tu(s, "glashaus", `topf${n}`).zeilen.length).toBeGreaterThan(0);
    expect(geloest(s, "glashaus")).toBe(true);
    expect(s.staetten!.glashaus!.toepfe).toEqual([null, null, null]);
  });
  it("Beinhaus: what the dead say is a true law, told once", () => {
    const s = lauf();
    hin(s, "beinhaus");
    // Breadth first: which candles to touch
    const q: { z: number[]; w: number[] }[] = [{ z: [...kerzen(s)], w: [] }];
    let weg: number[] = [];
    for (const { z, w } of q) { if (z.every(Boolean)) { weg = w; break; } for (let i = 0; i < 5; i++) if (!w.includes(i)) q.push({ z: kippe(z, i), w: [...w, i] }); }
    const a = weg.map((n) => beruehre(s, "beinhaus", `kerze${n}`)!).at(-1)!;
    expect(geloest(s, "beinhaus")).toBe(true);
    expect(world.laws.map((l) => `„${describeLaw(l, world)}“`)).toContain(a.zeilen[0]);
    s.potions = [flasche(1), flasche(2)];
    tu(s, "beinhaus", "altar");
    expect(s.potions.length).toBe(1);
    expect(new Set(s.stattWahrheit).size).toBe(2);
    expect(wahrheiten(s)).toBe(2);
    expect(gehoert(s).map((x) => x.law).sort()).toEqual([...s.stattWahrheit!].sort());
    // Pinned as a theory it leaves the list, and it still has to be proven
    const x = gehoert(s)[0]!, th = addTheory(s, x.idee!);
    expect(gehoert(s).some((y) => y.law === x.law)).toBe(false);
    expect(theoryStatus(s, th).status).not.toBe("widerlegt");
    s.codex.push(...s.stattWahrheit!);
    expect(wahrheiten(s)).toBe(0);
    expect(gehoert(s)).toEqual([]);
  });
  it("Näherin: one step a path, and the shadow makes every flight work", () => {
    const s = lauf(), vorher = lebenMax(s);
    s.potions = [flasche(1)];
    hin(s, "naeherin"); tu(s, "naeherin", "frau");
    expect(lebenMax(s)).toBe(vorher + STAETTEN.leben.naeherin);
    expect(ansicht(s, content, "naeherin", "frau")!.wahl.length).toBe(1);
    hin(s, "naeherin"); tu(s, "naeherin", "frau");
    hin(s, "naeherin");
    expect(gabe(s, "flucht")).toBe(0);
    tu(s, "naeherin", "frau", 1);
    expect(gabe(s, "flucht")).toBe(1);
    expect(geloest(s, "naeherin")).toBe(true);
  });
  it("Läuthaus: three calls answered by the rules on the beam, then courage once a path", () => {
    const s = lauf();
    hin(s, "laeuthaus");
    let a;
    for (const n of [0, 1, 2]) for (const g of ruf(s.seed, n).antwort) a = beruehre(s, "laeuthaus", `glocke${g}`)!;
    expect(a!.gross).toBe(true);
    expect(geloest(s, "laeuthaus")).toBe(true);
    expect(beruehre(s, "laeuthaus", "glocke0")!.sammlung).toBe(STAETTEN.mut);
    expect(beruehre(s, "laeuthaus", "glocke0")!.sammlung).toBe(0);
  });
  it("Kammer: one thing only; the note brings back someone who vanished", () => {
    const s = lauf();
    for (const id of STATT_IDS.slice(0, 3)) stattOf(s, id).geloest = 1;
    hin(s, "kammer");
    expect(ansicht(s, content, "kammer", "zettel")!.wahl.length).toBe(1);
    const v = s.villagers[2]!;
    v.lost = true; v.fort = { seit: 1, bis: null };
    tu(s, "kammer", "zettel");
    expect(v.lost).toBe(false);
    expect(v.fort).toBeUndefined();
    expect(DINGE.kammer.some((d) => dingDa(s, "kammer", d))).toBe(false);
  });
  it("whatever is open: the last choice of every page is free, nothing costs what one does not have, and it survives saving", () => {
    const pruefe = (s: RunState) => {
      for (const id of STATT_IDS) {
        hin(s, id);
        for (const d of DINGE[id]) {
          const a: Ansicht | null = ansicht(s, content, id, d);
          if (!a) continue;
          expect(a.text + a.liste.join() + a.wahl.map((w) => w.text + w.preis).join(), `${id} ${d}`).not.toMatch(/[{}]|undefined|NaN/);
          expect(a.wahl.at(-1)!.geht, `${id} ${d}`).toBe(true);
          expect(a.wahl.at(-1)!.tun().leben).toBe(0);
        }
        expect(JSON.parse(JSON.stringify(s)).staetten).toEqual(s.staetten);
        expect(wegOf(s)!.statt).toBe(id);
      }
    };
    const arm = lauf();
    arm.coins = 0; arm.potions = []; arm.stock = {};
    pruefe(arm);
    expect(arm.coins).toBe(0);
    const reich = lauf();
    for (const id of STATT_IDS) stattOf(reich, id).geloest = 1;
    pruefe(reich);
  });
});
