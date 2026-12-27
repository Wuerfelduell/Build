// The later craft (src/game/kunst.ts): the tones can be worked out by watching alone, everything asked for can be made,
// nothing changes for a keeper who leaves it alone, and older saves go on.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { BALANCE } from "../src/game/balance.ts";
import {
  STUECKE, erreichbar, freieProben, hoerbar, kunstKann, kunstNacht, kunstOf, legeEin, mische, mitReife, moeglich, neigungen, nimmAusRegal, passtZu, pruefeStuecke, regal,
  regalPlaetze, reifeStufe, seiteMit, stelleInsRegal, tausche, tonVon, uebung, vorhersage, wissen, type Forderung,
} from "../src/game/kunst.ts";
import { kunstLuecken } from "../src/game/kunst-pruefung.ts";
import { brewBatch, noteRecipe } from "../src/game/rezepte.ts";
import { gartenOf } from "../src/game/garten.ts";
import { checkNeeds, deliver, doBrew, lightLamp, newRun, resolveNight, ringOutcomes, sellPrice, type Potion, type RunState } from "../src/game/run.ts";
import { loadRun } from "../src/game/save.ts";
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import type { Request } from "../src/game/content.ts";

const content = loadContent(), K = BALANCE.kunst;
// In this world the laws of ring 2 silence a tone that could be heard in ring 1
let welt = generateCheckedWorld("KUNST-16");
for (const r of [1, 2, 3]) welt = solveRing(welt.world, r);
const lauf = (ring: number): RunState => { const s = newRun("KUNST-16", content, { world: structuredClone(welt.world) }); s.ring = ring; return s; };
let nr = 1000;
/** A bottle some brew of this ring really gives. */
const gib = (s: RunState, p: Potion): Potion => { const x = { ...p, id: nr++, name: `Probe Nr. ${nr}` }; s.potions.push(x); return x; };
const mitTon = (s: RunState, ton: number): Potion => gib(s, { ...ringOutcomes(s)[0]!, effect: null, potency: 0, ton, zweit: undefined });
const leeren = (s: RunState) => regal(s).forEach((_, i) => nimmAusRegal(s, i));

/** Watches pairs on the shelf until every tone is understood. Uses only what the shelf shows. */
function lerne(s: RunState): number {
  let naechte = 0;
  for (; naechte < 40; naechte++) {
    const offen = hoerbar(s).filter((t) => moeglich(s, t).length > 1);
    if (!offen.length) break;
    leeren(s);
    const t = offen[0]!, x = hoerbar(s).find((u) => u !== t && wissen(s, t, u) === null)!;
    stelleInsRegal(s, mitTon(s, t).id); stelleInsRegal(s, mitTon(s, x).id);
    kunstNacht(s);
  }
  leeren(s);
  return naechte;
}
/** Ripens a bottle between two neighbours it is known to like. */
function reife(s: RunState, p: Potion, stufe: number): Potion {
  if (reifeStufe(p) >= stufe) return p;
  leeren(s);
  const mag = hoerbar(s).find((u) => wissen(s, tonVon(s, p), u) === 1)!;
  stelleInsRegal(s, mitTon(s, mag).id, 0); stelleInsRegal(s, p.id, 1); stelleInsRegal(s, mitTon(s, mag).id, 2);
  expect(vorhersage(s, 1)).toBe(2);
  for (let n = 0; n < 10 && reifeStufe(regal(s)[1]!) < stufe; n++) kunstNacht(s);
  const fertig = regal(s)[1]!;
  leeren(s);
  return fertig;
}
function mache(s: RunState, w: Forderung): Potion {
  const da = ringOutcomes(s);
  if (w.ton !== undefined) return reife(s, mitTon(s, w.ton), w.stufe ?? 0);
  if (!w.zweit) return reife(s, gib(s, da.find((p) => p.effect === w.wirkung && p.potency >= (w.staerke ?? 1) && (!w.form || p.form === w.form))!), w.stufe ?? 0);
  for (const [x, y] of [[w.wirkung, w.zweit], [w.zweit, w.wirkung]]) for (const a of da.filter((p) => p.effect === x)) {
    const b = da.find((p) => p.effect === y && wissen(s, a.ton!, p.ton!) === 1);
    if (!b) continue;
    const r = mische(s, gib(s, a).id, gib(s, b).id);
    expect(r.art).toBe("vereint");
    return reife(s, r.potion!, w.stufe ?? 0);
  }
  throw new Error("kein Paar");
}

describe("Töne und Reiferegal", () => {
  it("can be worked out from the shelf alone, in every ring, and what is known is true", () => {
    for (const r of [1, 2, 3]) {
      const s = lauf(r), naechte = lerne(s), wahr = neigungen(s);
      expect(naechte).toBeLessThan(25);
      for (const t of hoerbar(s)) {
        expect(moeglich(s, t)).toEqual([wahr.get(t)]);
        expect(hoerbar(s)).toContain(wahr.get(t)!.mag);
      }
      expect([...kunstOf(s).bekannt].sort()).toEqual([...hoerbar(s)].sort());
    }
  });
  it("never claims to know what it has not seen", () => {
    const s = lauf(1), [a, b] = hoerbar(s);
    expect(wissen(s, a!, b!)).toBeNull();
    stelleInsRegal(s, mitTon(s, a!).id); stelleInsRegal(s, mitTon(s, b!).id);
    expect(vorhersage(s, 0)).toBeNull();
    kunstNacht(s);
    expect(vorhersage(s, 0)).toBe(kunstOf(s).letzte!.summen[0]);
  });
  it("a tone silenced by a new ring sends the others looking for a new neighbour, and old notes about them go", () => {
    const s = lauf(1);
    kunstNacht(s);
    const vor = neigungen(s), hoer = hoerbar(s);
    lerne(s);
    s.ring = 2;
    const stumm = hoer.filter((t) => !hoerbar(s).includes(t));
    expect(stumm).toHaveLength(1);
    const text = kunstNacht(s), nun = neigungen(s);
    const anders = hoerbar(s).filter((t) => vor.has(t) && (vor.get(t)!.mag !== nun.get(t)!.mag || vor.get(t)!.meidet !== nun.get(t)!.meidet));
    expect(anders.length).toBeGreaterThan(0);
    expect(text.filter((x) => x.startsWith("Der neue Ring"))).toHaveLength(anders.length);
    for (const t of anders) expect(kunstOf(s).gesehen.some((b) => b.ton === t)).toBe(false);
    lerne(s);
    for (const t of hoerbar(s)) expect(moeglich(s, t)).toEqual([nun.get(t)]);
  });
  it("ripening adds strength up to the cap, a bad neighbour takes it back, never below the brew", () => {
    const s = lauf(1), p = gib(s, { ...ringOutcomes(s)[0]!, potency: 2 });
    expect(mitReife(p, K.reifAb[0]!).potency).toBe(3);
    expect(mitReife(p, 99).potency).toBe(4);
    expect(mitReife(mitReife(p, 99), 0).potency).toBe(2);
    expect(mitReife({ ...p, potency: 5 }, 99).potency).toBe(5);
    expect(mitReife(p, -3).reife).toBe(0);
    expect(sellPrice(mitReife(p, 99), s)).toBe(sellPrice(p, s) + K.reifMuenzen[2]!);
  });
  it("keeps every bottle when moving things about, and does nothing before ring 1", () => {
    const s = lauf(1), a = mitTon(s, hoerbar(s)[0]!), vor = s.potions.length;
    expect(stelleInsRegal(s, a.id)).toBe(true);
    expect(tausche(s, 0, 1)).toBe(true);
    expect(tausche(s, 0, -1)).toBe(false);
    expect(regal(s)[1]?.id).toBe(a.id);
    expect(nimmAusRegal(s, 1)?.id).toBe(a.id);
    expect(s.potions).toHaveLength(vor);
    const s0 = lauf(0);
    expect(stelleInsRegal(s0, mitTon(s, 0).id)).toBe(false);
    expect(kunstNacht(s0)).toEqual([]);
    expect(s0.kunst).toBeUndefined();
  });
  it("ripe fuel burns longer", () => {
    const s = lauf(1), p = ringOutcomes(s).find((x) => x.effect === "ward" && x.potency <= 2)!;
    s.vessels = [...new Set([...s.vessels, p.exp.vessel])];
    const jung = gib(s, p), alt = gib(s, mitReife(p, 99));
    lightLamp(s, jung.id, p.exp.vessel); lightLamp(s, alt.id, p.exp.vessel);
    expect(s.lamps.at(-1)!.nightsLeft).toBeGreaterThan(s.lamps.at(-2)!.nightsLeft);
  });
});

describe("Garten, Regal und Anliegen", () => {
  it("a plant that has bloomed gives riper bottles, from ring 1 on and only up to the limit", () => {
    const pflanze = (s: RunState) => s.world.materials.find((x) => x.plant && x.ring === 0)!.id;
    const brau = (ring: number, blueten: number) => {
      const s = lauf(ring), m = pflanze(s);
      gartenOf(s).blueten[m] = Array.from({ length: blueten }, () => 1);
      s.stock[m] = 9;
      const r = doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay" });
      return r.ok && r.potion ? r.potion.reife ?? 0 : null;
    };
    expect([brau(0, 3), brau(1, 0), brau(1, 1), brau(1, 3)]).toEqual([0, 0, K.blueteReife, K.blueteReifeMax]);
  });
  it("whoever gets a ripe bottle pays what the Krämer would add, and trusts the keeper more", () => {
    const gib1 = (punkte: number) => {
      const s = lauf(1), r = content.requests.find((x) => x.reward.kind === "coin" && !x.journey && !x.constraints.length)!, v = s.villagers[0]!;
      v.trust = 0;
      const muenzen = s.coins;
      s.requests = [{ id: 5000, request: r.id, villager: v.id, symptom: "", day: 1, deadline: null, status: "open", lines: [] }];
      const p = gib(s, mitReife({ ...ringOutcomes(s)[0]!, effect: r.needs.anyOf[0] as Potion["effect"], potency: 3, form: r.needs.form?.[0] ?? "tincture", sides: [] } as Potion, punkte));
      expect(deliver(s, content, 5000, p.id).ok).toBe(true);
      return { muenzen: s.coins - muenzen, trust: v.trust };
    };
    const jung = gib1(0), edel = gib1(K.reifAb[1]!);
    expect(edel.muenzen - jung.muenzen).toBe(K.reifMuenzen[2]);
    expect(edel.trust - jung.trust).toBe(K.reifVertrauen[2]);
  });
});

describe("Mischkelch", () => {
  it("joins, leaves alone or spoils, by the same rule as the shelf", () => {
    const s = lauf(2), regeln = neigungen(s), da = ringOutcomes(s);
    const paar = (w: "mag" | "meidet") => { for (const a of da) { const b = da.find((x) => x.effect !== a.effect && x.ton === regeln.get(a.ton!)?.[w]); if (b) return [gib(s, a), gib(s, b)] as const; } throw new Error(w); };
    const [a, b] = paar("mag"), n = s.potions.length, r = mische(s, a.id, b.id);
    expect(r.art).toBe("vereint");
    expect(s.potions).toHaveLength(n - 1);
    expect(seiteMit(r.potion!, [b.effect!])?.potency).toBe(b.potency);
    const wunsch = (e: string) => ({ needs: { anyOf: [e], minPotency: 1 }, constraints: [] }) as unknown as Request;
    for (const e of [a.effect!, b.effect!]) expect(checkNeeds(s, wunsch(e), r.potion!, "any").ok).toBe(true);
    const [c, d] = paar("meidet");
    expect(mische(s, c.id, d.id).art).toBe("verdorben");
    expect(s.potions.some((x) => x.id === d.id)).toBe(false);
    expect(s.potions.some((x) => x.id === c.id)).toBe(true);
    s.ring = 1;
    expect(mische(s, c.id, a.id).ok).toBe(false);
  });
});

describe("Meisterstücke", () => {
  it("every one can be finished in its ring with nothing but what the keeper has seen", () => {
    for (const r of [1, 2, 3]) {
      const s = lauf(r);
      expect(kunstLuecken(s)).toEqual([]);
      lerne(s);
      for (const st of pruefeStuecke(s)) {
        st.plaetze.forEach((x, i) => expect(legeEin(s, st.id, i, mache(s, x.will).id).ok).toBe(true));
        expect(kunstKann(s, st.id)).toBe(true);
      }
      expect(pruefeStuecke(s).map((x) => x.id)).toEqual(STUECKE.filter((d) => d.ring <= r).map((d) => d.id));
      expect(regalPlaetze(s)).toBe(K.plaetze + K.regalPlus);
    }
  });
  it("a place that a new ring makes impossible asks for something else; filled ones stay", () => {
    const s = lauf(1);
    const st = pruefeStuecke(s).find((x) => x.id === "stimmen")!;
    const stumm = (() => { const vor = hoerbar(s); s.ring = 2; const x = vor.find((t) => !hoerbar(s).includes(t))!; s.ring = 1; return x; })();
    st.plaetze = [{ will: { ton: hoerbar(s)[0]!, stufe: 1 }, voll: "Altes Glas" }, { will: { ton: stumm, stufe: 1 } }];
    s.ring = 2;
    pruefeStuecke(s);
    expect(st.plaetze[0]!.voll).toBe("Altes Glas");
    expect(erreichbar(s, st.plaetze[1]!.will)).toBe(true);
    expect(kunstLuecken(s)).toEqual([]);
  });
  it("keeps a bottle that does not fit", () => {
    const s = lauf(1), st = pruefeStuecke(s)[0]!, p = mitTon(s, hoerbar(s)[0]!);
    expect(passtZu(s, st.plaetze[0]!.will, p)).toBe(false);
    expect(legeEin(s, st.id, 0, p.id).ok).toBe(false);
    expect(s.potions).toContain(p);
  });
  it("gives one free try a day once the Zwillingsglas is done", () => {
    const s = lauf(1), m = s.world.materials.find((x) => x.ring === 0)!.id, probe = () => doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay", probe: true });
    s.stock[m] = 5;
    probe();
    expect(s.stock[m]).toBe(4);
    kunstOf(s).stuecke = [{ id: "paar", plaetze: [], fertig: 1 }];
    expect(freieProben(s)).toBe(1);
    probe(); expect(s.stock[m]).toBe(4);
    probe(); expect(s.stock[m]).toBe(3);
  });
});

describe("Geübte Rezepte", () => {
  it("get quicker, then more generous, then better, and only from ring 1 on", () => {
    const s = lauf(1);
    for (const k of Object.keys(s.stock)) s.stock[k] = 999;
    const braue = (m: string) => doBrew(s, { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay" });
    const m = s.world.materials.filter((x) => x.ring === 0).map((x) => x.id).find((x) => { const r = braue(x); return r.ok && r.potion; })!;
    const rec = noteRecipe(s, s.potions.at(-1)!.id).recipe!;
    expect(rec.gebraut).toBe(1);
    const dauer = () => { const t = s.time; braue(m); return s.time - t; }, neu = dauer();
    expect(rec.gebraut).toBe(2);
    rec.gebraut = K.uebungAb[0]!;
    expect(dauer()).toBeLessThan(neu);
    rec.gebraut = K.uebungAb[1]!;
    const n = s.potions.length;
    expect(brewBatch(s, rec.id, 3).potions).toBe(3 + K.gratis);
    expect(s.potions).toHaveLength(n + 3 + K.gratis);
    rec.gebraut = K.uebungAb[2]!;
    braue(m);
    expect(s.potions.at(-1)!.reife).toBe(K.uebungReife);
    s.ring = 0;
    expect(uebung(s, rec)).toBe(0);
  });
});

describe("Spielstände", () => {
  it("an older save without any of this loads, dawns and keeps its bottles", () => {
    const raw = readFileSync(new URL("./fixtures/spielstand-v4.json", import.meta.url), "utf8");
    const s = loadRun({ getItem: () => raw })!;
    const flaschen = s.potions.length;
    s.ring = 1;
    resolveNight(s, content);
    expect(s.potions).toHaveLength(flaschen);
    expect(s.kunst?.stuecke).toHaveLength(2);
    const t = JSON.parse(JSON.stringify(s)) as RunState;
    expect(kunstNacht(t)).toEqual(kunstNacht(s));
  });
});
