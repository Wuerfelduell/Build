import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { newRun, doBrew, advance, resolveNight } from "../src/game/run.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { naechsterSchritt, nachtVorschau } from "../src/game/leitfaden.ts";
import { nebenschritt } from "../src/game/nebenschritt.ts";
import { BALANCE } from "../src/game/balance.ts";

const content = loadContent();
const world = generateCheckedWorld("TEST-1").world;

describe("Leitfaden", () => {
  it("walks a new keeper from the door to the bench", () => {
    const s = newRun("TEST-1", content, { world });
    expect(naechsterSchritt(s, content, "dorf").id).toBe("werkstatt");
    expect(naechsterSchritt(s, content, "werkstatt").id).toBe("brauen");
    const m = world.materials.find((x) => x.ring === 0)!.id;
    doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay" });
    expect(["werkstatt", "brauen"]).not.toContain(naechsterSchritt(s, content, "werkstatt").id);
  });
  it("points at the lamps once night comes and no lamp burns", () => {
    const s = newRun("TEST-1", content, { world, ohneErbe: true });
    // A brew without a sign (a signed one would first point at the requests)
    for (const m of world.materials.filter((x) => x.ring === 0)) {
      const r = doBrew(s, { steps: [{ material: m.id, dose: 1, process: "none" }], vessel: "clay" });
      if (r.ok && !r.potion?.sign) break;
      s.potions = [];
    }
    advance(s, BALANCE.daySeconds * 0.6, null); // into dusk
    expect(naechsterSchritt(s, content, "werkstatt").id).toMatch(/^(laterne|laterne-brauen|frist)$/);
  });
  it("forecasts tonight's fog like resolveNight does (no lamps, no tongues)", () => {
    const s = newRun("TEST-1", content, { world, ohneErbe: true });
    const v = nachtVorschau(s);
    expect(v.delta).toBe(BALANCE.fogBase);
    const before = s.fog;
    resolveNight(s, null);
    expect(s.fog - before).toBe(v.delta);
  });
});

import { SOLID, findPath, fogDist, fogRadius, freieWege, makeLetzthof } from "../src/world/karte.ts";

describe("village fog keeps lanes open", () => {
  it("every lamp post and the gate can be reached even at the worst fog", () => {
    for (const seed of ["TEST-1", "PROBE-1", "LANE-7"]) {
      const k = makeLetzthof(seed, 12, 3);
      const kept = freieWege(k);
      const r = fogRadius(9);
      const ok = (t: number, x: number, y: number) => !SOLID.has(t) && (fogDist(k, x + 0.5, y + 0.5) <= r || kept.has(y * k.w + x));
      for (const sp of k.spots.filter((x) => x.kind === "laterne" || x.kind === "tor")) {
        expect(findPath(k, k.start, sp, ok).length, `${seed} ${sp.label}`).toBeGreaterThan(0);
      }
    }
  });
  it("co-op: gives the second keeper another place than the first, all through the first day", () => {
    const s = newRun("TEST-1", content, { world });
    const ids = new Set<string>();
    for (let i = 0; i < 12 && !s.lost; i++) {
      const erster = naechsterSchritt(s, content, "dorf"), zweiter = nebenschritt(s, content, erster);
      if (zweiter) { ids.add(zweiter.id); expect(zweiter.ort).not.toEqual(erster.ort); }
      if (zweiter?.id === "neben-gabe" && "person" in zweiter.ort!) (s.leute ??= {})[zweiter.ort.person] = { gaben: [25, 50, 75], tag: 0 };
      if (zweiter?.id === "neben-saat") s.beds.forEach((b) => { b.material ??= world.materials.find((m) => m.plant)!.id; b.nass = 1; });
      if (zweiter?.id === "neben-sammeln") for (const k in s.sources) { s.stock[k] = 9; s.sources[k] = 0; }
      if (zweiter?.id === "neben-reden" && "person" in zweiter.ort!) (s.leute ??= {})[zweiter.ort.person] = { tag: 1 };
      if (zweiter?.id === "neben-fragen") s.requests.find((r) => "person" in zweiter.ort! && r.villager === zweiter.ort.person)!.told = 9;
    }
    expect([...ids]).toContain("neben-saat");
    expect([...ids].join()).toMatch(/reden|fragen/);
  });
  it("sends a keeper with coins but no seed left to the Krämer", () => {
    const s = newRun("TEST-1", content, { world });
    // The note asks for something that grows (the first ring's note seldom does)
    s.zettel = { ...s.zettel!, materials: [world.materials.find((x) => x.plant && x.ring === 0)!.id, ...s.zettel!.materials.slice(1)] };
    doBrew(s, { steps: [{ material: s.world.materials.find((x) => x.ring === 0)!.id, dose: 1, process: "none" }], vessel: "clay" });
    s.potions = []; s.lamps = [];
    for (const x of s.world.materials) { s.stock[x.id] = x.plant ? 0 : 20; s.sources[x.id] = 0; }
    s.coins = 0;
    expect(naechsterSchritt(s, content, "werkstatt").kurz).not.toMatch(/^Kauf Saat/);
    s.coins = 200;
    expect(naechsterSchritt(s, content, "werkstatt")).toMatchObject({ id: "zettel-fehlt", ort: { platz: "kraemer" }, kurz: expect.stringMatching(/^Kauf Saat/) });
  });
});
