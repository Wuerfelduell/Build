// One half of the split screen: turns a player's actions into walking, using places, moving a selection through the open
// window and fighting. The windows themselves are the solo game's; nothing here knows what they show.
import { h } from "../ui/dom.ts";
import type { App, Game } from "../ui/app.ts";
import type { WorldView } from "../world/index.ts";
import type { StationId } from "../game/stationen.ts";
import { stattName } from "../game/staetten.ts";
import type { WeltSzene } from "../world/szene.ts";
import { HAELFTE, TASTE, partner, schale, type Seite } from "./partner.ts";
import { RICHTUNGEN, naechstes, type Richtungstat, type Spieler, type Tat } from "./tasten.ts";
import "./koop.css";

const AUSWAHL = "button:not(:disabled),select:not(:disabled),textarea,input,summary";
const TEXT = "textarea,input:not([type=checkbox])";
/** What the other keeper is doing at a station, for the sign at the edge. */
const TUT: Record<StationId, string> = {
  werkbank: "steht an der Werkbank", feuer: "schürt das Feuer", regal: "sucht im Regal", instrumente: "misst am Messtisch", braukessel: "rührt im Kessel",
  moerser: "steht am Mörser", feuerschale: "verbrennt etwas", bottich: "weicht etwas ein", destille: "steht an der Destille", eiskiste: "öffnet die Eiskiste", grabkiste: "gräbt an der Grabkiste", mondfenster: "steht am Mondfenster",
  reiferegal: "steht am Reiferegal", mischkelch: "steht am Mischkelch", trockengestell: "steht am Trockengestell", lehrlingspult: "schreibt am Lehrlingspult", kompost: "steht am Komposthaufen",
  beet: "gräbt im Beet", brunnen: "schöpft am Brunnen", kraemer: "feilscht bei der Krämerin", laterne: "steht am Laternenpfahl", lehrbuch: "liest im Lehrbuch", haus: "redet mit jemandem",
};
const istRichtung = (t: Tat): t is Richtungstat => RICHTUNGEN.includes(t as Richtungstat);

/** Before Phaser starts: losing the browser's focus to the other half is no reason to stop walking. */
export function haelfteVorbereiten() {
  if (!HAELFTE) return;
  // Windows focus their buttons when they open; that must not pull the keyboard out of a note the other player writes
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (o?: FocusOptions) { if (!partner()?.schreibt()) focus.call(this, o); };
  document.documentElement.dataset.haelfte = String(HAELFTE);
  window.addEventListener("blur", (e) => { if (e.target !== window) return; e.stopImmediatePropagation(); schale()?.fokusWeg(); }, true);
  for (const art of ["keydown", "keyup"] as const) window.addEventListener(art, (e) => {
    if (!e.isTrusted || !schale()?.leite(e, HAELFTE)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}

export function haelfteStarten(g: Game, app: App, view: WorldView, neueWelt: () => void): Seite {
  const gehalten = new Set<Richtungstat>();
  /** Text field or list being edited (chosen with "ja" or clicked), until "zurueck". */
  let feld: HTMLElement | null = null;
  let feldWert = "";
  /** Where the selection stood, to find it again after a window redraws itself. */
  let merke: { el: HTMLElement; ort: string; key?: string; i: number } | null = null;
  let markiert: Element | null = null;
  let zuletztAktiv: Element | null = null;
  let ziehenGeplant = false;

  const taste = (key: string, code = key) => {
    const keyCode = key.length === 1 ? key.toUpperCase().charCodeAt(0) : { Escape: 27, F1: 112 }[key] ?? 0;
    for (const art of ["keydown", "keyup"]) document.body.dispatchEvent(new KeyboardEvent(art, { key, code, keyCode, bubbles: true, cancelable: true } as KeyboardEventInit));
  };
  const letzte = (sel: string) => { const l = document.querySelectorAll<HTMLElement>(sel); return l[l.length - 1] ?? null; };
  /** The window the player is in, topmost first; null in the open world. */
  const fenster = () => letzte(".seite") ?? letzte(".lost") ?? letzte(".kampf") ?? letzte("#panel:not([hidden])");
  const ort = (f: HTMLElement) => (f.id === "panel" ? `panel:${f.dataset.tab}` : f.className);
  const waehlbar = (f: HTMLElement) => [...f.querySelectorAll<HTMLElement>(AUSWAHL)].filter((el) => el.getClientRects().length && !el.closest(".close-button,.book-tabs"));
  const imFeld = () => (feld?.isConnected ? feld : (feld = null));

  const waehle = (f: HTMLElement, el: HTMLElement | undefined, alle = waehlbar(f)) => {
    merke = el ? { el, ort: ort(f), key: el.dataset.control, i: alle.indexOf(el) } : null;
  };
  /**
   * Keeps a selection in the open window. It is the half's own, not the browser's focus: of two pages side by side only
   * one can have that. Where the game (or a click) puts the focus, the selection follows; a redraw keeps its place.
   */
  const halteWahl = (f: HTMLElement) => {
    const an = document.activeElement;
    const neu = an !== zuletztAktiv && an instanceof HTMLElement && an !== f && f.contains(an) && an.matches(AUSWAHL) && !an.closest(".book-tabs") ? an : null;
    zuletztAktiv = an;
    if (neu) { waehle(f, neu); return; }
    const hier = merke?.ort === ort(f);
    if (hier && merke!.el.isConnected && !(merke!.el as HTMLButtonElement).disabled) return;
    const alle = waehlbar(f), kampf = f.classList.contains("kampf"), key = merke?.key, i = merke?.i ?? 0;
    // A fight redraws with every step and starts again at its main action; a window goes on where it was
    const wieder = hier && !kampf ? (key && alle.find((el) => el.dataset.control === key)) || alle[Math.min(i, alle.length - 1)] : undefined;
    waehle(f, wieder ?? (kampf ? alle.find((el) => el.classList.contains("primary")) : alle.find((el) => el.closest(".body"))) ?? alle.find((el) => el.classList.contains("primary")) ?? alle[0], alle);
  };
  const rollbar = (f: HTMLElement, el: Element | null) => {
    for (let x = el; x && f.contains(x); x = x.parentElement) if (x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY)) return x;
    return [f, ...f.querySelectorAll(".body,.seite-page,.fight-stage,.lost-page")].find((x) => x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY)) ?? null;
  };
  /** The notebook lies open in columns: where nothing stands in the same row, left and right reach the nearest thing in the next column. */
  const spalteDaneben = (alle: readonly HTMLElement[], von: number, t: Richtungstat): number => {
    const hier = alle[von]!.closest(".notebook-page");
    if (!hier || (t !== "links" && t !== "rechts")) return -1;
    const a = alle[von]!.getBoundingClientRect(), x = hier.getBoundingClientRect().left;
    let best = -1, wert = Infinity;
    alle.forEach((el, i) => {
      const dx = (el.closest(".notebook-page")?.getBoundingClientRect().left ?? x) - x, vor = t === "rechts" ? dx : -dx;
      if (vor <= 2) return;
      const w = vor * 100 + Math.abs(el.getBoundingClientRect().top - a.top);
      if (w < wert) { wert = w; best = i; }
    });
    return best;
  };
  const gehe = (f: HTMLElement, t: Richtungstat) => {
    const alle = waehlbar(f), von = merke ? alle.indexOf(merke.el) : -1;
    let i = von < 0 ? (alle.length ? 0 : -1) : naechstes(alle.map((el) => el.getBoundingClientRect()), von, t);
    if (i < 0 && von >= 0) i = spalteDaneben(alle, von, t);
    const roll = rollbar(f, merke?.el ?? null);
    if (t === "hoch" || t === "runter") {
      const r = alle[i]?.getBoundingClientRect(), k = roll?.getBoundingClientRect();
      const schritt = (roll?.clientHeight ?? 0) * 0.45;
      // Long pages without buttons scroll; a far control is reached by scrolling towards it first
      if (roll && k && (!r || r.top > k.bottom + schritt || r.bottom < k.top - schritt)) { roll.scrollBy({ top: t === "runter" ? schritt : -schritt }); if (r || i < 0) return; }
    }
    if (i < 0) return;
    waehle(f, alle[i], alle);
    alle[i]!.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const feldZu = (uebernehmen: boolean) => {
    const el = imFeld();
    feld = null;
    if (!el) return;
    el.classList.remove("koop-feld");
    if (el instanceof HTMLSelectElement) {
      if (!uebernehmen) el.value = feldWert;
      else if (el.value !== feldWert) el.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      // A text field reports its change when it is left
      const f = fenster();
      el.blur();
      if (f && el.isConnected) waehle(f, el);
    }
  };
  const feldAuf = (el: HTMLElement) => {
    feld = el;
    feldWert = el instanceof HTMLSelectElement ? el.value : "";
    el.classList.add("koop-feld");
    el.focus({ preventScroll: true });
  };

  const imFenster = (f: HTMLElement, t: Tat) => {
    const el = imFeld();
    if (el) {
      if (t === "zurueck") feldZu(false);
      else if (t === "ja") feldZu(true);
      else if (el instanceof HTMLSelectElement && istRichtung(t)) {
        const n = el.options.length, d = t === "hoch" || t === "links" ? -1 : 1;
        if (n) el.selectedIndex = (el.selectedIndex + d + n) % n;
      }
      return;
    }
    const kampf = f.classList.contains("kampf");
    if (istRichtung(t)) { gehe(f, t); return; }
    if (t === "ja") {
      const an = merke?.el;
      // Timing is the heart of a fight: while a ring closes or the mark runs, the main key always means "now"
      if (kampf && f.querySelector(".defense-button,.timing-button")) { taste(" ", "Space"); return; }
      if (an && f.contains(an)) {
        if (an instanceof HTMLSelectElement || an.matches(TEXT)) feldAuf(an);
        else an.click();
      } else if (kampf) taste(" ", "Space");
      return;
    }
    if (t === "parade" && kampf) { taste("f", "KeyF"); return; }
    if (t === "zurueck") {
      if (f.classList.contains("seite")) taste("Escape");
      else if (f.id === "panel") app.close();
    }
  };

  const buch = (d: 1 | -1) => {
    const f = fenster();
    if (f && f.id !== "panel") return;
    const reihe = [...document.querySelectorAll<HTMLElement>(".hotbar .slot:not([hidden])")].map((b) => b.dataset.tab!);
    const i = reihe.indexOf(app.tab);
    const offen = !!f && !app.station;
    app.open((offen ? reihe[(i + d + reihe.length) % reihe.length]! : i >= 0 ? reihe[i]! : "notizbuch") as App["tab"]);
  };

  const seite: Seite = {
    n: HAELFTE as Spieler, g, app, letzteTat: 0,
    szene: () => view.szene(),
    schreibt: () => { const el = imFeld(); return !!el && el.matches(TEXT); },
    schreibe(e) {
      const el = imFeld();
      if (!el) return;
      el.focus({ preventScroll: true });
      if (e.key.length === 1) document.execCommand("insertText", false, e.key);
    },
    kaempft: () => view.blocking(),
    amBoss: () => view.amBoss(),
    bossRunde: () => view.bossRunde(),
    taste: (e) => taste(e.key, e.code),
    waehltZahl: () => !!fenster()?.matches(".kampf,.begegnung"),
    zahl(z) { seite.letzteTat = Date.now(); taste(z, `Digit${z}`); },
    tat(t, an, wieder) {
      if (istRichtung(t)) { if (an) gehalten.add(t); else gehalten.delete(t); }
      if (!an) return;
      const f = fenster();
      if (wieder && !f) return;
      seite.letzteTat = Date.now();
      if (t === "pause") { g.paused = !g.paused; g.save(); app.renderHud(); return; }
      if (t === "buchVor" || t === "buchNach") { if (!imFeld()) buch(t === "buchVor" ? 1 : -1); return; }
      if (f) { halteWahl(f); imFenster(f, t); return; }
      if (t === "ja") { gehen(); view.useNearby(); }
      // F outside a fight switches the graphics, as in the solo game (player 1's key only)
      if (t === "parade" && HAELFTE === 1) taste("f", "KeyF");
    },
    nachziehen() {
      if (ziehenGeplant) return;
      ziehenGeplant = true;
      requestAnimationFrame(() => {
        ziehenGeplant = false;
        app.renderHud();
        view.nachschub();
        if (!imFeld()) app.render();
      });
    },
    neueWelt,
  };

  /** Held directions walk while no window is open. */
  const gehen = () => {
    const frei = !fenster();
    const an = (t: Richtungstat) => (frei && gehalten.has(t) ? 1 : 0);
    view.setMove((an("rechts") - an("links")) as -1 | 0 | 1, (an("runter") - an("hoch")) as -1 | 0 | 1);
  };

  // Mouse in this half: it counts as this player's hand, and a clicked text field takes the keyboard
  document.addEventListener("pointerdown", (e) => {
    seite.letzteTat = Date.now();
    const el = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>(TEXT) : null;
    if (imFeld() && imFeld() !== el) feldZu(true);
    if (el) feldAuf(el);
  }, true);

  // The other player as a small sign at the edge of the picture: where they are right now
  const zeichen = h("div", "koop-wo");
  zeichen.setAttribute("aria-live", "off");
  document.body.append(zeichen);
  const woIst = (p: Seite) => {
    const f = p.szene();
    if (p.kaempft()) return "kämpft im Nebel";
    if (f?.mode === "pfad") return f.statt ? `ist abseits: ${stattName(f.statt)}` : "ist auf dem Pfad";
    if (p.app.isOpen() && p.app.station) return TUT[p.app.station.id];
    if (p.app.isOpen()) return "liest";
    return f?.mode === "werkstatt" ? "ist in der Werkstatt" : p.g.where === "garten" ? "ist im Garten" : "ist im Dorf";
  };

  let allein = 0;
  const bild = () => {
    requestAnimationFrame(bild);
    gehen();
    const f = fenster();
    if (f) halteWahl(f); else merke = null;
    // While both choose, the digits on red's buttons would name keys that are green's
    document.documentElement.classList.toggle("zahlen-fremd", HAELFTE === 2 && !!partner()?.waehltZahl());
    const jetzt = f ? merke?.el ?? null : null;
    if (markiert !== jetzt) { markiert?.classList.remove("koop-wahl"); jetzt?.classList.add("koop-wahl"); markiert = jetzt; }
    const p = partner();
    const text = p ? `${p.n === 1 ? "Grün" : "Rot"} ${woIst(p)}` : "";
    if (zeichen.textContent !== text) zeichen.textContent = text;
    // The journey ended for both (the other one lost the fight): nobody stays out there alone
    if (view.szene()?.mode === "pfad" && !g.s.journey && !view.blocking() && !document.querySelector(".seite,.lost")) {
      if (++allein > 5) { allein = 0; view.heim(); g.toast("Allein findest du den Weg nicht weiter. Du bringst deine andere Hälfte zurück ans Tor.", "fog"); }
    } else allein = 0;
  };
  requestAnimationFrame(bild);
  for (const el of document.querySelectorAll<HTMLElement>(".esc-hinweis")) el.textContent = TASTE.zurueck;
  return seite;
}
