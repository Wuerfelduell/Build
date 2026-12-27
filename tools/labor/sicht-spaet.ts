// Bedienung der späteren Teile des Spiels: Reiferegal, Mischkelch, Meisterstücke, Kessel, Gerede, Orte im Nebel,
// Prüfversuche und die Theke in besonderen Läufen. Wie sicht.ts gibt sie nur heraus, was auf dem Bildschirm steht.
import { stream, type Rng } from "../../src/magic/index.ts";
import type { EffectId, Heat, Phase, Step } from "../../src/magic/types.ts";
import type { GameContent } from "../../src/game/content.ts";
import { pruefversuch } from "../../src/game/entdeckung.ts";
import { artBekannt, beweise, geredeSehen, gespraechsstoff, gewicht, laufend, sagen, woher, worteUebrig } from "../../src/game/gerede.ts";
import { stufe, type ThemaId } from "../../src/game/gerede-werte.ts";
import { legeEin, mische, mischHindernis, nimmAusRegal, passtZu, pruefeStuecke, regal, reifeStufe, stelleInsRegal, tonVon, wissen, type StueckId } from "../../src/game/kunst.ts";
import { batchBlocker, brewBatch, noteRecipe, schluessel } from "../../src/game/rezepte.ts";
import * as R from "../../src/game/run.ts";
import { ansicht, beruehre, biegeAb, bretter, geloest, kerzen, kippe, bleichRaetsel, nenne, ruf, stattOf, wachRaetsel, wiege, zollZu, type StattId } from "../../src/game/staetten.ts";
import { NACHSCHUB, besonders } from "../../src/game/umstand.ts";

type Rezept = { steps: Step[]; vessel: string; heat: Heat };

export function spaeteSicht(s: R.RunState, c: GameContent, gehen: (minuten: number) => void) {
  const kennt = (e?: string | null) => !!e && s.knownEffects.includes(e as EffectId);
  return {
    // ---------- Reiferegal ----------
    get plaetze() { return s.ring >= 1 ? regal(s).length : 0; },
    /** Was das Tonbuch über einen Ton neben einem anderen sicher weiß (1 mag, -1 meidet, 0 egal, null noch offen). */
    neigung: (ton: number | null, nachbar: number | null) => wissen(s, ton, nachbar),
    /** Alles aus dem Regal in die Tasche. */
    abraeumen() { if (s.ring >= 1) regal(s).forEach((_, i) => nimmAusRegal(s, i)); },
    aufstellen(reihe: readonly (number | null)[]) { reihe.forEach((id, i) => { if (id !== null) stelleInsRegal(s, id, i); }); },
    wert(id: number) { const p = s.potions.find(x => x.id === id); return p ? R.sellPrice(p, s) : 0; },

    // ---------- Mischkelch und Meisterstücke ----------
    get stuecke() {
      return s.ring < 1 ? [] : pruefeStuecke(s).filter(x => x.fertig === undefined).map(st => ({
        id: st.id as string, offen: st.plaetze.flatMap(({ will, voll }, platz) => voll ? [] : [{
          platz, wirkung: will.wirkung as string | undefined, zweit: will.zweit as string | undefined, form: will.form as string | undefined,
          ton: will.ton, stufe: will.stufe ?? 0, staerke: will.staerke ?? 1,
          // Das Häkchen in der Auswahl: nur bei Zeichen, die man lesen kann
          passt: s.potions.filter(p => (!will.wirkung || [p.effect, p.zweit?.effect].every(e => !e || kennt(e))) && passtZu(s, will, p)).map(p => p.id),
          // Das Fragezeichen: ein fremdes Zeichen. Probieren kostet nichts, was nicht passt, behält man.
          fraglich: s.potions.filter(p => will.wirkung && [p.effect, p.zweit?.effect].some(e => e && !kennt(e))).map(p => p.id),
        }]),
      }));
    },
    einlegen: (id: string, platz: number, flasche: number) => legeEin(s, id as StueckId, platz, flasche),
    /** Gießt b in a. null: Der Kelch lässt es nicht zu. */
    mischen(a: number, b: number) {
      const finde = (id: number) => s.potions.find(p => p.id === id);
      return mischHindernis(s, finde(a), finde(b)) ? null : mische(s, a, b).art ?? null;
    },

    // ---------- Rezeptbuch und Kessel ----------
    /** Schreibt das Rezept einer Flasche auf und braut es im Kessel. 0, wenn der Kessel es nicht hergibt. */
    kessel(m: Rezept, n: number, vorlage?: number) {
      if (vorlage !== undefined) noteRecipe(s, vorlage);
      const k = schluessel(m.steps, m.vessel, m.heat), r = s.recipes.find(x => schluessel(x.steps, x.vessel, x.heat) === k);
      if (!r) return 0;
      let zahl = n;
      while (zahl > 1 && batchBlocker(s, r, zahl)) zahl--;
      const x = zahl > 1 ? brewBatch(s, r.id, zahl) : null;
      return x?.ok ? x.potions ?? 0 : 0;
    },

    // ---------- Die Theke in besonderen Läufen ----------
    get theke() { return besonders(s) ? { rest: R.nachschubRest(s), ware: R.nachschub(s).map(m => ({ id: m.id, preis: NACHSCHUB.preis[m.rarity] })) } : null; },
    nachkaufen: (id: string) => R.buyNachschub(s, id),

    // ---------- Gerede ----------
    get worte() { return worteUebrig(s); },
    get gerede() {
      const da = s.villagers.filter(v => !v.lost).map(v => v.id), bekannt = gespraechsstoff(s);
      return laufend(s).filter(({ t }) => bekannt.includes(t)).map(({ t, r }) => ({
        thema: t as string, stufe: stufe(s, t),
        leute: da.map(id => ({ id, glaubt: r.gewusst.includes(id) ? r.glaube[id]?.w ?? 0 : null, art: artBekannt(s, c, id), gewicht: gewicht(s, id) })),
        beweise: beweise(s, t).map(p => p.id),
      }));
    },
    /** Beim Rundgang: was den Leuten im Gesicht steht, und auf Nachfrage, woher sie es haben. */
    umhoeren(fragt: boolean) {
      for (const v of s.villagers) if (!v.lost) {
        geredeSehen(s, c, v.id);
        if (fragt) for (const { t, r } of laufend(s)) if (r.glaube[v.id]) woher(s, c, v.id, t);
      }
    },
    sagen(wem: string, thema: string, seite: 1 | -1, beweis?: number) {
      const p = beweis === undefined ? undefined : s.potions.find(x => x.id === beweis);
      const vorher = worteUebrig(s);
      sagen(s, c, wem, thema as ThemaId, seite, p);
      gehen(4);
      return worteUebrig(s) < vorher;
    },

    // ---------- „Wie prüfe ich das?“ im Notizbuch ----------
    /** Der Versuch, den das Notizbuch zu einer offenen Vermutung vorschlägt (nur ungefährliche). */
    vorschlag(): { m: Rezept & { probe: boolean }; stunde: Phase } | null {
      for (const t of [...s.theories].reverse()) {
        if (["bewiesen", "widerlegt"].includes(R.theoryStatus(s, t).status)) continue;
        const p = pruefversuch(s, t, 12_000);
        if (p && !p.riskant) return { m: { steps: p.exp.steps.map(x => ({ ...x })), vessel: p.exp.vessel, heat: p.exp.heat, probe: p.exp.probe }, stunde: p.exp.cond.phase };
      }
      return null;
    },
  };
}

// ---------- Orte im Nebel ----------

export type Besuch = { ort: string; geloest: boolean; leben: number; mut: number; heil: boolean };
export type Ortsplan = { patzer: number; /** Lieber den Schatten annähen als den Riss. */ kaempft: boolean; /** Greift in der Werkstatt am Ende zum Buch. */ forscht: boolean; wund: boolean };

/** Der Weg vom Wegweiser zu einem Ort und was man dort tut. Jedes Rätsel hat genau eine Lösung aus seinen Hinweisen; wer
 * sich verzählt, vertauscht etwas. Die Uhr läuft wie auf dem Pfad. */
export function besucheOrt(s: R.RunState, c: GameContent, plan: Ortsplan, rng: Rng, gehen: (minuten: number) => void): Besuch | null {
  const alle = bretter(s), offen = (id: StattId) => !geloest(s, id);
  const wahl = alle.find(b => b.id === "wachhaus" && !offen(b.id) && plan.wund) ?? alle.find(b => b.id === "kammer" && offen(b.id))
    // Angefangenes zieht genauso wie Unbekanntes
    ?? (rng.chance(0.5) ? undefined : alle.find(b => b.neu)) ?? alle.find(b => offen(b.id) && !b.neu && b.id !== "glashaus")
    ?? alle.find(b => b.id === "glashaus" && offen(b.id)) ?? alle.find(b => b.neu) ?? alle.find(b => b.id === "glashaus") ?? alle.find(b => b.id === "laeuthaus") ?? alle[0];
  if (!wahl || !biegeAb(s, wahl.id)) return null;
  const id = wahl.id, b: Besuch = { ort: id, geloest: false, leben: 0, mut: 0, heil: false }, war = geloest(s, id);
  const patzt = () => rng.chance(Math.min(0.9, plan.patzer * 2));
  const folge = (a: { leben: number; sammlung: number; heil: boolean } | null) => { if (a) { b.leben += a.leben; b.mut += a.sammlung; b.heil ||= a.heil; } return a; };
  /** Die n-te Wahl auf der Seite eines Dings, wenn man sie bezahlen kann. */
  const nimm = (d: string, i = 0) => { const w = ansicht(s, c, id, d)?.wahl; return w && i < w.length - 1 && w[i]!.geht ? folge(w[i]!.tun()) : null; };
  gehen(war ? 15 : 30);
  switch (id) {
    case "wachhaus": {
      if (war) { nimm("tuer"); break; }
      const reihe = [0, 1, 2, 3].sort((x, y) => wachRaetsel(s.seed).platz[x]! - wachRaetsel(s.seed).platz[y]!);
      for (let n = 0; n < 2 && !geloest(s, id); n++) {
        const r = patzt() ? rng.shuffle([...reihe]) : reihe;
        for (const i of r) folge(beruehre(s, id, "lampe" + i));
      }
      if (geloest(s, id)) nimm("tuer");
      break;
    }
    case "bleiche": {
      if (war) { nimm("hemd0"); break; }
      for (let n = 0; n < 2 && !geloest(s, id); n++) {
        const platz = [...bleichRaetsel(s.seed).platz], r = patzt() ? rng.shuffle(platz) : platz;
        r.forEach((ort, wer) => nimm("hemd" + ort, wer));
        nimm("waescherin");
      }
      break;
    }
    case "glashaus": for (const d of ["topf0", "topf1", "topf2"]) {
      const st = stattOf(s, id);
      if (st.toepfe?.[Number(d.at(-1))]) { nimm(d); if (st.toepfe[Number(d.at(-1))]) continue; }
      const fehlt = (["zutat", "muenzen", "haar"] as const).filter(x => !st.geerntet?.includes(x) && !st.toepfe?.some(t => t?.was === x));
      const was = fehlt.length ? fehlt : s.coins > 10 ? ["muenzen"] as const : ["zutat"] as const;
      // Blut nur, wenn genug davon da ist
      for (const x of was) if ((x !== "haar" || !plan.wund) && nimm(d, ["zutat", "muenzen", "haar"].indexOf(x))) break;
    } break;
    case "beinhaus": {
      if (war) { if (s.potions.length > 3) nimm("altar"); break; }
      const ziel = (an: readonly number[]) => an.every(Boolean), start = [...kerzen(s)], q: { an: readonly number[]; weg: number[] }[] = [{ an: start, weg: [] }], da = new Set([String(start)]);
      let weg: number[] = [];
      for (const z of q) { if (ziel(z.an)) { weg = z.weg; break; } for (let i = 0; i < 5; i++) { const an = kippe(z.an, i); if (!da.has(String(an))) { da.add(String(an)); q.push({ an, weg: [...z.weg, i] }); } } }
      for (const i of weg) folge(beruehre(s, id, "kerze" + i));
      break;
    }
    case "naeherin": nimm("frau", (stattOf(s, id).stufe ?? 0) === 2 && !war && plan.kaempft ? 1 : 0); break;
    case "zollhaus": {
      if (war) { if (s.coins > 24) nimm("zoellner"); break; }
      const eins = wiege(s, [0, 1, 2], [3, 4, 5]);
      if (!eins || zollZu(s)) break;
      const ab = eins.e < 0 ? 0 : eins.e > 0 ? 3 : 6, zwei = wiege(s, [ab], [ab + 1]);
      if (zwei) folge(nenne(s, patzt() ? rng.int(0, 8) : zwei.e < 0 ? ab : zwei.e > 0 ? ab + 1 : ab + 2));
      break;
    }
    case "laeuthaus": {
      if (war) { folge(beruehre(s, id, "glocke0")); break; }
      for (let n = 0; n < 8 && !geloest(s, id); n++) {
        const { antwort } = ruf(s.seed, stattOf(s, id).runde ?? 0), falsch = patzt() ? rng.int(0, antwort.length - 1) : -1;
        const vorher = stattOf(s, id).runde ?? 0;
        antwort.some((g, i) => { folge(beruehre(s, id, "glocke" + (i === falsch ? (g + 1) % 4 : g))); return i === falsch; });
        if (falsch < 0 && (stattOf(s, id).runde ?? 0) === vorher) break;
      }
      break;
    }
    case "kammer": {
      const heim = nimmbar(s, c, "zettel"), d = plan.forscht && s.fog < 3 ? "buch" : heim && s.fog < 4 ? "zettel" : "lampe";
      nimm(d);
      break;
    }
  }
  b.geloest = !war && geloest(s, id);
  return b;
}
const nimmbar = (s: R.RunState, c: GameContent, d: string) => (ansicht(s, c, "kammer", d)?.wahl.length ?? 0) > 1;

/** Was am Abend vor dem Schlafengehen auf einer Flasche steht. */
export const etikett = (s: R.RunState, p: R.Potion) => {
  const zweit = p.zweit && s.knownEffects.includes(p.zweit.effect) ? { wirkung: p.zweit.effect as string, staerke: p.zweit.potency } : null;
  return { ton: s.ring >= 1 ? tonVon(s, p) : null, reife: p.reife ?? 0, stufe: reifeStufe(p), zwei: !!p.zweit, zweit };
};
export const zufallFuerOrte = (s: R.RunState) => stream(s.seed, `labor-ort-${s.journey?.weg}`);
