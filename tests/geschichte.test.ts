import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { newRun } from "../src/game/run.ts";
import { BALANCE } from "../src/game/balance.ts";
import { nebelOf } from "../src/game/nebel.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { ENDEN, SEITEN, TRAEUME, blattGeben, geschichteOf, grenzBlatt, kampfBlatt, laternenBlatt, offeneSeiten, seiteText, traumDerNacht, verlustGrund, waehleEnde, werkstattBlatt, zielBlatt } from "../src/game/geschichte.ts";
import { reden, themen } from "../src/game/gespraech.ts";
import { DESTINATIONS } from "../src/dorf/vocab.ts";

const content = loadContent();
const world = generateCheckedWorld("TEST-1").world;
const fresh = () => newRun("TEST-1", content, { world, ohneErbe: true });
const nextDay = (s: ReturnType<typeof fresh>) => { s.time += BALANCE.daySeconds; };

describe("Geschichte des alten Meisters", () => {
  it("a page shows only from its ring on and after the pages it follows", () => {
    const s = fresh();
    for (const p of offeneSeiten(s, () => true)) {
      expect(p.ring).toBe(0);
      expect(p.after.every((a) => geschichteOf(s).seiten.includes(a))).toBe(true);
    }
    expect(offeneSeiten(s, () => true).some((p) => p.id === "r1-schreibfehler")).toBe(false);
  });
  it("the workshop gives one page a day, the first on day one", () => {
    const s = fresh();
    expect(werkstattBlatt(s)?.fund).toBe("werkstatt");
    expect(werkstattBlatt(s)).toBeNull();
    nextDay(s);
    expect(werkstattBlatt(s)).not.toBeNull();
  });
  it("every one of the 60 pages can be found in a run that reaches the border", () => {
    const s = fresh();
    s.ring = 3;
    nebelOf(s).grenze = "kompass";
    for (const v of content.villagers) if (!s.villagers.some((x) => x.id === v.id)) s.villagers.push({ ...s.villagers[0]!, id: v.id, lost: false });
    for (let d = 0; d < 40; d++) {
      werkstattBlatt(s); laternenBlatt(s); kampfBlatt(s); grenzBlatt(s);
      for (const dest of DESTINATIONS) zielBlatt(s, content, dest);
      for (const v of content.villagers) blattGeben(s, v.id);
      nextDay(s);
    }
    const missing = SEITEN.filter((p) => !geschichteOf(s).seiten.includes(p.id)).map((p) => p.id);
    expect(missing).toEqual([]);
  });
  it("a law page shows a true law of this world in place of {Gesetz}", () => {
    const s = fresh();
    s.ring = 3;
    for (let d = 0; d < 20; d++) { werkstattBlatt(s); nextDay(s); }
    const law = SEITEN.filter((p) => p.gesetz && geschichteOf(s).seiten.includes(p.id));
    expect(law.length).toBeGreaterThan(0);
    for (const p of law) {
      expect(seiteText(s, p)).not.toContain("{Gesetz}");
      const id = geschichteOf(s).gesetze[p.id];
      if (id) expect(s.world.laws.some((l) => l.id === id)).toBe(true);
    }
  });
  it("a person hands over their page in a talk only with enough trust", () => {
    const s = fresh();
    const p = SEITEN.find((x) => x.fund.startsWith("bewohner:") && x.ring === 0 && !x.after.length && s.villagers.some((v) => v.id === x.fund))!;
    const v = s.villagers.find((x) => x.id === p.fund)!;
    v.trust = BALANCE.geschichte.blattAb - 1;
    expect(themen(s, content, v.id).find((t) => t.id === "blatt")?.offen).toBe(false);
    v.trust = BALANCE.geschichte.blattAb;
    expect(themen(s, content, v.id).find((t) => t.id === "blatt")?.offen).toBe(true);
    reden(s, content, v.id, "blatt");
    expect(geschichteOf(s).seiten).toContain(p.id);
    expect(themen(s, content, v.id).find((t) => t.id === "blatt")).toBeUndefined();
  });
  it("a dream is asked once per night, needs its fog level and is never dreamt twice", () => {
    const s = fresh();
    const seen = new Set<string>();
    for (let n = 2; n < 60; n++) {
      const t = traumDerNacht(s, n, 9);
      expect(traumDerNacht(s, n, 9)?.id).toBe(t?.id);
      if (t) { expect(seen.has(t.id)).toBe(false); seen.add(t.id); expect(t.ring).toBe(0); }
    }
    expect(seen.size).toBe(TRAEUME.filter((t) => t.ring === 0).length);
    const low = fresh();
    for (let n = 2; n < 40; n++) { const t = traumDerNacht(low, n, 2); if (t) expect(t.nebelAb).toBeLessThanOrEqual(2 + Math.floor(n * BALANCE.geschichte.traumNaeher)); }
  });
  it("endings: the first fitting variant, the master's own ending with the verdict and 40 pages, always one", () => {
    const s = fresh();
    expect(waehleEnde(s, content, "sieg")?.id).toBe(ENDEN.sieg.find((e) => e.wenn?.verlorenMax === 0 && e.wenn.tageMax)?.id ?? expect.any(String));
    s.faeden = ["urteil"];
    geschichteOf(s).seiten = SEITEN.slice(0, 40).map((p) => p.id);
    expect(waehleEnde(s, content, "sieg")?.id).toBe("sieg-geschwister");
    const t = waehleEnde(s, content, "niederlage", verlustGrund(s));
    expect(t?.text).not.toMatch(/\{/);
    expect(verlustGrund(s)).toBe("nebel");
    for (const v of s.villagers) v.lost = true;
    expect(verlustGrund(s)).toBe("leer");
    expect(waehleEnde(s, content, "niederlage", "leer")?.id).toMatch(/^nl-/);
  });
});
