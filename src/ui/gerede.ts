// Gerede on paper (rules: src/game/gerede.ts): the page in the Leute book that draws who has it from whom, and the part
// of a talk where the keeper asks where a word comes from or adds one of their own.
import "./gerede.css";
import { istNeu } from "../game/einfuehrung.ts";
import { GEREDE_WERTE as W, istBrauch, type ThemaId } from "../game/gerede-werte.ts";
import {
  abend, artBekannt, artName, bandBekannt, beweise, beweisZeichen, geredeKarten, gespraechsstoff, gewicht, glaubt, laufend, sagen, satz, themaText, weiter, woher, worteUebrig,
  type GeredeKarte,
} from "../game/gerede.ts";
import type { Antwort } from "../game/gespraech.ts";
import { ortZumGerede, stattName } from "../game/staetten.ts";
import { phase, villagerOf, type RunState } from "../game/run.ts";
import { EFFECTS } from "../magic/index.ts";
import { button, card, empty, field, h, row, select } from "./dom.ts";
import { bildnis } from "./gesicht.ts";
import type { View } from "./views.ts";

/** Which page of the book is open, which subject and which person on it. Looks only, so it is not saved. */
let offen = false, thema: ThemaId | null = null, person: string | null = null, stoff: ThemaId | null = null;

const hatGerede = (s: RunState) => gespraechsstoff(s).length > 0 && !istNeu(s);
export const geredeOffen = (s: RunState): boolean => offen && hatGerede(s);
const motte = (w: number, cls = "") => { const m = h("span", `motte ${w < 0 ? "angst" : "mut"} ${cls}`); m.setAttribute("aria-hidden", "true"); return m; };
const seiteName = (w: number) => (w < 0 ? "Angst" : "Mut");

export function geredeReiter(v: View): HTMLElement | null {
  if (!hatGerede(v.g.s)) return null;
  const n = laufend(v.g.s).length;
  return h("nav", "subtabs leute-reiter", ...([[false, "Personen"], [true, `Gerede${n ? ` (${n})` : ""}`]] as const).map(([x, name]) => {
    const b = button(name, () => { offen = x; v.refresh(); }, { key: `leute-${x ? "gerede" : "leute"}` });
    if (x === offen) b.classList.add("on");
    b.setAttribute("aria-pressed", String(x === offen));
    return b;
  }));
}

/** From full fear on the left to full courage on the right, with the marks where it begins to work. */
function waage(k: GeredeKarte): HTMLElement {
  const x = (m: number) => `${50 + Math.max(-1, Math.min(1, m / 2)) * 50}%`;
  const zeiger = h("span", "zeiger");
  zeiger.style.left = x(k.mittel);
  const el = h("div", "gerede-waage", ...[-W.stufen[1], -W.stufen[0], W.stufen[0], W.stufen[1]].map((m) => { const s = h("span", "strich"); s.style.left = x(m); return s; }), zeiger);
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", `Stimmung: ${k.mittel === 0 ? "ausgeglichen" : seiteName(k.mittel)}`);
  return h("div", "gerede-stimmung", h("span", "small", "Angst"), el, h("span", "small", "Mut"));
}

const NS = "http://www.w3.org/2000/svg";
function svg(tag: string, attr: Record<string, string | number>) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v)); return e; }

/** Everybody in a ring, and between them the words: drawn = seen, dashed = will be said this evening. */
function netz(v: View, k: GeredeKarte): HTMLElement {
  const { s, c } = v.g, r = k.runde!, leute = s.villagers.filter((x) => !x.lost && villagerOf(c, x.id)), ort = new Map<string, { x: number; y: number }>();
  leute.forEach((x, i) => { const a = (i / leute.length) * Math.PI * 2 - Math.PI / 2; ort.set(x.id, { x: 50 + Math.cos(a) * 41, y: 50 + Math.sin(a) * 40 }); });
  const bild = svg("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
  const linie = (von: string, an: string, cls: string) => {
    const a = ort.get(von), b = ort.get(an);
    if (!a || !b) return;
    // Bent towards the middle, so that two lines between neighbours do not lie on each other
    const mx = (a.x + b.x) / 2 * 0.75 + 12.5, my = (a.y + b.y) / 2 * 0.75 + 12.5;
    bild.append(svg("path", { d: `M${a.x} ${a.y} Q${mx} ${my} ${b.x} ${b.y}`, class: `wort ${cls}` }));
    const q = (t: number, p: number, m: number, e: number) => (1 - t) ** 2 * p + 2 * t * (1 - t) * m + t * t * e;
    const punkt = h("span", `wort-spitze ${cls}`);
    punkt.style.left = `${q(0.72, a.x, mx, b.x)}%`; punkt.style.top = `${q(0.72, a.y, my, b.y)}%`;
    const p0 = [q(0.68, a.x, mx, b.x), q(0.68, a.y, my, b.y)], p1 = [q(0.76, a.x, mx, b.x), q(0.76, a.y, my, b.y)];
    punkt.style.transform = `translate(-50%,-50%) rotate(${Math.atan2((p1[1]! - p0[1]!) * 0.72, p1[0]! - p0[0]!)}rad)`;
    pfeile.push(punkt);
  };
  const pfeile: HTMLElement[] = [];
  for (const w of r.worte) if (w.gesehen) linie(w.von, w.an, w.raus < 0 ? "angst" : "mut");
  for (const w of vorhersage(v, k.t)) linie(w.von, w.an, `heute ${w.raus === null ? "" : w.raus < 0 ? "angst" : "mut"}`);
  const el = h("div", "gerede-netz", bild as unknown as HTMLElement, ...pfeile, ...leute.map((x) => {
    const def = villagerOf(c, x.id)!, w = r.gewusst.includes(x.id) ? r.glaube[x.id]?.w ?? 0 : 0, p = ort.get(x.id)!;
    const b = button("", () => { person = x.id; v.refresh(); }, { key: `netz-${x.id}`, title: def.name, cls: `kopf ${w ? (w < 0 ? "angst" : "mut") : ""} ${person === x.id ? "on" : ""}` });
    b.append(bildnis(def.id, def as { sex?: string; age?: number }, w < 0 ? "angst" : w > 0 ? "freundlich" : "ruhig"), h("span", "name", def.name.split(" ")[0]!));
    if (w) b.append(h("span", "staerke", ...Array.from({ length: Math.abs(w) }, () => motte(w))));
    b.style.left = `${p.x}%`; b.style.top = `${p.y}%`;
    b.setAttribute("aria-label", `${def.name}${w ? `, ${seiteName(w)} ${Math.abs(w)} von 3` : ""}`);
    return b;
  }));
  if (leute.length > 13) el.classList.add("voll");
  return el;
}

/** What the keeper can foresee for this evening: who will tell whom, and how it will sound if they know that person's way. */
function vorhersage(v: View, t: ThemaId): { von: string; an: string; raus: number | null }[] {
  const { s, c } = v.g, r = s.gerede?.runden[t], ph = phase(s);
  if (!r || ph === "dusk" || ph === "night") return [];
  return abend(s, c, t).filter((w) => r.gewusst.includes(w.von) && bandBekannt(s, w.von, w.an)).map((w) => ({ von: w.von, an: w.an, raus: artBekannt(s, c, w.von) ? w.raus : null }));
}

function wer(v: View, k: GeredeKarte): HTMLElement {
  const { s, c } = v.g, r = k.runde!, def = person ? villagerOf(c, person) : undefined;
  if (!def || !person || s.villagers.find((x) => x.id === person)?.lost) return h("p", "small dim", "Tipp jemanden an. Geh an den Leuten vorbei, um zu sehen, was sie glauben, und schau in der Dämmerung zu, wohin die Worte fliegen.");
  const name = def.name.split(" ")[0]!, w = r.gewusst.includes(person) ? r.glaube[person] : undefined, art = artBekannt(s, c, person), heute = vorhersage(v, k.t).find((x) => x.von === person);
  const von = w?.von && w.von !== "du" && w.von !== "tat" && r.worte.some((x) => x.gesehen && x.von === w.von && x.an === person) ? villagerOf(c, w.von)?.name.split(" ")[0] : null;
  return card(h("strong", "", def.name),
    w ? h("p", "small", motte(w.w), ` „${satz(k.t, w.w, person)}“`) : h("p", "small dim", `Was ${name} davon hält, hast du noch nicht gesehen.`),
    w?.von === "du" ? h("p", "small dim", "Von dir.") : w?.von === "tat" ? h("p", "small dim", "Hat gesehen, was du getan hast.") : von ? h("p", "small dim", `Von ${von}.`) : w && r.quelleBekannt && r.quelle === person ? h("p", "small dim", "Hier hat es angefangen.") : w && !w.von ? null : w ? h("p", "small dim", "Von wem, weißt du nicht. Frag nach.") : null,
    h("p", "small art-erzaehlt", art ? `Beim Weitererzählen: ${artName(art)}.` : `Wie ${name} Dinge weitererzählt, weißt du noch nicht.`),
    heute ? h("p", "small", `Heute Abend erzählt ${name} es ${villagerOf(c, heute.an)?.name.split(" ")[0]}${heute.raus === null ? " weiter." : ` weiter, und zwar so: „${satz(k.t, heute.raus, person)}“`}`) : null);
}

export function geredeSeite(v: View): HTMLElement {
  const { s } = v.g, karten = geredeKarten(s), k = karten.find((x) => x.t === thema) ?? karten.find((x) => x.runde) ?? karten[0];
  if (!k) return h("div", "gerede", empty("Gerade redet keiner über etwas Besonderes. Im Gespräch kannst du selbst damit anfangen."));
  const wahl = h("div", "gerede-themen", ...karten.map((x) => {
    const b = button(x.name, () => { thema = x.t; v.refresh(); }, { key: `thema-gerede-${x.t}` });
    if (x.runde) b.prepend(motte(x.mittel || 1)); else b.prepend("✦ ");
    if (x === k) b.classList.add("on");
    b.setAttribute("aria-pressed", String(x === k));
    return b;
  }));
  const ort = k.runde ? ortZumGerede(s, k.t) : null;
  const T = themaText(k.t), n = k.runde ? Object.keys(k.runde.glaube).length : 0, alle = s.villagers.filter((x) => !x.lost).length;
  return h("div", "gerede", wahl, card(
    h("h3", "", k.name),
    k.laut ? h("blockquote", "", `„${k.laut}“`) : null,
    k.runde ? waage(k) : null,
    k.runde ? h("p", "small dim", `${n} von ${alle} Leuten reden davon, seit ${k.tage ? `${k.tage} ${k.tage === 1 ? "Tag" : "Tagen"}` : "heute"}.`) : null,
    k.wirkt ? h("p", "small " + (k.stufe < 0 ? "danger" : "hilft"), k.wirkt) : k.brauch ? null : h("p", "small dim", "Noch glauben es zu wenige. Es hat keine Folgen."),
    k.brauch ? h("p", "small brauch", `✦ Brauch: ${T.brauch.name}. ${T.brauch.text}`) : k.stufe === 2 ? h("p", "small hilft", `Alle glauben daran. Hält es noch ${W.brauchNaechte - k.reif === 1 ? "eine Nacht" : `${W.brauchNaechte - k.reif} Nächte`}, wird ein Brauch daraus, der bleibt.`) : null),
  ort ? h("p", "small hilft", ort.bekannt ? `Etwas davon kommt aus dem Nebel. ${stattName(ort.id)} ist noch nicht in Ordnung. Bringst du es zu Ende, macht das hier Mut.` : `Etwas davon kommt aus dem Nebel. Solange davon geredet wird, führt ein Wegweiser am Weg am ehesten dorthin, und auf dem Brett steht ein Name.`) : null,
  k.runde ? netz(v, k) : null, k.runde ? wer(v, k) : null,
  h("p", "small dim", `Jeder erzählt es abends einem weiter: dem Vertrautesten, der es noch nicht so sieht. Angst und Mut heben sich auf. Auch was du tust, zählt: Wem du beim Brunnen hilfst, der redet anders über den Brunnen. Nach ${W.haelt} Tagen ist jedes Gerede vergessen.`));
}

/** The part of a talk about what goes round: what they believe, where it is from, and the keeper's own word. */
export function geredeTeil(v: View, id: string, sagte: (frage: string, a: Antwort) => void): HTMLElement | null {
  const { s, c } = v.g, themen = gespraechsstoff(s);
  if (!hatGerede(s) || s.ruf?.villager === id) return null;
  const name = villagerOf(c, id)?.name.split(" ")[0] ?? "", rest = worteUebrig(s), n = gewicht(s, id);
  const glaube = laufend(s).filter(({ r }) => r.glaube[id]).map(({ t, r }) => h("div", "glaube",
    h("p", "small", motte(r.glaube[id]!.w), ` „${satz(t, r.glaube[id]!.w, id)}“`),
    button("Wo hast du das her?", () => sagte(`Wo hast du das her? (${themaText(t).name})`, woher(s, c, id, t)), { key: `woher-${t}` })));
  const t = (stoff && themen.includes(stoff) ? stoff : null) ?? laufend(s).find(({ r }) => r.glaube[id])?.t ?? laufend(s)[0]?.t ?? themen[0]!;
  const alt = glaubt(s, t, id), nach = (w: number) => Math.max(-3, Math.min(3, alt + w));
  const dann = (w: number) => (nach(w) ? `„${satz(t, nach(w), id)}“` : `${name} glaubt dann gar nichts mehr davon.`);
  const wort = (seite: 1 | -1) => button(seite > 0 ? "Mut machen" : "Angst machen", () => sagte(seite > 0 ? `Mut machen (${themaText(t).name})` : `Angst machen (${themaText(t).name})`, sagen(s, c, id, t, seite)),
    { disabled: !rest || !n || (Math.sign(alt) === seite && Math.abs(alt) >= 3), key: `gerede-${seite > 0 ? "mut" : "angst"}`, title: dann(seite * n) });
  const p = beweise(s, t)[0], art = artBekannt(s, c, id);
  const klang = (w: number) => { const x = art && nach(w) ? weiter(art, nach(w)) : 0; return art ? (x ? ` Weitererzählt klingt es so: „${satz(t, x)}“` : " Weitererzählt wird es nicht.") : ""; };
  return h("section", "gerede-reden", h("h3", "", "Gerede"), ...glaube,
    card(field("Worüber willst du reden?", select("Worüber willst du reden?", "gerede-stoff", themen.map((x) => [x, themaText(x).name] as const), t, (x) => { stoff = x as ThemaId; v.refresh(); })),
      n ? h("ul", "small gerede-dann", h("li", "", motte(1), ` Mut: ${dann(n)}${klang(n)}`), h("li", "", motte(-1), ` Angst: ${dann(-n)}${klang(-n)}`)) : h("p", "small danger", `${name} hört dir nicht zu. Dafür fehlt das Vertrauen.`),
      row(wort(1), wort(-1), p ? button(`Beweisen: ${p.name} (${EFFECTS[beweisZeichen(s, t, p)!].name})`, () => sagte(`Beweisen, mit ${p.name}`, sagen(s, c, id, t, 1, p)), { disabled: !rest || alt >= 3, key: "gerede-beweis", title: dann(3) }) : null),
      p && rest && alt < 3 ? h("p", "small dim", `Der Beweis wiegt so viel wie nur möglich. ${p.name} ist danach weg.`) : null,
      rest && n && Math.abs(alt) >= 3 ? h("p", "small dim", `${name} glaubt das schon so fest, wie man etwas glauben kann.`) : null,
      h("p", "small dim", rest ? `Noch ${rest} ${rest === 1 ? "Wort" : "Worte"} heute. Je mehr dir jemand vertraut, desto mehr wiegt es.${istBrauch(s, t) ? " Darum gibt es schon einen Brauch." : ""}` : "Für heute hast du genug geredet. Morgen wieder.")));
}
