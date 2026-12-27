// The page before a new world: which circumstance (Umstand) it brings and which Prüfung the keeper takes. Plus what the
// Chronik shows elsewhere: the end of a run, the Lehrbuch, and the line in the guide. Rules: src/game/umstand.ts,
// lauf.ts, chronik.ts. The run already exists while the page is open; it begins with the choice.
import "./neue-welt.css";
import { FARBEN, SIEGEL_ALLE, SIEGEL_ARTEN, ZWEI_AB, abrechnen, farbeOffen, farbeVon, ladeChronik, naechstes, pruefungOffen, siegelName, siegelText, siegelVon, speichereChronik, zweiOffen, type Chronik, type Neues } from "../game/chronik.ts";
import { beginne, zielStand } from "../game/lauf.ts";
import type { RunState } from "../game/run.ts";
import { PRUEFUNGEN, UMSTAENDE, passenZusammen, stufeOf, umstaendeOf, umstand, type Umstand } from "../game/umstand.ts";
import type { Game } from "./app.ts";
import { HAELFTE, schale, type Weltwahl } from "../koop/partner.ts";
import { button, card, h, meter } from "./dom.ts";
import { art } from "./icons.ts";

/** Brings the Chronik up to date with the run and keeps it. Safe to call at any time. */
export function chronikNachtragen(s: RunState): Neues {
  const c = ladeChronik(), vorher = JSON.stringify(c), neues = abrechnen(c, s);
  if (JSON.stringify(c) !== vorher) speichereChronik(c);
  return neues;
}

/** The three seals of a circumstance as wax drops, full once earned. */
function siegelReihe(c: Chronik, id: string): HTMLElement {
  const el = h("span", "siegel-reihe", ...SIEGEL_ARTEN.map((a) => { const da = c.siegel.includes(`${id}:${a}`), i = h("i", da ? "da" : ""); i.title = `${siegelText(a)}${da ? " ✓" : ""}`; return i; }));
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", `${siegelVon(c, id)} von ${SIEGEL_ARTEN.length} Siegeln`);
  return el;
}
const zielText = (u: Umstand) => (u.ziel.n === 1 ? u.ziel.was : `${u.ziel.n} ${u.ziel.was}`);

let offeneSeite: (() => void) | null = null;

/** Opens the choice while the run waits for one, and closes it when the other half (co-op) has chosen. */
export function weltWahl(g: Game, danach: () => void): void {
  const offen = !!g.s.lauf?.offen && !g.s.lost;
  if (offeneSeite) { if (!offen) offeneSeite(); return; }
  if (!offen || document.querySelector(".titel,.seite,.lost,.kampf")) return;
  const s = g.s, c = ladeChronik(), max = pruefungOffen(c), zwei = zweiOffen(c);
  // Co-op: both look at one and the same choice, so nobody begins over the other one's head
  const wahl: Weltwahl = (HAELFTE && schale()!.weltwahl) || { gewaehlt: [], stufe: 0, seiten: new Set() };
  if (HAELFTE) schale()!.weltwahl = wahl;
  const allen = (fokus: string) => { zeige(fokus); for (const f of wahl.seiten) if (f !== male) f(); };
  const male = () => zeige();
  wahl.seiten.add(male);
  g.halte++;
  const root = h("div", "seite neue-welt"), page = h("section", "seite-page");
  root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Eine neue Welt");
  const zu = () => { root.remove(); window.removeEventListener("keydown", keys, true); g.halte--; offeneSeite = null; wahl.seiten.delete(male); if (HAELFTE) schale()!.weltwahl = null; };
  offeneSeite = zu;
  const waehle = (id: string) => {
    const { gewaehlt } = wahl;
    if (gewaehlt.includes(id)) wahl.gewaehlt = gewaehlt.filter((x) => x !== id);
    else wahl.gewaehlt = zwei ? [...gewaehlt.filter((x) => passenZusammen(x, id)), id].slice(-2) : [id];
    allen(`umstand-${id}`);
  };
  const los = () => {
    if (s.lauf?.offen) {
      beginne(s, g.c, { umstaende: wahl.gewaehlt, stufe: wahl.stufe });
      s.lichtfarbe = c.farbe;
      g.save();
    }
    zu();
    danach();
  };
  const angebot = (s.lauf?.angebot ?? []).flatMap((id) => umstand(id) ?? []);
  function keys(e: KeyboardEvent) {
    if (e.repeat || [...document.querySelectorAll(".seite")].at(-1) !== root) return;
    const n = Number(e.key);
    if (n >= 1 && angebot[n - 1]) { e.preventDefault(); e.stopImmediatePropagation(); waehle(angebot[n - 1]!.id); }
  }
  window.addEventListener("keydown", keys, true);
  function zeige(fokus?: string) {
    const top = page.scrollTop, { gewaehlt, stufe } = wahl;
    const karten = angebot.map((u, i) => {
      const an = gewaehlt.includes(u.id), b = button("", () => waehle(u.id), { cls: `umstand${an ? " on" : ""}`, key: `umstand-${u.id}` });
      b.setAttribute("aria-pressed", String(an));
      b.append(h("span", "umstand-kopf", art(u.bild, "eye"), h("strong", "", `${i + 1}. ${u.name}`), siegelReihe(c, u.id)), h("span", "umstand-text", u.text),
        h("span", "umstand-gut", `+ ${u.gut}`), h("span", "umstand-schwer", `− ${u.schwer}`), h("span", "umstand-ziel", `Nebenziel: ${zielText(u)}`));
      return b;
    });
    const stufen = max > 0 ? [
      h("h3", "", "Prüfung"),
      h("div", "pruefung-wahl", ...Array.from({ length: max + 1 }, (_, i) => {
        const b = button(i === 0 ? "Ohne" : String(i), () => { wahl.stufe = i; allen(`pruefung-${i}`); }, { cls: i === stufe ? "on" : "", key: `pruefung-${i}` });
        b.setAttribute("aria-pressed", String(i === stufe));
        b.setAttribute("aria-label", i === 0 ? "Ohne Prüfung" : `Prüfung ${i}: ${PRUEFUNGEN[i - 1]!.name}`);
        if (i && !c.siegel.includes(`stufe:${i}`)) b.classList.add("neu");
        return b;
      })),
      stufe ? h("ul", "pruefung-regeln", ...PRUEFUNGEN.slice(0, stufe).map((p) => h("li", "small", h("strong", "", `${p.name}. `), p.text)))
        : h("p", "small dim", "Eine Prüfung macht den Nebel gefährlicher. Jede enthält die Regeln der vorigen, und wer sie besteht, öffnet die nächste."),
    ] : [h("p", "small dim", "Gewinnst du eine Welt, öffnet sich hier die erste Prüfung.")];
    page.replaceChildren(
      h("h2", "", "Eine neue Welt"),
      h("p", "", zwei ? "Was ist diesmal anders? Du kannst bis zu zwei Umstände mitnehmen." : "Was ist diesmal anders? Nimm einen Umstand mit, oder keinen."),
      h("div", "umstand-wahl", ...karten), ...stufen,
      h("p", "small dim siegel-stand", siegelZeile(c)),
      button(gewaehlt.length || stufe ? `Beginnen: ${[...gewaehlt.map((id) => umstand(id)!.name), ...(stufe ? [`Prüfung ${stufe}`] : [])].join(" · ")}` : "Beginnen, wie immer", los, { cls: "primary", key: "beginnen" }));
    page.scrollTop = top;
    if (fokus) page.querySelector<HTMLElement>(`[data-control="${fokus}"]`)?.focus({ preventScroll: true });
  }
  root.append(page);
  document.body.append(root);
  zeige(angebot[0] ? `umstand-${angebot[0].id}` : "beginnen");
}

function siegelZeile(c: Chronik): string {
  const n = naechstes(c);
  return `Siegel: ${c.siegel.length} von ${SIEGEL_ALLE}.${n ? ` Mit ${n.ab}: ${n.was}.` : ""}`;
}

/** The guide's line: what is special about this run, and how far the side goals are. */
export function laufZeilen(s: RunState): string[] {
  const zeilen = umstaendeOf(s).map((u) => {
    const z = zielStand(s, u);
    return `${u.name} · ${z.fertig ? "✓ Nebenziel erreicht" : z.vorbei ? "Nebenziel verpasst" : u.ziel.n === 1 ? u.ziel.was : `${z.zahl}/${z.ziel} ${u.ziel.was}`}`;
  });
  const stufe = stufeOf(s);
  return stufe ? [...zeilen, `Prüfung ${stufe}`] : zeilen;
}

/** On the last page of a run: the seals it earned, what they opened, and what the next world could bring. */
export function chronikEnde(g: Game): HTMLElement {
  chronikNachtragen(g.s);
  g.save();
  const s = g.s, c = ladeChronik(), n = naechstes(c);
  const erste = !s.lauf;
  return h("section", "chronik-ende", h("h3", "", `Siegel (${c.siegel.length} von ${SIEGEL_ALLE})`),
    s.erworben?.length ? h("ul", "siegel-neu", ...s.erworben.map((k) => h("li", "", h("i", "siegel da"), siegelName(k)))) : h("p", "small dim", erste ? "Die nächste Welt beginnt anders: Du wählst einen Umstand, und jeder bringt eigene Siegel." : "Diesmal keins."),
    ...(s.eroeffnet ?? []).map((t) => h("p", "small siegel-offen", `Neu offen: ${t}`)),
    n ? h("div", "", h("p", "small", `Mit ${n.ab} Siegeln: ${n.was}`), meter(c.siegel.length, n.ab, "erde", `${c.siegel.length} von ${n.ab} Siegeln`)) : null);
}

/** The Chronik in the Lehrbuch: every circumstance with its seals, the Prüfungen, the light of the lamps, the last worlds. */
export function chronikTeil(g: Game, neu: () => void): HTMLElement[] {
  chronikNachtragen(g.s);
  const c = ladeChronik(), jetzt = umstaendeOf(g.s).map((u) => u.id), farbe = farbeVon(g.s.lichtfarbe).id;
  return [h("h3", "", `Chronik (${c.siegel.length} von ${SIEGEL_ALLE} Siegeln)`),
    h("p", "small dim", `${c.laeufe} ${c.laeufe === 1 ? "Welt" : "Welten"} zu Ende, ${c.siege} davon gewonnen. ${siegelZeile(c)}${zweiOffen(c) ? "" : ` Ab ${ZWEI_AB} Siegeln passen zwei Umstände in eine Welt.`}`),
    h("h3", "", "Licht der Laternen"),
    h("div", "licht-wahl", ...FARBEN.map((f) => {
      const da = farbeOffen(c, f), b = button("", () => { const x = ladeChronik(); x.farbe = f.id; speichereChronik(x); g.s.lichtfarbe = f.id; neu(); }, { disabled: !da, cls: f.id === farbe ? "on" : "", key: `licht-${f.id}`, title: da ? f.name : `${f.name}: ab ${f.ab} Siegeln` });
      b.setAttribute("aria-pressed", String(f.id === farbe));
      const probe = h("i", "licht-probe");
      probe.style.setProperty("--licht", `#${f.wert.toString(16).padStart(6, "0")}`);
      b.append(probe, h("span", "", da ? f.name : `ab ${f.ab}`));
      return b;
    })),
    h("h3", "", "Umstände"),
    h("div", "item-grid chronik-umstaende", ...UMSTAENDE.map((u) => {
      const k = card(h("div", "item-head", art(u.bild, "eye"), h("strong", "", u.name), siegelReihe(c, u.id)), h("p", "small dim", `Nebenziel: ${zielText(u)}`));
      if (jetzt.includes(u.id)) k.classList.add("focus");
      return k;
    })),
    h("h3", "", "Prüfungen"),
    h("ol", "chronik-pruefungen", ...PRUEFUNGEN.map((p, i) => h("li", i < pruefungOffen(c) ? "" : "dim", h("i", `siegel${c.siegel.includes(`stufe:${i + 1}`) ? " da" : ""}`), i < pruefungOffen(c) ? `${p.name}: ${p.text}` : "Noch verschlossen."))),
    ...(c.welten.length ? [h("h3", "", "Die letzten Welten"), h("ul", "chronik-welten", ...c.welten.map((w) => h("li", "small", `${w.seed} · ${w.sieg ? `gewonnen an Tag ${w.tag}` : `verloren an Tag ${w.tag}, Ring ${w.ring}`}${w.umstaende.length ? ` · ${w.umstaende.map((id) => umstand(id)?.name ?? id).join(" + ")}` : ""}${w.stufe ? ` · Prüfung ${w.stufe}` : ""}`)))] : [])];
}
