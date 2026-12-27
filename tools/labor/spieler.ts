// Nur Bedienung und Gedächtnis. Auch eine falsche Vermutung kostet hier
// tatsächlich Zutaten und Zeit. Der allwissende Vergleich spielt separat.
import { stream } from "../../src/magic/rng.ts";
import type { Mischung, Sicht } from "./sicht.ts";
import { spaeteres } from "./spieler-spaet.ts";
import type { Fall, Spieler } from "./typen.ts";

type Gast = Exclude<Spieler, "kenner">;
type Flasche = Sicht["flaschen"][number];
const loeffel = [1, 2, 3] as const;
const schluessel = (m: Mischung) => JSON.stringify([m.steps, m.vessel, m.heat]);
const menge = (m: Mischung) => m.steps.reduce((n, st) => n + st.dose, 0);

// Der Forscher schreibt sich bei einer verwischten Menge zuerst die
// sparsamen Varianten auf. Alle Zeilen sind bloße Vermutungen.
function varianten(z: NonNullable<Sicht["zettel"]>) {
  let liste: Mischung[] = [{ steps: [], vessel: z.vessel, heat: z.heat ?? "none" }];
  for (const [j, material] of z.materials.entries()) {
    const process = z.processes?.[j] ?? "none";
    const lesbar = z.doses?.[j];
    const mengen = loeffel.filter(d => !lesbar || d === lesbar);
    liste = liste.flatMap(m => mengen.map(dose => ({ ...m, steps: [...m.steps, { material, process, dose }] })));
  }
  return liste.sort((a, b) => menge(a) - menge(b));
}

export function spiele(v: Sicht, spieler: Gast, seed: string, patzer: number, notiz: (text: string) => void, fall: Fall = {}) {
  const forscht = spieler === "forscher", hilft = spieler === "helfer", kaempft = spieler === "kaempfer";
  const probiert = spieler === "probierer";
  const erprobt = new Map<number, Mischung>();
  const versucht = new Set<string>();
  const mittel = new Map<string, Mischung>();
  const vonDerWand = new Set<string>();
  const zungenVersuche = new Set<string>();
  const statistik = { wege: 0, kaempfe: 0 };
  const spaet = spaeteres(v, spieler, seed, patzer, notiz, fall);
  const besten = () => ["stone", "copper", "iron", ...v.gefaesse].find(x => v.gefaesse.includes(x))!;
  const beschreibe = (m: Mischung) => m.steps.map(x => x.dose + "× " + v.name(x.material)).join(" + ");

  while (v.tag <= 40 && !v.ende) {
    const tag = v.tag;
    const strom = (name: string) => stream(seed, "labor-" + spieler + "-" + tag + "-" + name);
    const mischen = strom("mischen"), weg = strom("weg"), fehler = strom("patzer");
    const patzt = () => fehler.chance(patzer);
    const zeit = (min = 60) => !v.ende && v.tag === tag && v.rest > min;
    const betroffene = v.bitten;
    const zettel = v.zettel;
    const reserviert = new Set(v.kompass === null ? zettel?.materials : erprobt.get(4)?.steps.map(x => x.material));
    let rueckschlaege = 0;
    const geraten = new Set<number>();

    // Die Leute nennen Wirkungen und Mindeststärke. Unbekannte Zeichen
    // werden höchstens einmal pro Bitte am Tag ausprobiert.
    function helfen() {
      for (const bitte of v.bitten) {
        if (!zeit() || bitte.weg) continue;
        const passt = (p: Flasche) => (p.wirkung && bitte.hilft.includes(p.wirkung) && p.staerke! >= bitte.mindestens)
          || (p.zweit && bitte.hilft.includes(p.zweit.wirkung) && p.zweit.staerke >= bitte.mindestens);
        let flasche = v.flaschen.find(passt);
        if (!flasche && (hilft || probiert)) {
          const rezept = bitte.hilft.map(w => mittel.get(w)).find(m => m && verfuegbar(m));
          if (rezept) {
            v.brauen(rezept);
            flasche = v.flaschen.find(passt);
          }
        }
        if (!flasche && !geraten.has(bitte.id) && (hilft || probiert || bitte.frist === tag)) {
          geraten.add(bitte.id);
          flasche = v.flaschen.find(p => p.zeichen && !p.wirkung && bitte.hilft.some(w => !p.ausgeschlossen.some(a => a === w)));
        }
        if (!flasche) continue;
        const r = v.liefern(bitte.id, flasche.id);
        if (r.ok) {
          notiz("Anliegen von " + bitte.wer + " erfüllt.");
          if (flasche.wirkung) mittel.set(flasche.wirkung, flasche.rezept);
        }
      }
    }

    function aufbrechen(id: number, wohin: string) {
      if (!zeit(100)) return;
      const w = v.reisen(id, { umweg: kaempft && weg.chance(0.45), patzer, ort: spaet.folgtWegweiser(tag, statistik.wege), kaempft, forscht });
      if (!w) return;
      statistik.wege++;
      statistik.kaempfe += w.kaempfe.length;
      notiz("Weg " + wohin + (w.kaempfe.length ? " · " + w.kaempfe.join(", ") : "") + (w.orte ? " · " + w.orte : "") + (w.ziel ? " · angekommen" : " · umgekehrt"));
    }

    function verfuegbar(m: Mischung) {
      const braucht = new Map<string, number>();
      for (const st of m.steps) {
        const k = st.material + "/" + st.process;
        braucht.set(k, (braucht.get(k) ?? 0) + st.dose);
        if (braucht.get(k)! > v.haben(st.material, st.process)) return false;
      }
      return v.gefaesse.includes(m.vessel);
    }

    function vorbereiten(m: Mischung) {
      for (const st of m.steps) {
        if (!zeit(130)) break;
        const fehlend = st.dose - v.haben(st.material, st.process);
        if (fehlend <= 0) continue;
        if (v.pflanzen.includes(st.material) && v.muenzen > 4) {
          for (let i = 0; i < fehlend && v.haben(st.material, "none") < st.dose; i++) if (!v.saat(st.material)) break;
        }
        // In besonderen Läufen verkauft der Krämer unter der Theke, was nicht wächst
        const ware = v.theke?.ware.find(x => x.id === st.material);
        if (ware) while (v.haben(st.material, st.process) + v.haben(st.material, "none") < st.dose && v.muenzen >= ware.preis && v.nachkaufen(ware.id)) { /* Stück für Stück */ }
        if (st.process !== "none") v.verarbeiten(st.material, st.process, fehlend);
      }
    }

    spaet.morgens(tag);
    for (const b of betroffene) {
      v.fragen(b.id);
      if (hilft) v.fragen(b.id);
    }
    if (hilft) {
      for (const id of v.leute) if (zeit()) v.reden(id);
      notiz("Dorfrunde bei " + v.leute.length + " Leuten. " + betroffene.length + " offene Anliegen.");
      helfen();
    }
    for (const z of v.zungen) {
      if (!zeit() || patzt()) continue;
      for (const p of v.flaschen.filter(p => p.zeichen)) {
        const k = z.id + "/" + p.zeichen;
        if (zungenVersuche.has(k) || (p.staerke && p.staerke < z.staerke)) continue;
        zungenVersuche.add(k);
        if (v.vertreiben(z.id, p.id)) notiz("Nebelzunge vertrieben (" + z.ort + ").");
        break;
      }
    }

    if (zettel && !v.gefaesse.includes(zettel.vessel) && v.kaufen(zettel.vessel)) notiz("Gefäß vom Zettel gekauft.");
    const schale = v.angebot.find(x => x.id === "stone");
    if (forscht && schale && v.muenzen >= schale.preis) v.kaufen(schale.id);
    for (const a of v.ausbau) {
      if (v.muenzen >= a.preis + 16 && (a.id === "winde" || a.id === "docht" || a.id === "korb")) v.ausbauen(a.id);
    }
    const messgeraet = v.instrumente[0];
    if (forscht && messgeraet && v.muenzen >= 15 + messgeraet.preis) v.messen(messgeraet.id);

    if (!patzt()) v.beete.forEach((_, i) => v.ernten(i));
    else notiz("Ernte vergessen.");
    for (const [i, beet] of v.beete.entries()) {
      if (beet) continue;
      const pflanzen = v.pflanzen.filter(id => v.haben(id, "none") > 0);
      const saat = pflanzen.find(id => reserviert.has(id) && v.haben(id, "none") < 9)
        ?? pflanzen.find(id => !v.beete.includes(id));
      if (saat) v.saeen(i, saat);
    }
    for (const [id, n] of Object.entries(v.quellen)) {
      if (n > 0 && zeit(360) && (reserviert.has(id) || v.haben(id, "none") < (kaempft ? 2 : 5))) v.sammeln(id);
    }
    const zubett = () => { if (v.tag === tag && !v.ende) { spaet.abends(tag); v.schlafen(); } };
    if (!zeit()) { zubett(); continue; }

    if (v.grenze === "offen") aufbrechen(-1, "zum Kompass");
    else if (v.grenze === "kompass" && v.lichter.length < v.ziel) {
      const alt = v.vorrat;
      aufbrechen(-1, "zur Nebelwand");
      for (const [id, n] of Object.entries(v.vorrat)) if (n > (alt[id] ?? 0) + 1) vonDerWand.add(id);
    }
    for (const b of betroffene) {
      if (b.weg && (kaempft || hilft || (b.frist === tag && weg.chance(0.5)) || spaet.neugierig(tag))) aufbrechen(b.id, b.weg);
    }

    // Nach dem Kompass gibt es keinen neuen Zettel. Erst alte Lichter
    // prüfen, dann jeweils eine Zugabe von der Wand oder die Dosis ändern.
    const front = v.kompass === null ? v.ring : 4;
    function grenzversuche(): Mischung[] {
      const funde = [...vonDerWand];
      const liste: Mischung[] = [];
      for (const alt of [...erprobt.values()].reverse()) {
        liste.push(alt);
        for (const material of funde) {
          if (alt.steps.length < 5) liste.push({ ...alt, vessel: besten(), steps: [...alt.steps, { material, process: "none", dose: 1 }] });
          for (const i of alt.steps.keys()) {
            const steps = alt.steps.map((st, j) => i === j ? { ...st, material, process: "none" as const } : st);
            liste.push({ ...alt, vessel: besten(), steps });
          }
        }
      }
      for (const material of funde) for (const dose of loeffel) {
        liste.push({ steps: [{ material, process: "none", dose }], heat: "none", vessel: besten() });
      }
      return liste;
    }

    function mischeFrei(): Mischung | undefined {
      const stoffe = Object.keys(v.vorrat).filter(x => v.haben(x, "none") > 0 && !reserviert.has(x));
      if (!stoffe.length) return;
      const menge = probiert && mischen.chance(.65) ? 2 : 1;
      const steps = mischen.shuffle(stoffe).slice(0, menge).map(material => ({ material, process: "none" as const, dose: 1 as const }));
      return { vessel: kaempft || mischen.chance(.25) ? "clay" : besten(), heat: "none", steps };
    }

    const fehlt = () => v.ziel - v.lichter.filter(x => x.hielt !== false).length;
    const willLicht = !hilft || v.nebel >= 3 || v.vorschau() > 0;
    if (willLicht && fehlt() > 0 && zeit() && !v.zungen.some(z => z.ort === "laterne")) {
      const reihe = front === 4 ? grenzversuche() : zettel ? varianten(zettel) : [];
      const marke = (m: Mischung) => front + "-" + schluessel(m);
      const max = forscht ? 8 : kaempft ? 2 : 4;
      let versuche = 0;
      while (fehlt() > 0 && zeit() && rueckschlaege < 2) {
        const treffer = v.pfahl().filter(x => !x.grund).sort((a, b) => Number(b.morgen) - Number(a.morgen))[0];
        if (treffer) {
          const p = v.flaschen.find(x => x.id === treffer.id)!;
          if (!probiert || mischen.chance(.2)) v.merken(p.id);
          if (!v.anzuenden(p.id)) break;
          if (!erprobt.has(front)) notiz("Licht für Ring " + front + " gefunden mit " + beschreibe(p.rezept) + ".");
          erprobt.set(front, p.rezept);
          continue;
        }
        const bewaehrt = erprobt.get(front);
        if (bewaehrt && fehlt() > 1 && !versuche && spaet.kessel(bewaehrt, fehlt())) { versuche++; continue; }
        if (++versuche > max) break;
        const offen = reihe.filter(m => !versucht.has(marke(m)));
        let rezept = erprobt.get(front) ?? (probiert && offen.length ? mischen.pick(offen) : offen[0]);
        if (!rezept || (probiert && mischen.chance(.4))) rezept = mischeFrei();
        if (!rezept) break;
        if (patzt()) {
          const j = fehler.int(0, rezept.steps.length - 1);
          notiz("Beim Abmessen von " + v.name(rezept.steps[j]!.material) + " verzählt.");
          rezept = { ...rezept, steps: rezept.steps.map((x, i) => i === j ? { ...x, dose: fehler.pick(loeffel.filter(d => d !== x.dose)) } : x) };
        }
        if (!verfuegbar(rezept)) vorbereiten(rezept);
        if (!zeit() || !verfuegbar(rezept)) {
          notiz("Für das nächste Licht fehlt Nachschub (" + beschreibe(rezept) + ").");
          break;
        }
        if (zettel?.stunden?.length && front !== 4 && !zettel.stunden.includes(v.phase)) {
          if (patzt()) { notiz("Braustunde verpasst."); break; }
          v.warten(zettel.stunden);
          if (!zeit()) break;
        }
        const r = v.brauen(rezept);
        if (!r) break;
        versucht.add(marke(rezept));
        if (r.befund.backfire) { rueckschlaege++; notiz("Rückschlag bei " + beschreibe(rezept) + "."); }
        if ((!r.flasche || !v.pfahl().some(x => x.id === r.flasche && !x.grund)) && erprobt.get(front) === rezept) {
          erprobt.delete(front);
        }
      }
    }

    if (forscht && zeit(140) && rueckschlaege === 0) {
      // Vergleich mit genau einer geänderten Größe, gleiches Material
      // und gleiche Dosis. Das Notizbuch entscheidet über den Beweis.
      const probe = mischeFrei();
      if (probe) {
        const a = v.brauen({ ...probe, probe: true });
        const anders = v.gefaesse.find(x => x !== probe.vessel);
        const b = anders && v.brauen({ ...probe, probe: true, vessel: anders });
        if (a && b) {
          const neu = v.vergleichen(a.id, b.id);
          notiz("Gegenprobe mit " + beschreibe(probe) + " in zwei Gefäßen" + (neu ? " ergibt eine neue Vermutung." : "."));
        }
        if (a && zeit(130) && v.phase === "day") {
          v.warten(["dusk", "night"]);
          const d = zeit() && v.brauen({ ...probe, probe: true });
          if (d) v.vergleichen(a.id, d.id);
        }
        for (const regel of v.beweisen()) notiz("Im Kodex bewiesen: " + regel);
        spaet.pruefen(zeit, reserviert);
      }
    }
    for (let i = 0; i < (hilft ? 4 : probiert ? 3 : kaempft ? 1 : 0) && zeit(100) && rueckschlaege < 2; i++) {
      const m = mischeFrei();
      if (m && v.brauen(m)?.befund.backfire) rueckschlaege++;
    }
    if (zeit()) helfen();
    if (zeit() && (forscht || hilft)) {
      const p = v.flaschen.find(x => x.wirkung === "ward");
      if (p && v.nebel >= 2 && fehlt() <= 0) v.bann("laterne", p.id);
    }
    if (zeit()) spaet.werkeln(tag, fehlt() <= 0, m => verfuegbar(m) ? m : null, mittel);
    if (zeit() && v.flaschen.length > spaet.behalten()) spaet.verkaufen();
    if (hilft && zeit()) {
      v.warten(["night"]);
      if (zeit(10) && v.ruf && !patzt()) v.reden(v.ruf);
    }
    zubett();
  }
  return statistik;
}
