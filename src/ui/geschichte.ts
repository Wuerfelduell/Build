// The old master's pages on screen: the page found (a sheet over the world) and the book of pages (M), with the four
// first pages from the paths and the dreams. Rules in src/game/geschichte.ts.
import { SEITEN, TRAEUME, geschichteOf, seiteText, type Seite } from "../game/geschichte.ts";
import { T, nebelOf } from "../game/nebel.ts";
import { empty, h, heading } from "./dom.ts";
import type { Game } from "./app.ts";
import { seite } from "./leitfaden.ts";
import type { View } from "./views.ts";
import { holzschnitt } from "./holzschnitt.ts";

const RING_NAME = ["Die Lichtung", "Der Moorrand", "Die versunkenen Höfe", "Das stille Dorf", "Die Nebelgrenze"];

/** A page was found: it lies over the world until read (the game pauses like on every page), and a note stays. */
export function blattGefunden(g: Game, p: Seite | null, wo: string) {
  if (!p) return;
  const n = geschichteOf(g.s).seiten.length;
  g.toast(`Ein Blatt des alten Meisters: „${p.titel}“ (${n} von ${SEITEN.length}, M)`, "win");
  g.save();
  // Never on top of a fight or another page: the note is enough then, the page waits in the book
  if (document.querySelector(".kampf,.seite,.lost,.titel")) return;
  seite(g, p.titel, [h("p", "blatt-wo small", wo), holzschnitt(p.id, "gross"), h("blockquote", "blatt-text", seiteText(g.s, p)), h("p", "dim small", `${n} von ${SEITEN.length} Blättern. Alle liegen im Buch der Blätter (M).`)], "blatt-fund", "Einlegen");
}

/** The book of pages (M): what the old master wrote, in the order found, then the dreams. */
export function blaetterBuch(v: View): HTMLElement {
  const s = v.g.s, g = geschichteOf(s), nb = nebelOf(s);
  const found = g.seiten.map((id) => SEITEN.find((x) => x.id === id)).filter((x): x is Seite => !!x);
  const erste = T.fragmente.filter((f) => nb.fragmente.includes(f.ring));
  const blatt = (titel: string, text: string, unter: string, cls = "", bild?: string) => h("article", "blatt " + cls, h("header", "blatt-kopf", h("strong", "", titel), h("span", "small dim", unter)), bild ? holzschnitt(bild) : null, h("p", "blatt-text", text));
  const traeume = g.traeume.map((t) => ({ t, d: TRAEUME.find((x) => x.id === t.id) })).filter((x) => x.d);
  return h("section", "blaetter",
    heading("Blätter des Meisters", `${found.length} von ${SEITEN.length} Blättern gefunden. In Schubladen der Werkstatt, in Laternenpfählen, an Zielen draußen, bei Leuten, die ihm vertraut haben, und wo ein Wesen stand.`),
    erste.length ? h("h3", "", "Aus dem Notizbuch am Weg") : null,
    ...erste.map((f) => blatt(`Seite ${f.ring + 1}`, f.text, RING_NAME[f.ring] ?? "", "erste")),
    h("h3", "", "Seine Blätter"),
    found.length ? h("div", "blatt-liste", ...[...found].reverse().map((p) => blatt(p.titel, seiteText(s, p), RING_NAME[p.ring] ?? "", p.gesetz ? "gesetz" : "", p.id))) : empty("Noch kein Blatt. In der Werkstatt lohnt es sich, in die Schubladen zu sehen."),
    traeume.length ? h("h3", "", "Was du geträumt hast") : null,
    ...[...traeume].reverse().map(({ t, d }) => blatt(`Nacht vor Tag ${t.tag}`, d!.text, "", "traum", t.id)),
  );
}
