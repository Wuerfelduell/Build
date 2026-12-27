// Rules that keep a whole run lively and never stuck (balance.ts requestMix, creditMax, settlersTwoFrom; nebel-werte.ts naechteFuerRing)
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { advance, buyVessel, log, logSeit, newRun, resolveNight, unterwegs, vesselKauf, type RunState } from "../src/game/run.ts";
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import { lampenNoetig, lampenRing, naechteNoetig, nebelOf } from "../src/game/nebel.ts";
import { zeichenStunde } from "../src/game/gespraech.ts";
import { ringZettel, zettelBot } from "../src/game/einstieg.ts";
import { vesselById, VESSELS } from "../src/magic/index.ts";
import { BALANCE } from "../src/game/balance.ts";

const content = loadContent();
const world = solveRing(generateCheckedWorld("TEST-1").world, 1).world;
const naechsterTag = (s: RunState) => { s.time = (Math.floor(s.time / 600) + 1) * 600; resolveNight(s, content); };
/** The master's own lamp, burning on the current front as often as it takes (held is what counts here, not the fuel). */
const frontHalten = (s: RunState, n = lampenNoetig(lampenRing(s))) => { const l = s.lamps[0]!; s.lamps = Array.from({ length: n }, (_, i) => ({ ...l, id: 800 + i, ring: lampenRing(s), nightsLeft: 9 })); };

describe("Kredit beim Krämer", () => {
  it("one vessel on credit up to the limit, and no second one while in debt", () => {
    const s = newRun("TEST-1", content, { world });
    s.ring = 3; s.coins = 0;
    const kaufbar = VESSELS.filter((v) => vesselKauf(s, v.id) === "kredit");
    expect(kaufbar.length).toBeGreaterThan(1);
    expect(kaufbar.every((v) => v.price <= BALANCE.creditMax)).toBe(true);
    expect(buyVessel(s, kaufbar[0]!.id)).toBe(true);
    expect(s.coins).toBe(-vesselById(kaufbar[0]!.id).price);
    expect(vesselKauf(s, kaufbar[1]!.id)).toBeNull();
    expect(buyVessel(s, kaufbar[1]!.id)).toBe(false);
  });
});

describe("Ringe", () => {
  it("ring 1 opens after one held night; the next one only after its nights in a row", () => {
    const s = newRun("TEST-1", content, { world });
    frontHalten(s);
    naechsterTag(s);
    expect(s.ring).toBe(1);
    expect(naechteNoetig(1)).toBeGreaterThanOrEqual(1);
    expect(nebelOf(s).ringNaechte).toBe(0);
    expect(s.nacht!.ringOpened).toBe(1);
  });
});

describe("Ankunft und Anliegen", () => {
  it("settlers of a ring come one by one, the first at once; the report names who came and quotes who asks", () => {
    const s = newRun("TEST-1", content, { world });
    const vorher = s.villagers.length;
    frontHalten(s);
    naechsterTag(s);
    expect(s.villagers.length).toBe(vorher + 1);
    expect(s.nacht!.neue).toHaveLength(1);
    expect(s.nacht!.ankunft).toHaveLength(1);
    expect(s.nacht!.bitten!.length).toBe(s.requests.filter((r) => r.day === Math.floor(s.time / 600) + 1).length);
    const warten = unterwegs(s, content).length;
    expect(warten).toBeGreaterThan(0);
    naechsterTag(s);
    expect(unterwegs(s, content).length).toBe(warten - (warten >= BALANCE.settlersTwoFrom ? 2 : 1));
  });
  it("the first three requests come from three different people", () => {
    for (const seed of ["TEST-1", "RUND-2"]) {
      const s = newRun(seed, content, { world: seed === "TEST-1" ? world : generateCheckedWorld(seed).world });
      for (let i = 0; i < 3; i++) naechsterTag(s);
      const wer = s.requests.slice(0, 3).map((r) => r.villager);
      expect(new Set(wer).size, seed).toBe(wer.length);
    }
  });
  it("a dawn that falls into brewing or gathering (no content at hand) still brings requests", () => {
    const s = newRun("TEST-1", content, { world });
    const vorher = s.requests.length;
    advance(s, 600, null);
    expect(s.requests.length).toBeGreaterThan(vorher);
  });
});

describe("Nachtzeichen und Zettel", () => {
  it("a night sign appears at the hour its sentence names", () => {
    expect(zeichenStunde("In der Dämmerung steht jemand am Zaun.")).toBe("dusk");
    expect(zeichenStunde("Um Mitternacht brennt Licht im Schuppen.")).toBe("night");
  });
  it("a ring note that needs garden plants brings their seed", () => {
    let mitPflanze = 0;
    for (const seed of ["RUND-1", "RUND-13", "RUND-17", "RUND-21"]) {
      const s = newRun(seed, content, { world: solveRing(generateCheckedWorld(seed).world, 1).world });
      s.ring = 1;
      const vorher = { ...s.stock };
      ringZettel(s, null);
      for (const id of new Set(s.zettel!.materials)) if (s.world.materials.find((m) => m.id === id)!.plant) { mitPflanze++; expect(s.stock[id]! - (vorher[id] ?? 0)).toBe(BALANCE.einstieg.zettelSaat); }
    }
    expect(mitPflanze).toBeGreaterThan(0);
  });
});

describe("Protokoll", () => {
  it("new entries are still found once the log is full (it is cut at 300)", () => {
    const s = newRun("TEST-1", content, { world });
    for (let i = 0; i < 400; i++) log(s, `Zeile ${i}`);
    const letzter = s.log.at(-1);
    log(s, "neu 1"); log(s, "neu 2");
    expect(logSeit(s, letzter).map((e) => e.text)).toEqual(["neu 1", "neu 2"]);
    expect(logSeit(s, s.log.at(-1))).toEqual([]);
  });
});

describe("Nur nach den Zetteln", () => {
  it("RUND-12: a keeper who only follows the notes reaches ring 3 (a tongue on the shop used to end this run)", () => {
    expect(zettelBot("RUND-12", content, 3, 30).why).toMatch(/^Ring 3/);
  }, 60000);
});
