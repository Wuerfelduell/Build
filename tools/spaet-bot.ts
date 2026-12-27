// The informed keeper's hand for what the game adds after the first laws (docs/KUNST.md, docs/GEREDE.md, docs/WEGE.md):
// shelf, Meisterstücke, Mischkelch, village talk and the places in the fog. It knows the truth but pays for everything
// in ingredients, bottles and time, so it shows how much these parts can give at best. Used by lauf-cli.ts (SPAET=...).
import { brew, type Experiment } from "../src/magic/index.ts";
import type { GameContent } from "../src/game/content.ts";
import { artVon, laufend, sagen, gewicht, glaubt, worteUebrig, beweise } from "../src/game/gerede.ts";
import { redeStufe } from "../src/game/gerede-werte.ts";
import * as K from "../src/game/kunst.ts";
import * as R from "../src/game/run.ts";
import { processMaterial, have, canProcess } from "../src/game/verarbeiten.ts";

type P = R.Potion;
const wert = (s: R.RunState, a: number | null, b: number | null) => { const n = a === null ? undefined : K.neigungen(s).get(a); return !n || b === null ? 0 : b === n.mag ? 1 : b === n.meidet ? -1 : 0; };

/** Can it be brewed now from the stock, and does it come out like this under today's sky? */
function jetzt(s: R.RunState, e: Experiment, passt: (p: P) => boolean, spare: (id: string) => boolean): boolean {
  if (e.probe || !s.vessels.includes(e.vessel) || (e.heat !== "none" && s.ring < 1)) return false;
  const braucht: Record<string, number> = {};
  for (const st of e.steps) {
    if (spare(st.material) || (st.process !== "none" && (["bury", "moonlight"].includes(st.process) || !canProcess(s, st.process)))) return false;
    if (st.process === "none" || have(s, st.material, st.process) < st.dose) braucht[st.material] = (braucht[st.material] ?? 0) + st.dose;
  }
  if (Object.entries(braucht).some(([m, n]) => (s.stock[m] ?? 0) < n)) return false;
  const exp = { ...e, cond: R.conditions(s) }, o = brew(s.world, exp, { ring: s.ring });
  return !o.backfire && passt(R.potionLike(s, o, exp));
}
function braue(s: R.RunState, passt: (p: P) => boolean, spare: (id: string) => boolean): boolean {
  const gesehen = new Set<string>();
  for (const p of R.ringOutcomes(s)) {
    if (!passt(p)) continue;
    const k = JSON.stringify([p.exp.steps, p.exp.vessel, p.exp.heat]);
    if (gesehen.has(k)) continue;
    gesehen.add(k);
    if (gesehen.size > 400) return false;
    if (!jetzt(s, p.exp, passt, spare)) continue;
    for (const st of p.exp.steps) if (st.process !== "none") { const n = st.dose - have(s, st.material, st.process); if (n > 0 && !processMaterial(s, st.material, st.process, n).ok) return false; }
    const r = R.doBrew(s, { steps: p.exp.steps.map((x) => ({ ...x })), vessel: p.exp.vessel, heat: p.exp.heat });
    return r.ok && !!r.potion;
  }
  return false;
}

/** In the morning everything comes off the shelf. */
export const kunstMorgen = (s: R.RunState) => { if (s.ring >= 1) K.regal(s).forEach((_, i) => K.nimmAusRegal(s, i)); };

/** Once the lamps are safe: fill Meisterstücke, join what belongs together, brew what they still lack (up to `max` brews a day). */
export function kunstTag(s: R.RunState, spare: (id: string) => boolean = () => false, max = 4): void {
  if (s.ring < 1) return;
  let n = 0;
  const hat = (f: K.Forderung, ohneReife = false) => s.potions.find((p) => K.passtZu(s, ohneReife ? { ...f, stufe: 0 } : f, p));
  const nachbarn = (t: number | null) => (t === null ? undefined : K.neigungen(s).get(t)?.mag);
  for (const st of K.pruefeStuecke(s)) {
    if (st.fertig !== undefined) continue;
    st.plaetze.forEach((o, platz) => {
      if (o.voll) return;
      let p = hat(o.will);
      if (!p && o.will.zweit) {
        const { wirkung: a, zweit: b } = o.will, mit = (e?: string) => s.potions.filter((x) => x.effect === e && !x.zweit);
        const paar = () => [[a, b], [b, a]].flatMap(([x, y]) => mit(x).flatMap((q) => mit(y).filter((r) => wert(s, K.tonVon(s, q), K.tonVon(s, r)) > 0).map((r) => [q, r] as const)))[0];
        if (!paar() && !hat(o.will, true)) for (const [x, y] of [[a, b], [b, a]] as const) {
          // The first one's tone decides which second one it takes in
          const t = [...K.neigungen(s)].find(([t, k]) => R.ringOutcomes(s).some((q) => q.effect === x && q.ton === t) && R.ringOutcomes(s).some((q) => q.effect === y && q.ton === k.mag));
          if (!t || n >= max) continue;
          if (!mit(x).some((q) => K.tonVon(s, q) === t[0]) && braue(s, (q) => q.effect === x && q.ton === t[0], spare)) n++;
          if (n < max && !mit(y).some((q) => K.tonVon(s, q) === t[1].mag) && braue(s, (q) => q.effect === y && q.ton === t[1].mag, spare)) n++;
          break;
        }
        const z = paar();
        if (z) K.mische(s, z[0].id, z[1].id);
        p = hat(o.will);
      }
      if (!p && !o.will.zweit && !hat(o.will, true) && n < max && braue(s, (q) => K.passtZu(s, { ...o.will, stufe: 0 }, q), spare)) { n++; p = hat(o.will); }
      if (p) { K.legeEin(s, st.id, platz, p.id); return; }
      // Something to ripen beside
      const reift = hat(o.will, true), mag = reift && nachbarn(K.tonVon(s, reift));
      if (mag !== undefined && n < max && s.potions.filter((q) => K.tonVon(s, q) === mag).length < 2 && braue(s, (q) => q.ton === mag, spare)) n++;
    });
  }
}

/** The best row for the night. What a Meisterstück waits for counts most. */
export function kunstAbend(s: R.RunState): void {
  if (s.ring < 1) return;
  const n = K.regalPlaetze(s), offen = K.pruefeStuecke(s).filter((x) => x.fertig === undefined).flatMap((x) => x.plaetze.filter((p) => !p.voll).map((p) => p.will));
  const lust = (p: P) => (offen.some((w) => K.reifeStufe(p) < (w.stufe ?? 0) && K.passtZu(s, { ...w, stufe: 0 }, p)) ? 5 : K.reifeStufe(p) >= 2 ? 0.1 : p.effect ? 1 : 0.5);
  const rest = s.potions.map((p) => ({ p, t: K.tonVon(s, p), l: lust(p) })).filter((x) => x.t !== null).sort((a, b) => b.l - a.l).slice(0, 16);
  const summe = (r: typeof rest) => r.reduce((a, x, i) => a + x.l * (wert(s, x.t, r[i - 1]?.t ?? null) + wert(s, x.t, r[i + 1]?.t ?? null)), 0);
  let reihe = [] as typeof rest;
  while (reihe.length < n && rest.length) {
    let best: { r: typeof rest; x: (typeof rest)[number]; w: number } | null = null;
    for (const x of rest) if (!reihe.includes(x)) for (let i = 0; i <= reihe.length; i++) { const r = [...reihe.slice(0, i), x, ...reihe.slice(i)], w = summe(r); if (!best || w > best.w) best = { r, x, w }; }
    if (!best) break;
    reihe = best.r;
    if (reihe.length === rest.length) break;
  }
  reihe.forEach((x, i) => K.stelleInsRegal(s, x.p.id, i));
}

/** Two words a day where they carry furthest, with a proof when one is at hand. */
export function geredeTag(s: R.RunState, c: GameContent): void {
  while (worteUebrig(s)) {
    const z = laufend(s).filter(({ t }) => redeStufe(s, t) < 2).sort((a, b) => redeStufe(s, a.t) - redeStufe(s, b.t))[0];
    const wer = z && s.villagers.filter((v) => !v.lost && gewicht(s, v.id) && Math.abs(glaubt(s, z.t, v.id)) < 3)
      .sort((a, b) => gewicht(s, b.id) + Number(artVon(s, c, b.id) === "laut") - gewicht(s, a.id) - Number(artVon(s, c, a.id) === "laut"))[0];
    if (!z || !wer) return;
    const dreht = artVon(s, c, wer.id) === "dreht", vorher = worteUebrig(s);
    sagen(s, c, wer.id, z.t, dreht ? -1 : 1, dreht || gewicht(s, wer.id) >= 3 ? undefined : beweise(s, z.t)[0]);
    if (worteUebrig(s) === vorher) return;
  }
}
