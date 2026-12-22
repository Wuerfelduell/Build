import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { brew } from "../src/magic/index.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { gather, newRun, resolveNight, type Potion, type RunState } from "../src/game/run.ts";
import { arrive, startGrenze } from "../src/game/journey.ts";
import {
  anomalie, anomalien, bannen, epilog, kompassText, weiterspielen, blockiert, brewableNow, grenzFront, grenzeNacht, grenzeRuft, merkmalFuer, merkmalSehen, nebelNacht, nebelOf, orte, vertreiben,
} from "../src/game/nebel.ts";
import { NEBEL } from "../src/game/nebel-werte.ts";
import { makePfad } from "../src/world/karte.ts";

const content = loadContent();
const world = generateCheckedWorld("TEST-1").world;

/** A potion as the run would make it, for a recipe from the ring's space. */
function potionFrom(s: RunState, effect: string, potency: number): Potion {
  const r = brewableNow(s).find((x) => x.effect === effect && x.potency >= potency)!;
  const p: Potion = { id: s.nextId++, name: "Probe", exp: r.exp, effect: r.effect, potency: r.potency, form: "tincture", sides: [], tags: [], sign: null, day: 0 };
  s.potions.push(p);
  return p;
}

/** Fog high enough that a tongue comes on some night; returns the run with one tongue. */
function withTongue(seed = "TEST-1"): RunState {
  const s = newRun(seed, content, { world });
  s.fog = 6;
  for (let d = 2; d < 40 && !nebelOf(s).zungen.length; d++) nebelNacht(s, d);
  return s;
}

describe("Nebelzungen", () => {
  it("come at high fog, block their place, and raise the fog each night they stay", () => {
    const s = withTongue();
    const z = nebelOf(s).zungen[0]!;
    expect(z).toBeTruthy();
    expect(blockiert(s, z.ort)).toBeTruthy();
    const want = z.art === "zehrt" ? 0 : z.art === "ruft" ? NEBEL.zungeRuftNebel : NEBEL.zungeNebelProNacht;
    expect(nebelNacht(s, z.day + 1)).toBeGreaterThanOrEqual(want);
  });
  it("let go by themselves after a few nights, so a used-up cure never locks a place for good", () => {
    const s = newRun("TEST-1", content, { world });
    const n = nebelOf(s);
    n.zungen.push({ id: 900, ort: "brunnen", effect: "ward", potency: 1, day: 10, art: "liegt" });
    nebelNacht(s, 10 + NEBEL.zungeNaechteMax);
    expect(n.zungen.some((z) => z.id === 900)).toBe(true);
    nebelNacht(s, 11 + NEBEL.zungeNaechteMax);
    expect(n.zungen.some((z) => z.id === 900)).toBe(false);
  });
  it("gnawing tongues take from their place, calling ones raise the fog more", () => {
    const s = newRun("TEST-1", content, { world, ohneErbe: true });
    s.coins = 5;
    s.sources = Object.fromEntries(Object.keys(s.sources).map((k) => [k, 4]));
    s.lamps.push({ id: 900, ring: 0, frame: "clay", fuel: {} as never, nightsLeft: 4, lastNight: null });
    const n = nebelOf(s);
    n.zungen.push({ id: 901, ort: "kraemer", effect: "ward", potency: 1, day: 50, art: "zehrt" }, { id: 902, ort: "brunnen", effect: "ward", potency: 1, day: 50, art: "zehrt" });
    expect(nebelNacht(s, 50)).toBe(0);
    expect(s.coins).toBe(5 - NEBEL.zehrtMuenzen);
    expect(Object.values(s.sources).every((v) => v === 4 - NEBEL.zehrtQuelle)).toBe(true);
    n.zungen = [{ id: 903, ort: "laterne", effect: "ward", potency: 1, day: 51, art: "ruft" }];
    expect(nebelNacht(s, 51)).toBe(NEBEL.zungeRuftNebel);
    n.zungen = [{ id: 904, ort: "laterne", effect: "ward", potency: 1, day: 52, art: "zehrt" }];
    nebelNacht(s, 52);
    expect(s.lamps[0]!.nightsLeft).toBe(4 - NEBEL.zehrtLaterne);
  });
  it("fog at the lamp posts stops lighting new lamps", async () => {
    const { lightLamp } = await import("../src/game/run.ts");
    const s = newRun("TEST-1", content, { world });
    nebelOf(s).zungen.push({ id: 905, ort: "laterne", effect: "ward", potency: 1, day: 1 });
    const p = potionFrom(s, brewableNow(s)[0]!.effect, 1);
    expect(lightLamp(s, p.id, "clay").ok).toBe(false);
    expect(s.potions).toContain(p);
  });
  it("never come below their fog level", () => {
    const s = newRun("TEST-1", content, { world });
    s.fog = NEBEL.zungenAbStufe - 1;
    for (let d = 2; d < 60; d++) nebelNacht(s, d);
    expect(nebelOf(s).zungen).toHaveLength(0);
  });
  it("are always solvable: their cure is brewable now with an owned vessel", () => {
    for (const seed of ["TEST-1", "TEST-2", "TEST-3"]) {
      const s = newRun(seed, content, { world });
      s.fog = 8;
      for (let d = 2; d < 80; d++) {
        nebelNacht(s, d);
        for (const z of nebelOf(s).zungen) {
          const truth = { ...s.world, laws: s.world.laws.filter((l) => l.ring <= s.ring) };
          const cure = brewableNow(s).find((r) => r.effect === z.effect && r.potency >= z.potency);
          expect(cure, `${seed} Tag ${d}: ${z.effect} ${z.potency}`).toBeTruthy();
          expect(s.vessels).toContain(cure!.exp.vessel);
          expect(brew(truth, cure!.exp, { ring: s.ring }).effect?.id).toBe(z.effect);
        }
        // drive one off now and then so new ones can come
        if (d % 5 === 0 && nebelOf(s).zungen.length) { const z = nebelOf(s).zungen[0]!; vertreiben(s, z.id, potionFrom(s, z.effect, z.potency).id); }
      }
    }
  });
  it("never block the well and every bed at once", () => {
    const s = newRun("TEST-1", content, { world });
    s.fog = 9;
    for (let d = 2; d < 200; d++) {
      nebelNacht(s, d);
      const blocked = nebelOf(s).zungen.map((z) => z.ort);
      const allBeds = s.beds.every((_, i) => blocked.includes(`beet:${i}`));
      expect(allBeds && blocked.includes("brunnen")).toBe(false);
      expect(blocked.length).toBeLessThanOrEqual(NEBEL.zungenMax);
    }
  });
  it("a wrong potion stays, the right one drives the tongue off and teaches its effect", () => {
    const s = withTongue();
    const z = nebelOf(s).zungen[0]!;
    const other = brewableNow(s).find((r) => r.effect !== z.effect);
    if (other) {
      const wrong = potionFrom(s, other.effect, 1);
      expect(vertreiben(s, z.id, wrong.id).ok).toBe(false);
      expect(s.potions).toContain(wrong);
    }
    const right = potionFrom(s, z.effect, z.potency);
    expect(vertreiben(s, z.id, right.id).ok).toBe(true);
    expect(blockiert(s, z.ort)).toBeNull();
    expect(s.knownEffects).toContain(z.effect);
  });
  it("a blocked well gives nothing", () => {
    const s = newRun("TEST-1", content, { world });
    nebelOf(s).zungen.push({ id: 999, ort: "brunnen", effect: "ward", potency: 1, day: 1 });
    const m = Object.keys(s.sources)[0]!;
    expect(gather(s, m)).toBe(0);
  });
  it("a ward keeps tongues off its place", () => {
    const s = newRun("TEST-1", content, { world });
    const ward = brewableNow(s).find((r) => NEBEL.bannWirkungen.includes(r.effect))!;
    expect(ward, "a ward effect is brewable in ring 0 (lamps need one)").toBeTruthy();
    for (const o of orte(s)) {
      s.potions.push({ id: s.nextId++, name: "Bann", exp: ward.exp, effect: ward.effect, potency: 9, form: "tincture", sides: [], tags: [], sign: null, day: 0 });
      expect(bannen(s, o, s.potions[s.potions.length - 1]!.id).ok).toBe(true);
    }
    s.fog = 9;
    for (let d = 2; d < 8; d++) nebelNacht(s, d);
    expect(nebelOf(s).zungen).toHaveLength(0);
  });
  it("resolveNight adds the tongue's fog", () => {
    const s = newRun("TEST-1", content, { world });
    s.fog = 4;
    nebelOf(s).zungen.push({ id: 999, ort: "kraemer", effect: "ward", potency: 1, day: 1 });
    const before = s.fog;
    resolveNight(s, content);
    expect(s.fog).toBeGreaterThanOrEqual(before + NEBEL.zungeNebelProNacht);
  });
});

describe("Nebelgrenze", () => {
  it("the border front is holdable and always faces the hidden axis", () => {
    const f = grenzFront(world);
    expect(f).not.toBeNull();
    expect(f!.front[world.fog.axis]).not.toBe(0);
    expect(f!.potency).toBeGreaterThanOrEqual(1);
  });
  it("path, compass and the win after enough nights", () => {
    const s = newRun("TEST-1", content, { world });
    s.ring = 3;
    expect(startGrenze(s).ok).toBe(false);
    grenzeRuft(s);
    expect(startGrenze(s).ok).toBe(true);
    arrive(s, content);
    expect(nebelOf(s).grenze).toBe("kompass");
    expect(nebelOf(s).grenzFront).not.toBeNull();
    // Back at the border: the fog wall gives fogtouched things once a day
    const before = { ...s.stock };
    const t1 = arrive(s, content);
    const gained = Object.keys(s.stock).filter((k) => (s.stock[k] ?? 0) > (before[k] ?? 0));
    if (s.world.materials.some((m) => m.ring <= s.ring && m.vec[s.world.fog.axis] !== 0)) {
      expect(gained.length).toBeGreaterThan(0);
      for (const k of gained) expect(s.world.materials.find((m) => m.id === k)!.vec[s.world.fog.axis]).not.toBe(0);
    }
    expect(t1).toBeTruthy();
    const again = { ...s.stock };
    arrive(s, content);
    expect(s.stock).toEqual(again);
    for (let i = 0; i < NEBEL.grenzeNaechte; i++) grenzeNacht(s, 3);
    expect(nebelOf(s).erinnert).toBe(true);
    expect(nebelOf(s).epilog).toBe("offen");
    expect(epilog(s).rueckblick.length).toBeGreaterThan(0);
    weiterspielen(s);
    expect(nebelOf(s).epilog).toBe("weiter");
    // The fog stays quiet afterwards: no creep, no tongues
    s.fog = 5;
    resolveNight(s, content);
    expect(s.fog).toBeLessThanOrEqual(5);
    expect(nebelOf(s).zungen).toHaveLength(0);
  });
  it("anomalies: the hidden axis changed what was seen; the compass explains them", async () => {
    const { experimentSpace } = await import("../src/magic/engine/space.ts");
    const { observe, obsKey } = await import("../src/magic/index.ts");
    let found = 0;
    for (const seed of ["TEST-1", "TEST-2", "TEST-3", "TEST-4"]) {
      const w = generateCheckedWorld(seed).world;
      const s = newRun(seed, content, { world: w });
      s.ring = 1;
      const space = experimentSpace(w, 1).slice(0, 1500);
      for (const base of space) {
        const exp = { ...base, cond: { ...base.cond, fog: "dense" as const } };
        const o = brew(w, exp, { ring: 1 });
        const obs = observe(w, exp, o, { ring: 1 });
        s.facts.push({ id: s.nextId++, day: 1, exp, obs, key: obsKey(obs), opts: { instruments: [], known: [] } });
      }
      // A fact without any fog component in its materials is never an anomaly
      for (const f of s.facts) if (f.exp.steps.every((st) => w.materials.find((m) => m.id === st.material)!.vec[w.fog.axis] === 0)) expect(anomalie(s, f)).toBeNull();
      const list = anomalien(s);
      found += list.length;
      for (const a of list) { expect(a.wert).toBeNull(); expect(a.text).toContain("Das passt zu nichts."); }
      nebelOf(s).grenze = "kompass";
      for (const a of anomalien(s)) { expect(a.wert).not.toBeNull(); expect(a.text).toContain("Jetzt passt es"); }
    }
    expect(found, "dense-fog brews with fogtouched materials show anomalies").toBeGreaterThan(0);
  });
  it("compass words", () => {
    expect(kompassText(0)).toContain("still");
    expect(kompassText(2)).toContain("zum Nebel hin");
    expect(kompassText(-1)).toContain("vom Nebel weg");
  });
});

describe("Merkmale auf Nebelpfaden", () => {
  it("every path has a landmark on the path, reachable from the gate", () => {
    for (let ring = 0; ring <= 4; ring++) for (let i = 0; i < 20; i++) {
      const k = makePfad(`P${i}`, ring, "witness");
      const ms = k.spots.filter((sp) => sp.kind === "merkmal");
      expect(ms.length).toBe(ring >= 4 ? 2 : 1);
      for (const m of ms) expect(k.tiles[m.y * k.w + m.x]).not.toBe(10); // not fog
      expect(ms[0]!.label).toBe(merkmalFuer(`P${i}`, ring).name);
      if (ms[1]) expect(ms[1].index).not.toBe(ms[0]!.index);
    }
  });
  it("the first landmark of a ring gives the old keeper's page once", () => {
    const s = newRun("TEST-1", content, { world });
    const a = merkmalSehen(s, 1, 0);
    expect(a).toContain("Notizbuch");
    expect(merkmalSehen(s, 1, 1)).not.toContain("Notizbuch");
    expect(nebelOf(s).fragmente).toEqual([1]);
  });
});

describe("Statistik", () => {
  it("counts brews, struck theories and lamps and lists everything at the end", async () => {
    const { doBrew, removeTheory, addTheory, lightLamp } = await import("../src/game/run.ts");
    const { statistik, zaehlerOf } = await import("../src/game/statistik.ts");
    const s = newRun("TEST-1", content, { world });
    const m = world.materials.find((x) => x.ring === 0)!.id;
    doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay" });
    doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay", probe: true });
    const t = addTheory(s, { kind: "sign", material: m, axis: 0, sign: 1 } as never);
    removeTheory(s, t.id);
    const p = s.potions[0];
    if (p) lightLamp(s, p.id, "clay");
    const z = zaehlerOf(s);
    expect(z.brews).toBe(1);
    expect(z.probes).toBe(1);
    expect(z.theoriesStruck).toBe(1);
    const rows = statistik(s, 3);
    expect(rows.find((r) => r.label === "Seed")!.wert).toBe("TEST-1");
    expect(rows.find((r) => r.label === "Gebräue")!.wert).toBe("1");
    expect(rows.find((r) => r.label === "Seiten im Lehrbuch")!.wert).toBe("3");
    if (p) expect(z.lampsLit).toBe(1);
  });
});
