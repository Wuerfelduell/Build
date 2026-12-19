// Fog at a place in Letzthof (src/game/nebel.ts): a card on the bed, well and Krämer screens. Shows a Nebelzunge with
// its hint and lets the keeper try a potion on it, or set a ward potion at a free place.
import { bannen, ortName, ortStatus, vertreiben, type OrtId } from "../game/nebel.ts";
import { NEBEL } from "../game/nebel-werte.ts";
import { button, card, field, h, row, select } from "./dom.ts";
import { potionLabel, type View } from "./views.ts";

const chosen = new Map<string, string>();

export function nebelOrt(v: View, ort: OrtId): HTMLElement | null {
  const s = v.g.s;
  const st = ortStatus(s, ort);
  const pick = (key: string, list: typeof s.potions) => {
    const sel = select("Fläschchen", key, list.map((p) => [String(p.id), potionLabel(s, p)] as const), chosen.get(key) ?? "", (x) => chosen.set(key, x));
    chosen.set(key, sel.value);
    return sel;
  };
  if (st.zunge) {
    const z = st.zunge;
    const sel = pick(`zunge-${ort}`, s.potions);
    return card(
      h("div", "item-head", h("strong", "danger", `Nebel auf ${ortName(ort)}`)),
      h("p", "", st.hinweis),
      h("p", "dim small", `Jede Nacht, die er bleibt, kommt der Nebel näher. Stärke mindestens ${z.potency}.`),
      field("Womit vertreiben?", sel),
      button("Ausprobieren", () => { const r = vertreiben(s, z.id, Number(sel.value)); v.changed(r.text, r.ok ? "win" : "danger"); }, { disabled: !s.potions.length, key: `vertreiben-${ort}` }),
    );
  }
  const wards = s.potions.filter((p) => p.effect && NEBEL.bannWirkungen.includes(p.effect));
  if (!wards.length && !st.bann) return null;
  const sel = pick(`bann-${ort}`, wards);
  return card(
    h("div", "item-head", h("strong", "", "Bannzeichen")),
    st.bann ? h("p", "success", `Ein Bannzeichen hält hier noch ${st.bann} ${st.bann === 1 ? "Nacht" : "Nächte"}.`) : h("p", "dim small", "Ein bannendes Fläschchen hier hält den Nebel einige Nächte fern."),
    wards.length ? row(sel, button("Setzen", () => { const r = bannen(s, ort, Number(sel.value)); v.changed(r.text, r.ok ? "win" : "danger"); }, { key: `bannen-${ort}` })) : null,
  );
}
