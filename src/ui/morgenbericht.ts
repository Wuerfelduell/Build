// The morning report: one page that says what the night did and who needs the keeper today. It has to be read every
// morning of a run, so what changes nothing for today (the sum of the fog, compost, rain) waits behind "Einzelheiten".
import "./morgenbericht.css";
import { BALANCE } from "../game/balance.ts";
import type { NachtBericht } from "../game/einstieg.ts";
import { istNeu } from "../game/einfuehrung.ts";
import { traumDerNacht } from "../game/geschichte.ts";
import { naechteNoetig, nebelOf, nebelRuhig } from "../game/nebel.ts";
import { villagerOf } from "../game/run.ts";
import { STATIONEN } from "../game/stationen.ts";
import { vesselById } from "../magic/index.ts";
import type { Game } from "./app.ts";
import { h } from "./dom.ts";
import { bildnis, grundAusdruck } from "./gesicht.ts";
import { holzschnitt } from "./holzschnitt.ts";
import { seite } from "./leitfaden.ts";

const mehrzahl = (n: number, eins: string, viele: string) => (n === 1 ? eins : `${n} ${viele}`);

/** What a new ring brings, by the place where it waits. Names of single ingredients stand at the places themselves. */
function neuerRing(g: Game, b: NachtBericht, r: number): HTMLElement {
  const s = g.s, neu: string[] = [], mats = s.world.materials.filter((m) => m.ring === r);
  const quellen = mats.filter((m) => !m.plant).length, saat = mats.filter((m) => m.plant).length;
  if (quellen || saat) neu.push(`${quellen ? `Am Brunnen ${quellen === 1 ? "liegt eine neue Zutat" : `liegen ${quellen} neue Zutaten`}` : ""}${quellen && saat ? ", " : ""}${saat ? `${quellen ? "im" : "Im"} Beutel ${saat === 1 ? "ist eine neue Saat" : `sind ${saat} neue Saaten`}` : ""}.`);
  const gefaesse = s.world.vessels.map((id) => vesselById(id)).filter((v) => v.ring === r).map((v) => v.name), geschenk = BALANCE.ringGiftCoins[r] ?? 0;
  if (geschenk) neu.push(`Die Leute schenken dir ${geschenk} Münzen${gefaesse.length ? `. Beim Krämer neu: ${gefaesse.join(", ")}` : " für neues Werkzeug"}.`);
  const stations = STATIONEN.filter((st) => st.fromRing === r).map((st) => st.name);
  if (stations.length) neu.push(istNeu(s) ? "In der Werkstatt sind neue Geräte frei." : `In der Werkstatt ist das Tuch herunter: ${stations.join(", ")}.`);
  if (s.world.axes.some((a) => !a.hidden && a.wakesAtRing === r)) neu.push("Die Dinge haben eine Eigenschaft mehr: Manches Rezept wirkt jetzt anders.");
  const von = s.zettel && (s.zettel.ring ?? 0) === r ? s.zettel.von : null;
  if (r < 3) neu.push(`Die nächste Front braucht ein anderes Licht. ${von ? `${von} hat dir aufgeschrieben, welches: Der Zettel liegt an der Werkbank.` : "Am Laternenpfahl steht, welches."}`);
  return h("section", "ring-auf", h("h3", "", `Ring ${r} ist offen`), h("ul", "neu-ring", ...neu.map((x) => h("li", "", x))));
}

/** The people of the morning, each with their face: who asks for something, and who has just moved in. */
function leuteTeil(g: Game, b: NachtBericht): (HTMLElement | null)[] {
  if (!b.leute) { // a save from before this page
    const alt = [...(b.ankunft ?? []), ...(b.bitten ?? [])];
    return alt.map((x) => h("p", "bitte", x));
  }
  const zeile = (x: NonNullable<NachtBericht["leute"]>[number]) => {
    const v = villagerOf(g.c, x.id);
    if (!v) return null;
    return h("div", "morgen-person", bildnis(v.id, v as { sex?: string; age?: number }, grundAusdruck(g.s, v.id)),
      h("p", "", h("strong", "", v.name), x.neu ? h("span", "dim small", ` · neu im Dorf, ${v.trade}`) : "", h("br"), x.bitte ?? x.gruss ? `„${x.bitte ?? x.gruss}“` : ""));
  };
  const bitten = b.leute.filter((x) => x.bitte), nur = b.leute.filter((x) => !x.bitte);
  return [
    bitten.length ? h("h3", "", bitten.length === 1 ? "Jemand bittet dich um Hilfe" : "Man bittet dich um Hilfe") : null, ...bitten.map(zeile),
    nur.length ? h("h3", "", "Aus dem Nebel gekommen") : null, ...nur.map(zeile),
    // Who came back, who is on their feet again: no newcomer, so it is told in its own words
    ...(b.ankunft ?? []).filter((x) => !(b.neue ?? []).some((n) => x.includes(`: ${n},`))).map((x) => h("p", "", x)),
  ];
}

/** The morning after a night. */
export function morgenBericht(g: Game, b: NachtBericht) {
  const s = g.s, delta = b.fogAfter - b.fogBefore, ring = b.ringOpened, ruhig = nebelRuhig(s);
  const gehalten = b.lampsHeld ? `${mehrzahl(b.lampsHeld, "Eine Laterne hielt", "Laternen hielten")}. ` : "";
  const bilanz = ruhig ? "Letzthof erinnert sich. Der Nebel bleibt, wo er ist, auch ohne Laternen."
    : delta > 0 ? `Der Nebel kam näher: ${b.fogBefore} → ${b.fogAfter} von ${BALANCE.fogLossLevel}.`
    : delta < 0 ? `${gehalten}Der Nebel ist zurückgewichen: ${b.fogBefore} → ${b.fogAfter} von ${BALANCE.fogLossLevel}.`
    : b.fogAfter === 0 ? `${gehalten}Der Nebel bleibt draußen am Zaun.`
    : `${gehalten}Der Nebel steht still bei ${b.fogAfter} von ${BALANCE.fogLossLevel}.`;
  const lines: (string | Node | null)[] = [], mehr: Node[] = [];
  // A dream first, when the night brought one (content/geschichte/traeume.json). A new ring is news enough for one morning
  const traum = ring === null ? traumDerNacht(s, b.day, Math.max(b.fogBefore, b.fogAfter)) : null;
  if (traum) lines.push(h("div", "traum-zeile", holzschnitt(traum.id), h("blockquote", "traum", h("span", "traum-kopf small", "Du hast geträumt."), traum.text)));
  lines.push(h("p", `bilanz ${delta > 0 ? "danger" : "success"}`, bilanz));
  const teile = h("ul", "teile", ...b.teile.map((t) => h("li", "", h("span", "", t.text), h("strong", t.n > 0 ? "rise" : "fall", t.n > 0 ? `+${t.n}` : String(t.n)))));
  // Why the fog came closer is news; why it stays away is the same every morning
  if (delta > 0) lines.push(teile); else if (b.teile.length) mehr.push(teile);

  for (const x of b.verpasst ?? []) lines.push(h("p", "danger", x));
  if (b.expired) lines.push(h("p", "dim small", "Wer zu lange wartet, verliert das Vertrauen. Achte auf die roten Ausrufezeichen."));
  if (b.lost.length) lines.push(h("p", "danger", `Fort im Nebel: ${b.lost.join(", ")}.`));

  if (ring === null && b.front && b.front.ring <= 3 && nebelOf(s).grenze === "zu") {
    const f = b.front, noetig = naechteNoetig(f.ring), rest = noetig - f.nights;
    if (f.held >= f.need && rest > 0) lines.push(h("p", "success", `Die Front hält: ${f.nights} von ${noetig} Nächten in Folge. Noch ${rest === 1 ? "eine Nacht" : `${rest} Nächte`}, dann gibt der Nebel nach.`));
    else if (f.held < f.need && f.held > 0) lines.push(h("p", "dim", istNeu(s) ? `Halten ${f.need} Laternen in derselben Nacht, weicht er weit zurück und gibt neues Land frei.` : `An der Front ${f.held === 1 ? "hielt eine von" : `hielten ${f.held} von`} ${f.need} Laternen, die es braucht.`));
  }
  // Only the lamps that count for the next ring ask for a look; old ones behind the front flicker out by themselves
  const alt = b.vorn ?? { flackerten: b.lampsFlickered, aus: b.burnedOut };
  if (ring === null && !ruhig) {
    if (alt.flackerten) lines.push(`${mehrzahl(alt.flackerten, "Eine Laterne an der Front flackerte", "Laternen an der Front flackerten")}. Am Pfahl steht, warum.`);
    if (alt.aus) lines.push(`${mehrzahl(alt.aus, "Eine Laterne an der Front ist", "Laternen an der Front sind")} heruntergebrannt.`);
  }
  for (const x of b.grenze ?? []) lines.push(h("p", "grenze", x));
  for (const x of b.zungen ?? []) lines.push(h("p", "zunge", x));
  if (ring !== null) lines.push(neuerRing(g, b, ring));
  // What an earlier decision about the village brings (ereignisse.ts)
  for (const x of b.ereignisse ?? []) lines.push(h("p", "ereignis-spaeter", x));
  lines.push(...leuteTeil(g, b));
  for (const x of b.gerede ?? []) lines.push(h("p", x.startsWith("(") ? "dim small" : "gerede-neu", x));

  // The Krämer's order wants something from the keeper, the rest of the garden's night does not
  for (const x of b.garten ?? []) if (x.startsWith("Der Krämer")) lines.push(h("p", "garten", x)); else mehr.push(h("p", "", x));
  for (const x of b.kunst ?? []) lines.push(h("p", "garten", x));
  const hinten = b.lampsFlickered - alt.flackerten;
  if (hinten > 0) mehr.push(h("p", "", `${mehrzahl(hinten, "Eine alte Laterne", "alte Laternen")} hinter der Front ${hinten === 1 ? "half" : "halfen"} nicht mehr.`));
  if (ring === null && !b.lost.length && b.fogAfter > 0 && !ruhig) mehr.push(h("p", "", `Bis zur Werkstatt: noch ${mehrzahl(BALANCE.fogLossLevel - b.fogAfter, "eine Stufe", "Stufen")}.`));
  if (mehr.length) lines.push(h("details", "morgen-mehr", h("summary", "", "Einzelheiten der Nacht"), ...mehr));
  seite(g, `Morgen von Tag ${b.day}`, lines.filter((x): x is string | Node => x !== null), "morgen", "Weiter");
}
