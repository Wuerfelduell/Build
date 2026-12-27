// A book with a list on the left page and one opened entry on the right (Leute, Blätter). On a phone only one of the two
// shows: the list, or the opened entry with a way back. Each side scrolls by itself and keeps its place when redrawn.
import { button, h } from "./dom.ts";

const stelle = new Map<string, number>();

/** Keeps the scroll place of a part that is drawn anew on every change. A different `was` starts at the top. */
export function merkeStelle(el: HTMLElement, key: string): HTMLElement {
  el.addEventListener("scroll", () => stelle.set(key, el.scrollTop), { passive: true });
  const y = stelle.get(key);
  if (y) queueMicrotask(() => { el.scrollTop = y; });
  return el;
}

export type Eintrag = { id: string; kopf: (Node | null)[]; cls?: string; /** Heading above this entry. */ titel?: string };

export function zweiseitig(o: { key: string; name: string; liste: readonly Eintrag[]; offen: string | null; waehle(id: string | null): void; seite: HTMLElement; zurueck: string; fuss?: HTMLElement | null }): HTMLElement {
  const erster = o.offen ?? o.liste[0]?.id;
  const liste = h("nav", "zs-liste", ...o.liste.flatMap((e) => {
    const b = button("", () => o.waehle(e.id), { cls: `zs-eintrag ${e.cls ?? ""}${e.id === erster ? " on" : ""}`, key: `${o.key}-${e.id}` });
    b.append(...e.kopf.filter((x): x is Node => !!x));
    b.setAttribute("aria-pressed", String(e.id === erster));
    return e.titel ? [h("h3", "", e.titel), b] : [b];
  }), o.fuss ?? null);
  liste.setAttribute("aria-label", o.name);
  return h("div", `zweiseitig${o.offen ? " offen" : ""}`, merkeStelle(liste, o.key),
    merkeStelle(h("div", "zs-seite", button(`‹ ${o.zurueck}`, () => o.waehle(null), { cls: "zs-zurueck quiet", key: `${o.key}-zurueck` }), o.seite), `${o.key}:${erster}`));
}
