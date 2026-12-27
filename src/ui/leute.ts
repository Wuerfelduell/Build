// The book Leute (L): everybody in Letzthof on the left, one person opened on the right. Beside it the threads
// (Fäden) that join the secrets, and what the village talks about (gerede.ts). Rules: src/game/gespraech.ts.
import { BALANCE } from "../game/balance.ts";
import { braucht, chronik, faeden, geheimnisStand, type ChronikEintrag } from "../game/gespraech.ts";
import { artBekannt, artName, laufend } from "../game/gerede.ts";
import { istNeu } from "../game/einfuehrung.ts";
import { SZENEN, szenenStand } from "../game/szenen.ts";
import { button, details, empty, h, heading, meter } from "./dom.ts";
import { geredeSeite, hatGerede } from "./gerede.ts";
import { bildnis } from "./gesicht.ts";
import { icon } from "./icons.ts";
import type { View } from "./views.ts";
import { zweiseitig } from "./zweiseitig.ts";

type Seite = "leute" | "faeden" | "gerede";
/** What is open in the book. Looks only, so it is not saved. */
let seite: Seite = "leute", person: string | null = null;

const p = (cls: string, text: string) => h("p", `small ${cls}`, text);
const vorname = (name: string) => name.split(" ")[0]!;

export function leuteBuch(v: View): HTMLElement {
  const { s, c } = v.g, stand = geheimnisStand(s, c), fs = faeden(s, c);
  // Threads mean nothing before the first secret
  const mitFaeden = !!stand.known || fs.some((f) => f.known), n = laufend(s).length;
  const reiter: [Seite, string][] = [["leute", "Personen"]];
  if (mitFaeden) reiter.push(["faeden", `Fäden (${fs.filter((f) => f.ganz).length}/${fs.length})`]);
  if (hatGerede(s)) reiter.push(["gerede", `Gerede${n ? ` (${n})` : ""}`]);
  if (!reiter.some(([x]) => x === seite)) seite = "leute";
  const nav = reiter.length > 1 ? h("nav", "subtabs leute-reiter", ...reiter.map(([x, name]) => {
    const b = button(name, () => { seite = x; v.refresh(); }, { key: `leute-${x}`, cls: x === seite ? "on" : "" });
    b.setAttribute("aria-pressed", String(x === seite));
    return b;
  }), stand.known ? h("span", "small dim leute-stand", `${stand.known} von ${stand.total} Geheimnissen`) : null) : null;
  return h("section", "chronik", heading("Leute"), nav, seite === "faeden" ? faedenSeite(v) : seite === "gerede" ? geredeSeite(v) : personen(v));
}

function personen(v: View): HTMLElement {
  const { s, c } = v.g, leute = [...chronik(s, c)].sort((a, b) => Number(a.lost) - Number(b.lost));
  if (!leute.length) return empty("Niemand. Nur Nebel.");
  if (person && !leute.some((e) => e.id === person)) person = null;
  const auf = leute.find((e) => e.id === person) ?? leute[0]!;
  return zweiseitig({
    key: "person", name: "Personen", zurueck: "Alle Leute", offen: person, waehle: (id) => { person = id; v.refresh(); },
    liste: leute.map((e) => {
      const da = e.geheimnisse.filter((x) => x.known).length;
      return { id: e.id, cls: e.lost ? "vergessen" : "", kopf: [
        e.lost ? icon("lock") : bild(v, e.id),
        h("span", "zs-text", h("strong", "", e.name), h("span", "small dim", e.lost ? "vergessen" : e.wort)),
        h("span", "zs-marken small", e.not.length ? marke("!", "danger", "In Not") : null, e.gabe ? marke("+", "hilft", "Hat etwas für dich") : null, da ? h("span", "dim", `${da}/${e.geheimnisse.length}`) : null),
      ] };
    }),
    seite: personSeite(v, auf),
  });
}

const marke = (zeichen: string, cls: string, sinn: string) => { const el = h("strong", cls, zeichen); el.title = sinn; return el; };
const bild = (v: View, id: string) => bildnis(id, v.g.c.villagers.find((x) => x.id === id) as { sex?: string; age?: number } | undefined);

function personSeite(v: View, e: ChronikEintrag): HTMLElement {
  const { s, c } = v.g, L = BALANCE.leute;
  if (e.lost) return h("article", "person vergessen", h("h3", "person-name", e.name),
    h("p", "", e.fort ? "Fort im Nebel, weil niemand geholfen hat. Vielleicht findet jemand von dort zurück." : "Der Nebel hat dieses Haus genommen. Du weißt nicht mehr genau, wer hier gewohnt hat."));
  const node = h("article", "person",
    h("header", "person-kopf", bild(v, e.id), h("div", "", h("h3", "person-name", e.name), h("p", "dim", e.trade), meter(e.trust + 100, 200, "trust-meter", "Vertrauen"), h("span", "small vertrauen", e.wort))));
  const teil = (titel: string, zeilen: (HTMLElement | null)[]) => { const da = zeilen.filter((x) => x !== null); if (da.length) node.append(h("h4", "", titel), ...da); };
  // What asks for something now
  for (const x of e.not) node.append(p("danger", x));
  if (e.gabe) node.append(p("hilft", `Hat etwas für dich. Rede mit ${vorname(e.name)}.`));

  const known = e.geheimnisse.filter((x) => x.known), stand = szenenStand(s);
  const belauscht = (stand?.spuren ?? []).filter((x) => `bewohner:${x.spur.split("#")[0]}` === e.id && !(s.secretsKnown ?? []).includes(`bewohner:${x.spur}`));
  teil(`Geheimnisse ${known.length}/${e.geheimnisse.length}`, [
    ...known.map((k) => p("geheimnis", k.text)),
    e.ganz ? p("hilft", "Alles erzählt.") : null,
    ...e.folgen.map((f) => p("hilft", `Da steckt noch etwas drin. Frag: „${f}“ (${braucht(L.folgeAb)})`)),
    !known.length ? p("dim", istNeu(s) ? "Noch keins. Wer dir vertraut, erzählt mehr." : "Noch keins. Hilf, rede jeden Tag, und schau hin, was zu welcher Stunde geschieht.") : null,
  ]);
  teil("Spuren", [
    ...e.spuren.map((x) => p("spur", `Gesehen: ${x} Du kannst danach fragen, ${braucht(L.gesehenAb)}.`)),
    ...belauscht.map((x) => p("spur", `Belauscht: ${x.text}`)),
    ...e.ahnungen.map((x) => p("spur", x)),
    e.behauptung ? p(e.behauptung.gestanden ? "dim" : e.behauptung.gelogen ? "danger" : "spur",
      `Behauptet: „${e.behauptung.text}“${e.behauptung.gestanden ? " Das war gelogen und ist zugegeben." : e.behauptung.gelogen ? ` Gelogen. Halt es vor, ${braucht(L.beichteAb)}.` : ""}`) : null,
  ]);
  const art = artBekannt(s, c, e.id);
  if (art) node.append(p("art-erzaehlt", `Beim Weitererzählen: ${artName(art)}.`));
  // Things to look up: folded, so the page stays short
  const klappe = (titel: string, zeilen: Node[]) => { if (!zeilen.length) return; const d = details(`${titel} (${zeilen.length})`, zeilen); d.dataset.control = `${titel}-${e.id}`; node.append(d); };
  klappe("Über die Magie", e.hinweise.map((x) => p(x.urteil === "falsch" ? "danger" : x.urteil === "wahr" ? "hilft" : "", x.text + (x.urteil === "wahr" ? " ✓ Stimmt." : x.urteil === "halb" ? " ✓ Stimmt nur halb." : x.urteil === "falsch" ? " ✗ Stimmt nicht." : ""))));
  klappe("Über andere", e.gehoert.map((x) => p("", x)));
  klappe("Belauscht", SZENEN.filter((x) => stand?.gehoert.includes(x.id) && x.wer.some((w) => `bewohner:${w}` === e.id)).map((x) => h("div", "small belauscht", ...x.zeilen.map((z) => "regie" in z
    ? h("p", "dim", `(${z.regie})`) : h("p", "", h("strong", "", `${vorname(c.villagers.find((q) => q.id === `bewohner:${z.wer}`)?.name ?? "")}: `), z.text)))));
  return node;
}

function faedenSeite(v: View): HTMLElement {
  const fs = faeden(v.g.s, v.g.c), dunkel = fs.filter((f) => !f.ganz && !f.known && !f.gross).length;
  return h("div", "faeden", h("p", "small dim", "Manche Geheimnisse gehören zusammen. Kennst du alle Teile, fügt sich ein Faden."),
    ...[...fs].filter((f) => f.ganz || f.known || f.gross).sort((a, b) => Number(b.ganz) - Number(a.ganz) || b.known / b.total - a.known / a.total).map((f) => {
      const punkte = h("span", "faden-teile", ...Array.from({ length: f.total }, (_, i) => h("i", i < f.known ? "voll" : "")));
      punkte.setAttribute("role", "img");
      punkte.setAttribute("aria-label", `${f.known} von ${f.total} Teilen`);
      return h("article", `faden${f.ganz ? " ganz" : ""}`, h("header", "", h("strong", "", f.known || f.ganz ? f.name : "Etwas Großes"), punkte),
        f.ganz ? h("p", "geheimnis", f.erkenntnis ?? "")
          : p("dim", f.known ? `Von ${f.wer.join(", ")}.${f.naechst ? ` Vielleicht weiß ${f.naechst} mehr.` : ""}` : "Es hat mit dem Nebel selbst zu tun."));
    }),
    dunkel ? p("dim", dunkel === 1 ? "Von einem Faden kennst du noch keinen Teil." : `Von ${dunkel} Fäden kennst du noch keinen Teil.`) : null);
}
