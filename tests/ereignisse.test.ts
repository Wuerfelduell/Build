import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { EFFECTS, TIMES } from "../src/dorf/vocab.ts";
import { BALANCE } from "../src/game/balance.ts";
import { EREIGNISSE, angebote, antworten, danebenGegriffen, entscheide, ereignisMorgen, offenesEreignis, pruefeEreignis, type Ereignis } from "../src/game/ereignisse.ts";
import { nebelOf } from "../src/game/nebel.ts";
import { day, newRun, phase, resolveNight, settle, type RunState } from "../src/game/run.ts";
import { loadRun, saveRun } from "../src/game/save.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";

const c = loadContent();
const { world } = generateCheckedWorld("TEST-1");
const start = newRun("TEST-1", c, { world });
const voll = structuredClone(start);
voll.ring = 3;
settle(voll, c);
voll.requests = [];
voll.lamps = [];
voll.secretsKnown = c.villagers.flatMap(v => v.secrets.map(g => v.id + "#" + g.id));
voll.potions = EFFECTS.map(effect => ({ ...start.lamps[0]!.fuel, id: voll.nextId++, effect }));
voll.coins = 100;
for (const v of voll.villagers) v.trust = 100;
// Die Welt ist unveränderlich. Für die Matrix reichen unabhängige Kopien der Laufdaten.
function kopie(s: RunState): RunState {
  const { world, ...rest } = s;
  return { world, ...structuredClone(rest) };
}
const tag = (s: RunState, d: number, zeit: string = "dawn") => {
  const i = TIMES.findIndex(x => x === zeit);
  const bis = BALANCE.phaseShares.slice(0, i).reduce((a, b) => a + b, 0);
  s.time = (d - 1 + bis + BALANCE.phaseShares[i]! / 2) * BALANCE.daySeconds;
};
function geladen(s: RunState) {
  let roh = "";
  expect(saveRun(s, { setItem: (_, t) => { roh = t; } })).toBe(true);
  return loadRun({ getItem: () => roh })!;
}
// Der gespeicherte offene Dialog isoliert die Entscheidung von der zufälligen Auswahl.
function offen(e: Ereignis, fog = 0) {
  const s = kopie(voll);
  tag(s, 12, e.zeit);
  s.fog = fog;
  s.housesLost = Math.max(0, Math.floor(fog / BALANCE.fogLevelsPerHouse) - 1);
  return Object.assign(s, { ereignisse: { ab: 2, offen: e.id, entschieden: {}, faellig: [] } });
}
const finde = (id: string) => EREIGNISSE.find(e => e.id === id)!;
function nacht(s: RunState) {
  const t = kopie(s);
  tag(t, day(t) + 1);
  resolveNight(t, null);
  return [t.housesLost, Number(t.lost)];
}
function grenzen(s: RunState, vorher: number, haeuser: number) {
  expect(s.coins).toBeGreaterThanOrEqual(0);
  expect(s.villagers.every(v => Math.abs(v.trust) <= 100 && !v.lost)).toBe(true);
  expect(s.fog).toBeGreaterThanOrEqual(0);
  expect(s.fog).toBeLessThanOrEqual(vorher >= 7 ? vorher : vorher + 1);
  if (s.fog > vorher) expect(Math.floor(s.fog / BALANCE.fogLevelsPerHouse) - 1).toBeLessThanOrEqual(haeuser);
}

describe("Dorfereignisse", () => {
  it("prüft jede Wahl bei leerer Kasse und setzt jede erfüllbare Wahl samt Morgenfolge genau einmal um", () => {
    for (const e of EREIGNISSE) {
      const arm = offen(e);
      arm.coins = 0;
      arm.secretsKnown = [];
      arm.potions = [];
      for (const v of arm.villagers) v.trust = -100;
      const optionen = antworten(arm, c, e);
      expect(optionen, e.id).toHaveLength(e.wahl.length);
      expect(optionen.some(x => x.offen), e.id).toBe(true);
      for (const { wahl: w, offen: frei, warum } of optionen) {
        const a = kopie(arm);
        expect(entscheide(a, c, w.id).ok).toBe(frei);
        if (!frei) {
          expect(warum).toBeTruthy();
          expect(JSON.stringify(a)).toBe(JSON.stringify(arm));
        }
        grenzen(a, 0, 0);
        const s = offen(e);
        const p = s.potions.find(x => x.effect === w.braucht?.wirkung);
        const r = entscheide(s, c, w.id, p?.id);
        expect(r.ok, e.id + "/" + w.id).toBe(true);
        expect(r.text).toBe(w.ergebnis);
        expect(s.log.at(-1)!.text).toContain(w.ergebnis);
        expect(s.potions.map(x => x.id)).toEqual(voll.potions.filter(x => x.id !== p?.id).map(x => x.id));
        expect(entscheide(s, c, w.id).ok).toBe(false);
        expect(ereignisMorgen(s, c)).toEqual([]);
        tag(s, 12 + (w.spaeter?.tage ?? 4));
        const morgens = w.spaeter ? geladen(s) : s;
        const spaet = ereignisMorgen(morgens, c);
        expect(spaet.length).toBe(w.spaeter ? 1 : 0);
        if (w.spaeter) expect(spaet[0]!.startsWith(w.spaeter.text)).toBe(true);
        expect(ereignisMorgen(morgens, c)).toEqual([]);
        for (const [k, n] of Object.entries(voll.stock)) expect(morgens.stock[k]).toBeGreaterThanOrEqual(n);
        expect(morgens.vessels).toEqual(voll.vessels);
      }
    }
  });

  it("hält die Grenzen bei 0…9, ohne ein weiteres Haus oder den Lauf in der nächsten Nacht zu verlieren", () => {
    for (let fog = 0; fog < BALANCE.fogLossLevel; fog++) {
      for (const e of EREIGNISSE) for (const w of e.wahl) {
        const s = offen(e, fog);
        const vorher = w.wirkt.some(f => "nebel" in f) ? kopie(s) : s;
        expect(entscheide(s, c, w.id).ok).toBe(true);
        grenzen(s, fog, vorher.housesLost);
        // Nur geänderter Nebel kann die Hausprüfung beeinflussen.
        if (s.fog !== fog) {
          const alt = nacht(vorher);
          nacht(s).forEach((n, i) => expect(n, e.id).toBeLessThanOrEqual(alt[i]!));
        }
        if (w.spaeter) {
          tag(s, day(s) + w.spaeter.tage);
          s.fog = fog;
          s.coins = 0;
          const davor = kopie(s);
          ereignisMorgen(s, c);
          grenzen(s, fog, davor.housesLost);
          if (s.fog !== fog) {
            const alt = nacht(davor);
            nacht(s).forEach((n, i) => expect(n, e.id).toBeLessThanOrEqual(alt[i]!));
          }
        }
      }
    }
  });

  it("berücksichtigt den Nachtzuwachs einschließlich Rufen und Zungen", () => {
    for (const [fog, rufe, zunge, nachher] of [[0, 0, 0, 1], [1, 1, 0, 1], [1, 0, 1, 1], [2, 0, 0, 2], [3, 0, 0, 3]] as const) {
      const s = offen(finde("die-fracht-im-schnee"), fog);
      s.fogCalls = rufe;
      if (zunge) nebelOf(s).zungen.push({ id: 90, ort: "brunnen", day: day(s), effect: "mend", potency: 1 });
      expect(entscheide(s, c, "ziehen").ok).toBe(true);
      expect(s.fog).toBe(nachher);
    }
  });

  it("lässt bei einer fälligen Morgenfolge die aktuelle Hausgrenze und den Sieg gelten", () => {
    for (const [fog, sieg, ziel] of [[0, false, 1], [2, false, 2], [3, false, 3], [0, true, 0]] as const) {
      const s = offen(finde("der-wischlappen"));
      expect(entscheide(s, c, "abwarten").ok).toBe(true);
      tag(s, 13);
      s.fog = fog;
      nebelOf(s).erinnert = sieg;
      expect(ereignisMorgen(s, c)).toHaveLength(1);
      expect(s.fog).toBe(ziel);
      expect(ereignisMorgen(s, c)).toEqual([]);
    }
  });

  it("rechnet auslaufende Anliegen mit und lässt bei ausreichendem Licht einen Anstieg zu", () => {
    const s = offen(finde("die-fracht-im-schnee"), 1);
    s.requests = [{ ...start.requests[0]!, deadline: day(s) }];
    expect(entscheide(s, c, "ziehen").ok).toBe(true);
    expect(s.fog).toBe(1);
    const t = offen(finde("die-fracht-im-schnee"), 2);
    t.ring = 0;
    t.lamps = structuredClone(start.lamps);
    const vorher = kopie(t);
    expect(entscheide(t, c, "ziehen").ok).toBe(true);
    expect(t.fog).toBe(3);
    expect(nacht(t)).toEqual(nacht(vorher));
  });

  it("trennt Spuren von Wissen und zieht nur Vorrat mit dem richtigen Merkmal aus offenen Ringen", () => {
    const s = offen(finde("der-stuhl-zu-viel"));
    s.secretsKnown = [];
    expect(antworten(s, c, offenesEreignis(s)!).find(x => x.wahl.id === "nachlesen")?.offen).toBe(false);
    expect(entscheide(s, c, "wachen").ok).toBe(true);
    expect(s.leute?.["bewohner:wendelin-faehr"]?.spuren).toEqual(["die-muenzen"]);
    expect(s.secretsKnown).toEqual([]);
    const t = offen(finde("die-fracht-im-schnee"));
    t.ring = 0;
    expect(entscheide(t, c, "kufen").ok).toBe(true);
    const gaben = world.materials.filter(m => t.stock[m.id] !== voll.stock[m.id]);
    expect(gaben).toHaveLength(1);
    expect(gaben[0]!.tags).toContain("metal");
    expect(gaben[0]!.ring).toBe(0);
    expect(t.stock[gaben[0]!.id]).toBe(voll.stock[gaben[0]!.id]! + 2);
  });

  it("lässt Krämerschulden stehen und nimmt nur das ausdrücklich ausgesuchte passende Fläschchen", () => {
    const s = offen(finde("blanker-ladentisch"));
    s.coins = -12;
    expect(entscheide(s, c, "pfand").ok).toBe(false);
    expect(entscheide(s, c, "tragen").ok).toBe(true);
    expect(s.coins).toBe(-12);
    const t = offen(finde("der-krumme-nagel"));
    t.potions.push({ ...t.potions[0]!, id: 999, effect: "mend" });
    expect(entscheide(t, c, "wurst", t.potions[0]!.id).ok).toBe(false);
    expect(entscheide(t, c, "wurst", 999).ok).toBe(true);
    expect(t.potions).toEqual(voll.potions);
  });

  it("öffnet auf einem alten Spielstand, übersteht Laden und respektiert die Pausen", () => {
    const s = geladen(start);
    expect(s).not.toHaveProperty("ereignisse");
    expect(pruefeEreignis(s, c)).toBeNull();
    tag(s, 2);
    s.journey = { requestId: 1, ring: 0, destination: "well" };
    expect(pruefeEreignis(s, c)).toBeNull();
    s.journey = null;
    s.lost = true;
    expect(pruefeEreignis(s, c)).toBeNull();
    s.lost = false;
    resolveNight(s, null);
    s.nacht = { ...s.nacht!, ringOpened: 1 };
    expect(pruefeEreignis(s, c)).toBeNull();
    for (const zeit of TIMES.slice(1)) {
      tag(s, 2, zeit);
      if (pruefeEreignis(s, c)) break;
    }
    const e = offenesEreignis(s)!;
    expect(e.zeit).toBe(phase(s));
    const t = geladen(s);
    expect(pruefeEreignis(t, c)).toBeNull();
    expect(offenesEreignis(t)).toEqual(e);
    t.villagers.find(v => v.id === "bewohner:" + e.leute[0])!.lost = true;
    expect(offenesEreignis(t)).toBeNull();
    expect(entscheide(t, c, e.wahl[0]!.id).ok).toBe(false);
  });

  it("prüft Wetter, Ring, Geld und Anwesenheit vor der Auswahl erneut", () => {
    const einziges = (id: string) => {
      const s = kopie(voll);
      const entschieden = Object.fromEntries(EREIGNISSE.filter(e => e.id !== id).map(e => [e.id, e.wahl[0]!.id]));
      return Object.assign(s, { ereignisse: { ab: 2, entschieden, faellig: [] } });
    };
    const s = einziges("die-sonnenmiete");
    tag(s, 4);
    s.weather = "clear";
    expect(pruefeEreignis(s, c)).toBeNull();
    tag(s, 4, "day");
    s.weather = "rain";
    expect(pruefeEreignis(s, c)).toBeNull();
    s.weather = "clear";
    expect(pruefeEreignis(s, c)?.id).toBe("die-sonnenmiete");
    const t = einziges("ein-dach-auf-vorrat");
    tag(t, 8);
    expect(pruefeEreignis(t, c)).toBeNull();
    tag(t, 9);
    t.ring = 2;
    expect(pruefeEreignis(t, c)).toBeNull();
    t.ring = 3;
    t.coins = 0;
    expect(pruefeEreignis(t, c)).toBeNull();
    t.coins = 1;
    const person = t.villagers.find(v => v.id === "bewohner:anselm-feder")!;
    person.lost = true;
    expect(pruefeEreignis(t, c)).toBeNull();
    person.lost = false;
    expect(pruefeEreignis(t, c)?.id).toBe("ein-dach-auf-vorrat");
  });

  it("erreicht jeden Kettenzweig nur nach der richtigen Entscheidung", () => {
    for (const e of EREIGNISSE) {
      if (!e.nach) continue;
      const vor = finde(e.nach.ereignis);
      for (const w of vor.wahl) {
        const s = offen(vor);
        expect(entscheide(s, c, w.id).ok).toBe(true);
        tag(s, 16, e.zeit);
        const x = pruefeEreignis(s, c);
        expect(x?.id === e.id, e.id + "/" + w.id).toBe(w.id === e.nach.wahl);
      }
    }
  });

  it("zieht nach dem Sieg auch keine späteren Nebelwirkungen", () => {
    const s = offen(finde("die-fracht-im-schnee"));
    nebelOf(s).erinnert = true;
    expect(offenesEreignis(s)).toBeNull();
    const ids = verlauf(s);
    expect(ids.length).toBeGreaterThan(0);
    for (const [, id] of ids) for (const w of finde(id).wahl) {
      expect([...w.wirkt, ...w.spaeter?.wirkt ?? []].some(f => "nebel" in f)).toBe(false);
    }
  });

  it("gleicher Seed, gleicher Verlauf, zwei bis drei Tage Abstand und keine Wiederholung", () => {
    const a = verlauf(kopie(voll));
    expect(a).toEqual(verlauf(geladen(voll)));
    expect(a[0]![0]).toBe(2);
    expect(new Set(a.map(x => x[1])).size).toBe(a.length);
    a.slice(1).forEach(([d], i) => expect([2, 3]).toContain(d - a[i]![0]));
  });

  it("ein unbekanntes Zeichen verrät sich nicht vor der Wahl, und ein falsches Fläschchen ist verbraucht", () => {
    const s = newRun("TEST-1", c, { world, ohneErbe: true });
    const e = EREIGNISSE.find(x => x.wahl.some(w => w.braucht?.wirkung))!, w = e.wahl.find(x => x.braucht?.wirkung)!;
    const p = (id: number, effect: string) => ({ id, name: `Probe ${id}`, sign: "x", effect, potency: 2, form: "liquid", sides: [] }) as unknown as typeof s.potions[number];
    const andere = w.braucht!.wirkung === "calm" ? "mend" : "calm";
    s.knownEffects = [];
    s.potions = [p(1, w.braucht!.wirkung!), p(2, andere)];
    expect(angebote(s, w)!.map(x => x.id)).toEqual([1, 2]);
    expect(danebenGegriffen(s, w, 1)).toBeNull();
    expect(danebenGegriffen(s, w, 2)).toContain("nicht");
    expect(s.potions.map(x => x.id)).toEqual([1]);
    s.potions.push(p(3, andere));
    s.knownEffects.push(andere as typeof s.knownEffects[number]);
    expect(angebote(s, w)!.map(x => x.id)).toEqual([1]);
  });
});

function verlauf(s: RunState) {
  const folge: [number, string][] = [];
  for (let d = 2; d <= 40; d++) {
    for (const zeit of TIMES) {
      tag(s, d, zeit);
      const e = pruefeEreignis(s, c);
      if (!e) continue;
      expect(e.zeit).toBe(zeit);
      folge.push([d, e.id]);
      expect(entscheide(s, c, antworten(s, c, e).find(x => x.offen)!.wahl.id).ok).toBe(true);
    }
  }
  return folge;
}
