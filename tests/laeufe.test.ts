// Umstände, Prüfungen and the Chronik (docs/LAEUFE.md). Whether every kind of run can be won is played by `npm run laeufe`.
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { FARBEN, SIEGEL_ALLE, ZWEI_AB, abrechnen, ladeChronik, leereChronik, naechstes, pruefungOffen, speichereChronik, zweiOffen } from "../src/game/chronik.ts";
import { anbieten, beginne, wahlOffen, zielStand } from "../src/game/lauf.ts";
import { lampenNoetig, nebelOf } from "../src/game/nebel.ts";
import { advance, buyNachschub, nachschub, nachschubRest, newRun, type RunState } from "../src/game/run.ts";
import { zaehlerOf } from "../src/game/statistik.ts";
import { GRENZEN, LAEUFE, NACHSCHUB, PRUEFUNGEN, UMSTAENDE, maxOffenOf, mitGrenze, passenZusammen, reifTage, stufeOf, umstand, wesenLeben, wetterListe, wirksameLaternen } from "../src/game/umstand.ts";

const content = loadContent();
const { world } = generateCheckedWorld("LAUF-1");
const neu = () => newRun("LAUF-1", content, { world });
const lauf = (umstaende: string[] = [], stufe = 0): RunState => { const s = neu(); beginne(s, content, { umstaende, stufe }); return s; };
const ohneLauf = (s: RunState) => { const { lauf: _, ...rest } = structuredClone({ ...s, world: null }) as unknown as Record<string, unknown>; return rest; };

describe("Umstände and Prüfungen", () => {
  it("a run without any plays exactly like the plain game", () => {
    const a = neu(), b = lauf();
    expect(ohneLauf(b)).toEqual(ohneLauf(a));
    for (const s of [a, b]) advance(s, 5 * 1440, content);
    expect(ohneLauf(b)).toEqual(ohneLauf(a));
    expect(nachschub(b)).toEqual([]);
  });

  it("while the choice is open nothing has changed", () => {
    const s = neu();
    wahlOffen(s, anbieten("LAUF-1"));
    expect(ohneLauf(s)).toEqual(ohneLauf(neu()));
  });

  it("never touches the world, and no mix goes below the limits", () => {
    const vorher = JSON.stringify(world);
    const ids = UMSTAENDE.map((u) => u.id);
    const mixe = [...ids.map((a) => [a]), ...ids.flatMap((a, i) => ids.slice(i + 1).filter((b) => passenZusammen(a, b)).map((b) => [a, b]))];
    for (const m of mixe) for (const stufe of [0, PRUEFUNGEN.length]) {
      const s = lauf(m, stufe), wo = `${m.join("+")} ${stufe}`;
      expect(s.lauf!.umstaende, wo).toEqual(m);
      expect(mitGrenze(s, 3, "laternenNaechte"), wo).toBeGreaterThanOrEqual(GRENZEN.laternenNaechte);
      expect(maxOffenOf(s), wo).toBeGreaterThanOrEqual(GRENZEN.maxOffen);
      expect(reifTage(s), wo).toBeGreaterThanOrEqual(1);
      expect(s.coins, wo).toBeGreaterThanOrEqual(0);
      expect(s.fog, wo).toBeLessThanOrEqual(5); // lost at 10; the house that stands in it is empty (beginne)
      for (const x of world.materials.filter((x) => x.ring === 0)) expect(s.stock[x.id], wo).toBeGreaterThanOrEqual(GRENZEN.vorrat);
      // Fuel that does not grow must be on sale when more is asked
      expect(nachschub(s).length, wo).toBeGreaterThan(0);
    }
    expect(JSON.stringify(world)).toBe(vorher);
  });

  it("every circumstance has a good and a hard side, and those that exclude each other say so both ways", () => {
    for (const u of UMSTAENDE) {
      expect(u.gut && u.schwer && u.text).toBeTruthy();
      for (const x of u.nichtMit ?? []) { expect(umstand(x)?.nichtMit).toContain(u.id); expect(passenZusammen(u.id, x)).toBe(false); }
    }
    expect(lauf(["tueren", "stille"]).lauf!.umstaende).toEqual(["tueren"]);
    expect(lauf(["gibtsnicht"]).lauf!.umstaende).toEqual([]);
    expect(stufeOf(lauf([], 99))).toBe(PRUEFUNGEN.length);
  });

  it("weather comes from the list of the circumstance", () => {
    const s = lauf(["frostjahr"]), erlaubt = new Set(wetterListe(s));
    let frost = 0;
    for (let i = 0; i < 12 && !s.lost; i++) { advance(s, 1440, content); s.fog = 0; if (s.weather === "frost") frost++; expect(erlaubt.has(s.weather)).toBe(true); }
    expect(frost).toBeGreaterThan(3);
    expect(wetterListe(lauf())).toBeNull();
  });

  it("each Prüfung adds its rule to those before", () => {
    const v = (n: number) => lauf([], n);
    expect(wesenLeben(v(2))).toBe(1);
    expect(wesenLeben(v(3))).toBe(1.25);
    expect(wirksameLaternen(v(3), 2, 3)).toBe(5);
    expect(wirksameLaternen(v(4), 2, 3)).toBe(4);
    expect(mitGrenze(v(5), 3, "laternenNaechte")).toBe(2);
    expect(lampenNoetig(1, v(6))).toBe(lampenNoetig(1) + 1);
  });

  it("the Krämer sells a few plain ingredients a day in a special run", () => {
    const s = lauf(["garten"]), m = nachschub(s)[0]!, preis = NACHSCHUB.preis[m.rarity], da = s.stock[m.id] ?? 0;
    s.coins = 1000;
    for (let i = 0; i < NACHSCHUB.proTag; i++) expect(buyNachschub(s, m.id)).toBe(true);
    expect(buyNachschub(s, m.id)).toBe(false);
    expect(s.stock[m.id]).toBe(da + NACHSCHUB.proTag);
    expect(s.coins).toBe(1000 - NACHSCHUB.proTag * preis);
    advance(s, 1440, content);
    expect(nachschubRest(s)).toBe(NACHSCHUB.proTag);
  });
});

describe("what a new world offers", () => {
  it("three different ones, the same for the same seed, never those of the last run", () => {
    for (let i = 0; i < 40; i++) {
      const a = anbieten(`W-${i}`, () => 0, ["garten", "auge"]);
      expect(new Set(a).size).toBe(LAEUFE.angebot);
      expect(a).toEqual(anbieten(`W-${i}`, () => 0, ["garten", "auge"]));
      expect(a).not.toContain("garten");
      expect(a).not.toContain("auge");
    }
  });
  it("prefers what has few seals", () => {
    const fertig = (id: string) => (["regenzeit", "kontor"].includes(id) ? 0 : 3);
    for (let i = 0; i < 10; i++) expect(anbieten(`W-${i}`, fertig)).toEqual(expect.arrayContaining(["regenzeit", "kontor"]));
  });
});

describe("the Chronik", () => {
  it("a side goal counts at once, a win once, and both open things", () => {
    const c = leereChronik(), s = lauf(["wanderjahr"], 0);
    expect(abrechnen(c, s)).toEqual({ siegel: [], offen: [] });
    zaehlerOf(s).journeys = 6;
    expect(abrechnen(c, s).siegel).toEqual(["wanderjahr:ziel"]);
    nebelOf(s).erinnert = true;
    const n = abrechnen(c, s);
    expect(n.siegel).toEqual(["wanderjahr:sieg"]);
    expect(n.offen[0]).toContain(PRUEFUNGEN[0]!.name);
    expect(pruefungOffen(c)).toBe(1);
    expect(abrechnen(c, s)).toEqual({ siegel: [], offen: [] });
    expect(c).toMatchObject({ laeufe: 1, siege: 1 });
    expect(s.erworben).toEqual(["wanderjahr:ziel", "wanderjahr:sieg"]);
    expect(c.welten).toHaveLength(1);
  });

  it("a hard win gives the third seal and those of all Prüfungen up to it; a loss opens nothing", () => {
    const c = leereChronik(), s = lauf(["stille"], LAEUFE.hartAb);
    nebelOf(s).erinnert = true;
    abrechnen(c, s);
    expect(c.siegel).toEqual(["stille:sieg", "stille:hart", "stufe:1", "stufe:2", "stufe:3"]);
    const d = leereChronik(), v = lauf(["stille"], 1);
    v.lost = true;
    expect(abrechnen(d, v)).toEqual({ siegel: [], offen: [] });
    expect(d).toMatchObject({ laeufe: 1, siege: 0, hoechste: -1 });
    expect(pruefungOffen(d)).toBe(0);
  });

  it("a goal with a last day is over after it, and one reached in time stays", () => {
    const u = umstand("belagerung")!, s = lauf(["belagerung"]);
    expect(zielStand(s, u)).toMatchObject({ fertig: false, vorbei: false });
    s.fog = 0;
    abrechnen(leereChronik(), s);
    s.fog = 3; s.time += 20 * 1440;
    expect(zielStand(s, u)).toMatchObject({ fertig: true, vorbei: false });
    const zu = lauf(["belagerung"]);
    zu.time += 20 * 1440; zu.fog = 0;
    expect(zielStand(zu, u)).toMatchObject({ fertig: false, vorbei: true });
  });

  it("every seal can be earned, and the last colour needs fewer than all", () => {
    const c = leereChronik();
    for (const u of UMSTAENDE) {
      const s = lauf([u.id], PRUEFUNGEN.length);
      s.ziele = [u.id];
      nebelOf(s).erinnert = true;
      abrechnen(c, s);
    }
    expect(new Set(c.siegel).size).toBe(SIEGEL_ALLE);
    expect(naechstes(c)).toBeNull();
    expect(FARBEN.at(-1)!.ab).toBeLessThan(SIEGEL_ALLE);
    expect(zweiOffen({ ...c, siegel: c.siegel.slice(0, ZWEI_AB - 1) })).toBe(false);
  });

  it("is read back as written, and a broken or missing one starts empty", () => {
    const m = new Map<string, string>(), st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(ladeChronik(st)).toEqual(leereChronik());
    const c = { ...leereChronik(), siegel: ["auge:ziel"], laeufe: 2 };
    speichereChronik(c, st);
    expect(ladeChronik(st)).toEqual(c);
    m.set([...m.keys()][0]!, "{kaputt");
    expect(ladeChronik(st)).toEqual(leereChronik());
  });
});
