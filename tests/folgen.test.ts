// Injuries and lost houses after a missed request (src/game/folgen.ts): noticeable, mild, always mending
import { afterEach, describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { newRun, offerRequest, resolveNight, type Potion, type RunState } from "../src/game/run.ts";
import { reden, themen } from "../src/game/gespraech.ts";
import { brauchtHilfe, folgen, lohnVon } from "../src/game/folgen.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { BALANCE } from "../src/game/balance.ts";

const content = loadContent();
const world = generateCheckedWorld("TEST-1").world;
const F = BALANCE.folgen as { -readonly [K in keyof typeof BALANCE.folgen]: (typeof BALANCE.folgen)[K] extends boolean ? boolean : number };
const J = "bewohner:jost-imhof", K = "bewohner:kunigunde-pfister";
const req = (id: string) => content.requests.find((r) => r.id === id)!;
const vs = (s: RunState, id: string) => s.villagers.find((v) => v.id === id)!;
const nacht = (s: RunState) => { s.fog = 0; s.time = (Math.floor(s.time / 600) + 1) * 600; resolveNight(s, content); };
const neu = () => newRun("TEST-1", content, { world });
const thema = (s: RunState, id: string, t: string) => themen(s, content, id).find((x) => x.id === t);

afterEach(() => { F.an = true; });

describe("Verletzt", () => {
  it("the missed request injures the person, the report says how to help, and it heals by itself", () => {
    const s = neu();
    s.requests.push({ id: 9000, request: "das-kalte-knie", villager: K, symptom: "", day: 1, deadline: 1, status: "open", lines: [] });
    nacht(s);
    expect(vs(s, K).wunde).toBeDefined();
    expect(s.nacht!.verpasst!.some((t) => t.includes("Kunigunde") && t.includes("Verband"))).toBe(true);
    for (let i = 0; i < F.wundeNaechte; i++) nacht(s);
    expect(vs(s, K).wunde).toBeUndefined();
  });
  it("care for a few coins heals at once and earns trust; without coins it says what is missing", () => {
    const s = neu();
    folgen(s, content, req("das-kalte-knie"));
    s.coins = 0;
    expect(thema(s, K, "hilfe:pflege")).toMatchObject({ offen: false });
    expect(brauchtHilfe(s, vs(s, K))).toBe(false);
    s.coins = F.pflegeMuenzen;
    const vorher = vs(s, K).trust;
    expect(reden(s, content, K, "hilfe:pflege").kind).toBe("win");
    expect(s.coins).toBe(0);
    expect(vs(s, K).wunde).toBeUndefined();
    expect(vs(s, K).trust).toBe(Math.min(100, vorher + F.pflegeVertrauen));
    expect(thema(s, K, "hilfe:pflege")).toBeUndefined();
  });
  it("a healing bottle works without coins, but only once its sign is known", () => {
    const s = neu();
    folgen(s, content, req("das-kalte-knie"));
    s.coins = 0;
    s.potions.push({ ...s.lamps[0]!.fuel, id: 7000, effect: "mend", potency: 1 } as Potion);
    s.knownEffects = [];
    expect(thema(s, K, "hilfe:trank")).toBeUndefined();
    s.knownEffects = ["mend"];
    reden(s, content, K, "hilfe:trank");
    expect(vs(s, K).wunde).toBeUndefined();
    expect(s.potions.some((p) => p.id === 7000)).toBe(false);
  });
  it("the injured bring nothing new, but if everyone is hurt requests still come", () => {
    const s = neu();
    for (const v of s.villagers.slice(1)) if (s.villagers.indexOf(v) < s.villagers.length - F.gesundMin) v.wunde = { bis: 99 };
    for (let i = 0; i < 3; i++) { const ar = offerRequest(s, content); if (ar) expect(vs(s, ar.villager).wunde).toBeUndefined(); }
    const alle = neu();
    for (const v of alle.villagers) v.wunde = { bis: 99 };
    expect(offerRequest(alle, content)).not.toBeNull();
  });
});

describe("Ohne Dach", () => {
  it("pays part of the coins until the house stands; the keeper adds one part a day", () => {
    const s = neu();
    s.coins = 50;
    folgen(s, content, req("das-dach-auf-reisen"));
    const r = { ...req("das-dach-auf-reisen"), reward: { kind: "coin" as const, amount: 9 } };
    expect(lohnVon(vs(s, J), r)).toBe(Math.ceil(9 * F.ohneDachLohn));
    for (let i = 1; i <= F.bauStufen; i++) {
      expect(reden(s, content, J, "hilfe:bau").kind).toBe("win");
      if (i < F.bauStufen) { expect(vs(s, J).bau!.stufe).toBe(i); expect(thema(s, J, "hilfe:bau")).toMatchObject({ offen: false }); s.time += 600; }
    }
    expect(vs(s, J).bau).toBeUndefined();
    expect(s.coins).toBe(50 - F.bauStufen * F.bauMuenzen);
    expect(lohnVon(vs(s, J), r)).toBe(9);
  });
  it("the neighbours finish it without any help", () => {
    const s = neu();
    folgen(s, content, req("das-dach-auf-reisen"));
    for (let i = 0; i < F.nachbarnAlle * F.bauStufen; i++) nacht(s);
    expect(vs(s, J).bau).toBeUndefined();
  });
});

describe("Schalter und Daten", () => {
  it("off: nothing happens, and what was there is gone by morning", () => {
    const s = neu();
    folgen(s, content, req("das-dach-auf-reisen"));
    F.an = false;
    expect(folgen(s, content, req("das-kalte-knie"))).toEqual([]);
    nacht(s);
    expect(s.villagers.every((v) => !v.bau && !v.wunde)).toBe(true);
  });
  it("39 requests injure someone, 10 cost a house, and no run state but people changes", () => {
    expect(content.requests.filter((r) => r.ifIgnored.hurt)).toHaveLength(39);
    expect(content.requests.filter((r) => r.ifIgnored.house)).toHaveLength(10);
    for (const r of content.requests.filter((x) => x.ifIgnored.hurt || x.ifIgnored.house)) {
      const s = neu(), vorher = JSON.stringify({ ...s, villagers: 0 });
      folgen(s, content, r);
      expect(JSON.stringify({ ...s, villagers: 0 }), r.id).toBe(vorher);
    }
  });
});
