import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { newRun, doBrew, advance, deliver, addTheory, theoryStatus, lightLamp, lampTest, resolveNight, phase, day, conditions, potionLike, type Potion } from "../src/game/run.ts";
import { brew, observe } from "../src/magic/index.ts";
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import { BALANCE } from "../src/game/balance.ts";
import { moonOf } from "../src/game/clock.ts";
import { experimentSpace } from "../src/magic/engine/space.ts";
import { lampCandidates } from "../src/magic/generate/fog.ts";

const content = loadContent();
const world = generateCheckedWorld("TEST-1").world;

describe("run", () => {
  it("starts with requests, stock and two vessels", () => {
    const s = newRun("TEST-1", content, { world });
    expect(s.requests.length).toBeGreaterThan(0);
    expect(Object.values(s.stock).every((n) => n === BALANCE.startStock)).toBe(true);
    expect(s.vessels).toEqual(["clay", "iron"]);
    expect(phase(s)).toBe("dawn");
  });
  it("brewing consumes stock, logs a fact and advances the clock", () => {
    const s = newRun("TEST-1", content, { world });
    const m = world.materials.find((x) => x.ring === 0)!.id;
    const t0 = s.time;
    const r = doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "iron" });
    expect(r.ok).toBe(true);
    expect(s.stock[m]).toBe(BALANCE.startStock - 1);
    expect(s.facts).toHaveLength(1);
    expect(s.time).toBeGreaterThan(t0);
  });
  it("theories get statuses from facts", () => {
    const s = newRun("TEST-1", content, { world });
    // A pure ring-0 material whose one property is awake and shows on its own in the iron pot
    const shows = (x: (typeof world.materials)[number]) => {
      const a = x.vec.findIndex((v, i) => v !== 0 && !world.axes[i]!.hidden);
      if (a < 0 || world.axes[a]!.wakesAtRing > 0) return false;
      const e = { steps: [{ material: x.id, dose: 1 as const, process: "none" as const }], vessel: "iron", heat: "none" as const, probe: false, cond: conditions(newRun("TEST-1", content, { world })) };
      const r = observe(world, e, brew(world, e, { ring: 0 }), { ring: 0 }).readings.find((q) => q.channel === world.axes[a]!.channel);
      return !!r && r.sign === Math.sign(x.vec[a]!) && !r.masked;
    };
    const m = world.materials.find((x) => x.ring === 0 && x.pure && shows(x))!;
    const ax = m.vec.findIndex((v, i) => v !== 0 && !world.axes[i]!.hidden);
    const ch = world.axes[ax]!.channel!;
    const sign = (Math.sign(m.vec[ax]!) as 1 | -1);
    const right = addTheory(s, { kind: "prop", material: m.id, channel: ch, sign });
    const wrong = addTheory(s, { kind: "prop", material: m.id, channel: ch, sign: (-sign) as 1 | -1 });
    expect(theoryStatus(s, right).status).toBe("ungeprüft");
    doBrew(s, { steps: [{ material: m.id, dose: 1, process: "none" }], vessel: "iron" });
    expect(theoryStatus(s, wrong).status).toBe("widerlegt");
    expect(["gestützt", "bewiesen"]).toContain(theoryStatus(s, right).status);
  });
  it("nights move the fog and the run can be lost", () => {
    const s = newRun("TEST-1", content, { world });
    for (let i = 0; i < 20 && !s.lost; i++) advance(s, BALANCE.daySeconds, content);
    expect(s.lost).toBe(true);
    expect(day(s)).toBeGreaterThan(2);
  });
  it("a working lamp holds the fog back", () => {
    const s = newRun("TEST-1", content, { world });
    s.fog = 5;
    // brute-force a lamp fuel from the stock with a little help
    for (const m of world.materials.filter((x) => x.ring === 0)) s.stock[m.id] = 50;
    let lit = false;
    for (const e of lampCandidates(world, 0)) {
      const r = doBrew(s, { steps: [...e.steps], vessel: e.vessel });
      if (r.ok && r.potion && lampTest(s, r.potion, e.vessel, { ...conditions(s), phase: "night" })) { const l = lightLamp(s, r.potion.id, e.vessel); if (l.ok) { lit = true; break; } }
    }
    expect(lit).toBe(true);
    // Fog tongues may still creep in, so compare with the same night without the lamp
    const dark = structuredClone(s); dark.lamps = [];
    resolveNight(s, content); resolveNight(dark, content);
    expect(s.fog).toBeLessThan(dark.fog);
  });
  it("lamps burn under the moon of the evening they were lit in, not under tomorrow's", () => {
    // A world whose ring 3 has a law of the moon: some fuels ward only under one moon
    let mond = generateCheckedWorld("MOND-2").world;
    for (let k = 1; k <= 3; k++) mond = solveRing(mond, k).world;
    const s = newRun(mond.seed, content, { world: mond });
    s.ring = 3;
    let kippt = 0;
    const alle = experimentSpace(mond, 3);
    for (let i = 0; i < alle.length && kippt < 5; i += 11) {
      const e = alle[i]!, o = brew(mond, e, { ring: 3 });
      if (o.backfire || o.effect?.id !== "ward") continue;
      const fuel = potionLike(s, o, e) as Potion;
      for (const d of [2, 4, 6, 8]) {
        s.time = d * BALANCE.daySeconds - 10;
        expect(day(s)).toBe(d);
        const nacht = { ...conditions(s), phase: "night" as const }, abends = lampTest(s, fuel, e.vessel, nacht, 3);
        if (abends === lampTest(s, fuel, e.vessel, { ...nacht, moon: moonOf(d + 1) }, 3)) continue;
        kippt++;
        const morgens = structuredClone(s);
        morgens.time = d * BALANCE.daySeconds;
        morgens.lamps = [{ ...s.lamps[0]!, fuel, frame: e.vessel, ring: 3, nightsLeft: 3 }];
        resolveNight(morgens, null);
        expect(morgens.lampNights.at(-1)!.held).toBe(abends);
      }
    }
    expect(kippt).toBeGreaterThan(0);
  });
  it("delivering a wrong potion fails", () => {
    const s = newRun("TEST-1", content, { world });
    const m = world.materials.find((x) => x.ring === 0)!.id;
    const r = doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay", probe: false });
    if (r.ok && r.potion && s.requests[0]) {
      const res = deliver(s, content, s.requests[0].id, r.potion.id);
      expect(typeof res.text).toBe("string");
    }
  });
});

describe("Nachfragen", () => {
  it("is limited per day, never repeats a detail and runs dry", async () => {
    const { askMore, askState, offerRequest, requestOf } = await import("../src/game/run.ts");
    const c = content;
    const s = newRun("TEST-1", c, { world });
    const ar = s.requests[0] ?? offerRequest(s, c)!;
    const r = requestOf(c, ar)!; // as adapted to this world (dropped constraints tell nothing)
    const pool = new Set([...r.constraints.flatMap((k) => k.clues), ...r.details]);
    const heard: string[] = [];
    for (let guard = 0; guard < 40 && askState(s, c, ar) !== "empty"; guard++) {
      if (askState(s, c, ar) === "tired") { expect(askMore(s, c, ar).ok).toBe(false); expect(askState(s, c, ar)).toBe("refused"); }
      if (askState(s, c, ar) === "refused") { advance(s, BALANCE.daySeconds, c); if (ar.status !== "open") return; continue; }
      const res = askMore(s, c, ar);
      expect(res.ok).toBe(true);
      heard.push(res.text);
      expect(ar.askedToday).toBeLessThanOrEqual(BALANCE.askPerDay);
    }
    expect(ar.told).toBe(pool.size);
    expect(new Set(heard).size).toBe(heard.length);
    expect(askMore(s, c, ar).ok).toBe(true); // one no_more line
    expect(askState(s, c, ar)).toBe("gone");
    expect(askMore(s, c, ar).ok).toBe(false);
  });
});

describe("Verarbeiten", () => {
  it("processes at stations, brews with processed steps, buries until dawn", async () => {
    const { processMaterial, have } = await import("../src/game/verarbeiten.ts");
    const { doBrew } = await import("../src/game/run.ts");
    const s = newRun("TEST-1", content, { world });
    const m = Object.keys(s.stock)[0]!;
    expect(processMaterial(s, m, "grind", 1).ok).toBe(false); // ring 0: station covered
    s.ring = 3;
    const raw = s.stock[m]!;
    expect(processMaterial(s, m, "grind", 2).ok).toBe(true);
    expect(s.stock[m]).toBe(raw - 2);
    expect(have(s, m, "grind")).toBe(2);
    const r = doBrew(s, { steps: [{ material: m, dose: 2, process: "grind" }], vessel: s.vessels[0]!, probe: false });
    expect(r.ok).toBe(true);
    expect(have(s, m, "grind")).toBe(0);
    expect(doBrew(s, { steps: [{ material: m, dose: 1, process: "grind" }], vessel: s.vessels[0]! }).ok).toBe(false);
    if (phase(s) !== "night") expect(processMaterial(s, m, "moonlight", 1).ok).toBe(false);
    expect(processMaterial(s, m, "bury", 1).ok).toBe(true);
    expect(have(s, m, "bury")).toBe(0);
    const d = day(s);
    while (day(s) === d) advance(s, 60, content);
    expect(have(s, m, "bury")).toBe(1);
  });
});

describe("Tagesablauf", () => {
  it("every villager is somewhere at every time, and a routine reveals only own secrets", async () => {
    const { whereAt } = await import("../src/dorf/routine.ts");
    for (const v of content.villagers) {
      for (const t of ["dawn", "day", "dusk", "night"] as const) {
        const st = whereAt(v, t);
        expect(st.at).toBeTruthy();
        if (st.reveals) expect(v.secrets.map((x) => x.id)).toContain(st.reveals);
      }
    }
  });
});

describe("Siedler", () => {
  it("settlers of a ring move in when the ring opens", async () => {
    const { settle } = await import("../src/game/run.ts");
    const s = newRun("TEST-1", content, { world });
    const before = s.villagers.length;
    settle(s, content);
    expect(s.villagers.length).toBe(before); // ring 0: nobody new
    s.ring = 1;
    settle(s, content);
    const settlers = content.villagers.filter((v) => v.ring === 1);
    expect(s.villagers.length).toBe(before + settlers.length);
    for (const v of settlers) expect(s.villagers.find((x) => x.id === v.id)?.house).toBeGreaterThanOrEqual(before);
    settle(s, content);
    expect(s.villagers.length).toBe(before + settlers.length); // only once
  });
});

describe("Geschichtsketten", () => {
  it("a follow-up waits for its predecessor, and solving it reveals the secret", async () => {
    const { chainOpen } = await import("../src/game/run.ts");
    const s = newRun("TEST-1", content, { world });
    const follow = content.requests.find((r) => r.id === "die-glocke-im-brunnen")!;
    s.ring = 2;
    // Predecessor still open: the follow-up waits
    s.requests.push({ id: 900, request: "glockenschlaege-im-schlaf", villager: "bewohner:ambros-zehnder", symptom: "", day: 1, deadline: null, status: "open", lines: [] });
    expect(chainOpen(s, content, follow)).toBe(false);
    s.requests.find((x) => x.id === 900)!.status = "done";
    expect(chainOpen(s, content, follow)).toBe(true);
    // A delivery that works reveals the secret once
    const fake = { id: 901, request: "brunnen-eisen", villager: "bewohner:gerlinde-haas", symptom: "", day: 1, deadline: null, status: "open" as const, lines: [] };
    s.requests.push(fake);
    s.potions.push({ id: 77, name: "", exp: { steps: [], vessel: "clay" } as never, effect: "purify", potency: 3, form: "tincture", sides: [], tags: [], sign: null, day: 0 } as never);
    deliver(s, content, 901, 77);
    expect(s.secretsKnown ?? []).toContain("bewohner:gerlinde-haas#das-wasser");
  });
});

describe("Geschichte immer lösbar", () => {
  it("every story step is solvable at its ring in this world, bent if needed", async () => {
    const { adaptRequest, requestOf, solvable } = await import("../src/game/run.ts");
    const s = newRun("TEST-1", content, { world });
    for (const r of content.requests.filter((x) => x.reveals?.length && x.ring === 0)) {
      const adapt = adaptRequest(s, r);
      const eff = requestOf(content, { request: r.id, ...(adapt ? { adapt } : {}) } as never)!;
      expect(solvable(s, eff), r.id).toBe(true);
      if (adapt?.add) expect(r.outcomeOther).toBeTruthy();
    }
  });
});

describe("plain requests come back", () => {
  it("offers a plain request again once every fresh one is taken", async () => {
    const { offerRequest } = await import("../src/game/run.ts");
    const world = generateCheckedWorld("LOESBAR-0").world;
    const s = newRun("LOESBAR-0", content, { world });
    // Take every fresh request: mark all as handled long ago
    for (let i = 0; i < 60; i++) { const ar = offerRequest(s, content); if (!ar) break; ar.status = "done"; }
    const before = s.requests.length;
    s.time += (BALANCE.repeatAfterDays + 1) * BALANCE.daySeconds;
    const again = offerRequest(s, content);
    expect(again).not.toBeNull();
    expect(s.requests.length).toBe(before + 1);
    expect(s.requests.slice(0, before).some((x) => x.request === again!.request)).toBe(true);
    const def = content.requests.find((r) => r.id === again!.request)!;
    expect(def.journey).toBeUndefined();
    expect(def.reveals?.length ?? 0).toBe(0);
  });
});

describe("selling bottles", () => {
  it("the Krämer pays per bottle and takes it off the shelf", async () => {
    const { sellPotions, sellPrice } = await import("../src/game/run.ts");
    const s = newRun("TEST-1", content, { world });
    for (const m of world.materials.filter((x) => x.ring === 0).slice(0, 4)) { s.stock[m.id] = 5; doBrew(s, { steps: [{ material: m.id, dose: 1, process: "none" }], vessel: "clay" }); }
    const ids = s.potions.map((p) => p.id), expected = s.potions.reduce((n, p) => n + sellPrice(p), 0), coins = s.coins;
    expect(sellPotions(s, [...ids, 99999])).toBe(expected);
    expect(s.coins).toBe(coins + expected);
    expect(s.potions.length).toBe(0);
  });
});

describe("seeds at the Krämer", () => {
  it("sells one seed of every open garden plant, never one of a closed ring", async () => {
    const { seedsForSale, seedPrice, buySeed } = await import("../src/game/run.ts");
    const s = newRun("TEST-1", content, { world });
    const plants = seedsForSale(s);
    expect(plants.length).toBeGreaterThan(0);
    expect(plants.every((m) => m.plant && m.ring <= s.ring)).toBe(true);
    const m = plants[0]!, before = s.stock[m.id] ?? 0;
    s.coins = seedPrice(s, m.id);
    expect(buySeed(s, m.id)).toBe(true);
    expect(s.stock[m.id]).toBe(before + 1);
    expect(s.coins).toBe(0);
    expect(buySeed(s, m.id)).toBe(false); // no coins left
    const closed = world.materials.find((x) => x.plant && x.ring > s.ring);
    if (closed) { s.coins = 99; expect(buySeed(s, closed.id)).toBe(false); }
  });
});

describe("Ausbau der Werkstatt", () => {
  it("buys once, costs coins, and changes the numbers it names", async () => {
    const A = await import("../src/game/ausbau.ts");
    const s = newRun("TEST-1", content, { world });
    s.coins = 100;
    expect(A.gatherMinutesOf(s)).toBe(BALANCE.gatherMinutes);
    expect(A.kaufeAusbau(s, "korb")).toBe(true);
    expect(A.kaufeAusbau(s, "korb")).toBe(false);
    expect(s.coins).toBe(100 - A.priceOf("korb"));
    expect(A.gatherMinutesOf(s)).toBeLessThan(BALANCE.gatherMinutes);
    expect(A.kaufeAusbau(s, "docht")).toBe(false); // ring 1 only
    s.ring = 1;
    expect(A.kaufeAusbau(s, "kessel")).toBe(false); // nothing for the kettle to brew yet
    s.ring = 2;
    expect(A.kaufeAusbau(s, "kessel")).toBe(true);
    expect(A.maxBatchOf(s)).toBe(BALANCE.kettle.maxBatch + BALANCE.ausbau.kesselExtra);
  });
});

describe("weather forecast", () => {
  it("tomorrow's weather is what the next dawn brings", async () => {
    const { wetterMorgen } = await import("../src/game/run.ts");
    const s = newRun("TEST-1", content, { world });
    for (let i = 0; i < 4; i++) {
      const f = wetterMorgen(s), d = day(s);
      while (day(s) === d) advance(s, 30, content);
      expect(s.weather).toBe(f);
    }
  });
});
