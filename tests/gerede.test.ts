// Talk of the village (src/game/gerede.ts): spreads by plain rules, can be traced and turned, never costs anything for good
import { afterEach, describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { BALANCE } from "../src/game/balance.ts";
import { sourceRefillOf } from "../src/game/ausbau.ts";
import {
  abend, artVon, geredeAbend, geredeKarten, geredeMorgen, geredeSehen, glaubt, sagen, themaText, vertraute, weiter, woher, worteUebrig, wortGesehen,
  tat, type Nachtlage, type Runde,
} from "../src/game/gerede.ts";
import { GEREDE_WERTE, THEMEN, istBrauch, redeNebel, redeStufe, redet, stufe, type ThemaId } from "../src/game/gerede-werte.ts";
import { beginne } from "../src/game/lauf.ts";
import { advance, deliver, newRun, resolveNight, sellPrice, type Potion, type RunState } from "../src/game/run.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";

const c = loadContent();
const world = generateCheckedWorld("TEST-1").world;
const W = GEREDE_WERTE as { an: boolean };
const neu = (seed = "TEST-1", tag = 4): RunState => { const s = newRun(seed, c, { world }); s.time += BALANCE.daySeconds * (tag - 1); return s; };
const STILL: Nachtlage = { knall: 0, gerufen: 0, hielten: 0, flackerten: 0, fort: 0, neu: 0, ring: false };
/** Everybody believes `w`. */
const alle = (s: RunState, t: ThemaId, w: number, leute = s.villagers.map((v) => v.id)): Runde => {
  const r: Runde = { seit: 1, anlass: "traum", quelle: leute[0]!, glaube: Object.fromEntries(leute.map((id) => [id, { w, bis: 99 }])), satt: {}, worte: [], gewusst: [] };
  s.gerede ??= { ab: 0, runden: {}, brauch: [], reif: {}, bekannt: [t], arten: [], wort: { tag: 0, n: 0 }, vorher: {} };
  s.gerede.runden[t] = r;
  if (!s.gerede.bekannt.includes(t)) s.gerede.bekannt.push(t);
  return r;
};
const flasche = (effect: string): Potion => ({ id: 900, name: "Probe", effect, potency: 1, form: "tincture", sides: [], tags: [], sign: "x", day: 1 } as unknown as Potion);

afterEach(() => { W.an = true; });

describe("Weitererzählen", () => {
  it("each way of telling does what it says", () => {
    expect([weiter("treu", -2), weiter("laut", -2), weiter("laut", 3), weiter("leise", -2), weiter("leise", 1), weiter("dreht", -2)]).toEqual([-2, -3, 3, -1, 0, 2]);
  });
  it("every world deals all four ways among its first people, and different worlds deal differently", () => {
    const start = c.villagers.filter((v) => v.ring === 0).map((v) => v.id);
    const arten = Array.from({ length: 8 }, (_, i) => start.map((id) => artVon(neu(`G-${i}`), c, id)).join());
    for (const a of arten) expect(new Set(a.split(",")).size).toBe(4);
    expect(new Set(arten).size).toBeGreaterThan(4);
  });
  it("at dusk each tells the closest one who does not think so yet, nobody hears it twice, no tales to an enemy", () => {
    const s = neu(), [a] = s.villagers.map((v) => v.id);
    alle(s, "brunnen", -2, [a!]);
    const v = c.villagers.find((x) => x.id === a)!;
    expect(v.bonds.filter((b) => b.kind === "feud").some((b) => vertraute(s, v).includes(b.to))).toBe(false);
    const w = abend(s, c, "brunnen");
    if (weiter(artVon(s, c, a!), -2)) expect(w[0]).toMatchObject({ von: a, an: vertraute(s, v)[0] });
    for (let i = 0; i < 4; i++) { const x = abend(s, c, "brunnen"); expect(new Set(x.map((y) => y.an)).size).toBe(x.length); geredeAbend(s, c); s.time += 600; }
  });
  it("fear and courage of the same strength cancel out", () => {
    const s = neu(), id = s.villagers[0]!.id;
    alle(s, "glocke", -2, [id]);
    s.villagers[0]!.trust = 30;
    expect(sagen(s, c, id, "glocke", 1).kind).toBe("win");
    expect(glaubt(s, "glocke", id)).toBe(0);
    expect(s.gerede!.runden.glocke).toBeUndefined();
  });
  it("the clock tells it at dusk, and the forecast was right", () => {
    const s = neu();
    alle(s, "pfade", 2, s.villagers.slice(0, 3).map((v) => v.id));
    const vorher = abend(s, c, "pfade");
    advance(s, BALANCE.daySeconds * 0.6, c);
    expect(s.gerede!.runden.pfade!.worte).toEqual(vorher);
    expect(vorher.length).toBeGreaterThan(0);
  });
});

describe("Nichts bleibt für immer schlecht", () => {
  it("every fear dies down by itself, whatever the world", () => {
    for (let i = 0; i < 12; i++) for (const t of THEMEN) {
      const s = neu(`ENDE-${i}`);
      alle(s, t, -2, [s.villagers[i % s.villagers.length]!.id]);
      for (const g of Object.values(s.gerede!.runden[t]!.glaube)) g.bis = 9;
      (s.gerede!.runden[t] as { seit: number }).seit = 4;
      s.gerede!.ab = 99;
      let tage = 0;
      while (s.gerede!.runden[t] && tage < 40) { geredeAbend(s, c); s.time += 600; geredeMorgen(s, c, STILL); tage++; }
      expect(tage, `${t} in ENDE-${i}`).toBeLessThanOrEqual(GEREDE_WERTE.neuigkeit + GEREDE_WERTE.haelt + 1);
    }
  });
  it("full fear leaves something at the well, at the Krämer and in the garden", () => {
    const s = neu();
    for (const t of THEMEN) alle(s, t, -3);
    expect(sourceRefillOf(s)).toBeGreaterThanOrEqual(1);
    for (const e of [null, "mend"]) expect(sellPrice(flasche(e as string), s)).toBeGreaterThanOrEqual(1);
    expect(BALANCE.harvest + redet(s, "beete", "ernte")).toBeGreaterThan(1);
    expect(redet(s, "flaschen", "lohn")).toBeGreaterThan(-0.5);
  });
  it("fear of the lamps never costs a house or the run", () => {
    for (let fog = 0; fog < BALANCE.fogLossLevel; fog++) {
      const lauf = (mitAngst: boolean) => {
        const s = neu("TEST-1", 3);
        s.lamps = [];
        s.fog = fog;
        s.housesLost = Math.max(0, Math.floor(fog / BALANCE.fogLevelsPerHouse) - 1);
        if (mitAngst) alle(s, "laternen", -3);
        s.time = 600 * 3;
        resolveNight(s, c);
        return s;
      };
      const ohne = lauf(false), mit = lauf(true);
      expect(mit.housesLost, `Nebel ${fog}`).toBe(ohne.housesLost);
      expect(mit.lost).toBe(ohne.lost);
      expect(mit.fog - ohne.fog).toBeLessThanOrEqual(1);
    }
  });
  it("courage at the lamps pushes the fog back, and the report says why", () => {
    const s = neu("TEST-1", 3);
    s.lamps = []; s.fog = 5; s.housesLost = 1;
    alle(s, "laternen", 3);
    s.time = 600 * 3;
    resolveNight(s, c);
    expect(s.nacht!.teile.some((x) => x.n === -1 && x.text.includes("Zaun"))).toBe(true);
  });
});

describe("Der Meister redet mit", () => {
  it("a word weighs as much as they trust the keeper, and there are only so many a day", () => {
    const s = neu(), [a, b, d] = s.villagers;
    alle(s, "zuviel", -1, [d!.id]);
    a!.trust = -5; b!.trust = 60;
    expect(sagen(s, c, a!.id, "zuviel", 1).kind).toBe("info");
    expect(worteUebrig(s)).toBe(GEREDE_WERTE.worteProTag);
    sagen(s, c, b!.id, "zuviel", 1);
    expect(glaubt(s, "zuviel", b!.id)).toBe(3);
    d!.trust = 10;
    sagen(s, c, d!.id, "zuviel", 1);
    expect(worteUebrig(s)).toBe(0);
    expect(sagen(s, c, b!.id, "zuviel", -1).kind).toBe("info");
    s.time += 600;
    expect(worteUebrig(s)).toBe(GEREDE_WERTE.worteProTag);
  });
  it("a bottle whose sign is known proves it, also to someone who trusts little, and is used up", () => {
    const s = neu(), v = s.villagers[0]!, e = themaText("brunnen").beweis[0]!, p = flasche(e);
    alle(s, "brunnen", -3, [v.id]);
    v.trust = -50;
    s.potions = [p];
    s.knownEffects = [];
    sagen(s, c, v.id, "brunnen", 1, p);
    expect(s.potions).toHaveLength(1);
    s.knownEffects = [e];
    sagen(s, c, v.id, "brunnen", 1, p);
    expect(s.potions).toHaveLength(0);
    expect(glaubt(s, "brunnen", v.id)).toBe(0);
  });
  it("asking leads from mouth to mouth back to where it began, and shows how people tell things", () => {
    const s = neu("SPUR", 4), quelle = s.villagers.map((v) => v.id).find((id) => artVon(s, c, id) === "laut")!;
    alle(s, "meister", -2, [quelle]);
    geredeAbend(s, c);
    const w = s.gerede!.runden.meister!.worte[0]!;
    expect(woher(s, c, w.an, "meister").zeilen.join()).toContain(c.villagers.find((v) => v.id === quelle)!.name.split(" ")[0]);
    expect(s.gerede!.arten).toEqual([]);
    expect(woher(s, c, quelle, "meister").zeilen.join()).toContain("Hier hat es angefangen");
    expect(s.gerede!.arten).toEqual([quelle]);
  });
  it("watching does the same as asking", () => {
    const s = neu("SPUR", 4), quelle = s.villagers.map((v) => v.id).find((id) => artVon(s, c, id) === "dreht")!;
    alle(s, "meister", -2, [quelle]);
    geredeAbend(s, c);
    geredeSehen(s, c, quelle);
    expect(wortGesehen(s, c, "meister", s.gerede!.runden.meister!.worte[0]!).join()).toContain("um");
    expect(wortGesehen(s, c, "meister", s.gerede!.runden.meister!.worte[0]!)).toEqual([]);
  });
  it("full courage for some nights becomes a custom that stays and keeps the fear out", () => {
    const s = neu();
    alle(s, "pfade", 3);
    s.gerede!.ab = 99;
    for (let i = 0; i < GEREDE_WERTE.brauchNaechte; i++) { s.time += 600; geredeMorgen(s, c, STILL); }
    expect(istBrauch(s, "pfade")).toBe(true);
    delete s.gerede!.runden.pfade;
    expect(redeStufe(s, "pfade")).toBe(0);
    expect(stufe(s, "pfade")).toBe(1);
    alle(s, "pfade", -3);
    expect(redet(s, "pfade", "leben")).toBeGreaterThan(0);
    s.gerede!.brauch.push("laternen");
    expect([3, 4, 5, 6].map((d) => redeNebel(s, d))).toEqual([-1, 0, 0, -1]);
  });
});

describe("Taten reden mit", () => {
  it("helping somebody turns what they say about the subject behind their trouble, and costs no word", () => {
    const s = neu(), r = c.requests.find((x) => x.domain === "water" && !x.journey && !x.constraints.length)!, v = s.villagers[0]!;
    alle(s, "brunnen", -2, [v.id, s.villagers[1]!.id]);
    s.requests = [{ id: 77, request: r.id, villager: v.id, symptom: "", day: 4, deadline: null, status: "open", lines: [] }];
    s.potions = [{ ...flasche(r.needs.anyOf[0]!), potency: 5, form: r.needs.form?.[0] ?? "tincture" }];
    const d = deliver(s, c, 77, 900);
    expect(d.ok).toBe(true);
    expect(d.zeilen!.at(-1)).toContain("Brunnen");
    expect(glaubt(s, "brunnen", v.id)).toBe(0);
    expect(worteUebrig(s)).toBe(GEREDE_WERTE.worteProTag);
  });
  it("a deed nobody talks about yet starts the talk one of the next mornings, with the one who saw it", () => {
    const s = neu(), v = s.villagers[2]!;
    expect(tat(s, c, "geholfen", "kraemer", 1, v.id)).toBeNull();
    s.time += 600;
    geredeMorgen(s, c, STILL);
    expect(s.gerede!.runden.kraemer).toMatchObject({ anlass: "geholfen", quelle: v.id });
    expect(s.gerede!.taten).toEqual([]);
    // Too old: nobody remembers
    const t = neu();
    tat(t, c, "geholfen", "kraemer", 1, v.id);
    t.time += 600 * (GEREDE_WERTE.tatTage + 1);
    geredeMorgen(t, c, STILL);
    expect(t.gerede!.runden.kraemer?.anlass).not.toBe("geholfen");
  });
  it("who is let down speaks with fear, and says it was seen, not heard", () => {
    const s = neu(), v = s.villagers[0]!;
    alle(s, "glocke", 1, [v.id]);
    tat(s, c, "versaeumt", "glocke", -1, v.id);
    expect(glaubt(s, "glocke", v.id)).toBe(-1);
    expect(woher(s, c, v.id, "glocke").zeilen.join()).not.toContain("Jemand");
  });
  it("a run with circumstances begins with what they are about", () => {
    const s = neu("UMSTAND");
    beginne(s, c, { umstaende: ["regenzeit"], stufe: 0 });
    geredeMorgen(s, c, STILL);
    expect(s.gerede!.bekannt).toEqual(["brunnen"]);
  });
  it("switched off, a deed leaves nothing behind", () => {
    const s = neu();
    W.an = false;
    tat(s, c, "ort", "pfade", 1);
    expect(s.gerede).toBeUndefined();
  });
});

describe("Schalter, alte Stände, Texte", () => {
  it("switched off, nothing starts, shows or works", () => {
    const s = neu();
    alle(s, "laternen", -3);
    W.an = false;
    expect(geredeKarten(s)).toEqual([]);
    expect(redeNebel(s, 1)).toBe(0);
    expect(redet(s, "laternen", "leben")).toBe(0);
    expect(geredeMorgen(s, c, { ...STILL, knall: 1 })).toEqual([]);
  });
  it("a save without it goes on, and a run survives saving", () => {
    const s = neu();
    delete s.gerede;
    expect(redet(s, "brunnen", "brunnen")).toBe(0);
    geredeAbend(s, c);
    for (let i = 0; i < 6; i++) { s.fog = 0; advance(s, 600, c); }
    expect(s.gerede!.bekannt.length).toBeGreaterThan(0);
    const t = JSON.parse(JSON.stringify(s)) as RunState;
    s.fog = t.fog = 0;
    advance(s, 600, c); advance(t, 600, c);
    expect(t.gerede).toEqual(s.gerede);
  });
  it("a first run hears nothing of it during its introduction", () => {
    const s = newRun("TEST-1", c, { world, neuling: true });
    for (let i = 0; i < 3; i++) { s.fog = 0; advance(s, 600, c); }
    expect(s.gerede?.bekannt ?? []).toEqual([]);
  });
  it("every subject has three sentences a side and says what each step does", () => {
    for (const t of THEMEN) {
      const x = themaText(t);
      expect([x.angst.length, x.mut.length, x.beweis.length]).toEqual([3, 3, 3]);
      for (const k of ["-2", "-1", "1", "2"]) expect(x.wirkt[k]).toBeTruthy();
      expect(JSON.stringify(x)).not.toMatch(/\bIhnen\b|—|–/);
    }
  });
});
