import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { TIMES, type TimeOfDay } from "../src/dorf/vocab.ts";
import { BALANCE } from "../src/game/balance.ts";
import { SECONDS_PER_MINUTE } from "../src/game/clock.ts";
import { nebelOf } from "../src/game/nebel.ts";
import { newRun, type RunState } from "../src/game/run.ts";
import { SZENEN, moeglicheSzenen, naechsteSzene, szeneGehoert, szenenStand, type Szene } from "../src/game/szenen.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";

const c = loadContent();
const start = newRun("TEST-1", c, { world: generateCheckedWorld("TEST-1").world });
const id = (slug: string) => "bewohner:" + slug;
const tag = BALANCE.daySeconds;
const stunde = 60 * SECONDS_PER_MINUTE;

function passend(x: Szene, zeit: TimeOfDay): RunState {
  const s = structuredClone(start);
  const w = x.wenn;
  const phase = BALANCE.phaseShares.slice(0, TIMES.indexOf(zeit)).reduce((a, b) => a + b, 0);
  s.time = ((w?.tagMin ?? 1) - 1 + phase + 0.01) * tag;
  s.ring = x.ring;
  s.weather = w?.wetter?.[0] ?? "clear";
  s.fog = w?.nebelMin ?? 0;
  if (w?.gewonnen) nebelOf(s).erinnert = true;
  if (w?.boss !== undefined) s.bossesBeaten = [w.boss];
  if (w?.geheimnis) s.secretsKnown = [id(w.geheimnis)];
  if (w?.faden) s.faeden = [w.faden];
  const wer = x.wer.map(id);
  s.villagers = c.villagers.filter(v => v.ring <= x.ring).map((v, house) => ({
    id: v.id, house, patience: v.patience,
    trust: w?.vertrauen && id(w.vertrauen.wer) === v.id ? w.vertrauen.min : v.trust,
    lost: false,
  }));
  for (const v of s.villagers.filter(v => !wer.includes(v.id)).slice(0, w?.verlorenMin ?? 0)) v.lost = true;
  return s;
}

// Sind mehrere Gespräche am gleichen Ort möglich, hören wir die anderen zuerst.
// Für jeden neuen Versuch am nächsten Tag bleiben Zeit, Ort und Besetzung gleich.
function auswaehlen(s: RunState, x: Szene) {
  const besucht = new Set<string>();
  while (true) {
    const wahl = naechsteSzene(s, c, x.ort, x.wer);
    if (!wahl || besucht.has(wahl.id)) throw new Error("Nicht erreichbar: " + x.id);
    if (wahl.id === x.id) return;
    besucht.add(wahl.id);
    szeneGehoert(s, c, wahl.id);
    s.time += tag;
  }
}

describe("Dorfszenen im Spiel", () => {
  it("jede Szene ist zu jeder angegebenen Zeit hörbar, Fortsetzungen erst nach den Vorgängern", () => {
    expect(SZENEN.length).toBeGreaterThan(0);
    for (const x of SZENEN) for (const zeit of x.zeit) {
      const s = passend(x, zeit);
      const offen = () => moeglicheSzenen(s, c, x.ort).some(y => y.id === x.id);
      if (x.nach.length) {
        expect(offen(), x.id).toBe(false);
        const kette: Szene[] = [];
        for (let vor = x.nach[0]; vor; vor = kette[0]!.nach[0]) {
          const teil = SZENEN.find(y => y.id === vor)!;
          expect(kette).not.toContain(teil);
          kette.unshift(teil);
        }
        for (const teil of kette) {
          const vorher = passend(teil, teil.zeit[0]!);
          vorher.time += (szenenStand(s)?.tag ?? 0) * tag;
          Object.assign(vorher, { szenen: szenenStand(s) });
          auswaehlen(vorher, teil);
          szeneGehoert(vorher, c, teil.id);
          Object.assign(s, { szenen: szenenStand(vorher) });
        }
        s.time += szenenStand(s)!.tag * tag;
      }
      expect(offen(), x.id + " " + zeit).toBe(true);
      auswaehlen(s, x);
      for (const fehlt of x.wer) {
        expect(naechsteSzene(s, c, x.ort, x.wer.filter(w => w !== fehlt))?.id).not.toBe(x.id);
      }
      const text = szeneGehoert(s, c, x.id);
      const stand = szenenStand(s)!;
      expect(stand.gehoert, x.id).toContain(x.id);
      if (x.spur) {
        const regie = x.zeilen.find(z => "regie" in z);
        expect(text, x.id).toBeTruthy();
        if (regie) expect(text).toBe(regie.regie);
        expect(stand.spuren, x.id).toContainEqual({ id: x.id, spur: x.spur, text });
      } else expect(text).toBeNull();
      s.time += tag;
      expect(offen(), x.id).toBe(false);
      expect(szeneGehoert(s, c, x.id)).toBeNull();
      expect(stand.gehoert.filter(y => y === x.id)).toHaveLength(1);
    }
  });
});

// Ein kleiner, kontrollierter Spielplan lässt die Regeln unabhängig von den Dialogen gegeneinander antreten.
describe("Auswahl und Verbuchung", () => {
  const schmied = "leonhard-eisele", wirtin = "gerlinde-haas", baeckerin = "kunigunde-pfister", mesner = "ambros-zehnder";
  const alle = [schmied, wirtin, baeckerin, mesner];
  const plan = (name: string, partner: string, extras: Partial<Szene> = {}): Szene => ({
    id: name, wer: [schmied, partner], ort: "schmiede", zeit: ["dawn", "day", "night"], ring: 0, nach: [],
    zeilen: [{ wer: schmied, text: "Wie?" }, { wer: partner, text: "So." }, { wer: schmied, text: "Gut!" }], ...extras,
  });
  const spur = schmied + "#die-schwelle";
  const reihe = [
    plan("anfang", wirtin, { spur }),
    plan("weiter", wirtin, { nach: ["anfang"] }),
    plan("sturm", baeckerin, { wenn: { wetter: ["storm"] } }),
    plan("selten", mesner), plan("oft", wirtin), plan("auch-oft", baeckerin),
    plan("alles", wirtin, { zeit: ["day"], ring: 3, wenn: {
      nebelMin: 4, nebelMax: 7, tagMin: 2, tagMax: 4, wetter: ["frost", "mist"], verlorenMin: 1,
      geheimnis: spur, faden: "brot", vertrauen: { wer: wirtin, min: 25 }, boss: 0,
    } }),
    plan("sieg", mesner, { wenn: { gewonnen: true } }),
  ];
  let regeln: typeof import("../src/game/szenen.ts");
  beforeAll(async () => {
    vi.resetModules();
    vi.doMock("../content/dorf/szenen.json", () => ({ default: reihe }));
    regeln = await import("../src/game/szenen.ts");
  });
  afterAll(() => {
    vi.doUnmock("../content/dorf/szenen.json");
    vi.resetModules();
  });
  const wahl = (s: RunState, wer = alle) => regeln.naechsteSzene(s, c, "schmiede", wer)?.id;
  const liste = (s: RunState) => regeln.moeglicheSzenen(s, c).map(x => x.id);

  it("schaltet Auswahl und Verbuchung zusammen aus und unterdrückt Szenen bei Niederlage", () => {
    const s = structuredClone(start);
    expect(liste({ ...s, lost: true })).toEqual([]);
    regeln.SZENEN_WERTE.an = false;
    try {
      expect(liste(s)).toEqual([]);
      expect(wahl(s)).toBeUndefined();
      regeln.szeneGehoert(s, c, "anfang");
      expect(s).toStrictEqual(start);
    } finally {
      regeln.SZENEN_WERTE.an = true;
    }
  });

  it("der Schalter sperrt Auswahl und Verbuchung", () => {
    const s = structuredClone(start);
    regeln.SZENEN_WERTE.an = false;
    try {
      expect(regeln.naechsteSzene(s, c, "schmiede", alle)).toBeNull();
      expect(regeln.szeneGehoert(s, c, "anfang")).toBeNull();
      expect(s).toStrictEqual(start);
    } finally {
      regeln.SZENEN_WERTE.an = true;
    }
  });

  it("liest alte Stände unverändert und wählt bei gleichem Seed auch nach Laden gleich", () => {
    const s = structuredClone(start);
    expect(szenenStand(s)).toBeUndefined();
    const neu = JSON.parse(JSON.stringify(s));
    const treffer = wahl(s);
    expect(liste(s).length).toBeGreaterThan(1);
    expect(liste(s)).toContain(treffer);
    expect(wahl(neu, alle.map(id).reverse())).toBe(treffer);
    expect(wahl(s)).toBe(treffer);
    expect(s).toStrictEqual(start);
    expect(regeln.moeglicheSzenen(s, c, "brunnen")).toEqual([]);
    expect(wahl(s, [schmied, schmied])).toBeUndefined();
  });

  it("nimmt nur aktive Anwesende und verbucht keine ungültige Szene", () => {
    const s = structuredClone(start);
    const v = s.villagers.find(v => v.id === id(schmied))!;
    expect(liste(s)).toContain("anfang");
    regeln.szeneGehoert(s, c, "unbekannt");
    regeln.szeneGehoert(s, c, "weiter");
    expect(s).toStrictEqual(start);
    v.lost = true;
    expect(liste(s)).toEqual([]);
    v.lost = false;
    v.wunde = { bis: 2 };
    expect(liste(s)).toEqual([]);
    delete v.wunde;
    s.ruf = { villager: v.id, tag: 1 };
    expect(liste(s)).toEqual([]);
    delete s.ruf;
    s.villagers = s.villagers.filter(x => x !== v);
    expect(liste(s)).toEqual([]);
    expect(regeln.szeneGehoert(s, c, "anfang")).toBeNull();
    expect(szenenStand(s)).toBeUndefined();
  });

  it("speichert den Hinweis ohne Enthüllung, Belohnung oder sonstige Veränderung", () => {
    const s = structuredClone(start);
    const text = regeln.szeneGehoert(s, c, "anfang");
    expect(text).toBeTruthy();
    expect(szenenStand(s)?.spuren).toEqual([{ id: "anfang", spur, text }]);
    expect(s).toStrictEqual({ ...start, szenen: szenenStand(s) });
    const geladen = JSON.parse(JSON.stringify(s));
    geladen.time += tag;
    expect(liste(geladen)).not.toContain("anfang");
    expect(liste(geladen)).toContain("weiter");
  });

  it("prüft alle Bedingungen zusammen, einschließlich Ring und Boss 0, Grenzen inklusive", () => {
    const s = passend(reihe.find(x => x.id === "alles")!, "day");
    expect(liste(s)).toContain("alles");
    for (const anders of [
      { ring: 2 }, { fog: 3 }, { fog: 8 }, { time: s.time - tag }, { time: s.time + 3 * tag },
      { time: tag }, { weather: "rain" as const }, { bossesBeaten: [1] }, { faeden: [] }, { secretsKnown: [] },
      { villagers: s.villagers.map(v => ({ ...v, lost: false })) },
      { villagers: s.villagers.map(v => v.id === id(wirtin) ? { ...v, trust: 24 } : v) },
    ]) expect(liste({ ...s, ...anders })).not.toContain("alles");
    s.fog = 7; s.time += 2 * tag; s.weather = "mist";
    expect(liste(s)).toContain("alles");
    expect(liste(s)).not.toContain("sieg");
    nebelOf(s).erinnert = true;
    expect(liste(s)).toContain("sieg");
  });

  it("bevorzugt Fortsetzungen vor Wetter und Wetter vor seltenen Paaren, begrenzt auf drei pro Tag", () => {
    const s = structuredClone(start);
    s.weather = "storm";
    s.time = 0.2 * tag;
    regeln.szeneGehoert(s, c, "anfang");
    s.time += stunde;
    expect(wahl(s)).toBe("weiter");
    regeln.szeneGehoert(s, c, "weiter");
    s.time += stunde;
    expect(wahl(s)).toBe("sturm");
    regeln.szeneGehoert(s, c, "sturm");
    s.time += stunde;
    expect(liste(s)).toEqual([]);
    regeln.szeneGehoert(s, c, "selten");
    expect(szenenStand(s)?.gehoert).toEqual(["anfang", "weiter", "sturm"]);
    s.time = tag;
    expect(wahl(s)).toBe("selten");
  });

  it("wartet auch über den Tageswechsel genau 60 Spielminuten", () => {
    const s = structuredClone(start);
    s.time = tag - stunde / 2;
    regeln.szeneGehoert(s, c, "anfang");
    s.time += stunde - 0.1;
    expect(wahl(s)).toBeUndefined();
    regeln.szeneGehoert(s, c, "weiter");
    s.time += 0.1;
    expect(wahl(s)).toBe("weiter");
  });
});
