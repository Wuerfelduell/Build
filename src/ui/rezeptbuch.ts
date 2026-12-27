// Recipe book at the bench and the brewing kettle screen (src/game/rezepte.ts).
import { EFFECTS, HEAT_LABEL, POTENCY_LABEL, PROCESS_LABEL, vesselById, type Process, type Step } from "../magic/index.ts";
import { maxBatchOf } from "../game/ausbau.ts";
import { BALANCE } from "../game/balance.ts";
import { FORM_NAME, matName, type RunState } from "../game/run.ts";
import { batchBlocker, brewBatch, missingFor, processForRecipe, stationFor, conditionChanges, forgetRecipe, recipeNeeds, renameRecipe, type Recipe } from "../game/rezepte.ts";
import { button, ding, empty, h, heading, knopfwahl } from "./dom.ts";
import { uebungZeile } from "./kunst.ts";
import { mitGratis } from "../game/kunst.ts";
import { art, icon } from "./icons.ts";
import type { View } from "./views.ts";

const stepText = (s: RunState, st: Step) => `${st.dose}× ${matName(s, st.material)}${st.process === "none" ? "" : `, ${PROCESS_LABEL[st.process]}`}`;
/** What the keeper knew when writing it down: the effect's name if known, else the sign. */
export const recipeResult = (s: RunState, r: Recipe) =>
  `${FORM_NAME[r.form] ?? r.form} · ${r.effect && s.knownEffects.includes(r.effect) ? `${EFFECTS[r.effect].name} · ${POTENCY_LABEL[r.potency]}` : r.sign ?? "träge"}`;
const recipeHow = (s: RunState, r: Recipe) => `${r.steps.map((st) => stepText(s, st)).join(" → ")} · ${vesselById(r.vessel).name} · ${HEAT_LABEL[r.heat]}`;

/** The recipe whose deletion was asked for once: the second tap strikes it. */
let streichen: number | null = null;

/** Recipes one can lay out with one tap, above the ingredients: brewing something known starts here. */
export function rezeptLeiste(v: View, layOut: (r: Recipe) => void): HTMLElement | null {
  const s = v.g.s;
  if (!s.recipes.length) return null;
  return h("div", "rezept-leiste", h("span", "small dim", "Rezept auflegen:"), ...s.recipes.map((r) =>
    button(r.name, () => layOut(r), { cls: "small", key: "recipe-lay-" + r.id, title: `${recipeResult(s, r)} · ${recipeHow(s, r)}` })));
}

/** The recipe book at the bench: what each recipe is, its name to change, and how to strike it. */
export function recipeBook(v: View) {
  const s = v.g.s;
  const list = s.recipes.map((r) => {
    const name = h("input", "recipe-name");
    name.type = "text"; name.value = r.name; name.maxLength = 40; name.dataset.control = "recipe-name-" + r.id; name.setAttribute("aria-label", "Name des Rezepts");
    name.addEventListener("change", () => { if (renameRecipe(s, r.id, name.value)) v.changed(); });
    const sicher = streichen === r.id;
    return h("article", "ding", art("ves:" + r.vessel, "book"),
      h("div", "ding-text", name, h("span", "small", recipeResult(s, r)), h("span", "small dim", recipeHow(s, r)), uebungZeile(s, r)),
      h("div", "ding-knoepfe", button(sicher ? "Wirklich?" : "Streichen", () => {
        if (!sicher) { streichen = r.id; v.refresh(); return; }
        streichen = null;
        if (forgetRecipe(s, r.id)) v.changed(`Rezept gestrichen: ${r.name}.`);
      }, { key: "recipe-rm-" + r.id })));
  });
  return h("div", "recipe-book", h("h3", "", `Rezeptbuch (${s.recipes.length})`),
    list.length ? h("div", "ding-liste", ...list) : empty("Noch keine Rezepte. Ein gelungenes Fläschchen kannst du nach dem Brauen ins Buch schreiben."));
}

const kettle = { recipe: 0, n: 2 };

/** The brewing kettle: several portions of one recipe at once. */
export function kettleScreen(v: View) {
  const s = v.g.s;
  if (!s.recipes.some((r) => r.id === kettle.recipe)) kettle.recipe = s.recipes[0]?.id ?? 0;
  const r = s.recipes.find((x) => x.id === kettle.recipe);
  const intro = h("p", "dim", `Braut ein Rezept bis zu ${maxBatchOf(s)}-mal auf einmal. Alle Portionen werden gleich, auch wenn es schiefgeht.`);
  if (!r) return h("section", "stores", heading("Braukessel"), intro, empty("Das Rezeptbuch ist leer. Schreib an der Werkbank ein gelungenes Gebräu auf."));
  kettle.n = Math.min(kettle.n, maxBatchOf(s));
  // Every recipe at once, each saying whether its ingredients are there for the chosen number
  const pick = h("div", "saat-wahl", ...s.recipes.map((x) => {
    const da = !batchBlocker(s, x, kettle.n);
    const b = button("", () => { kettle.recipe = x.id; v.refresh(); }, { cls: "saat" + (x === r ? " an" : ""), key: "kettle-recipe-" + x.id });
    b.append(art("ves:" + x.vessel, "flask"), h("strong", "", x.name), h("span", "small dim", recipeResult(s, x)), h("span", "small " + (da ? "success" : "dim"), da ? "✓ alles da" : "es fehlt etwas"));
    b.setAttribute("aria-pressed", String(x === r));
    return b;
  }));
  const portions = knopfwahl("Portionen", "kettle-n", Array.from({ length: maxBatchOf(s) }, (_, i) => [String(i + 1), String(i + 1)]), String(kettle.n), (val) => { kettle.n = Number(val); v.refresh(); });
  const needs = recipeNeeds(s, r, kettle.n);
  const changes = conditionChanges(s, r);
  const why = batchBlocker(s, r, kettle.n);
  const go = button("Ansetzen", () => {
    const res = brewBatch(s, r.id, kettle.n);
    if (!res.ok) { v.changed(res.error, "danger"); return; }
    if (res.outcome.backfire) v.changed(`Der Kessel kocht über: ${res.outcome.backfire.text} Der ganze Ansatz ist verdorben.`, "danger");
    else v.changed(`${res.potions} Fläschchen abgefüllt: ${res.potion?.name ?? ""}.`, "win");
  }, { cls: "primary", disabled: !!why || v.g.where !== "werkstatt", key: "kettle-go" });
  go.prepend(icon("flask"));
  return h("section", "stores", heading("Braukessel"), intro,
    pick,
    h("h3", "", r.name),
    h("p", "small dim", recipeHow(s, r)), uebungZeile(s, r),
    h("div", "row portionen", h("span", "", "Portionen"), portions, go),
    why ? h("p", "danger", why) : null,
    h("ul", "needs", ...needs.map((x) => h("li", x.have < x.need ? "danger" : "", `${x.name}: ${x.need} (da: ${x.have})${x.have < x.need && x.process !== "none" ? ` · verarbeiten: ${stationFor(x.process)?.name ?? "?"}` : ""}`))),
    changes.length ? h("p", "notice", "Anders als beim ersten Mal: " + changes.join(" · ") + ". Es kann anders ausgehen.") : null,
    mitGratis(s, r, kettle.n) ? h("p", "success small", `Diesen Ansatz kannst du sicher: ${mitGratis(s, r, kettle.n)} Fläschchen gratis dazu.`) : null,
  );
}

/** At a processing station: recipes that still lack something made here, with one button each (for the kettle's portion count). */
export function forRecipes(v: View, process: Exclude<Process, "none">) {
  const s = v.g.s, n = kettle.n;
  const rows = s.recipes.map((r) => ({ r, miss: missingFor(s, r, n, process) })).filter((x) => x.miss.length);
  if (!rows.length) return null;
  return h("div", "for-recipes", h("h3", "", `Für deine Rezepte · ${n} ${n === 1 ? "Portion" : "Portionen"} im Kessel`),
    h("div", "ding-liste", ...rows.map(({ r, miss }) => ding(art("ves:" + r.vessel, "book"), r.name, "fehlt: " + miss.map((m) => `${m.missing}× ${matName(s, m.material)}`).join(", "),
      button("Verarbeiten", () => { const res = processForRecipe(s, r.id, n, process); v.changed(res.text, res.ok ? "info" : "danger"); }, { key: "for-recipe-" + r.id })))));
}
