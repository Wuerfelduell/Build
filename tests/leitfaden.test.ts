import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { newRun, doBrew, advance, resolveNight } from "../src/game/run.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { naechsterSchritt, nachtVorschau } from "../src/game/leitfaden.ts";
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
});
