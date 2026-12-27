// The old master's pages on screen: the page found (a sheet over the world) and the book of pages (M), with the four
// first pages from the paths and the dreams. Rules in src/game/geschichte.ts.
import { SEITEN, TRAEUME, geschichteOf, seiteText, type Seite } from "../game/geschichte.ts";
import { T, nebelOf } from "../game/nebel.ts";
import { empty, h, heading } from "./dom.ts";
import type { Game } from "./app.ts";
import { seite } from "./leitfaden.ts";
import type { View } from "./views.ts";
import { holzschnitt } from "./holzschnitt.ts";
import { zweiseitig } from "./zweiseitig.ts";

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

/** The page lying open in the book. Looks only. */
let offen: string | null = null;

/** The book of pages (M): what the old master wrote, newest first, then the four first pages and the dreams. */
export function blaetterBuch(v: View): HTMLElement {
  const s = v.g.s, g = geschichteOf(s), nb = nebelOf(s);
  const blaetter = [
    ...g.seiten.flatMap((id) => SEITEN.find((x) => x.id === id) ?? []).reverse().map((p) => ({ id: p.id, gruppe: `Seine Blätter (${g.seiten.length} von ${SEITEN.length})`, titel: p.titel, text: seiteText(s, p), unter: RING_NAME[p.ring] ?? "", cls: p.gesetz ? "gesetz" : "", bild: true })),
    ...T.fragmente.filter((f) => nb.fragmente.includes(f.ring)).map((f) => ({ id: `erste-${f.ring}`, gruppe: "Aus dem Notizbuch am Weg", titel: `Seite ${f.ring + 1}`, text: f.text, unter: RING_NAME[f.ring] ?? "", cls: "erste", bild: false })),
    ...[...g.traeume].reverse().flatMap((t) => { const d = TRAEUME.find((x) => x.id === t.id); return d ? [{ id: t.id, gruppe: "Geträumt", titel: `Nacht vor Tag ${t.tag}`, text: d.text, unter: "", cls: "traum", bild: true }] : []; }),
  ];
  const kopf = heading("Blätter");
  if (!blaetter.length) return h("section", "blaetter", kopf, empty("Noch kein Blatt. Schau in die Schubladen der Werkstatt."));
  if (offen && !blaetter.some((b) => b.id === offen)) offen = null;
  const auf = blaetter.find((b) => b.id === offen) ?? blaetter[0]!;
  return h("section", "blaetter", kopf, zweiseitig({
    key: "blatt", name: "Blätter", zurueck: "Alle Blätter", offen, waehle: (id) => { offen = id; v.refresh(); },
    liste: blaetter.map((b, i) => ({ id: b.id, ...(b.gruppe !== blaetter[i - 1]?.gruppe ? { titel: b.gruppe } : {}), kopf: [h("span", "zs-text", h("strong", "", b.titel), b.unter ? h("span", "small dim", b.unter) : null), b.cls === "gesetz" ? h("span", "small zs-marken", "Gesetz") : null] })),
    fuss: g.seiten.length < SEITEN.length ? h("p", "small dim", "Mehr liegt in Schubladen, an Laternenpfählen, an den Zielen draußen und bei Leuten, die dir vertrauen.") : null,
    seite: h("article", `blatt ${auf.cls}`, h("header", "blatt-kopf", h("strong", "", auf.titel), h("span", "small dim", auf.unter)), auf.bild ? holzschnitt(auf.id, "gross") : null, h("p", "blatt-text", auf.text)),
  }));
}
