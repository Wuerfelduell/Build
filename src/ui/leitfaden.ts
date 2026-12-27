import { naechteNoetig, nebelOf, nebelRuhig } from "../game/nebel.ts";
import { traumDerNacht } from "../game/geschichte.ts";
// Leitfaden box (top left, under the HUD): the goal, the next step, tonight's fog. Plus the welcome page on the very
// first start and the help page (H). Rules come from src/game/leitfaden.ts; this only draws them.
import { naechsterSchritt, nachtVorschau, type Schritt } from "../game/leitfaden.ts";
import { nebenschritt } from "../game/nebenschritt.ts";
import { day, wetterMorgen, unterwegs } from "../game/run.ts";
import { MOON_LABEL, vesselById, WEATHER_LABEL } from "../magic/index.ts";
import { moonOf } from "../game/clock.ts";
import { BALANCE } from "../game/balance.ts";
import { STATIONEN } from "../game/stationen.ts";
import { schritteErledigt, schritteFertig, schritteFuer, type NachtBericht } from "../game/einstieg.ts";
import type { RunState } from "../game/run.ts";
import { MEISTER_SCHRITTE, meisterErledigt, meisterFertig } from "../game/meisterschritte.ts";
import { istNeu, nachtWichtig } from "../game/einfuehrung.ts";
import { button, h } from "./dom.ts";
import { HAELFTE, partner, tastenText } from "../koop/partner.ts";
import type { Game } from "./app.ts";
import { holzschnitt } from "./holzschnitt.ts";
import { laufZeilen } from "./neue-welt.ts";

const KEY_FOLDED = "lw-leitfaden-zu";
const KEY_WELCOMED = "lw-willkommen";
const KEY_KAMPF = "lw-erster-kampf";
const KEY_GELERNT = "lw-gelernt";

/** Has this keeper never got through the first days? Then the run introduces things one by one (einfuehrung.ts). */
export const ersterLauf = (): boolean => !localStorage.getItem(KEY_GELERNT);
/** The introduction is over (or, with false, wanted again). `nurAlte`: only for somebody who has played before. */
export function gelernt(ja: boolean, nurAlte = false) {
  if (!ja) for (const k of [KEY_GELERNT, KEY_WELCOMED, KEY_KAMPF]) localStorage.removeItem(k);
  else if (!nurAlte || localStorage.getItem(KEY_WELCOMED)) localStorage.setItem(KEY_GELERNT, "1");
}

/** Key letters in brackets, "(Q)", say nothing where there is no keyboard. */
const tastbar = window.matchMedia?.("(pointer:coarse)").matches ?? false;
export const ohneTasten = (text: string): string => tastbar ? text.replace(/ \([A-Z]\)/g, "") : text;

export class Leitfaden {
  private box = h("aside", "leitfaden");
  private folded = localStorage.getItem(KEY_FOLDED) === "1";
  private last = "";
  /** Steps ticked off in the last seconds, shown highlighted (id -> until when). */
  private neu = new Map<string, number>();

  /** A step was just done: highlight it for a while. */
  markNeu(id: string) { this.neu.set(id, performance.now() + 6000); this.last = ""; }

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
    // Co-op: whoever stayed at home gets the next step at home, not the way to the other one's destination
    const lage = s.journey && this.g.aufPfad?.() === false ? { ...s, journey: null } : s;
    const step = this.schritt(lage), nacht = nachtWichtig(s) && !lage.journey; // out on a path only the path matters
    this.g.schrittOrt = step.ort;
    const v = nachtVorschau(s);
    const sign = v.delta > 0 ? `+${v.delta}` : String(v.delta);
    const now = performance.now();
    for (const [id, until] of this.neu) if (until < now) { this.neu.delete(id); this.last = ""; }
    const lauf = laufZeilen(s);
    const key = [lauf.join(), this.folded, nacht, step.kurz, wetterMorgen(s), schritteErledigt(s).length, meisterErledigt(s).length, this.neu.size, step.id, step.ziel, step.tipp, v.delta, v.zungen, v.hausFaellt, s.fog, v.teile.join()].join("|");
    if (key === this.last) return;
    this.last = key;
    const danger = s.fog + Math.max(0, v.delta) >= BALANCE.fogLossLevel - 2;
    const night = h("p", `lf-nacht ${v.delta > 0 ? (danger ? "danger" : "rise") : "fall"}`,
      h("strong", "", v.delta === 0 ? "Heute Nacht: der Nebel steht still" : `Heute Nacht: Nebel ${sign}`), v.zungen ? " (und Nebelzungen)" : "", v.hausFaellt ? h("span", "danger", " · ein Haus am Rand fällt") : null, h("span", "dim small", ` · morgen ${WEATHER_LABEL[wetterMorgen(s)]}${moonOf(day(s) + 1) !== moonOf(day(s)) ? ", " + MOON_LABEL[moonOf(day(s) + 1)] : ""}`));
    night.title = v.teile.join("\n");
    const fold = button(this.folded ? "Leitfaden ▸" : "▾", () => this.toggle(), { cls: "lf-fold", title: "Leitfaden ein- und ausklappen (G)" });
    if (this.folded) { this.box.replaceChildren(h("div", "lf-head", fold, nacht ? night : h("span", "lf-ziel", step.kurz))); return; }
    this.box.replaceChildren(
      h("div", "lf-head", h("span", "lf-ziel", step.kurz), fold),
      h("p", "lf-tipp", tastenText(ohneTasten(step.tipp))),
      nacht ? h("p", "lf-ring dim small", step.ziel) : "",
      nacht ? night : "",
      ...lauf.map((x) => h("p", "lf-lauf", x)),
      this.schritte() ?? "",
      h("p", "lf-keys dim small", "H Hilfe · G Leitfaden · T Zeit schneller"),
    );
  }
  /** Co-op, both at home: green has the next step, red something useful beside it instead of the same thing twice. */
  private schritt(lage: RunState): Schritt {
    const g = this.g, gruen = HAELFTE === 2 ? partner() : null;
    if (!gruen || lage.journey || lage.lost || gruen.szene()?.mode === "pfad") return naechsterSchritt(lage, g.c, g.where);
    const erster = naechsterSchritt({ ...lage, journey: null }, g.c, gruen.g.where);
    return nebenschritt(lage, g.c, erster) ?? erster;
  }
  /** Erste Schritte: the count, the ones just done, and the next three open ones. Gone once all are done. */
  private schritte(): HTMLElement | null {
    const s = this.g.s;
    if (schritteFertig(s) && !ERSTE_NEU(this.neu, s)) return this.meister();
    const done = schritteErledigt(s);
    const alle = schritteFuer(s);
    // First days: the guide above says what to do next, a second list would only compete with it
    const rows = istNeu(s) ? [] : alle.filter((st) => this.neu.has(st.id) || !done.includes(st.id)).slice(0, 3 + this.neu.size);
    const list = h("ul", "lf-schritte", h("li", "dim", h("span", "lf-zahl", `${done.length}/${alle.length}`), `Erste Schritte (je +${BALANCE.einstieg.lohn} Münzen)`),
      ...rows.map((st) => h("li", this.neu.has(st.id) ? "neu" : "", (done.includes(st.id) ? "✓ " : "○ ") + st.text)));
    return list;
  }
  /** Meisterschritte: the milestones of a run, shown once the Erste Schritte are done. Gone once all are done. */
  private meister(): HTMLElement | null {
    const s = this.g.s, done = meisterErledigt(s);
    if (meisterFertig(s) && !MEISTER_SCHRITTE.some((st) => this.neu.has(st.id))) return null;
    const rows = MEISTER_SCHRITTE.filter((st) => this.neu.has(st.id) || !done.includes(st.id)).slice(0, 3 + this.neu.size);
    return h("ul", "lf-schritte", h("li", "dim", h("span", "lf-zahl", `${done.length}/${MEISTER_SCHRITTE.length}`), `Meisterschritte (je +${BALANCE.meister.lohn} Münzen)`),
      ...rows.map((st) => h("li", this.neu.has(st.id) ? "neu" : "", (done.includes(st.id) ? "✓ " : "○ ") + st.text)));
  }
}

/** Is one of the Erste Schritte still showing as just done? */
const ERSTE_NEU = (neu: Map<string, number>, s: RunState) => schritteFuer(s).some((st) => neu.has(st.id));

/** The morning after a night: what moved the fog, and why. */
export function morgenBericht(g: Game, b: NachtBericht) {
  const delta = b.fogAfter - b.fogBefore;
  const bilanz = delta > 0 ? `Der Nebel kam näher: ${b.fogBefore} → ${b.fogAfter} von ${BALANCE.fogLossLevel}.`
    : delta < 0 ? `Der Nebel ist zurückgewichen: ${b.fogBefore} → ${b.fogAfter} von ${BALANCE.fogLossLevel}.`
    : b.fogAfter === 0 ? "Der Nebel bleibt draußen am Zaun. Mehr weichen kann er nicht."
    : `Der Nebel steht still bei ${b.fogAfter} von ${BALANCE.fogLossLevel}.`;
  const teile = h("ul", "teile", ...b.teile.map((t) => h("li", "", h("span", "", t.text), h("strong", t.n > 0 ? "rise" : "fall", t.n > 0 ? `+${t.n}` : String(t.n)))));
  const lines: (string | Node)[] = [];
  // A dream first, when the night brought one (content/geschichte/traeume.json)
  const traum = traumDerNacht(g.s, b.day, Math.max(b.fogBefore, b.fogAfter));
  if (traum) lines.push(h("p", "traum-kopf small", "Du hast geträumt."), holzschnitt(traum.id), h("blockquote", "traum", traum.text));
  lines.push(h("p", `bilanz ${delta > 0 ? "danger" : "success"}`, bilanz), teile);
  if (nebelRuhig(g.s)) lines.push("Letzthof erinnert sich. Der Nebel bleibt, wo er ist, auch ohne Laternen.");
  if (b.lampsFlickered) lines.push(`${b.lampsFlickered === 1 ? "Eine Laterne flackerte und half nicht" : `${b.lampsFlickered} Laternen flackerten und halfen nicht`}. Am Pfahl steht, warum.`);
  if (b.burnedOut) lines.push(`${b.burnedOut === 1 ? "Eine Laterne ist" : `${b.burnedOut} Laternen sind`} heruntergebrannt.`);
  for (const x of b.verpasst ?? []) lines.push(h("p", "danger", x));
  if (b.expired) lines.push("Wer zu lange wartet, verliert das Vertrauen. Achte auf die roten Ausrufezeichen.");
  if (b.lost.length) lines.push(h("p", "danger", `Fort im Nebel: ${b.lost.join(", ")}.`));
  if (b.front && b.ringOpened === null && b.front.ring <= 3 && nebelOf(g.s).grenze === "zu") {
    const f = b.front, naechte = naechteNoetig(f.ring);
    if (f.held >= f.need && f.nights < naechte) lines.push(h("p", "success", `Die Front hält: ${f.nights} von ${naechte} Nächten in Folge. Noch ${naechte - f.nights === 1 ? "eine Nacht" : `${naechte - f.nights} Nächte`}, dann gibt der Nebel nach.`));
    else if (f.held < f.need && f.held > 0 && istNeu(g.s)) lines.push(h("p", "dim", `Halten ${f.need} Laternen in derselben Nacht, weicht er weit zurück und gibt neues Land frei.`));
    else if (f.held < f.need && f.held > 0) lines.push(h("p", "dim", `An der Front ${f.held === 1 ? "hielt eine von" : `hielten ${f.held} von`} ${f.need} Laternen, die es braucht.`));
  }
  // Tongues, arrivals and new requests word for word: nothing of it is shown as a toast any more (main.ts)
  for (const x of b.grenze ?? []) lines.push(h("p", "grenze", x));
  // What an earlier decision about the village brings (ereignisse.ts)
  for (const x of b.ereignisse ?? []) lines.push(h("p", "ereignis-spaeter", x));
  for (const z of b.zungen ?? []) lines.push(h("p", "zunge", z));
  for (const z of b.gerede ?? []) lines.push(h("p", z.startsWith("(") ? "dim small" : "gerede-neu", z));
  if (b.ringOpened !== null) {
    const r = b.ringOpened, s = g.s;
    lines.push(h("p", "success", `Ring ${r} ist offen. Der Nebel weicht zurück.`));
    const neu: (string | Node)[] = [];
    const mats = s.world.materials.filter((m) => m.ring === r);
    const amBrunnen = mats.filter((m) => !m.plant).map((m) => m.name), saat = mats.filter((m) => m.plant).map((m) => m.name);
    // The first ring of a first run: that there is something new, not every name of it (the places show them)
    const kurz = istNeu(s);
    if (amBrunnen.length) neu.push(h("li", "", kurz ? `Am Brunnen ${amBrunnen.length === 1 ? "liegt eine neue Zutat" : `liegen ${amBrunnen.length} neue Zutaten`}.` : `Neu am Brunnen: ${amBrunnen.join(", ")}.`));
    if (saat.length && !kurz) neu.push(h("li", "", `Neue Saat für den Garten: ${saat.join(", ")}.`));
    const gefaesse = s.world.vessels.map((id) => vesselById(id)).filter((v) => v.ring === r).map((v) => v.name), geschenk = BALANCE.ringGiftCoins[r] ?? 0;
    if (kurz && geschenk) neu.push(h("li", "", `Die Leute schenken dir ${geschenk} Münzen für neues Werkzeug von der Krämerin.`));
    else if (gefaesse.length || geschenk) neu.push(h("li", "", `${geschenk ? `Die Leute legen ${geschenk} Münzen zusammen, damit du dir neues Werkzeug kaufen kannst.` : ""}${gefaesse.length ? ` Bei der Krämerin neu: ${gefaesse.join(", ")}.` : ""}`.trim()));
    const stations = STATIONEN.filter((st) => st.fromRing === r);
    if (stations.length) neu.push(h("li", "", kurz ? "In der Werkstatt sind neue Geräte frei." : `In der Werkstatt ist das Tuch herunter: ${stations.map((st) => st.name).join(", ")}.`));
    const woke = s.world.axes.filter((a) => !a.hidden && a.wakesAtRing === r).length;
    if (woke) neu.push(h("li", "", kurz ? "Die Dinge haben eine Eigenschaft mehr: Manches Rezept wirkt jetzt anders." : "Die Dinge haben eine Eigenschaft mehr. Alles Bewiesene bleibt wahr, aber manches Rezept wirkt jetzt anders."));
    const notiz = s.zettel && (s.zettel.ring ?? 0) === r && s.zettel.von ? s.zettel.von : null;
    if (r < 3 && kurz) neu.push(h("li", "", `Die nächste Front braucht ein anderes Licht. ${notiz ? `${notiz} hat dir aufgeschrieben, welches: Der Zettel liegt an der Werkbank.` : "Am Laternenpfahl steht, welches."}`));
    else if (r < 3) neu.push(h("li", "", notiz
      ? `Für Ring ${r + 1} brauchst du ein neues Licht, der Nebel an der neuen Front ist anders. ${b.zettel?.length ? b.zettel.join(" ") : `${notiz} hat aufgeschrieben, womit man draußen Licht gemacht hat.`} Der Zettel liegt an der Werkbank.`
      : `Für Ring ${r + 1} brauchst du ein neues Licht: Der Nebel an der neuen Front ist anders. Am Laternenpfahl steht, wie.`));
    lines.push(h("ul", "neu-ring", ...neu));
  }
  else if (!b.lost.length && b.fogAfter > 0 && b.fogAfter < BALANCE.fogLossLevel && !nebelRuhig(g.s)) {
    const rest = BALANCE.fogLossLevel - b.fogAfter;
    lines.push(h("p", "dim small", `Bis zur Werkstatt: noch ${rest} ${rest === 1 ? "Stufe" : "Stufen"}. Jede Laterne, die hält, nimmt eine Stufe weg.`));
  }
  for (const z of b.garten ?? []) lines.push(h("p", "garten", z));
  for (const z of b.kunst ?? []) lines.push(h("p", "garten", z));
  if (b.neue?.length || b.ankunft?.length) {
    const mehr = unterwegs(g.s, g.c).length;
    for (const x of b.ankunft?.length ? b.ankunft : [`Aus dem Nebel gekommen: ${(b.neue ?? []).join(", ")}.`]) lines.push(h("p", "ankunft", x));
    if (mehr) lines.push(h("p", "dim small", "Draußen am Rand siehst du noch Lichter: Es kommen mehr."));
  }
  if (b.bitten?.length) lines.push(h("h3", "", b.bitten.length === 1 ? "Jemand bittet dich um Hilfe" : "Man bittet dich um Hilfe"), ...b.bitten.map((x) => h("p", "bitte", x)), h("p", "dim small", "Alle Anliegen stehen im Buch (Q)."));
  seite(g, `Morgen von Tag ${b.day}`, lines, "morgen", "Weiter");
}

/** Before the very first fight of a keeper (kept across runs): how a fight works, in five lines. Then `weiter`. */
export function ersterKampf(g: Game, weiter: () => void) {
  if (localStorage.getItem(KEY_KAMPF)) { weiter(); return; }
  localStorage.setItem(KEY_KAMPF, "1");
  const t = tastbar ? { schlag: "tipp noch einmal", weich: "„Ausweichen“", parier: "„Parieren“" } : { schlag: "drück noch einmal Leertaste", weich: "Leertaste (ausweichen)", parier: "F (parieren)" };
  seite(g, "Etwas kommt aus dem Nebel", [
    `Dein Zug: Schlag zu und ${t.schlag}, wenn die Marke im hellen Feld ist. Fläschchen mit Zeichen treffen härter als dein Stock.`,
    `Sein Zug: Oben steht, was es vorhat. Kommt der Schlag an, drück ${t.weich} oder ${t.parier}. Schweren Schlägen (⚠) kannst du nur ausweichen.`,
    "Weglaufen kannst du mit „Zurück auf den Pfad“, spätestens beim zweiten Versuch klappt es. Verlierst du, wachst du am Tor auf.",
  ], "erster-kampf", "Kämpfen", weiter);
}

/** First start ever: who you are, what to do, how to move. */
export function willkommen(g: Game) {
  if (localStorage.getItem(KEY_WELCOMED)) return;
  localStorage.setItem(KEY_WELCOMED, "1");
  const n = g.s.lamps.find((l) => l.fuel.name === "Des Meisters Licht")?.nightsLeft;
  seite(g, "Die letzte Werkstatt", [
    "Der alte Meister ist fort. Die Werkstatt von Letzthof gehört jetzt dir.",
    "Jede Nacht kommt der Nebel näher und nimmt, was vergessen ist. Nur Laternen mit dem richtigen Gebräu halten ihn auf.",
    n ? `Eine brennt noch ${n} Nächte. Wie man ihr Licht braut, steht auf einem Zettel an der Werkbank.` : "Welches das ist, musst du an der Werkbank herausfinden.",
  ]);
}

/** What the help page says in the first days; the rest joins once it can be used. */
const ERSTE_HILFE = ["Gehen:", "Bücher:", "Brauen:", "Laternenpfahl", "Zeichen lernen:", "Nebel:", "Zeit:", "Der Leitfaden"];

/** Closes the open help page (H again), null while there is none. */
let hilfeZu: (() => void) | null = null;

export function hilfe(g: Game) {
  if (hilfeZu) { hilfeZu(); return; }
  hilfeZu = seite(g, "Hilfe", [
    "Gehen: WASD oder Pfeiltasten, oder hinklicken. Benutzen: E (oder auf den Ort klicken).",
    "Bücher: N Notizbuch · Q Anliegen · L Leute · M Blätter des Meisters · I Inventar · P Protokoll · Esc schließt.",
    "Leute: E bei jemandem öffnet ein Gespräch. Rede jeden Tag, hilf ihnen, und sieh hin, was sie zu welcher Stunde tun (? über dem Kopf). Wer dir vertraut, erzählt mehr und bringt dir etwas (+).",
    "Steht der Nebel hoch, ruft er nachts manchmal einen Schläfer an den Rand (blasses !). Weck ihn mit E vor der Dämmerung, sonst vergisst er ein Stück von dir.",
    "Gerede: Um manche Köpfe kreist eine Motte, grau für Angst, hell für Mut. In der Dämmerung fliegen die Worte weiter. Glauben es genug Leute, verändert es das Dorf. Im Gespräch kannst du mitreden, im Buch Leute (L) steht, wer es von wem hat.",
    "Zeit: Umschalt+Leertaste Pause · T Zeit schneller (1×, 2×, 4×) · Z ab der Dämmerung bis zum Morgen warten. Ein Tag dauert 10 Minuten.",
    "Brauen: an der Werkbank Zutaten anklicken (Reihenfolge zählt), Gefäß wählen, Brauen. Nur ein Fläschchen mit Zeichen wirkt. Was einmal gelang, legst du im Notizbuch (Befund markieren) wieder auf die Werkbank.",
    "Notizbuch: Unter Übersicht stehen alle Zeichen und Zutaten. Markierst du zwei Befunde, die sich nur in Tageszeit oder Gefäß unterscheiden, schlägt der Vergleich Theorien vor.",
    "Vorrat: Am Brunnen sammelst du alles auf einmal. Die Krämerin kauft Fläschchen, die du nicht brauchst, und verkauft Saatgut für jede Pflanze, die du schon kennst.",
    "Krämerin: Gefäße, Instrumente, Saatgut und der Ausbau der Werkstatt (mehr Vorrat am Brunnen, Laternen, die länger brennen, ein größerer Kessel).",
    "Laternenpfahl (E am Rand): oben steht, woraus die Nebelfront ist, darunter für jedes Fläschchen, ob es heute Nacht hält und ob es morgen bei anderem Wetter flackert.",
    "Draußen: Ein Anliegen mit Weg schickt dich durchs Tor. Bleib auf den Steinen, daneben wartet ein Kampf. Im Kampf wirfst du Fläschchen, Leertaste weicht aus, F pariert. Fliehen klappt spätestens beim zweiten Versuch.",
    "Zeichen lernen: Gib ein Fläschchen mit Zeichen einer Person, deren Leiden passen könnte. Wirkt es, weißt du, was das Zeichen bedeutet.",
    "Nebel: steigt jede Nacht um 1, mehr für abgelaufene Anliegen. Jede Laterne, die nachts hält, senkt ihn um 1. Halten genug, öffnet sich der nächste Ring.",
    "Neue Welt: Ab der zweiten wählst du einen Umstand, der den Lauf verändert. Gewonnene Welten öffnen Prüfungen. Siegel dafür stehen im Lehrbuch in der Werkstatt.",
    "Der Leitfaden oben links sagt dir immer den nächsten sinnvollen Schritt. G klappt ihn ein.",
  ].filter((x) => !istNeu(g.s) || ERSTE_HILFE.some((w) => x.startsWith(w))).map(stichwort), "hilfe", "Schließen", () => { hilfeZu = null; });
}

/** Help lines read as a list: the short word before the first colon becomes a heading in the margin. */
function stichwort(line: string): string | Node {
  const i = line.indexOf(": ");
  if (i < 1 || i > 28) return line;
  return h("p", "stichwort", h("strong", "", line.slice(0, i)), h("span", "", line.slice(i + 2)));
}

export function seite(g: Game, title: string, lines: (string | Node)[], cls = "", okText = "Los geht's", after?: () => void): () => void {
  g.halte++;
  const root = h("div", `seite ${cls}`);
  let zu = false;
  const close = () => { if (zu) return; zu = true; root.remove(); g.halte--; window.removeEventListener("keydown", esc, true); after?.(); };
  // Pages can lie on top of each other: one key press closes only the top one (and a held key none)
  const esc = (e: KeyboardEvent) => {
    if (e.key !== "Escape" && e.key !== "Enter") return;
    if ([...document.querySelectorAll(".seite")].at(-1) !== root) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) close();
  };
  window.addEventListener("keydown", esc, true);
  const ok = button(okText, close, { cls: "primary" });
  root.append(h("section", "seite-page", h("h2", "", title), ...lines.map((l) => typeof l === "string" ? h("p", "", l) : l), ok));
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.addEventListener("click", (e) => { if (e.target === root) close(); });
  document.body.append(root);
  ok.focus({ preventScroll: true });
  return close;
}
