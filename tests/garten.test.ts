// The garden, the upgrades and the Handgriffe: everything only helps, every blossom can be had, nothing is lost.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { AUSBAU, RANG, angeboten, brewMinutesOf, hatAusbau, kaufeAusbau, naechsterRang, priceOf, rang } from "../src/game/ausbau.ts";
import { BALANCE } from "../src/game/balance.ts";
import { moonOf } from "../src/game/clock.ts";
import {
  BLUETEN_JE, BODEN_NAME, GARTEN_TEXT, bluehHinweis, bluehzeit, bluetenVon, bodenFehlt, bodenStufe, durstig, ernte, ertragVon, gartenMorgen, gartenOf,
  giesse, knospe, kompostiere, lehrlingAufgabe, liefereBestellung, pflanzen,
} from "../src/game/garten.ts";
import { HANDGRIFFE, gesamt, kann, ladeWerk, leeresWerk, nachtragen, speichereWerk, zielVon, type HandgriffId } from "../src/game/handgriffe.ts";
import { lebenMax } from "../src/game/wege.ts";
import { advance, conditions, day, harvest, newRun, phase, plant, wetterAm, type RunState, villagerOf } from "../src/game/run.ts";
import { MATERIAL_POOL } from "../src/magic/grammar/materials.ts";
import { versperrt, SOLID, WEITERE_BEETE, findPath, makeLetzthof, makeWerkstatt, tileAt, T } from "../src/world/karte.ts";
import { bühneDorf, hindernisse, bühneWerkstatt } from "../src/world/kunst-wahl.ts";

const content = loadContent();
const { world } = JSON.parse(readFileSync(new URL("./fixtures/spielstand-v4.json", import.meta.url), "utf8")) as RunState;
const lauf = (handgriffe: readonly HandgriffId[] = []) => newRun(world.seed, content, { world: structuredClone(world), handgriffe });
const G = BALANCE.garten;
const pflanze = (s: RunState) => pflanzen(s).find((m) => m.ring === 0) ?? pflanzen(s)[0]!;
const reifes = (s: RunState, i = 0) => { const m = pflanze(s); s.beds[i] = { ...s.beds[i]!, material: m.id, planted: day(s) - BALANCE.growDays }; return m.id; };

describe("Garten", () => {
  it("gives the plain harvest to a keeper who does nothing extra", () => {
    const s = lauf(), m = reifes(s), vor = s.stock[m] ?? 0;
    expect(harvest(s, 0)).toBe(BALANCE.harvest);
    expect(s.stock[m]).toBe(vor + BALANCE.harvest);
    expect(s.beds[0]!.material).toBeNull();
    expect(harvest(s, 0)).toBe(0);
  });

  it("waters once a day, and enough water adds to the harvest", () => {
    const s = lauf(), m = pflanze(s).id;
    s.weather = "clear"; s.stock[m] = 3;
    expect(plant(s, 0, m)).toBe(true);
    const t = s.time;
    expect(giesse(s, 0)).toBe(1);
    expect(s.time).toBeGreaterThan(t);
    expect(giesse(s, 0)).toBe(0);
    s.beds[0]!.nass = day(s) - 1;
    expect(giesse(s, 0)).toBe(1);
    s.beds[0]!.planted = day(s) - BALANCE.growDays;
    expect(ertragVon(s, s.beds[0]!).n).toBe(BALANCE.harvest + G.gussPlus);
    ernte(s, 0);
    expect(s.beds[0]!.guss).toBeUndefined();
  });

  it("rain waters by itself and the barrel waters all beds at once", () => {
    const s = lauf(), m = pflanze(s).id;
    s.stock[m] = 9; s.weather = "clear";
    for (const i of [0, 1, 2]) plant(s, i, m);
    s.ausbau = ["regentonne"];
    expect(durstig(s)).toHaveLength(3);
    expect(giesse(s, 1)).toBe(3);
    for (const b of s.beds) { b.nass = day(s) - 1; b.guss = 1; }
    s.weather = "rain";
    gartenMorgen(s);
    expect(s.beds.map((b) => b.guss)).toEqual([2, 2, 2]);
  });

  it("makes soil better with every harvest and never worse", () => {
    const s = lauf();
    let ertrag = 0;
    for (let n = 0; n < G.bodenAb.at(-1)! + 2; n++) {
      reifes(s);
      const e = ertragVon(s, s.beds[0]!).n;
      expect(e).toBeGreaterThanOrEqual(ertrag);
      ertrag = e;
      ernte(s, 0);
    }
    expect(bodenStufe(s.beds[0]!)).toBe(BODEN_NAME.length - 1);
    expect(bodenFehlt(s.beds[0]!)).toBeNull();
  });

  it("turns leftovers into earth overnight, straight into the bed closest to better soil", () => {
    const s = lauf(), id = Object.keys(s.stock)[0]!;
    s.stock[id] = 5;
    expect(kompostiere(s, id, 4)).toBe(false);
    s.ausbau = ["kompost"];
    expect(kompostiere(s, id, 6)).toBe(false);
    expect(kompostiere(s, id, 5)).toBe(true);
    s.beds[1]!.boden = G.bodenAb[0]! - 1;
    gartenMorgen(s);
    expect(gartenOf(s).erde).toBe(0);
    expect(gartenOf(s).haufen).toBe(5 % G.kompostJeErde);
    expect(bodenStufe(s.beds[1]!)).toBe(1);
    expect(s.beds[0]!.boden ?? 0).toBe(0);
    // An old save may still have earth standing about; with nothing left to improve it simply waits
    for (const b of s.beds) b.boden = G.bodenAb.at(-1)!;
    gartenOf(s).erde = 2;
    expect(gartenMorgen(s).some((t) => t.includes("Komposthaufen"))).toBe(false);
    expect(gartenOf(s).erde).toBe(2);
  });
});

describe("Nebelblüten", () => {
  it("every blossom of every plant opens within a season, in real weather and moon", () => {
    for (const seed of [world.seed, "BL-1", "BL-2", "BL-3"]) {
      const s = lauf();
      (s as { seed: string }).seed = seed;
      for (const m of pflanzen(s)) for (let n = 0; n < BLUETEN_JE; n++) {
        const z = bluehzeit(s, m.id, n);
        const tage = Array.from({ length: 90 }, (_, d) => d + 1).filter((d) => (!z.mond || moonOf(d) === z.mond) && (!z.wetter || wetterAm(s, d) === z.wetter));
        expect(tage.length, `${seed} ${m.id} ${n}`).toBeGreaterThan(2);
      }
    }
  });

  it("is picked only while it stands open, one after the other, and pays each time", () => {
    const s = lauf(), id = pflanze(s).id;
    for (let n = 0; n < BLUETEN_JE; n++) {
      reifes(s);
      const z = bluehzeit(s, id);
      // The wrong hour: only the crop
      s.time = Math.floor(s.time / 600) * 600 + 200; // midday
      expect(knospe(s, id)).not.toBe("offen");
      expect(ernte(s, 0)!.bluete).toBe(false);
      reifes(s);
      while (z.mond && moonOf(day(s)) !== z.mond) s.time += 600;
      s.time = Math.floor(s.time / 600) * 600 + { dawn: 10, dusk: 350, night: 450, day: 200 }[z.stunde];
      if (z.wetter) s.weather = z.wetter;
      s.beds[0]!.planted = day(s) - BALANCE.growDays;
      expect(knospe(s, id)).toBe("offen");
      const muenzen = s.coins;
      expect(ernte(s, 0)!.bluete).toBe(true);
      expect(s.coins).toBe(muenzen + G.blueteMuenzen);
      expect(bluetenVon(s, id)).toBe(n + 1);
    }
    expect(knospe(s, id)).toBe("gezogen");
    reifes(s);
    expect(ernte(s, 0)!.bluete).toBe(false);
  });

  it("harvesting often enough tells the whole condition, so nobody has to guess", () => {
    const s = lauf(), id = pflanze(s).id;
    for (let n = 0; n < BLUETEN_JE; n++) {
      gartenOf(s).geerntet[id] = G.hinweisNach[n]!;
      expect(bluehHinweis(s, id).ganz).toBe(true);
      (gartenOf(s).blueten[id] ??= []).push(1);
    }
  });

  it("every garden plant has a blossom with a name", () => {
    for (const m of MATERIAL_POOL.filter((x) => x.plant)) {
      const id = m.name.toLowerCase().replace(" ", "-");
      expect(Object.keys(GARTEN_TEXT.blueten), m.name).toContain(id);
    }
  });
});

describe("Bestellungen", () => {
  it("ask only for things that grow back, pay, and cost nothing when they run out", () => {
    const s = lauf();
    let geliefert = 0;
    for (let i = 0; i < 40; i++) {
      s.time += 600;
      const muenzen = s.coins;
      gartenMorgen(s);
      expect(s.coins).toBe(muenzen);
      const b = gartenOf(s).bestellung;
      if (!b) continue;
      const m = world.materials.find((x) => x.id === b.material)!;
      expect(m.ring).toBeLessThanOrEqual(s.ring);
      expect(!!m.plant || s.sources[m.id] !== undefined).toBe(true);
      expect(b.text).not.toMatch(/[{}]/);
      if (i % 2) { s.stock[b.material] = b.n; expect(liefereBestellung(s)?.lohn).toBe(b.lohn); expect(s.stock[b.material]).toBe(0); expect(s.coins).toBe(muenzen + b.lohn); geliefert++; }
    }
    expect(geliefert).toBeGreaterThan(5);
  });
  it("buying seeds to deliver them never earns coins", () => {
    for (const r of ["common", "uncommon", "rare"] as const) expect(G.bestellung.preis[r]).toBeLessThanOrEqual(BALANCE.seedPrice[r]);
  });
});

describe("Ausbau", () => {
  it("what everybody can see being built gives the village courage about it", () => {
    const s = lauf();
    delete s.neuling;
    s.coins = 99;
    expect(kaufeAusbau(s, "winde")).toBe(true);
    expect(s.gerede!.taten).toMatchObject([{ anlass: "gebaut", t: "brunnen", seite: 1 }]);
    expect(kaufeAusbau(s, "werkbank2")).toBe(true);
    expect(s.gerede!.taten).toHaveLength(1);
  });
  it("everything can be bought in the end, each once, and the ranks follow", () => {
    const s = lauf();
    s.ring = 3; s.coins = 9999; s.fog = 9;
    const reihe: string[] = [];
    for (let i = 0; i < AUSBAU.length; i++) {
      const a = AUSBAU.find((x) => !hatAusbau(s, x.id) && angeboten(s, x))!;
      const vor = s.coins;
      expect(kaufeAusbau(s, a.id)).toBe(true);
      expect(kaufeAusbau(s, a.id)).toBe(false);
      expect(vor - s.coins).toBe(priceOf(a.id));
      reihe.push(a.id);
    }
    expect(new Set(reihe).size).toBe(AUSBAU.length);
    expect(s.beds).toHaveLength(BALANCE.gardenBeds + 3);
    expect(rang(s)).toBe(RANG.length - 1);
    expect(naechsterRang(s)).toBeNull();
    expect(s.fog).toBe(9 - BALANCE.ausbau.rangNebel * (RANG.length - 1));
    expect(brewMinutesOf(s)).toBeLessThan(BALANCE.brewMinutes);
    expect(lebenMax(s)).toBeGreaterThan(lebenMax(lauf()));
  });

  it("stands in the world: every bed and every piece can be walked to, and no house is built on a future bed", () => {
    const alle = AUSBAU.map((a) => a.id);
    for (const seed of ["DORF-1", "DORF-2", "DORF-3"]) for (const haeuser of [12, 20]) {
      const k = makeLetzthof(seed, haeuser, 6, undefined, alle), klein = makeLetzthof(seed, haeuser, 3);
      for (const o of WEITERE_BEETE) for (const [dx, dy] of [[0, 1], [1, 1], [0, 2], [1, 2]] as const) {
        expect(tileAt(k, k.center.x + o.dx + dx, k.center.y + o.dy + dy)).toBe(T.beet);
        expect([T.dach, T.mauer, T.tuer] as number[]).not.toContain(tileAt(klein, klein.center.x + o.dx + dx, klein.center.y + o.dy + dy));
      }
      for (const sp of k.spots.filter((x) => x.kind === "beet" || x.kind === "station" || x.kind === "haus")) expect(findPath(k, k.start, sp, (t) => !SOLID.has(t)).length, `${seed} ${sp.label}`).toBeGreaterThan(0);
      // Also round the beds, bushes and barrels, which the keeper cannot walk through
      const steht = hindernisse(k, bühneDorf(k, seed, alle, 4).props);
      for (const sp of k.spots) expect(findPath(k, k.start, sp, (t, x, y) => !versperrt(t) && !steht.has(y * k.w + x)).length, `${seed} ${sp.label}`).toBeGreaterThan(0);
      expect(steht.size).toBeGreaterThan(5);
      expect(bühneDorf(k, seed, alle, 4).props.length).toBeGreaterThan(bühneDorf(klein, seed).props.length);
    }
    const w = makeWerkstatt(alle, true);
    for (const sp of w.spots) if (sp.x !== w.start.x || sp.y !== w.start.y) expect(findPath(w, w.start, sp, (t) => !SOLID.has(t)).length, sp.label).toBeGreaterThan(0);
    expect(new Set(w.spots.map((x) => `${x.x},${x.y}`)).size).toBe(w.spots.length);
    const b = bühneWerkstatt(w, () => true, 3, { ausbau: alle, kodex: 1, laternen: 9, blueten: 3, alleBlueten: false });
    expect(b.props.map((p) => p.f)).toEqual(expect.arrayContaining(["werkbank_stufe-3", "kodex-schrein_stufe-5", "laternenstaender_stufe-5", "moebel_bett", "pinnwand_voll", "moebel_truhe"]));
  });

  it("apprentices do what the desk says", () => {
    const s = lauf(), m = pflanze(s).id;
    s.ausbau = ["lehrling"]; s.weather = "clear"; s.stock[m] = 3;
    plant(s, 0, m);
    expect(lehrlingAufgabe(s)).toBe("giessen");
    // Whoever's turn it is gets named and trusts the keeper a little more
    const wer = s.villagers[day(s) % s.villagers.length]!, vertrauen = wer.trust;
    expect(gartenMorgen(s, content)[0]).toContain(villagerOf(content, wer.id)!.name.split(" ")[0]);
    expect(wer.trust).toBe(vertrauen + G.lehrlingVertrauen);
    expect(s.beds[0]!.guss).toBe(1);
    gartenOf(s).lehrling = "ernten";
    reifes(s, 1);
    gartenMorgen(s);
    expect(s.beds[1]!.material).toBe(m);
    expect(s.beds[1]!.planted).toBe(day(s));
    gartenOf(s).lehrling = "sammeln";
    const summe = () => Object.values(s.stock).reduce((a, n) => a + n, 0), vor = summe(), quellen = Object.values(s.sources).reduce((a, n) => a + n, 0);
    gartenMorgen(s);
    expect(summe() - vor).toBe(Math.min(G.lehrlingSammelt, quellen));
  });
});

describe("Handgriffe", () => {
  const speicher = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

  it("add up over runs, and a reload never counts twice", () => {
    const st = speicher();
    let w = leeresWerk();
    const s = lauf();
    (s as RunState & { stats?: object }).stats = { ernten: 7 };
    nachtragen(w, s); nachtragen(w, s);
    speichereWerk(w, st); w = ladeWerk(st);
    nachtragen(w, s);
    expect(gesamt(w, "ernten")).toBe(7);
    const zwei = lauf();
    (zwei as RunState & { stats?: object }).stats = { ernten: 1 };
    nachtragen(w, zwei);
    expect(gesamt(w, "ernten")).toBe(8);
    (zwei as RunState & { stats?: object }).stats = { ernten: zielVon("erdhand") - 7 };
    expect(nachtragen(w, zwei).map((x) => x.id)).toEqual(["erdhand"]);
    expect(nachtragen(w, zwei)).toEqual([]);
    expect(kann(zwei, "erdhand")).toBe(false); // helps from the next world on
  });

  it("an older save of the same run (crash) is still that run", () => {
    const w = leeresWerk(), s = lauf() as RunState & { stats?: object };
    s.stats = { ernten: 5 };
    nachtragen(w, s);
    const stand = structuredClone(s);
    s.stats = { ernten: 9 };
    nachtragen(w, s);
    nachtragen(w, stand);
    expect(gesamt(w, "ernten")).toBe(5);
    // The same world begun again is another run, even once it has gone further than the first
    const neu = lauf() as RunState & { stats?: object };
    nachtragen(w, neu);
    neu.stats = { ernten: 20 };
    nachtragen(w, neu);
    expect(gesamt(w, "ernten")).toBe(25);
  });

  it("only ever help, and never change the world", () => {
    const ohne = lauf(), mit = lauf(HANDGRIFFE.map((x) => x.id));
    expect(mit.world).toEqual(ohne.world);
    expect(mit.coins).toBeGreaterThan(ohne.coins);
    expect(mit.beds.length).toBe(ohne.beds.length + 1);
    expect(mit.beds.every((b) => b.boden === BALANCE.handgriffe.erde)).toBe(true);
    for (const k of Object.keys(ohne.stock)) expect(mit.stock[k]).toBeGreaterThanOrEqual(ohne.stock[k]!);
    expect(mit.lamps[0]!.nightsLeft).toBeGreaterThan(ohne.lamps[0]!.nightsLeft);
    expect(mit.requests.map((r) => r.request)).toEqual(ohne.requests.map((r) => r.request));
    expect(mit.zettel).toEqual(ohne.zettel);
    expect(lebenMax(mit)).toBeGreaterThan(lebenMax(ohne));
    for (const a of AUSBAU) expect(priceOf(a.id, mit)).toBeLessThanOrEqual(priceOf(a.id));
  });

  it("survives a broken store", () => {
    expect(ladeWerk({ getItem: () => "{kaputt" }).kann).toEqual([]);
    expect(ladeWerk({ getItem: () => "null" }).kann).toEqual([]);
  });
});

it("an old save without a garden goes on", () => {
  const s = lauf();
  delete s.garten; delete s.handgriffe; delete s.ausbau;
  reifes(s);
  expect(harvest(s, 0)).toBe(BALANCE.harvest);
  advance(s, 700, content);
  expect(phase(s)).toBeTruthy();
  expect(conditions(s).weather).toBeTruthy();
});
