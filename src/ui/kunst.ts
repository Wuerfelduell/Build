// Screens of the later craft (src/game/kunst.ts): the Reiferegal with its book of tones, and the Mischkelch with the
// Meisterstücke and the joining of two bottles.
import { BALANCE } from "../game/balance.ts";
import {
  KUNST_TEXT, REIFE_NAME, UEBUNG_NAME, UEBUNG_TEXT, forderungText, hoerbar, kreisVon, kunstOf, legeEin, mische, mischHindernis, moeglich, nimmAusRegal, passtZu, pruefeStuecke, regal,
  reifeFehlt, reifeStufe, stelleInsRegal, stueckDef, tausche, tonName, tonVon, uebung, vorhersage, wissen, type Forderung, type StueckStand,
} from "../game/kunst.ts";
import type { Recipe } from "../game/rezepte.ts";
import { day, type Potion, type RunState } from "../game/run.ts";
import { button, card, empty, field, h, heading, meter, row, select } from "./dom.ts";
import { art, icon } from "./icons.ts";
import { potionLabel, potionReading, type View } from "./views.ts";
import "./kunst.css";

const zahl = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const ergebnis = (n: number) => (n > 1 ? "reift schnell" : n === 1 ? "reift" : n === 0 ? "ruht" : n === -1 ? "leidet" : "leidet sehr");
const flaschenBild = (p: Potion) => art("ves:" + p.exp.vessel, "flask");

function reifeZeile(p: Potion): HTMLElement {
  const fehlt = reifeFehlt(p), st = reifeStufe(p), ab = BALANCE.kunst.reifAb, von = st ? ab[st - 1]! : 0, bis = ab[st] ?? von;
  return h("div", "reife", h("span", "small", REIFE_NAME[st]!), fehlt === null ? null : meter((p.reife ?? 0) - von, bis - von, "reifung", `Bis ${REIFE_NAME[st + 1]}: ${(p.reife ?? 0) - von} von ${bis - von}`));
}

// ---------- Reiferegal ----------

export function reifeSeite(v: View): HTMLElement {
  const s = v.g.s, r = regal(s), letzte = kunstOf(s).letzte, frei = r.includes(null);
  const plaetze = r.map((p, i) => {
    const war = letzte?.tag === day(s) ? letzte.summen[i] : null;
    if (!p) return h("li", "reife-platz leer", h("span", "dim small", `Platz ${i + 1}`), h("span", "dim", "leer"));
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
    h("p", "dim", "Jedes Fläschchen hat einen Grundton: den Sinn, der am lautesten aus ihm spricht. Über Nacht reift es neben einem Ton, den es mag, und leidet neben einem, den es meidet. Auch Fläschchen ohne Zeichen sind Nachbarn. Gereift wirkt es stärker, brennt länger in der Laterne, und wer es bekommt, zahlt mehr und traut dir mehr."),
    h("ol", "reife-reihe", ...plaetze),
    h("h3", "", "Dazustellen"),
    s.potions.length ? h("div", "saat-wahl", ...s.potions.map((p) => {
      const b = button("", () => { if (stelleInsRegal(s, p.id)) v.changed(); }, { disabled: !frei, cls: "saat", key: "reife-hin-" + p.id });
      b.append(flaschenBild(p), h("strong", "", p.name), h("span", "small", tonName(s, tonVon(s, p))), h("span", "small dim", potionReading(s, p)));
      return b;
    })) : empty("Du trägst kein Fläschchen bei dir."),
    s.potions.length && !frei ? h("p", "small dim", "Das Regal ist voll.") : null,
    toeneBuch(s));
}

/** What the keeper has worked out about each tone; only what is certain is written down. */
function toeneBuch(s: RunState) {
  const alle = hoerbar(s), gesehen = kunstOf(s).gesehen;
  return h("div", "", h("h3", "", "Was du über die Töne weißt"),
    h("div", "toene", ...alle.map((t) => {
      const m = moeglich(s, t), mag = [...new Set(m.map((n) => n.mag))], meidet = [...new Set(m.flatMap((n) => n.meidet ?? []))];
      const n = gesehen.filter((b) => b.ton === t).length, andere = kreisVon(s, t).length;
      const zeile = (wort: string, xs: number[]) => h("p", "small", h("span", "dim", wort + " "), !xs.length && n ? "nichts" : xs.length === 1 ? h("strong", "", tonName(s, xs[0]!)) : xs.length < andere ? xs.map((x) => tonName(s, x)).join(" oder ") : "noch offen");
      const el = card(h("strong", "ton", tonName(s, t)), zeile("mag", mag), zeile("meidet", meidet), h("p", "small dim", m.length === 1 ? "Verstanden." : n ? `${n} ${n === 1 ? "Beobachtung" : "Beobachtungen"}` : "Noch nie neben einem anderen Ton gesehen."));
      if (m.length === 1) el.classList.add("focus");
      return el;
    })));
}

// ---------- Mischkelch ----------

const wahl = { seite: "stuecke" as "stuecke" | "vereinen", a: "", b: "", platz: new Map<string, string>(), text: "" };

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
  return [h("p", "dim", "Dinge, die der alte Meister nie fertig bekommen hat. Sie eilen nicht. Was darin sitzt, bleibt darin."),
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
    // Bottles that surely fit first, then the ones that might
    const liste = s.potions.map((p) => ({ p, m: passtHinweis(s, x.will, p) })).filter(({ m }) => m !== "✗ ").sort((a, b) => Number(b.m === "✓ ") - Number(a.m === "✓ "));
    const sel = select(`Fläschchen für: ${forderungText(s, x.will)}`, "stueck-" + key, liste.map(({ p, m }) => [String(p.id), m + potionLabel(s, p)] as const), wahl.platz.get(key) ?? "", (val) => wahl.platz.set(key, val));
    el.append(h("div", "stueck-platz", h("p", "", h("strong", "", forderungText(s, x.will))),
      liste.length ? row(sel, button("Einlegen", () => { const r = legeEin(s, st.id, i, Number(sel.value)); v.changed(r.text, r.fertig ? "win" : r.ok ? "info" : "danger"); }, { cls: "primary", key: "einlegen-" + key })) : h("p", "small dim", "Nichts, was du trägst, passt.")));
  });
  return el;
}

function vereinen(v: View): (HTMLElement | null)[] {
  const s = v.g.s, mit = s.potions.filter((p) => p.effect && !p.zweit);
  const kopf = h("p", "dim", "Gieß das zweite Fläschchen in das erste. Mag der Grundton des ersten den des zweiten, trägt es danach beide Zeichen. Meidet er ihn, verdirbt das zweite. Im Kampf und in der Laterne zählt weiter nur das erste Zeichen.");
  if (s.ring < BALANCE.kunst.mischenAbRing) return [kopf, h("p", "notice", mischHindernis(s, undefined, undefined))];
  if (mit.length < 2) return [kopf, wahl.text ? h("p", "notice", wahl.text) : null, empty("Dafür brauchst du zwei Fläschchen mit verschiedenen Zeichen.")];
  const opts = mit.map((p) => [String(p.id), `${potionLabel(s, p)} · ${tonName(s, tonVon(s, p))}`] as const);
  const a = select("Erstes Fläschchen", "kelch-a", opts, wahl.a, (x) => { wahl.a = x; v.refresh(); }), b = select("Zweites Fläschchen", "kelch-b", opts, wahl.b, (x) => { wahl.b = x; v.refresh(); });
  if (a.value === b.value && wahl.b !== b.value) b.selectedIndex = 1;
  wahl.a = a.value; wahl.b = b.value;
  const pa = mit.find((p) => String(p.id) === a.value), pb = mit.find((p) => String(p.id) === b.value), nein = mischHindernis(s, pa, pb);
  const w = nein || !pa || !pb ? null : wissen(s, tonVon(s, pa), tonVon(s, pb));
  const satz = nein ?? (w === null ? "Wie sich diese beiden Töne vertragen, weißt du noch nicht. Das Reiferegal zeigt es, ohne dass etwas verdirbt." : w > 0 ? "Das wird ein Zweiklang." : w < 0 ? "Das zweite Fläschchen wird verderben." : "Diese beiden sind einander gleichgültig. Nichts wird geschehen.");
  const go = button("Vereinen", () => { const r = mische(s, Number(a.value), Number(b.value)); wahl.text = r.text; wahl.a = wahl.b = ""; v.changed(r.text, r.ok ? "win" : r.art === "verdorben" ? "danger" : "info"); }, { cls: "primary", disabled: !!nein, key: "kelch-go" });
  go.prepend(icon("flask"));
  return [kopf, wahl.text ? h("p", "notice", wahl.text) : null, h("div", "form-grid", field("Das erste", a), field("Das zweite, hineingegossen", b)), h("p", w !== null && w > 0 ? "success" : nein || (w !== null && w < 0) ? "danger" : "dim", satz), row(go)];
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
