// Pages at the places in the fog (docs/WEGE.md "Orte im Nebel"): the signpost, a thing one reads or talks to, the scales
// at the Zollhaus, and the list of known places in the inventory. Rules in src/game/staetten.ts. The world stands still
// while a page is open. Same page and keys as an encounter (begegnung.ts): digits choose, Esc is the free way out.
import { STATT_IDS, STATT_TEXT, bekannteStaetten, bretter, geloest, lage, nenne, stattName, wahrheiten, wiege, wiegenRest, zollZu, type Ansicht, type Antwort, type StattId } from "../game/staetten.ts";
import { STAETTEN } from "../game/wege-werte.ts";
import type { Game } from "./app.ts";
import { button, h } from "./dom.ts";
import "./staette.css";

/** An empty page with picture and heading; `taste` takes digits (from 0) and -1 for Esc. */
function leereSeite(g: Game, titel: string, bild: HTMLCanvasElement | null, cls = "") {
  g.halte++;
  const root = h("div", `seite begegnung staette ${cls}`), page = h("section", "seite-page");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", titel);
  if (bild) bild.style.width = `calc(var(--u) * ${bild.width / (bild.width > 52 ? 2 : 1)})`;
  const kopf = h("header", "bg-kopf", bild ? h("div", "bg-bild", bild) : null, h("h2", "", titel));
  let taste: (n: number) => void = () => {};
  const keys = (e: KeyboardEvent) => {
    if (e.repeat || [...document.querySelectorAll(".seite")].at(-1) !== root) return;
    const n = e.key === "Escape" ? -1 : Number(e.key) - 1;
    if (e.key !== "Escape" && !(n >= 0 && n <= 8)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    taste(n);
  };
  window.addEventListener("keydown", keys, true);
  root.append(page);
  document.body.append(root);
  let offen = true;
  return {
    /** Replaces what is on the page and says what the keys do. */
    zeige(inhalt: (Node | null)[], t: (n: number) => void) {
      page.replaceChildren(kopf, ...inhalt.filter((x) => x !== null));
      taste = t;
      (page.querySelector<HTMLButtonElement>("button.primary:not(:disabled)") ?? page.querySelector<HTMLButtonElement>("button:not(:disabled)"))?.focus({ preventScroll: true });
    },
    zu() {
      if (!offen) return;
      offen = false;
      root.remove();
      window.removeEventListener("keydown", keys, true);
      g.halte--;
    },
  };
}
type Seite = ReturnType<typeof leereSeite>;

const zeile = (text: string, preis: string, key: string, geht: boolean, tun: () => void) => {
  const b = button("", tun, { disabled: !geht, key });
  b.append(h("span", "", text), h("span", "bg-preis", preis));
  return b;
};
const absatz = (t: string) => (t ? h("p", "", t) : null);

/** What came of it: text, gains, and the way on. */
function ergebnis(seite: Seite, a: Antwort, weiter: () => void) {
  const gut = [...a.zeilen, ...(a.heil ? ["Dein Leben ist wieder voll"] : a.leben > 0 ? [`+${a.leben} Leben`] : []), ...(a.sammlung ? [`+${a.sammlung} Sammlung im nächsten Kampf`] : [])];
  seite.zeige([absatz(a.text), gut.length || a.leben < 0 ? h("ul", "", ...gut.map((t) => h("li", "bg-gut", t)), a.leben < 0 ? h("li", "bg-schlecht", `−${-a.leben} Leben`) : null) : null,
    button("Weiter", weiter, { cls: "primary", key: "statt-weiter" })], (n) => { if (n <= 0) weiter(); });
}

/** A thing's page. `folgt` books what a choice brings at once; `sofort`: only show this outcome (something touched). */
export function stattSeite(g: Game, a: Ansicht, bild: HTMLCanvasElement | null, folgt: (x: Antwort) => void, sofort?: Antwort) {
  const seite = leereSeite(g, a.titel, bild), zu = () => seite.zu();
  if (sofort) { ergebnis(seite, sofort, zu); return; }
  const waehle = (i: number) => {
    const m = a.wahl[i];
    if (!m?.geht) return;
    const x = m.tun();
    folgt(x);
    if (x.text || x.zeilen.length) ergebnis(seite, x, zu); else zu();
  };
  seite.zeige([absatz(a.text), a.liste.length ? h("ul", "statt-liste", ...a.liste.map((t) => h("li", "", t))) : null,
    h("div", "bg-wahl", ...a.wahl.map((m, i) => zeile(a.wahl.length > 1 ? `${i + 1}. ${m.text}` : m.text, m.preis, `statt-${i}`, m.geht, () => waehle(i))))], (n) => waehle(n < 0 ? a.wahl.length - 1 : n));
}

/** The signpost: where this path may lead once. */
export function gabelungsSeite(g: Game, bild: HTMLCanvasElement | null, los: (id: StattId) => void) {
  const T = STATT_TEXT.gabelung, seite = leereSeite(g, T.titel, bild), liste = bretter(g.s);
  const waehle = (i: number) => {
    const b = liste[i];
    if (i > liste.length) return;
    seite.zu();
    if (b) los(b.id); else g.toast(T.geblieben, "fog");
  };
  seite.zeige([absatz(T.text), h("div", "bg-wahl", ...liste.map((b, i) => zeile(`${i + 1}. ${b.text}`, b.hinweis, `brett-${b.id}`, true, () => waehle(i))),
    zeile(`${liste.length + 1}. ${T.bleiben}`, "", "brett-bleiben", true, () => waehle(liste.length)))], (n) => waehle(n < 0 ? liste.length : n));
}

const MUENZEN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
/** The scales: nine coins, each on the table, left or right. What was weighed before stays listed. */
export function waageSeite(g: Game, bild: HTMLCanvasElement | null, folgt: (x: Antwort) => void) {
  const W = STATT_TEXT.orte.zollhaus.waage, seite = leereSeite(g, W.titel, bild, "waage"), zu = () => seite.zu();
  const wo = MUENZEN.map(() => 0);
  let nennt = false;
  const namen = (l: readonly number[]) => l.map((i) => MUENZEN[i]).join(" ");
  const male = () => {
    const s = g.s, rest = wiegenRest(s), alt = s.staetten?.zollhaus?.wiegen ?? [];
    const l = wo.flatMap((x, i) => (x === 1 ? [i] : [])), r = wo.flatMap((x, i) => (x === 2 ? [i] : []));
    if (zollZu(s)) { seite.zeige([absatz(STATT_TEXT.gesperrt), protokoll(alt), button("Weiter", zu, { cls: "primary", key: "waage-zu" })], (n) => { if (n <= 0) zu(); }); return; }
    const tippe = (i: number) => {
      if (!MUENZEN[i]) return;
      if (nennt) { const x = nenne(s, i); if (x) { folgt(x); ergebnis(seite, x, zu); } return; }
      wo[i] = (wo[i]! + 1) % 3;
      male();
      document.querySelector<HTMLButtonElement>(`[data-control="muenze-${i}"]`)?.focus({ preventScroll: true });
    };
    const muenze = (i: number) => { const b = button(MUENZEN[i]!, () => tippe(i), { key: `muenze-${i}`, cls: "statt-muenze" }); b.setAttribute("aria-label", `Münze ${MUENZEN[i]}, ${["auf dem Tisch", "linke Schale", "rechte Schale"][wo[i]!]}`); return b; };
    const feld = (name: string, n: number) => h("div", `waage-feld waage-${n}`, h("span", "dim small", name), h("div", "waage-muenzen", ...wo.flatMap((x, i) => (x === n ? [muenze(i)] : []))));
    const zuletzt = alt.at(-1), neig = zuletzt && !l.length && !r.length ? zuletzt.e : 0;
    const wiegen = () => { if (wiege(s, l, r)) { wo.fill(0); g.save(); male(); } };
    seite.zeige([absatz(nennt ? W.nenneText : W.text),
      h("div", "waage-tisch" + (neig ? (neig < 0 ? " links" : " rechts") : ""), nennt ? null : feld("Linke Schale", 1), nennt ? null : feld("Rechte Schale", 2), nennt ? h("div", "waage-feld waage-0", h("div", "waage-muenzen", ...MUENZEN.map((_, i) => muenze(i)))) : feld("Tisch", 0)),
      protokoll(alt),
      h("p", "small dim", rest > 0 ? W.rest.replace("{n}", String(rest)) : W.rest0),
      h("div", "waage-knoepfe", nennt ? null : button(W.wiegen, wiegen, { disabled: rest <= 0 || !l.length || l.length !== r.length, cls: "primary", key: "waage-wiegen" }),
        button(nennt ? "Doch noch nicht" : "Eine Münze nennen", () => { nennt = !nennt; male(); }, { key: "waage-nennen" }), button(W.gehen, zu, { key: "waage-zu" }))],
    (n) => { if (n >= 0) tippe(n); else if (nennt) { nennt = false; male(); } else zu(); });
  };
  const protokoll = (alt: readonly { l: readonly number[]; r: readonly number[]; e: number }[]) => alt.length ? h("div", "waage-protokoll", h("strong", "small", W.bisher), h("ul", "", ...alt.slice(-6).map((w) => h("li", "", `${namen(w.l)} gegen ${namen(w.r)}: ${w.e < 0 ? W.links : w.e > 0 ? W.rechts : W.gleich}`)))) : null;
  male();
}

/** Known places in the inventory: what waits there, and the laws they told that are not proven yet. */
export function staettenListe(g: Game): HTMLElement[] {
  const s = g.s, da = bekannteStaetten(s), wahr = wahrheiten(s);
  if (!da.length) return [];
  return [h("h3", "", `Orte im Nebel (${da.length} von ${STATT_IDS.length})`),
    h("p", "small dim", `An jedem Weg steht ein Wegweiser. Einmal je Weg führt er dich an einen dieser Orte.${geloest(s, "kammer") || STATT_IDS.filter((id) => geloest(s, id)).length >= STAETTEN.kammerAb ? "" : " Ein Brett ist noch zugenagelt."}`),
    h("div", "item-grid", ...da.map((id) => h("article", "card", h("strong", "", stattName(id)), h("p", `small${geloest(s, id) ? " success" : ""}`, lage(s, id)[0]!.toUpperCase() + lage(s, id).slice(1) + ".")))),
    ...(wahr.length ? [h("h3", "", "Im Nebel gehört"), h("p", "small dim", "Was dort gesagt wird, ist wahr. In den Kodex kommt es erst, wenn du es selbst zeigst."), h("ul", "statt-liste", ...wahr.map((t) => h("li", "", t)))] : [])];
}
