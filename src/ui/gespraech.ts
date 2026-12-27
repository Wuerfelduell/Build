// Gespräch screen (at a villager, E): the HTML side of src/game/gespraech.ts.
import "./gespraech.css";
import { gerufen, reden, themen, vertrauenWort, type Antwort } from "../game/gespraech.ts";
import { whereAt } from "../dorf/routine.ts";
import { hilftSicher } from "../game/leitfaden.ts";
import { phase, villagerOf } from "../game/run.ts";
import { button, card, empty, h, heading, meter } from "./dom.ts";
import { istNeu } from "../game/einfuehrung.ts";
import { ausdruckNach, beimGruss, bildnis, type Ausdruck } from "./gesicht.ts";
import { geredeTeil } from "./gerede.ts";
import type { View } from "./views.ts";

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
      does ? h("p", "small dim", "Gerade: " + does) : null,
    );
    const verlauf = h("div", "speech gespraech-verlauf", ...this.verlauf.flatMap((a) => a.zeilen.map((z) => { const el = zeile(z); el.classList.add("k-" + a.kind); return el; })));
    // First days: only what can be asked now, not what is still missing for the rest
    const liste = themen(s, c, def.id).filter((t) => t.offen || !istNeu(s));
    const knöpfe = h("div", "themen", ...liste.map((t) => h("div", "thema",
      button(t.label, () => {
        const a = reden(s, c, def.id, t.id);
        this.gesicht = ausdruckNach(s, def.id, t.id, a);
        this.verlauf.push({ zeilen: [`Du: ${t.label}`], kind: "info" }, a);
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
