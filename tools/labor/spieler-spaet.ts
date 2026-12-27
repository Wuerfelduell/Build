// Was die Gäste mit den späteren Teilen des Spiels anfangen: Regal, Meisterstücke, Kelch, Kessel, Gerede, Orte im
// Nebel und Prüfversuche. Jeder nach seiner Art, und nur mit dem, was die Sicht zeigt. `fall.ohne` lässt Teile aus,
// damit sich messen lässt, was sie bringen.
import { stream } from "../../src/magic/rng.ts";
import type { Mischung, Sicht } from "./sicht.ts";
import type { Fall, Spieler, System } from "./typen.ts";

type Gast = Exclude<Spieler, "kenner">;
type Flasche = Sicht["flaschen"][number];

/** Wie oft sich jemand mit etwas abgibt (Anteil der Tage oder Wege). */
const LUST: Record<Gast, Record<Exclude<System, "uebung">, number>> = {
  forscher: { regal: 1, stuecke: 1, kelch: 1, kessel: 1, gerede: 0.5, orte: 1, pruefen: 1 },
  helfer: { regal: 0.8, stuecke: 0.8, kelch: 0.8, kessel: 1, gerede: 1, orte: 0.7, pruefen: 0 },
  probierer: { regal: 0.6, stuecke: 0.6, kelch: 0.5, kessel: 0.4, gerede: 0.3, orte: 0.6, pruefen: 0 },
  kaempfer: { regal: 0.3, stuecke: 0.3, kelch: 0, kessel: 0.5, gerede: 0, orte: 0.6, pruefen: 0 },
};

export function spaeteres(v: Sicht, wer: Gast, seed: string, patzer: number, notiz: (text: string) => void, fall: Fall) {
  const mag = (was: Exclude<System, "uebung">, tag: number, zusatz = "") =>
    !fall.ohne?.includes(was) && stream(seed, `labor-${wer}-lust-${was}-${tag}${zusatz}`).chance(LUST[wer][was]);
  const zufall = (name: string) => stream(seed, `labor-${wer}-${name}-${v.tag}`);
  const kesselVorlage = (m: Mischung) => v.flaschen.find(p => JSON.stringify(p.rezept) === JSON.stringify({ steps: m.steps, vessel: m.vessel, heat: m.heat }))?.id;

  /** Womit ein Ton oder ein Zeichen schon einmal ins Glas kam. */
  const mitTon = new Map<number, Mischung>();
  /** Was die offenen Meisterstücke noch brauchen, gereift. */
  const gesucht = () => fall.ohne?.includes("stuecke") ? [] : v.stuecke.flatMap(st => st.offen).filter(o => o.stufe > 0);
  const begehrt = (p: Flasche, liste: ReturnType<typeof gesucht>) =>
    liste.some(o => p.stufe < o.stufe && (o.ton !== undefined ? p.ton === o.ton : !!p.wirkung && (p.wirkung === o.wirkung || p.wirkung === o.zweit) && (!o.form || p.form === o.form)));

  /** Eine Reihe fürs Regal: mit dem, was man über die Töne weiß, und neugierig auf den Rest. */
  function reihe(): (number | null)[] {
    const n = v.plaetze, rng = zufall("regal"), wunsch = gesucht();
    const alle = v.flaschen.filter(p => p.ton !== null).sort((a, b) => Number(begehrt(b, wunsch)) - Number(begehrt(a, wunsch)) || Number(!!b.zeichen) - Number(!!a.zeichen) || b.reife - a.reife)
      // Gleiche Töne nebeneinander bringen nichts: höchstens zwei von jedem
      .filter((p, i, l) => l.slice(0, i).filter(q => q.ton === p.ton).length < 2).slice(0, n + 5);
    // Der Probierer stellt hin, was gerade da ist
    if (wer === "probierer" || rng.chance(patzer)) return rng.shuffle(alle).slice(0, n).map(p => p.id);
    const reiz = (p: Flasche, q?: Flasche) => {
      if (!q || p.ton === q.ton) return 0;
      const w = v.neigung(p.ton, q.ton);
      return w === null ? 0.35 : w * (p.stufe >= 2 && w > 0 ? 0 : begehrt(p, wunsch) ? 2 : p.zeichen ? 1 : 0.6);
    };
    const wert = (r: readonly Flasche[]) => r.reduce((a, p, i) => a + reiz(p, r[i - 1]) + reiz(p, r[i + 1]), 0);
    let beste = alle.slice(0, n), max = wert(beste);
    for (let i = 0; i < 250; i++) {
      const r = rng.shuffle([...alle]).slice(0, n), w = wert(r);
      if (w > max) { max = w; beste = r; }
    }
    return beste.map(p => p.id);
  }

  function reden(tag: number) {
    if (!mag("gerede", tag)) return;
    v.umhoeren(wer === "helfer");
    const rng = zufall("gerede");
    for (let i = 0; i < 6 && v.worte > 0; i++) {
      // Das Thema, um das es am schlechtesten steht. Was schon ganz mutig ist, braucht kein Wort mehr.
      const g = v.gerede.filter(x => x.stufe < 2).sort((a, b) => a.stufe - b.stufe)[0];
      if (!g) return;
      const hoert = g.leute.filter(x => x.gewicht > 0 && Math.abs(x.glaubt ?? 0) < 3);
      if (!hoert.length) return;
      if (wer === "probierer") { v.sagen(rng.pick(hoert).id, g.thema, rng.chance(0.7) ? 1 : -1); continue; }
      // Wer verdreht erzählt, dem macht man besser Angst. Wer übertreibt, ist der beste Bote.
      const rang = (x: typeof hoert[number]) => x.gewicht - (x.art === "leise" ? 1.5 : 0) + (x.art === "laut" ? 1 : 0) + ((x.glaubt ?? 0) < 0 ? 0.5 : 0);
      const ziel = rng.shuffle([...hoert]).sort((a, b) => rang(b) - rang(a))[0]!;
      const beweis = ziel.art !== "dreht" && ziel.gewicht < 3 ? g.beweise[0] : undefined;
      if (!v.sagen(ziel.id, g.thema, ziel.art === "dreht" ? -1 : 1, beweis)) return;
    }
  }

  return {
    morgens(tag: number) {
      v.abraeumen();
      reden(tag);
    },
    abends(tag: number) {
      if (v.plaetze && mag("regal", tag)) v.aufstellen(reihe());
    },
    /** Der erste Weg gehört dem Auftrag, danach lockt der Wegweiser. */
    folgtWegweiser: (tag: number, wege: number) => mag("orte", tag, "-" + wege),
    /** Der Forscher geht sonst kaum hinaus. Seit dort Rätsel stehen, geht er öfter. */
    neugierig: (tag: number) => wer === "forscher" && mag("orte", tag) && zufall("neugier").chance(0.6),
    kessel(m: Mischung, n: number) {
      if (v.ring < 1 || !mag("kessel", v.tag)) return false;
      const zahl = v.kessel(m, n, kesselVorlage(m));
      if (zahl) notiz(`Im Kessel ${zahl} Fläschchen auf einmal.`);
      return zahl > 0;
    },
    /** Meisterstücke füllen, wenn die Laternen versorgt sind. `kann` sagt, ob für ein Rezept alles da ist. */
    werkeln(tag: number, licht: boolean, kann: (m: Mischung) => Mischung | null, mittel: Map<string, Mischung>) {
      for (const p of v.flaschen) if (p.wirkung && !mittel.has(p.wirkung)) mittel.set(p.wirkung, p.rezept);
      for (const p of v.flaschen) if (p.ton !== null && !mitTon.has(p.ton)) mitTon.set(p.ton, p.rezept);
      if (!licht || !v.plaetze) return;
      let gebraut = false;
      for (const st of mag("stuecke", tag) ? v.stuecke : []) for (const { platz } of st.offen) {
        // Neu ablesen: Ein Fläschchen kann eben erst woanders eingesetzt worden sein
        const o = v.stuecke.find(x => x.id === st.id)?.offen.find(x => x.platz === platz);
        if (!o) continue;
        if (o.passt.length) {
          const p = v.flaschen.filter(x => o.passt.includes(x.id)).sort((a, b) => a.stufe - b.stufe || Number(a.zwei) - Number(b.zwei))[0]!;
          const r = v.einlegen(st.id, o.platz, p.id);
          if (r.fertig) notiz("Meisterstück fertig: " + st.id + ".");
          continue;
        }
        if (o.fraglich.some(id => v.einlegen(st.id, o.platz, id).ok)) { notiz("Ein fremdes Zeichen passt ins Meisterstück " + st.id + "."); continue; }
        if (o.zweit && mag("kelch", tag)) {
          const hat = (w: string) => v.flaschen.filter(p => p.wirkung === w && !p.zwei);
          for (const [x, y] of [[o.wirkung!, o.zweit], [o.zweit, o.wirkung!]] as const) {
            const paar = hat(x).flatMap(a => hat(y).map(b => ({ a, b, w: v.neigung(a.ton, b.ton) }))).filter(q => q.w === 1 || (q.w === null && wer !== "forscher"))[0];
            if (paar) { const art = v.mischen(paar.a.id, paar.b.id); if (art) notiz("Mischkelch: " + art + "."); break; }
          }
        }
        // Fehlt ein Zeichen ganz, braut man es nach, höchstens eines am Tag
        const fehlt = [o.wirkung, o.zweit].find(w => w && !v.flaschen.some(p => p.wirkung === w));
        const rezept = fehlt && mittel.get(fehlt);
        if (!gebraut && rezept && kann(rezept)) { gebraut = true; v.brauen(rezept); }
      }
      // Ein leeres Regal reift nichts: erst die Töne, die ein Meisterstück will, und ihre Freunde, sonst etwas Neues aus
      // dem, was reichlich da ist
      if (mag("regal", tag)) for (let i = 0; i < 3 && v.flaschen.length < v.plaetze + 2 && v.rest > 120; i++) {
        const da = new Set(v.flaschen.map(p => p.ton)), ziele = gesucht().flatMap(o => o.ton ?? []), freunde = [...mitTon.keys()].filter(t => ziele.some(z => v.neigung(z, t) === 1));
        const ton = wer === "probierer" ? undefined : [...ziele, ...freunde].find(t => !da.has(t) && mitTon.has(t) && kann(mitTon.get(t)!));
        if (ton !== undefined) { v.brauen(mitTon.get(ton)!); continue; }
        const viel = zufall("fuellen" + i).shuffle(Object.keys(v.vorrat).filter(x => v.haben(x, "none") >= 4));
        if (viel[0]) v.brauen({ steps: viel.slice(0, 2).map(material => ({ material, process: "none", dose: 1 })), vessel: v.gefaesse[0]!, heat: "none" });
      }
      if (wer === "probierer" && mag("kelch", tag)) {
        const [a, b] = zufall("kelch").shuffle(v.flaschen.filter(p => p.zeichen && !p.zwei));
        if (a && b && a.zeichen !== b.zeichen) v.mischen(a.id, b.id);
      }
    },
    behalten: () => v.plaetze && !fall.ohne?.includes("regal") ? 6 + v.plaetze : 8,
    verkaufen() {
      const regal = this.behalten() > 8, n = v.flaschen.length - (this.behalten() - 2);
      const liste = v.flaschen;
      // Ohne Regal das Älteste. Mit Regal zuerst, was fertig gereift ist, dann das ohne Zeichen.
      if (regal) liste.sort((a, b) => Number(b.stufe >= 2) - Number(a.stufe >= 2) || Number(!!a.zeichen) - Number(!!b.zeichen) || a.id - b.id);
      v.verkaufen(liste.slice(0, n).map(p => p.id));
    },
    /** Zwei Versuchsreihen am Tag, in denen sich je eine Sache ändert. Danach folgt er dem Vorschlag des Notizbuchs zu
     * einer offenen Vermutung, bis zu dreimal am Tag. */
    pruefen(zeit: (minuten: number) => boolean, reserviert: ReadonlySet<string | undefined>) {
      if (!mag("pruefen", v.tag)) return;
      const rng = zufall("reihe");
      for (let i = 0; i < 2 && zeit(200); i++) {
        const da = rng.shuffle(Object.keys(v.vorrat).filter(x => v.haben(x, "none") >= 5 && !reserviert.has(x)));
        if (!da.length) break;
        const steps = da.slice(0, rng.int(1, 2)).map(material => ({ material, process: "none" as const, dose: 2 as const }));
        const m = { steps, vessel: rng.pick(v.gefaesse), heat: "none" as const, probe: true }, neu = da.find(x => !steps.some(y => y.material === x));
        const andere: Mischung[] = [
          ...v.gefaesse.filter(x => x !== m.vessel).map(vessel => ({ ...m, vessel })),
          ...(v.ring >= 1 ? (["low", "high"] as const).map(heat => ({ ...m, heat })) : []),
          ...(steps.length > 1 ? [{ ...m, steps: [...steps].reverse() }] : []),
          ...(neu ? [{ ...m, steps: [...steps, { material: neu, process: "none" as const, dose: 1 as const }] }] : []),
        ];
        const a = v.brauen(m);
        for (const x of rng.shuffle(andere).slice(0, 2)) {
          if (!a || !zeit(100)) break;
          const b = v.brauen(x);
          if (b) v.vergleichen(a.id, b.id);
        }
      }
      for (let i = 0; i < 3 && zeit(120); i++) {
        const x = v.vorschlag();
        if (!x) return;
        if (v.phase !== x.stunde) { if (x.stunde === "dawn") return; v.warten([x.stunde]); }
        if (!zeit(40) || v.phase !== x.stunde) return;
        for (const st of x.m.steps) if (st.process !== "none") { const fehlt = st.dose - v.haben(st.material, st.process); if (fehlt > 0) v.verarbeiten(st.material, st.process, fehlt); }
        const r = v.brauen(x.m);
        if (!r || r.befund.backfire) return;
        for (const regel of v.beweisen()) notiz("Geprüft und im Kodex: " + regel);
      }
    },
  };
}
