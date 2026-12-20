// Leitfaden box (top left, under the HUD): the goal, the next step, tonight's fog. Plus the welcome page on the very
// first start and the help page (H). Rules come from src/game/leitfaden.ts; this only draws them.
import { naechsterSchritt, nachtVorschau } from "../game/leitfaden.ts";
import { BALANCE } from "../game/balance.ts";
import { button, h } from "./dom.ts";
import type { Game } from "./app.ts";

const KEY_FOLDED = "lw-leitfaden-zu";
const KEY_WELCOMED = "lw-willkommen";

export class Leitfaden {
  private box = h("aside", "leitfaden");
  private folded = localStorage.getItem(KEY_FOLDED) === "1";
  private last = "";

  constructor(private g: Game) {
    this.box.setAttribute("aria-live", "polite");
    this.box.setAttribute("aria-label", "Leitfaden");
    document.body.append(this.box);
    window.addEventListener("keydown", (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input,textarea,select,[contenteditable=true]")) return;
      if (document.querySelector(".kampf,.lost")) return;
      const k = e.key.toLowerCase();
      if (k === "h" || e.key === "?" || e.key === "F1") { e.preventDefault(); hilfe(g); }
      if (k === "g") { e.preventDefault(); this.toggle(); }
    });
  }

  toggle() {
    this.folded = !this.folded;
    localStorage.setItem(KEY_FOLDED, this.folded ? "1" : "0");
    this.last = "";
    this.render();
  }

  render() {
    const s = this.g.s;
    const step = naechsterSchritt(s, this.g.c, this.g.where);
    const v = nachtVorschau(s);
    const sign = v.delta > 0 ? `+${v.delta}` : String(v.delta);
    const key = [this.folded, step.id, step.ziel, step.tipp, v.delta, v.zungen, v.hausFaellt, s.fog, v.teile.join()].join("|");
    if (key === this.last) return;
    this.last = key;
    const danger = s.fog + Math.max(0, v.delta) >= BALANCE.fogLossLevel - 2;
    const night = h("p", `lf-nacht ${v.delta > 0 ? (danger ? "danger" : "rise") : "fall"}`,
      h("strong", "", v.delta === 0 ? (v.teile[0] === "die ersten Nächte sind still" ? "Heute Nacht bleibt der Nebel noch still" : "Heute Nacht: der Nebel steht still") : `Heute Nacht: Nebel ${sign}`), v.zungen ? " (und Nebelzungen)" : "", v.hausFaellt ? h("span", "danger", " · ein Haus am Rand fällt") : null);
    night.title = v.teile.join("\n");
    const fold = button(this.folded ? "Leitfaden ▸" : "▾", () => this.toggle(), { cls: "lf-fold", title: "Leitfaden ein- und ausklappen (G)" });
    if (this.folded) { this.box.replaceChildren(h("div", "lf-head", fold, night)); return; }
    this.box.replaceChildren(
      h("div", "lf-head", h("span", "lf-ziel", step.ziel), fold),
      h("p", "lf-tipp", step.tipp),
      night,
      h("p", "lf-keys dim small", "H Hilfe · G Leitfaden · T Zeit schneller"),
    );
  }
}

/** First start ever: who you are, what to do, how to move. */
export function willkommen(g: Game) {
  if (localStorage.getItem(KEY_WELCOMED)) return;
  localStorage.setItem(KEY_WELCOMED, "1");
  seite(g, "Die letzte Werkstatt", [
    "Du bist die Hüterin oder der Hüter der letzten Werkstatt von Letzthof. Draußen steht der Nebel, das Vergessene. Er kommt jede Nacht ein Stück näher.",
    "Die Magie dieser Welt folgt Gesetzen, die niemand kennt. Du findest sie durch Versuche an der Werkbank heraus: Was du siehst, riechst und hörst, kommt ins Notizbuch.",
    "Die Leute bringen dir ihre Leiden. Ein passendes Fläschchen hilft ihnen. Laternen mit dem richtigen Gebräu drängen den Nebel zurück.",
    "Erreicht der Nebel die Werkstatt, ist die Welt verloren. Was du im Lehrbuch gelernt hast, bleibt.",
  ]);
}

export function hilfe(g: Game) {
  if (document.querySelector(".hilfe")) { document.querySelector(".hilfe")!.remove(); return; }
  seite(g, "Hilfe", [
    "Gehen: WASD oder Pfeiltasten, oder hinklicken. Benutzen: E (oder auf den Ort klicken).",
    "Bücher: N Notizbuch · Q Anliegen · I Inventar · P Protokoll · Esc schließt.",
    "Zeit: Umschalt+Leertaste Pause · T Zeit schneller (1×, 2×, 4×). Ein Tag dauert 10 Minuten.",
    "Brauen: an der Werkbank Zutaten anklicken (Reihenfolge zählt), Gefäß wählen, Brauen. Nur ein Fläschchen mit Zeichen wirkt.",
    "Zeichen lernen: Gib ein Fläschchen mit Zeichen einer Person, deren Leiden passen könnte. Wirkt es, weißt du, was das Zeichen bedeutet.",
    "Nebel: steigt jede Nacht um 1, mehr für abgelaufene Anliegen. Jede Laterne, die nachts hält, senkt ihn um 1. Halten genug, öffnet sich der nächste Ring.",
    "Der Leitfaden oben links sagt dir immer den nächsten sinnvollen Schritt. G klappt ihn ein.",
  ], "hilfe");
}

function seite(g: Game, title: string, lines: string[], cls = "") {
  const wasPaused = g.paused;
  g.paused = true;
  const root = h("div", `seite ${cls}`);
  const close = () => { root.remove(); g.paused = wasPaused; window.removeEventListener("keydown", esc, true); };
  const esc = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); close(); } };
  window.addEventListener("keydown", esc, true);
  const ok = button("Los geht's", close, { cls: "primary" });
  root.append(h("section", "seite-page", h("h2", "", title), ...lines.map((l) => h("p", "", l)), ok));
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.addEventListener("click", (e) => { if (e.target === root) close(); });
  document.body.append(root);
  ok.focus();
}
