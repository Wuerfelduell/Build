// An event in the village as a page of the grimoire: what happened, who stands there, what you say to it.
// Rules in src/game/ereignisse.ts. Nothing runs on while the page is open. "Später" keeps it open: it waits in the
// book of requests (Q) and asks again the next morning, so there is time to brew what an answer needs.
import "./ereignis.css";
import { angebote, antworten, danebenGegriffen, entscheide, offenesEreignis, type Wahl } from "../game/ereignisse.ts";
import { EFFECTS, type EffectId } from "../magic/index.ts";
import { day, villagerOf } from "../game/run.ts";
import { HAELFTE, TASTE, partner, schale } from "../koop/partner.ts";
import type { Game } from "./app.ts";
import { button, card, h } from "./dom.ts";
import { bildnis, grundAusdruck, type Ausdruck } from "./gesicht.ts";
import { potionLabel } from "./views.ts";

const ORT: Record<string, string> = {
  haus: "In einem der Häuser", werkstatt: "Vor der Werkstatt", brunnen: "Am Brunnen", kapelle: "In der Kapelle", kraemer: "Bei der Krämerin", schaenke: "In der Schänke",
  beet: "Bei den Beeten", tor: "Am Tor", rand: "Am Rand, bei den Laternen", schmiede: "In der Schmiede", backstube: "In der Backstube", friedhof: "Auf dem Friedhof",
};
const ZEIT: Record<string, string> = { dawn: "im Morgengrauen", day: "am Tag", dusk: "in der Dämmerung", night: "in der Nacht" };
const slug = (w: string) => (w.startsWith("bewohner:") ? w : `bewohner:${w}`);

/** What an answer costs. A flask is named by what it must do, like in a request: which sign that is stays the puzzle. */
function preis(w: Wahl, warum: string): string {
  const b = w.braucht, wirkung = b?.wirkung ? `Fläschchen: ${EFFECTS[b.wirkung as EffectId]?.name ?? b.wirkung}` : "";
  return wirkung ? (warum ? `${wirkung} (fehlt)` : wirkung) : warum || (b?.muenzen ? `${b.muenzen} ${b.muenzen === 1 ? "Münze" : "Münzen"}` : "");
}

/** The event put off, and the day it was: it opens by itself again from the next day on. */
const merk: { vertagt?: { id: string; tag: number } | null } = (HAELFTE && schale()) || {}; // co-op: put off by one, put off for both
export const ereignisWartet = (g: Game): boolean => { const e = offenesEreignis(g.s); return !!e && !(merk.vertagt?.id === e.id && merk.vertagt.tag === day(g.s)); };

export function ereignisSeite(g: Game, danach?: () => void) {
  const s = g.s, e = offenesEreignis(s);
  if (!e || document.querySelector(".ereignis")) return;
  g.halte++;
  const root = h("div", "seite begegnung ereignis"), page = h("section", "seite-page");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", e.titel);
  let taste: (n: number) => void = () => {};
  const keys = (ev: KeyboardEvent) => {
    if (ev.repeat || [...document.querySelectorAll(".seite")].at(-1) !== root) return;
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopImmediatePropagation(); taste(0); return; }
    const n = Number(ev.key);
    if (n >= 1 && n <= 9) { ev.preventDefault(); ev.stopImmediatePropagation(); taste(n); }
  };
  window.addEventListener("keydown", keys, true);
  const zu = () => { root.remove(); window.removeEventListener("keydown", keys, true); g.halte--; g.save(); danach?.(); };

  const leute = (gesicht: (id: string) => Ausdruck) => h("div", "er-leute", ...e.leute.flatMap((w) => {
    const v = villagerOf(g.c, slug(w));
    return v ? [h("figure", "", bildnis(v.id, v as { sex?: string; age?: number }, gesicht(v.id)), h("figcaption", "small", v.name.split(" ")[0]!))] : [];
  }));
  const kopf = [h("p", "er-ort small", `${ORT[e.ort] ?? "Im Dorf"}, ${ZEIT[e.zeit] ?? "heute"}. Man hat dich gerufen.`), h("h2", "", e.titel)];
  const zeige = (...inhalt: (Node | string)[]) => { page.replaceChildren(...inhalt); page.scrollTop = 0; page.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true }); };

  const fragen = (daneben?: string) => {
    // A missing flask does not lock an answer while there is one worth trying: nothing here says which sign is right
    const liste = antworten(s, g.c, e).map((a) => {
      const da = angebote(s, a.wahl), nurFlasche = !!da && !a.offen && a.warum.includes("Fläschchen");
      return da && (a.offen || nurFlasche) ? { ...a, offen: da.length > 0, warum: da.length ? "" : a.warum } : a;
    });
    const knoepfe = liste.map(({ wahl, offen, warum }, i) => {
      const b = button("", () => nimm(wahl), { disabled: !offen, key: `wahl-${wahl.id}` });
      b.append(h("span", "", `${i + 1}. ${wahl.text}`), h("span", "bg-preis", preis(wahl, warum)));
      return b;
    });
    taste = (n) => { if (n === 0) spaeter(); else if (liste[n - 1]?.offen) nimm(liste[n - 1]!.wahl); };
    zeige(...kopf, leute((id) => grundAusdruck(s, id)), h("p", "er-text", e.text), daneben ? h("p", "er-gewaehlt", daneben) : "", h("div", "bg-wahl", ...knoepfe), button(`Später entscheiden (${TASTE.zurueck})`, spaeter, { cls: "er-spaeter", key: "spaeter" }));
  };
  const spaeter = () => { merk.vertagt = { id: e.id, tag: day(s) }; zu(); g.toast(`Sie warten auf deine Antwort. Sie steht bei den Anliegen${HAELFTE === 2 ? "" : " (Q)"}.`, "info"); };

  /** An answer that takes a flask: which one is the keeper's choice. */
  const nimm = (w: Wahl) => {
    const passend = angebote(s, w);
    if (!passend) { entschieden(w); return; }
    const gib = (id: number) => {
      const daneben = danebenGegriffen(s, w, id);
      if (!daneben) { entschieden(w, id); return; }
      g.save();
      fragen(daneben);
    };
    taste = (n) => { if (n === 0) fragen(); else if (passend[n - 1]) gib(passend[n - 1]!.id); };
    zeige(...kopf, h("p", "", `Welches Fläschchen gibst du her? Gebraucht wird: ${EFFECTS[w.braucht!.wirkung as EffectId].name}.`), passend.some((p) => !s.knownEffects.includes(p.effect!)) ? h("p", "small dim", "Bei unbekannten Zeichen kannst du danebengreifen. Dann ist das Fläschchen weg, aber du weißt etwas mehr.") : "",
      h("div", "bg-wahl", ...passend.map((p, i) => button(`${i + 1}. ${potionLabel(s, p)}`, () => gib(p.id), { key: `trank-${p.id}` }))),
      button(`Zurück (${TASTE.zurueck})`, () => fragen(), { cls: "er-spaeter" }));
  };

  const entschieden = (w: Wahl, trank?: number) => {
    const vorher = new Map(s.villagers.map((v) => [v.id, v.trust]));
    const r = entscheide(s, g.c, w.id, trank);
    if (!r.ok) { fragen(r.text); return; }
    merk.vertagt = null;
    g.save();
    partner()?.g.toast(`${HAELFTE === 1 ? "Grün" : "Rot"} hat im Dorf entschieden: ${w.text}`, "voice");
    // Their faces answer: who thinks better of the keeper now, and who does not
    const danachGesicht = (id: string): Ausdruck => { const d = (s.villagers.find((v) => v.id === id)?.trust ?? 0) - (vorher.get(id) ?? 0); return d > 0 ? "freundlich" : d < 0 ? "zorn" : grundAusdruck(s, id); };
    taste = (n) => { if (n <= 1) zu(); };
    zeige(...kopf, leute(danachGesicht), h("p", "er-gewaehlt small", w.text), h("p", "er-text", r.text),
      ...(r.zeilen.length ? [h("ul", "", ...r.zeilen.map((z) => h("li", "", z)))] : []), button("Weiter", zu, { cls: "primary" }));
  };

  fragen();
  root.append(page);
  document.body.append(root);
  page.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
}

/** In the book of requests: the event that still waits for an answer. */
export function ereignisKarte(g: Game, oeffne: () => void): HTMLElement | null {
  const e = offenesEreignis(g.s);
  if (!e) return null;
  const c = card(h("div", "person-head", bildnis(slug(e.leute[0]!)), h("div", "", h("h3", "", e.titel), h("span", "dim", ORT[e.ort] ?? "Im Dorf"))),
    h("p", "small", "Das Dorf wartet auf deine Antwort. Ohne Frist."), button("Hingehen", oeffne, { cls: "primary", key: "ereignis" }));
  c.classList.add("focus");
  return c;
}
