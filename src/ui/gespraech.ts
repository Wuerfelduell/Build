// Gespräch screen (at a villager, E) and the Chronik book (L): the HTML side of src/game/gespraech.ts.
import "./gespraech.css";
import { BALANCE } from "../game/balance.ts";
import { braucht, chronik, duSagst, faeden, gerufen, geheimnisStand, reden, themen, vertrauenWort, type Antwort } from "../game/gespraech.ts";
import { whereAt } from "../dorf/routine.ts";
import { hilftSicher } from "../game/leitfaden.ts";
import { phase, villagerOf } from "../game/run.ts";
import { button, card, details, empty, h, heading, meter } from "./dom.ts";
import { icon } from "./icons.ts";
import { istNeu } from "../game/einfuehrung.ts";
import { ausdruckNach, beimGruss, bildnis, type Ausdruck } from "./gesicht.ts";
import { artBekannt, artName } from "../game/gerede.ts";
import { geredeOffen, geredeReiter, geredeSeite, geredeTeil } from "./gerede.ts";
import type { View } from "./views.ts";
import { SZENEN, szenenStand } from "../game/szenen.ts";

const TIME = { dawn: "dawn", day: "day", dusk: "dusk", night: "night" } as const;

/** One line of a talk: quoted speech as a quote, everything else as narration. */
const zeile = (z: string) => (z.startsWith("„") ? h("blockquote", "", z) : h("p", "small erzaehlt", z));

export class Gespraech {
  private wer: string | null = null;
  /** Who the keeper is talking to (for the goodbye when walking away). */
  get mit(): string | null { return this.wer; }
  private verlauf: Antwort[] = [];
  /** Helped in this talk. */
  private geholfen: string | null = null;
  /** The face after the last answer (null: the one they greet with), and whether it has just changed. */
  private gesicht: Ausdruck | null = null;
  private zuletzt: Ausdruck | null = null;

  /** A new talk begins (the screen opens): earlier lines go, the greeting and what happened on arrival come first. */
  beginne(villagerId: string, auftakt: readonly Antwort[]) {
    this.wer = villagerId;
    this.verlauf = [...auftakt];
    this.geholfen = null;
    this.gesicht = this.zuletzt = null;
  }

  render(v: View, anliegen: (v: View, focus: string, antwort: (zeilen: string[], ok: boolean) => void) => HTMLElement): HTMLElement {
    const { g } = v, s = g.s, c = g.c;
    const def = this.wer ? villagerOf(c, this.wer) : undefined;
    const vs = this.wer ? s.villagers.find((x) => x.id === this.wer) : undefined;
    if (!def || !vs || vs.lost) return h("section", "gespraech", heading("Gespräch"), empty("Hier ist niemand mehr."));
    const does = gerufen(s, def.id) ? "schläft im Gehen, auf dem Weg zum Nebelrand" : vs.wunde ? "liegt verletzt im Bett" : whereAt(def, TIME[phase(s)]).does;
    const miene = this.gesicht ?? beimGruss(s, def.id), bild = bildnis(def.id, def as { sex?: string; age?: number }, miene);
    if (this.zuletzt && this.zuletzt !== miene) bild.classList.add("regt");
    this.zuletzt = miene;
    const kopf = card(
      h("div", "person-head", bild, h("div", "", h("h3", "", def.name), h("span", "dim", def.trade)),
        h("span", "small vertrauen", vertrauenWort(vs.trust))),
      meter(vs.trust + 100, 200, "trust-meter", "Vertrauen"),
    );
    // What they are doing stands where there is room for the whole sentence, above the talk
    const verlauf = h("div", "speech gespraech-verlauf", does && !this.verlauf.some((a) => a.zeilen.some((z) => z.includes(does))) ? h("p", "small erzaehlt", "Gerade: " + does) : null, ...this.verlauf.flatMap((a) => a.zeilen.map((z) => { const el = zeile(z); el.classList.add("k-" + a.kind); return el; })));
    // First days: only what can be asked now, not what is still missing for the rest
    const liste = themen(s, c, def.id).filter((t) => t.offen || !istNeu(s));
    const knöpfe = h("div", "themen", ...liste.map((t) => h("div", "thema",
      button(t.label, () => {
        const a = reden(s, c, def.id, t.id);
        this.gesicht = ausdruckNach(s, def.id, t.id, a);
        this.verlauf.push({ zeilen: [duSagst(t.label)], kind: "info" }, a);
        if (this.verlauf.length > 24) this.verlauf.splice(0, this.verlauf.length - 24);
        v.changed();
        const box = document.querySelector(".gespraech-verlauf");
        box?.lastElementChild?.scrollIntoView({ block: "nearest" });
      }, { disabled: !t.offen, key: "thema-" + t.id }),
      !t.offen && t.warum ? h("span", "small dim", t.warum) : null)));
    const gerede = geredeTeil(v, def.id, (frage, a) => {
      this.verlauf.push({ zeilen: [`Du: ${frage}`], kind: "info" }, a);
      if (this.verlauf.length > 24) this.verlauf.splice(0, this.verlauf.length - 24);
      this.gesicht = a.kind === "danger" ? "angst" : a.kind === "win" ? "freundlich" : this.gesicht;
      v.changed();
      document.querySelector(".gespraech-verlauf")?.lastElementChild?.scrollIntoView({ block: "nearest" });
    });
    const bitte = anliegen(v, def.id, (zeilen, ok) => {
      this.verlauf = [{ zeilen: ["Du gibst dein Fläschchen her."], kind: "info" }, { zeilen, kind: ok ? "win" : "danger" }];
      this.gesicht = ok ? "freundlich" : "zorn";
      if (ok) this.geholfen = def.id;
      requestAnimationFrame(() => document.querySelector(".gespraech-verlauf")?.scrollIntoView({ block: "nearest" }));
    });
    // Who was just helped does not want "nothing" from you: the thanks stand alone
    if (this.geholfen === def.id && !s.requests.some((r) => r.status === "open" && r.villager === def.id)) bitte.hidden = true;
    // With the right bottle in hand the plea comes before the small talk
    const passend = s.requests.some((r) => r.status === "open" && r.villager === def.id && s.potions.some((p) => hilftSicher(s, c, r, p)));
    const root = h("section", "gespraech" + (passend ? " bitte-zuerst" : ""), heading("Gespräch"), kopf, verlauf);
    root.append(...(passend ? [bitte, knöpfe] : [knöpfe, bitte]), ...(gerede ? [gerede] : []));
    return root;
  }
}

/** The Chronik: what you know about everyone in Letzthof. A book: open anywhere (L). */
export function chronikBuch(v: View): HTMLElement {
  const { g } = v, s = g.s, c = g.c;
  const stand = geheimnisStand(s, c);
  const leute = chronik(s, c);
  const L = BALANCE.leute;
  const reiter = geredeReiter(v);
  if (geredeOffen(s)) return h("section", "chronik", heading("Leute", "Was im Dorf geredet wird, wer es glaubt und von wem es kommt."), reiter, geredeSeite(v));
  return h("section", "chronik", heading("Leute", istNeu(s) && !stand.known ? "Wer dir vertraut, erzählt mehr. Hilf den Leuten und rede jeden Tag mit ihnen." : `Geheimnisse: ${stand.known} von ${stand.total}. Hilf den Leuten, rede jeden Tag mit ihnen, und sieh hin, was sie zu welcher Stunde tun.`), reiter,
    (() => {
      const fs = faeden(s, c);
      if (!stand.known && !fs.some((f) => f.known)) return null; // threads mean nothing before the first secret
      const ganz = fs.filter((f) => f.ganz).length;
      return card(h("h3", "", `Fäden ${ganz}/${fs.length}`), h("p", "small dim", "Manche Geheimnisse gehören zusammen. Kennst du alle Teile, fügt sich ein Faden."),
        ...(() => { const n = fs.filter((f) => !f.ganz && !f.known && !f.gross).length; return n > 1 ? [h("p", "small dim", `${n} Fäden, von denen du noch keinen Teil kennst.`)] : []; })(),
        ...fs.filter((f) => f.ganz || f.known || f.gross || fs.filter((g) => !g.ganz && !g.known && !g.gross).length <= 1).map((f) => f.ganz
          ? h("div", "faden ganz", h("strong", "", (f.gross ? "★ " : "") + f.name), h("p", "small geheimnis", f.erkenntnis ?? ""))
          : h("p", "small " + (f.known ? "spur" : "dim"), (f.gross ? "★ " : "") + (f.known ? `${f.name}: ${f.known} von ${f.total} Teilen (${f.wer.join(", ")} …)${f.naechst ? ` Vielleicht weiß ${f.naechst} mehr.` : ""}` : f.gross ? `Etwas Großes, ${f.total} Teile. Es hat mit dem Nebel selbst zu tun.` : `Ein Faden, ${f.total} Teile. Noch kennst du keinen.`))));
    })(),
    ...leute.map((e) => {
      const node = card(
        h("div", "person-head", e.lost ? icon("lock") : bildnis(e.id, c.villagers.find((x) => x.id === e.id) as { sex?: string; age?: number } | undefined), h("div", "", h("h3", "", e.name), h("span", "dim", e.lost ? "vergessen" : e.trade)),
          e.lost ? null : h("span", "small vertrauen", e.wort)),
        e.lost ? h("p", "small dim", e.fort ? "Fort im Nebel, weil niemand geholfen hat. Vielleicht findet jemand von dort zurück." : "Der Nebel hat dieses Haus genommen. Du weißt nicht mehr genau, wer hier gewohnt hat.") : meter(e.trust + 100, 200, "trust-meter", "Vertrauen"),
      );
      if (e.lost) { node.classList.add("vergessen"); return node; }
      for (const x of e.not) node.append(h("p", "small danger", x));
      if (e.ganz) node.append(h("p", "small hilft", "Ganz erzählt."));
      if (e.gabe) node.append(h("p", "small hilft", `Hat etwas für dich. Rede mit ${e.name.split(" ")[0]}.`));
      const art = artBekannt(s, c, e.id);
      if (art) node.append(h("p", "small art-erzaehlt", `Beim Weitererzählen: ${artName(art)}.`));
      const known = e.geheimnisse.filter((x) => x.known);
      const offen = e.geheimnisse.length - known.length;
      if (stand.known) node.append(h("h4", "", `Geheimnisse ${known.length}/${e.geheimnisse.length}`));
      for (const k of known) node.append(h("p", "small geheimnis", k.text));
      for (const f of e.folgen) node.append(h("p", "small hilft", `Da steckt noch etwas drin. Im Gespräch: „${f}“ (${braucht(L.folgeAb)}).`));
      for (const sp of e.spuren) node.append(h("p", "small spur", `Gesehen: ${sp} Was hat das zu bedeuten? (Fragen ${braucht(L.gesehenAb)})`));
      // Overheard in the village (szenen.ts): what gave something away, until the secret is known
      const lauschen = szenenStand(s);
      for (const x of lauschen?.spuren ?? []) if (`bewohner:${x.spur.split("#")[0]}` === e.id && !(s.secretsKnown ?? []).includes(`bewohner:${x.spur}`)) node.append(h("p", "small spur", `Belauscht: ${x.text}`));
      for (const a of e.ahnungen) node.append(h("p", "small spur", a));
      if (e.behauptung) node.append(h("p", "small " + (e.behauptung.gestanden ? "dim" : e.behauptung.gelogen ? "danger" : ""),
        `Behauptet: „${e.behauptung.text}“ ` + (e.behauptung.gestanden ? "(Hat es zugegeben.)" : e.behauptung.gelogen ? `(Gelogen. Halt es vor, ${braucht(L.beichteAb)}.)` : "")));
      if (stand.known && offen && !e.spuren.length) node.append(h("p", "small dim", offen === 1 ? "Da ist noch etwas." : `Da ist noch mehr. ${offen} Dinge.`));
      if (e.hinweise.length) node.append(details(`Über die Magie (${e.hinweise.length})`, e.hinweise.map((x) => h("p", "small " + (x.urteil === "falsch" ? "danger" : x.urteil === "wahr" ? "hilft" : ""), x.text + (x.urteil === "wahr" ? " ✓ stimmt" : x.urteil === "halb" ? " ✓ stimmt, aber nur halb" : x.urteil === "falsch" ? " ✗ stimmt so nicht" : "")))));
      if (e.gehoert.length) node.append(details(`Gehört (${e.gehoert.length})`, e.gehoert.map((x) => h("p", "small", x))));
      const reden = SZENEN.filter((x) => lauschen?.gehoert.includes(x.id) && x.wer.some((w) => `bewohner:${w}` === e.id));
      if (reden.length) node.append(details(`Belauscht (${reden.length})`, reden.map((x) => h("div", "small belauscht", ...x.zeilen.map((z) => "regie" in z
        ? h("p", "dim", `(${z.regie})`) : h("p", "", h("strong", "", `${c.villagers.find((q) => q.id === `bewohner:${z.wer}`)?.name.split(" ")[0] ?? ""}: `), z.text))))));
      return node;
    }),
    leute.length ? null : empty("Niemand. Nur Nebel."));
}
