// Screens of the later craft (src/game/kunst.ts): the Reiferegal with its book of tones, and the Mischkelch with the
// Meisterstücke and the joining of two bottles.
import { BALANCE } from "../game/balance.ts";
import {
  KUNST_TEXT, REIFE_NAME, UEBUNG_NAME, UEBUNG_TEXT, forderungText, hoerbar, kreisVon, kunstOf, legeEin, mische, mischHindernis, moeglich, nimmAusRegal, passtZu, pruefeStuecke, regal,
  reifeFehlt, reifeStufe, stelleInsRegal, stueckDef, tausche, tonName, tonVon, uebung, vorhersage, wissen, type Forderung, type StueckStand,
} from "../game/kunst.ts";
import type { Recipe } from "../game/rezepte.ts";
import { day, type Potion, type RunState } from "../game/run.ts";
import { button, card, ding, empty, h, heading, mehrfach, meter, row } from "./dom.ts";
import { art, icon } from "./icons.ts";
import { potionLabel, potionReading, stapel, type View } from "./views.ts";
import "./kunst.css";

const zahl = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const ergebnis = (n: number) => (n > 1 ? "reift schnell" : n === 1 ? "reift" : n === 0 ? "ruht" : n === -1 ? "leidet" : "leidet sehr");
const flaschenBild = (p: Potion) => art("ves:" + p.exp.vessel, "flask");

function reifeZeile(p: Potion): HTMLElement {
  const fehlt = reifeFehlt(p), st = reifeStufe(p), ab = BALANCE.kunst.reifAb, von = st ? ab[st - 1]! : 0, bis = ab[st] ?? von;
  return h("div", "reife", h("span", "small", REIFE_NAME[st]!), fehlt === null ? null : meter((p.reife ?? 0) - von, bis - von, "reifung", `Bis ${REIFE_NAME[st + 1]}: ${(p.reife ?? 0) - von} von ${bis - von}`));
}

// ---------- Reiferegal ----------

/** The empty place the keeper picked for the next bottle (null: the first one). */
let regalZiel: number | null = null;

export function reifeSeite(v: View): HTMLElement {
  const s = v.g.s, r = regal(s), ziel = regalZiel !== null && r[regalZiel] === null ? regalZiel : r.indexOf(null), letzte = kunstOf(s).letzte, frei = r.includes(null);
  const plaetze = r.map((p, i) => {
    const war = letzte?.tag === day(s) ? letzte.summen[i] : null;
    if (!p) {
      // An empty place is a button: the next bottle goes there
      const b = button(i === ziel ? "Hierhin" : "leer", () => { regalZiel = i; v.refresh(); }, { cls: i === ziel ? "an" : "", key: `reife-platz-${i}`, title: `Platz ${i + 1}: das nächste Fläschchen hierher` });
      b.setAttribute("aria-pressed", String(i === ziel));
      return h("li", "reife-platz leer" + (i === ziel ? " ziel" : ""), b);
    }
    const w = vorhersage(s, i);
    return h("li", "reife-platz" + (w === null ? "" : w > 0 ? " gut" : w < 0 ? " schlecht" : ""),
      h("div", "item-head", flaschenBild(p), h("strong", "", p.name)),
      h("p", "ton", tonName(s, tonVon(s, p))),
      h("p", "small dim", potionReading(s, p)),
      reifeZeile(p),
      h("p", "small " + (w === null ? "dim" : w > 0 ? "success" : w < 0 ? "danger" : "dim"), "Heute Nacht: " + (w === null ? "ungewiss" : ergebnis(w))),
      row(
        button("◂", () => { tausche(s, i, -1); v.changed(); }, { disabled: i === 0, title: `${p.name} einen Platz nach vorn`, key: `reife-vor-${i}` }),
        button("Nehmen", () => { nimmAusRegal(s, i); v.changed(); }, { cls: "small", key: `reife-weg-${i}` }),
        button("▸", () => { tausche(s, i, 1); v.changed(); }, { disabled: i === r.length - 1, title: `${p.name} einen Platz nach hinten`, key: `reife-nach-${i}` })),
      war === null || war === undefined ? null : h("p", "small dim", `Letzte Nacht hier: ${zahl(war)}`));
  });
  for (const b of plaetze.flatMap((x) => [...x.querySelectorAll<HTMLButtonElement>("button[title]")])) b.setAttribute("aria-label", b.title);
  return h("section", "stores kunst-seite", heading("Reiferegal"),
    h("p", "dim", "Über Nacht reift ein Fläschchen neben einem Ton, den es mag, und leidet neben einem, den es meidet. Auch Fläschchen ohne Zeichen sind Nachbarn. Gereift wirkt es stärker, brennt länger, und wer es bekommt, zahlt mehr und traut dir mehr."),
    h("ol", "reife-reihe", ...plaetze),
    h("h3", "", frei ? `Auf Platz ${ziel + 1} stellen` : "Dazustellen"),
    s.potions.length ? h("div", "saat-wahl", ...s.potions.map((p) => {
      const b = button("", () => { if (stelleInsRegal(s, p.id, ziel)) { regalZiel = null; v.changed(); } }, { disabled: !frei, cls: "saat", key: "reife-hin-" + p.id });
      b.append(flaschenBild(p), h("strong", "", p.name), h("span", "small", tonName(s, tonVon(s, p))), h("span", "small dim", potionReading(s, p)));
      return b;
    })) : empty("Du trägst kein Fläschchen bei dir."),
    s.potions.length && !frei ? h("p", "small dim", "Das Regal ist voll.") : null,
    toeneBuch(s));
}

/** What the keeper has worked out about each tone; only what is certain is written down. */
function toeneBuch(s: RunState) {
  const alle = hoerbar(s), gesehen = kunstOf(s).gesehen;
  // Tones nobody has seen beside another one: one line, not a card each that says nothing
  const fremd = alle.filter((t) => !gesehen.some((b) => b.ton === t) && moeglich(s, t).length > 1);
  return h("div", "", h("h3", "", "Was du über die Töne weißt"),
    fremd.length ? h("p", "small dim", `Noch nie neben einem anderen Ton gesehen: ${fremd.map((t) => tonName(s, t)).join(", ")}.`) : null,
    h("div", "toene", ...alle.filter((t) => !fremd.includes(t)).map((t) => {
      const m = moeglich(s, t), mag = [...new Set(m.map((n) => n.mag))], meidet = [...new Set(m.flatMap((n) => n.meidet ?? []))];
      const n = gesehen.filter((b) => b.ton === t).length, andere = kreisVon(s, t).length;
      const zeile = (wort: string, xs: number[]) => h("p", "small", h("span", "dim", wort + " "), xs.length === 1 ? h("strong", "", tonName(s, xs[0]!)) : xs.length < andere ? xs.map((x) => tonName(s, x)).join(" oder ") : "noch offen");
      const el = card(h("strong", "ton", tonName(s, t)), zeile("mag", mag), zeile("meidet", meidet), h("p", "small dim", m.length === 1 ? "Verstanden." : `${n} ${n === 1 ? "Beobachtung" : "Beobachtungen"}`));
      if (m.length === 1) el.classList.add("focus");
      return el;
    })));
}

// ---------- Mischkelch ----------

const wahl = { seite: "stuecke" as "stuecke" | "vereinen", a: "", b: "", text: "" };

export function kelchSeite(v: View): HTMLElement {
  const s = v.g.s;
  const reiter = h("nav", "subtabs laden-reiter", ...([["stuecke", "Meisterstücke"], ["vereinen", "Vereinen"]] as const).map(([id, name]) => {
    const b = button(name, () => { wahl.seite = id; v.refresh(); }, { key: "kelch-" + id });
    if (id === wahl.seite) b.classList.add("on");
    b.setAttribute("aria-pressed", String(id === wahl.seite));
    return b;
  }));
  return h("section", "stores kunst-seite", heading("Mischkelch"), reiter, ...(wahl.seite === "stuecke" ? stuecke(v) : vereinen(v)));
}

function stuecke(v: View): (HTMLElement | null)[] {
  const s = v.g.s, alle = [...pruefeStuecke(s)].sort((a, b) => Number(a.fertig !== undefined) - Number(b.fertig !== undefined));
  const rest = Math.min(3, s.ring + 1);
  return [h("p", "dim", "Dinge, die der alte Meister nie fertig bekommen hat. Sie eilen nicht. Was passt, bleibt darin. Was nicht passt, behältst du."),
    h("div", "stueck-liste", ...alle.map((st) => stueckKarte(v, st))),
    s.ring < 3 ? h("p", "small dim", `Hinter Ring ${rest} liegen weitere.`) : null];
}

/** The bottle fits, does not fit, or carries a sign the keeper cannot read yet. */
const passtHinweis = (s: RunState, w: Forderung, p: Potion) => {
  const fremd = [p.effect, p.zweit?.effect].some((e) => e && !s.knownEffects.includes(e));
  return w.wirkung && fremd ? "? " : passtZu(s, w, p) ? "✓ " : "✗ ";
};

function stueckKarte(v: View, st: StueckStand): HTMLElement {
  const s = v.g.s, t = KUNST_TEXT.stuecke[st.id], def = stueckDef(st.id), fertig = st.fertig !== undefined;
  const bild = document.createElement("img");
  bild.src = `${import.meta.env.BASE_URL}art/stationen/${def.bild}.png`; bild.alt = ""; bild.draggable = false; bild.className = "pix";
  const el = card(h("div", "item-head", h("span", "stueck-bild" + (fertig ? "" : " offen"), bild), h("strong", "", t.name), h("span", fertig ? "success small" : "dim small", fertig ? `Fertig seit Tag ${st.fertig}` : `${st.plaetze.filter((x) => x.voll).length} von ${st.plaetze.length}`)),
    h("p", "erzaehlt", fertig ? t.fertig : t.text), h("p", "small " + (fertig ? "success" : "dim"), (fertig ? "" : "Fertig: ") + def.hilft));
  if (fertig) return el;
  st.plaetze.forEach((x, i) => {
    const key = `${st.id}-${i}`;
    if (x.voll) { el.append(h("p", "stueck-platz voll success", `✓ ${forderungText(s, x.will)} · ${x.voll}`)); return; }
    // Bottles that surely fit stand there with their button. The ones whose sign is still unknown are tried in one go: a
    // bottle that does not fit is never lost.
    const mit = stapel(s.potions).map((y) => ({ ...y, m: passtHinweis(s, x.will, y.p) })), sicher = mit.filter(({ m }) => m === "✓ "), offen = mit.filter(({ m }) => m === "? ");
    const lege = (ps: readonly Potion[]) => {
      for (const p of ps) { const r = legeEin(s, st.id, i, p.id); if (r.ok) { v.changed(r.text, r.fertig ? "win" : "info"); return; } }
      v.changed(ps.length === 1 ? "Es passt nicht. Das Fläschchen behältst du." : "Keins davon passt. Du behältst sie alle.", "info");
    };
    el.append(h("div", "stueck-platz", h("p", "", h("strong", "", forderungText(s, x.will))),
      ...sicher.map(({ p, n }) => ding(flaschenBild(p), p.name + mehrfach(n), potionReading(s, p), button("Einlegen", () => lege([p]), { cls: "primary", key: `einlegen-${key}-${p.id}` }))),
      offen.length ? button(offen.length === 1 ? `${offen[0]!.p.name} probieren` : `${offen.length} unbekannte Fläschchen probieren`, () => lege(offen.map(({ p }) => p)), { key: "probieren-" + key }) : null,
      sicher.length || offen.length ? null : h("p", "small dim", "Nichts, was du trägst, passt.")));
  });
  return el;
}

function vereinen(v: View): (HTMLElement | null)[] {
  const s = v.g.s, mit = s.potions.filter((p) => p.effect && !p.zweit);
  const kopf = h("p", "dim", "Gieß das zweite Fläschchen in das erste. Mag der Grundton des ersten den des zweiten, trägt es danach beide Zeichen. Meidet er ihn, verdirbt das zweite. Im Kampf und in der Laterne zählt weiter nur das erste Zeichen.");
  if (s.ring < BALANCE.kunst.mischenAbRing) return [kopf, h("p", "notice", mischHindernis(s, undefined, undefined))];
  if (mit.length < 2) return [kopf, wahl.text ? h("p", "notice", wahl.text) : null, empty("Dafür brauchst du zwei Fläschchen mit verschiedenen Zeichen.")];
  // One shelf of bottles: the first tap is the one poured into, the second the one that goes in, a tap on a chosen one takes it back
  const da = (id: string) => mit.find((p) => String(p.id) === id);
  if (!da(wahl.a)) { wahl.a = da(wahl.b) ? wahl.b : ""; wahl.b = ""; }
  if (!da(wahl.b)) wahl.b = "";
  const pa = da(wahl.a), pb = da(wahl.b), nein = pa && pb ? mischHindernis(s, pa, pb) : null;
  const flaschen = h("div", "saat-wahl", ...mit.map((p) => {
    const id = String(p.id), platz = id === wahl.a ? 1 : id === wahl.b ? 2 : 0;
    const b = button("", () => {
      if (platz === 1) { wahl.a = wahl.b; wahl.b = ""; } else if (platz === 2) wahl.b = ""; else if (!wahl.a) wahl.a = id; else wahl.b = id;
      wahl.text = "";
      v.refresh();
    }, { cls: "saat" + (platz ? " an" : ""), key: "kelch-flasche-" + id });
    b.append(flaschenBild(p), h("strong", "", p.name), h("span", "small", tonName(s, tonVon(s, p))), h("span", "small dim", potionReading(s, p)), ...(platz ? [h("span", "small", platz === 1 ? "✓ das bleibt" : "✓ kommt hinein")] : []));
    b.setAttribute("aria-pressed", String(!!platz));
    return b;
  }));
  const w = nein || !pa || !pb ? null : wissen(s, tonVon(s, pa), tonVon(s, pb));
  const satz = !pa ? "Tipp das Fläschchen an, das bleiben soll." : !pb ? "Und jetzt das, das hineingegossen wird." : nein ?? (w === null ? "Wie sich diese beiden Töne vertragen, weißt du noch nicht. Das Reiferegal zeigt es, ohne dass etwas verdirbt." : w > 0 ? "Das wird ein Zweiklang." : w < 0 ? "Das zweite Fläschchen wird verderben." : "Diese beiden sind einander gleichgültig. Nichts wird geschehen.");
  const go = button("Vereinen", () => { const r = mische(s, Number(wahl.a), Number(wahl.b)); wahl.text = r.text; wahl.a = wahl.b = ""; v.changed(r.text, r.ok ? "win" : r.art === "verdorben" ? "danger" : "info"); }, { cls: "primary", disabled: !pa || !pb || !!nein, key: "kelch-go" });
  go.prepend(icon("flask"));
  return [kopf, wahl.text ? h("p", "notice", wahl.text) : null, flaschen, h("p", w !== null && w > 0 ? "success" : nein || (w !== null && w < 0) ? "danger" : "dim", satz), row(go)];
}

// ---------- Practised recipes ----------

/** How well a recipe goes by hand, for its card. Nothing before ring 1. */
export function uebungZeile(s: RunState, r: Recipe): HTMLElement | null {
  if (s.ring < 1) return null;
  const st = uebung(s, r), ab = BALANCE.kunst.uebungAb, n = r.gebraut ?? 0, von = st ? ab[st - 1]! : 0, bis = ab[st];
  return h("div", "uebung", h("p", "small", h("strong", "", UEBUNG_NAME[st]!), bis === undefined ? " · besser geht es nicht" : ` · noch ${bis - n} Fläschchen bis „${UEBUNG_NAME[st + 1]}“`),
    bis === undefined ? null : meter(n - von, bis - von, "reifung", `Übung: ${n - von} von ${bis - von}`),
    st ? h("p", "small dim", UEBUNG_TEXT.slice(1, st + 1).join(" ")) : null);
}
