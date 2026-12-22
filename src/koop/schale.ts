// The page around a game for two (?koop): two halves side by side, one router for the keyboard and the gamepads, and the
// page both players see before they start and while they pause. The game itself runs in the halves (seite.ts).
import { button, h } from "../ui/dom.ts";
import type { Schale, Seite } from "./partner.ts";
import { BEIM_SCHREIBEN_FREI, Halter, padSpieler, padTaten, tatVon, zahlVon, type Spieler, type Tat } from "./tasten.ts";
import "./koop.css";

const ALLE_TATEN: readonly Tat[] = ["hoch", "runter", "links", "rechts", "ja", "zurueck", "parade", "buchVor", "buchNach", "pause"];
const HILFE: Record<Spieler, readonly [string, string][]> = {
  1: [["W A S D", "gehen, in Fenstern wählen"], ["E", "benutzen, drücken, zuschlagen, ausweichen"], ["F", "parieren"], ["1 bis 9", "Züge und Fläschchen im Kampf"], ["Esc", "Fenster schließen"], ["N Q L M I P", "Bücher"], ["Umschalt + Leertaste", "Pause für beide"]],
  2: [["Pfeiltasten", "gehen, in Fenstern wählen"], ["Enter", "benutzen, drücken, zuschlagen, ausweichen"], ["-", "parieren"], ["1 bis 9", "wie Grün; kämpft ihr beide: Ziffernblock"], ["Rücktaste", "Fenster schließen"], [". und ,", "Bücher, vor und zurück"], ["Gamepad", "Stick · A benutzen · B zurück · X parieren · LB RB Bücher · Start Pause"]],
};

export function starteSchale() {
  document.documentElement.classList.add("koop-schale");
  const seiten: Partial<Record<Spieler, Seite>> = {};
  const bereit = new Set<Spieler>();
  let begonnen = false;

  const halter = new Halter((n, tat, an, wieder) => {
    if (blatt.hidden) { seiten[n]?.tat(tat, an, wieder); return; }
    if (!an || wieder || !seiten[1] || !seiten[2]) return;
    if (!begonnen) { if (tat === "ja") melde(n); }
    else if (tat === "ja" || tat === "pause" || tat === "zurueck") weiter();
  });

  // ---------- the page for both ----------
  const titel = h("h2"), hinweis = h("p");
  const person = (n: Spieler) => {
    const bild = h("img");
    bild.src = `${import.meta.env.BASE_URL}art/figuren/${n === 1 ? "hueter" : "hueter2"}_unten_stand.png`;
    bild.alt = "";
    const el = h("section", "koop-person", bild, h("strong", "", n === 1 ? "Grün, links" : "Rot, rechts"),
      h("p", "koop-stand"), h("dl", "", ...HILFE[n].flatMap(([k, was]) => [h("dt", "", k), h("dd", "", was)])));
    el.dataset.n = String(n);
    return el;
  };
  const leute: Record<Spieler, HTMLElement> = { 1: person(1), 2: person(2) };
  const los = button("Weiterspielen", () => (begonnen ? weiter() : [1, 2].forEach((n) => melde(n as Spieler))));
  const allein = button("Allein weiterspielen", () => { seiten[1]?.g.save(); location.search = ""; });
  const blatt = h("div", "koop-blatt", h("section", "koop-buch", titel, hinweis, h("div", "koop-leute", leute[1], leute[2]), h("footer", "", los, allein)));
  const zeige = () => {
    const da = !!seiten[1] && !!seiten[2];
    titel.textContent = begonnen ? "Pause" : "Zu zweit in der Werkstatt";
    hinweis.textContent = begonnen ? "Die Zeit steht für euch beide still." : "Eine Siedlung, ein Vorrat, ein Nebel. Eine Hand im Garten und bei den Leuten, die andere an der Werkbank.";
    los.hidden = !da;
    los.textContent = begonnen ? "Weiterspielen" : "Beide bereit";
    for (const n of [1, 2] as const) {
      leute[n].classList.toggle("bereit", bereit.has(n));
      leute[n].querySelector(".koop-stand")!.textContent = begonnen ? "" : !da ? "Die Welt wird geladen …" : bereit.has(n) ? "Bereit" : `Drück ${n === 1 ? "E" : "Enter oder A"}`;
    }
  };
  const melde = (n: Spieler) => {
    if (!seiten[1] || !seiten[2]) return;
    bereit.add(n);
    if (bereit.size === 2 && !begonnen) { begonnen = true; seiten[1].g.halte--; blatt.hidden = true; halter.allesLos(); }
    zeige();
  };
  const weiter = () => {
    const g = seiten[1]!.g;
    g.paused = false;
    g.save();
    blatt.hidden = true;
    for (const s of Object.values(seiten)) s!.app.renderHud();
  };

  // ---------- the halves ----------
  const haelften = h("div", "koop-haelften");
  const oeffne = (n: Spieler) => {
    const p = new URLSearchParams(location.search);
    p.delete("koop");
    if (n === 2) { p.delete("neu"); p.delete("seed"); }
    p.set("haelfte", String(n));
    const f = h("iframe");
    f.title = n === 1 ? "Spieler Grün" : "Spieler Rot";
    f.src = `${location.pathname}?${p}`;
    haelften.append(f);
  };

  // ---------- keyboard ----------
  /** What each held key was when it went down (Shift may be let go before the space bar). */
  const unten = new Map<string, { n: Spieler; tat: Tat }>();
  const leite: Schale["leite"] = (e, haelfte) => {
    if (e.type === "keyup") {
      const t = unten.get(e.code);
      if (!t) return false;
      unten.delete(e.code);
      halter.loslassen(t.n, t.tat, `t:${e.code}`);
      return true;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    const schreiber = ([1, 2] as const).find((n) => seiten[n]?.schreibt());
    if (schreiber && blatt.hidden) {
      if (e.code === "Escape") { seiten[schreiber]!.tat("ja", true, false); return true; }
      if (schreiber === 2 || !BEIM_SCHREIBEN_FREI.has(e.code)) {
        if (haelfte === schreiber) return false;
        seiten[schreiber]!.schreibe(e);
        return true;
      }
    }
    const z = blatt.hidden ? zahlVon(e.code, (n) => !!seiten[n]?.waehltZahl()) : null;
    if (z) {
      if (!e.repeat) seiten[z.n]!.zahl(z.zahl);
      return true;
    }
    const t = tatVon(e.code, e.shiftKey);
    if (t) {
      if (!e.repeat) { unten.set(e.code, t); halter.druck(t.n, t.tat, `t:${e.code}`, performance.now()); }
      return true;
    }
    // Everything else on the keyboard (books, time, help) is player 1's, whichever half the browser thinks is active
    if (haelfte === 1 || e.key.length > 1 && e.key !== "F1") return false;
    if (blatt.hidden && !e.repeat) seiten[1]?.taste(e);
    return true;
  };
  for (const art of ["keydown", "keyup"] as const) window.addEventListener(art, (e) => { if (leite(e, 0)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  const fokusWeg = () => setTimeout(() => { if (!document.hasFocus()) { unten.clear(); halter.allesLos("t:"); } }, 0);
  window.addEventListener("blur", fokusWeg);

  // ---------- gamepads, and the pause page ----------
  /** What each pad held at the last look: only a fresh press counts, so the A that says "ready" does not open a door. */
  let padZuletzt = new Map<string, Set<Tat>>();
  const takt = (jetzt: number) => {
    requestAnimationFrame(takt);
    const pads = [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p && p.connected);
    const alle = pads.map((p) => p.index);
    const lage = new Map<string, Set<Tat>>();
    for (const p of pads) {
      const n = padSpieler(p.index, alle), q = `p${p.index}:${n}`, an = padTaten(p);
      lage.set(q, an);
      for (const t of ALLE_TATEN) if (!an.has(t)) halter.loslassen(n, t, q); else if (!padZuletzt.get(q)?.has(t)) halter.druck(n, t, q, jetzt);
    }
    // A pad was unplugged or changed hands: let go of what it held
    for (const q of padZuletzt.keys()) if (!lage.has(q)) halter.allesLos(q);
    padZuletzt = lage;
    halter.takt(jetzt);
    const g = seiten[1]?.g;
    if (begonnen && g && blatt.hidden === g.paused) { blatt.hidden = !g.paused; if (g.paused) halter.allesLos(); zeige(); }
  };

  const schale: Schale = {
    seiten,
    bereit(s) {
      seiten[s.n] = s;
      if (s.n === 1) { s.g.halte++; oeffne(2); }
      zeige();
    },
    leite, fokusWeg,
  };
  (window as unknown as { koopSchale: Schale }).koopSchale = schale;
  document.body.append(h("div", "koop", haelften, blatt));
  zeige();
  oeffne(1);
  requestAnimationFrame(takt);
}
