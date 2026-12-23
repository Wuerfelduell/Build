// An encounter on a fog path as a page of the grimoire: what is there, what you can do, what comes of it.
// Rules in src/game/wege.ts. The world stands still while the page is open.
import { FUNDSTUECKE, begegnungAn, gabeText, mitName, nebelName, preisText, waehle, type Ergebnis, type Slot } from "../game/wege.ts";
import type { Game } from "./app.ts";
import { button, h } from "./dom.ts";

export type BegegnungUi = {
  g: Game; slot: Slot;
  /** The picture, already drawn at double art size. */
  bild: HTMLCanvasElement | null;
  kunde(): string | null;
  /** Called at once when the choice is made (life, Sammlung), then `ende` when the page closes. */
  folgt(e: Ergebnis): void;
  ende(e: Ergebnis): void;
};

export function begegnungsSeite(o: BegegnungUi) {
  const { g, slot } = o, b = begegnungAn(g.s, slot);
  if (!b) return;
  g.halte++;
  const name = nebelName(g.s, g.c, `${g.s.journey?.weg}-${slot.art}${slot.index}`);
  const root = h("div", "seite begegnung"), page = h("section", "seite-page");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", b.titel);
  const bild = h("div", "bg-bild", o.bild);
  // Small things at two grid pixels per art pixel, big ones at one (the canvas has two per art pixel)
  if (o.bild) o.bild.style.width = `calc(var(--u) * ${o.bild.width / (o.bild.width > 52 ? 2 : 1)})`;
  const kopf = h("header", "bg-kopf", bild, h("h2", "", b.titel));
  let taste: (n: number) => void = () => {};
  const keys = (e: KeyboardEvent) => {
    // The help can lie on top of this page: then the keys are its own
    if (e.repeat || [...document.querySelectorAll(".seite")].at(-1) !== root) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); taste(-1); return; }
    const n = Number(e.key);
    if (n >= 1 && n <= 9) { e.preventDefault(); e.stopImmediatePropagation(); taste(n - 1); }
  };
  window.addEventListener("keydown", keys, true);

  const frage = h("div", "bg-wahl", ...b.wahl.map((w, i) => {
    const p = preisText(g.s, w.braucht);
    const knopf = button("", () => entscheide(i), { disabled: !p.geht, key: `wahl-${i}` });
    knopf.append(h("span", "", `${i + 1}. ${mitName(w.text, name)}`), h("span", "bg-preis", p.text));
    return knopf;
  }));
  page.append(kopf, h("p", "", mitName(b.text, name)), frage);
  root.append(page);
  document.body.append(root);
  frage.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  // Esc is always the way out: the last choice costs nothing (tests/wege.test.ts)
  taste = (n) => { const i = n < 0 ? b.wahl.length - 1 : n; if (b.wahl[i] && preisText(g.s, b.wahl[i].braucht).geht) entscheide(i); };

  function entscheide(i: number) {
    const e = waehle(g.s, g.c, slot, i, o.kunde);
    if (!e) return;
    o.folgt(e);
    const gut = [...e.zeilen, ...(e.leben > 0 ? [`+${e.leben} Leben`] : []), ...(e.sammlung ? [`+${e.sammlung} Sammlung im nächsten Kampf`] : [])];
    const schliessen = () => {
      root.remove();
      window.removeEventListener("keydown", keys, true);
      g.halte--;
      o.ende(e);
    };
    taste = (n) => { if (n <= 0) schliessen(); };
    const weiter = button(e.kampf ? "Kämpfen" : "Weiter", schliessen, { cls: "primary" });
    page.replaceChildren(kopf, h("p", "", e.text),
      ...(gut.length || e.leben < 0 ? [h("ul", "", ...gut.map((t) => h("li", "bg-gut", t)), ...(e.leben < 0 ? [h("li", "bg-schlecht", `−${-e.leben} Leben`)] : []))] : []),
      weiter);
    weiter.focus({ preventScroll: true });
  }
}

/** The keepsakes in the inventory: found ones with their gift, and how many are still out there. */
export function fundstueckListe(g: Game): HTMLElement[] {
  const da = FUNDSTUECKE.filter((x) => g.s.fundstuecke?.includes(x.id));
  return [h("h3", "", `Fundstücke (${da.length} von ${FUNDSTUECKE.length})`),
    da.length ? h("div", "item-grid", ...da.map((x) => h("article", "card", h("strong", "", x.name), h("p", "small", x.text), h("p", "small success", gabeText(x.gabe)))))
      : h("p", "empty", "Noch keins. Sie liegen draußen am Weg, bei denen, die dort warten, und in den Lichtungen abseits.")];
}
