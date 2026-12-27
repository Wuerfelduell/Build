// Fog at a place in Letzthof (src/game/nebel.ts): a card on the bed, well and Krämer screens. Shows a Nebelzunge with
// its hint and lets the keeper try a potion on it, or set a ward potion at a free place.
import { handgriffeEnde } from "./garten.ts";
import { chronikEnde } from "./neue-welt.ts";
import { holzschnitt } from "./holzschnitt.ts";
import { T, bannen, epilog, ortName, ortStatus, vertreiben, weiterspielen, type OrtId } from "../game/nebel.ts";
import type { Game } from "./app.ts";
import { statistik } from "../game/statistik.ts";
import { SEITEN, geschichteOf, waehleEnde } from "../game/geschichte.ts";
import { NEBEL } from "../game/nebel-werte.ts";
import { seiteMit } from "../game/kunst.ts";
import { button, card, ding, h, mehrfach, row } from "./dom.ts";
import { art } from "./icons.ts";
import { potionReading, stapel, type View } from "./views.ts";

/** A blocking tongue belongs on top of a station's screen; the quiet offer to set a ward goes below its own work. */
export function nebelOrtTeile(v: View, ort: OrtId): { oben: HTMLElement | null; unten: HTMLElement | null } {
  const el = nebelOrt(v, ort);
  return ortStatus(v.g.s, ort).zunge ? { oben: el, unten: null } : { oben: null, unten: el };
}

export function nebelOrt(v: View, ort: OrtId): HTMLElement | null {
  const s = v.g.s;
  const st = ortStatus(s, ort);
  if (st.zunge) {
    const z = st.zunge;
    return card(
      h("div", "item-head", h("strong", "danger", `Nebel auf ${ortName(ort)}`)),
      h("p", "", st.hinweis),
      h("p", "dim small", `Solange er hier liegt, geht nichts, und jede Nacht kommt er näher. Womit vertreiben? Stärke mindestens ${z.potency}.`),
      s.potions.length ? h("div", "ding-liste", ...stapel(s.potions).map(({ p, n }) => ding(art("ves:" + p.exp.vessel, "flask"), p.name + mehrfach(n), potionReading(s, p),
        button("Ausprobieren", () => { const r = vertreiben(s, z.id, p.id); v.changed(r.text, r.ok ? "win" : "danger"); }, { key: `vertreiben-${ort}-${p.id}` })))) : h("p", "small dim", "Du trägst kein Fläschchen. Brau eins an der Werkbank."),
    );
  }
  const wards = s.potions.filter((p) => seiteMit(p, NEBEL.bannWirkungen));
  if (!wards.length && !st.bann) return null;
  return h("div", "", h("h3", "", "Bannzeichen"),
    st.bann ? h("p", "success small", `Ein Bannzeichen hält hier noch ${st.bann} ${st.bann === 1 ? "Nacht" : "Nächte"}.`) : h("p", "dim small", "Ein bannendes Fläschchen hier hält den Nebel einige Nächte fern."),
    wards.length ? h("div", "ding-liste", ...stapel(wards).map(({ p, n }) => ding(art("ves:" + p.exp.vessel, "flask"), p.name + mehrfach(n), potionReading(s, p),
      button("Setzen", () => { const r = bannen(s, ort, p.id); v.changed(r.text, r.ok ? "win" : "danger"); }, { key: `bannen-${ort}-${p.id}` })))) : null);
}

/** The epilogue after the fog border held (Seb: epilogue, then choose a new world or stay). Same look as the lost screen. */
export function epilogScreen(g: Game): void {
  if (document.querySelector(".lost")) return;
  const e = epilog(g.s);
  // The ending that fits this run (content/geschichte/enden.json); the old epilogue only if none does
  const ende = waehleEnde(g.s, g.c, "sieg");
  g.save();
  const page = h("section", "lost-page", h("h2", "", ende?.titel ?? e.titel), ende ? holzschnitt(ende.id, "ende") : "", h("p", "ende-text", ende?.text ?? e.text), h("p", "dim small", `${e.rueckblick[2]!} ${geschichteOf(g.s).seiten.length} von ${SEITEN.length} Blättern des Meisters.`), chronikEnde(g), handgriffeEnde(), statsListe(g));
  const root = h("div", "lost", page);
  root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", e.titel);
  const background = ["hud", "panel", "spiel"].map((id) => document.getElementById(id)!).filter(Boolean);
  for (const el of background) el.inert = true;
  const close = () => { root.remove(); for (const el of background) el.inert = false; };
  const stay = button(T.epilog.bleiben, () => { close(); weiterspielen(g.s); g.save(); }, { cls: "primary" });
  const fresh = button(T.epilog.neu, () => { close(); g.newRun(); });
  page.append(row(stay, fresh));
  document.body.append(root);
  stay.focus({ preventScroll: true }); // the page starts at its title, not at the button
}

/** The end stats as a two-column list (epilogue and lost screen). */
export function statsListe(g: Game): HTMLElement {
  const list = h("dl", "stats");
  for (const z of statistik(g.s, g.known.length)) list.append(h("dt", "dim small", z.label), h("dd", "", z.wert));
  return list;
}
