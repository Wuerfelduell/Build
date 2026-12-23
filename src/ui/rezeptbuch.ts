// Recipe book at the bench and the brewing kettle screen (src/game/rezepte.ts).
import { EFFECTS, HEAT_LABEL, POTENCY_LABEL, PROCESS_LABEL, vesselById, type Process, type Step } from "../magic/index.ts";
import { maxBatchOf } from "../game/ausbau.ts";
import { BALANCE } from "../game/balance.ts";
import { FORM_NAME, matName, type RunState } from "../game/run.ts";
import { batchBlocker, brewBatch, missingFor, processForRecipe, stationFor, conditionChanges, forgetRecipe, recipeNeeds, renameRecipe, type Recipe } from "../game/rezepte.ts";
import { button, card, empty, h, heading, row, select } from "./dom.ts";
import { uebungZeile } from "./kunst.ts";
import { mitGratis } from "../game/kunst.ts";
import { icon } from "./icons.ts";
import type { View } from "./views.ts";

const stepText = (s: RunState, st: Step) => `${st.dose}× ${matName(s, st.material)}${st.process === "none" ? "" : `, ${PROCESS_LABEL[st.process]}`}`;
/** What the keeper knew when writing it down: the effect's name if known, else the sign. */
export const recipeResult = (s: RunState, r: Recipe) =>
  `${FORM_NAME[r.form] ?? r.form} · ${r.effect && s.knownEffects.includes(r.effect) ? `${EFFECTS[r.effect].name} · ${POTENCY_LABEL[r.potency]}` : r.sign ?? "träge"}`;
const recipeHow = (s: RunState, r: Recipe) => `${r.steps.map((st) => stepText(s, st)).join(" → ")} · ${vesselById(r.vessel).name} · ${HEAT_LABEL[r.heat]}`;

function recipeCard(v: View, r: Recipe, ...actions: (HTMLElement | null)[]) {
  const s = v.g.s;
  const name = h("input", "recipe-name");
  name.value = r.name; name.maxLength = 40; name.dataset.control = "recipe-name-" + r.id; name.setAttribute("aria-label", "Name des Rezepts");
  name.addEventListener("change", () => { if (renameRecipe(s, r.id, name.value)) v.changed(); });
  return card(h("div", "item-head", icon("book"), name), h("p", "small", recipeResult(s, r)), h("p", "small dim", recipeHow(s, r)), uebungZeile(s, r), row(...actions));
}

/** The recipe list at the bench: lay a recipe out on the bench (steps, vessel and flame) or strike it. */
export function recipeBook(v: View, layOut: (r: Recipe) => void) {
  const s = v.g.s;
  const list = s.recipes.map((r) => recipeCard(v, r,
    button("Auflegen", () => layOut(r), { key: "recipe-lay-" + r.id, title: "Schritte, Gefäß und Flamme auf die Werkbank legen" }),
    button("Streichen", () => { if (forgetRecipe(s, r.id)) v.changed("Rezept gestrichen."); }, { key: "recipe-rm-" + r.id })));
  return h("div", "recipe-book", h("h3", "", `Rezeptbuch (${s.recipes.length})`),
    list.length ? h("div", "item-grid", ...list) : empty("Noch keine Rezepte. Ein gelungenes Fläschchen kannst du nach dem Brauen ins Buch schreiben."));
}

const kettle = { recipe: 0, n: 2 };

/** The brewing kettle: several portions of one recipe at once. */
export function kettleScreen(v: View) {
  const s = v.g.s;
  if (!s.recipes.some((r) => r.id === kettle.recipe)) kettle.recipe = s.recipes[0]?.id ?? 0;
  const r = s.recipes.find((x) => x.id === kettle.recipe);
  const intro = h("p", "dim", `Der Kessel braut ein Rezept aus dem Buch in bis zu ${maxBatchOf(s)} Portionen auf einmal. Alle Portionen werden gleich. Geht es schief, ist der ganze Ansatz verdorben.`);
  if (!r) return h("section", "stores", heading("Braukessel"), intro, empty("Das Rezeptbuch ist leer. Schreib an der Werkbank ein gelungenes Gebräu auf."));
  const pick = select("Rezept", "kettle-recipe", s.recipes.map((x) => [String(x.id), x.name]), String(r.id), (val) => { kettle.recipe = Number(val); v.refresh(); });
  const portions = select("Portionen", "kettle-n", Array.from({ length: maxBatchOf(s) }, (_, i) => [String(i + 1), `${i + 1} ${i ? "Portionen" : "Portion"}`]), String(kettle.n), (val) => { kettle.n = Number(val); v.refresh(); });
  const needs = recipeNeeds(s, r, kettle.n);
  const changes = conditionChanges(s, r);
  const why = batchBlocker(s, r, kettle.n);
  const go = button("Ansetzen", () => {
    const res = brewBatch(s, r.id, kettle.n);
    if (!res.ok) { v.changed(res.error, "danger"); return; }
    if (res.outcome.backfire) v.changed(`Der Kessel kocht über: ${res.outcome.backfire.text} Der ganze Ansatz ist verdorben.`, "danger");
    else v.changed(`${res.potions} ${res.potions === 1 ? "Fläschchen" : "Fläschchen"} abgefüllt: ${res.potion?.name ?? ""}.`, "win");
  }, { cls: "primary", disabled: !!why || v.g.where !== "werkstatt", key: "kettle-go" });
  go.prepend(icon("flask"));
  return h("section", "stores", heading("Braukessel"), intro,
    row(pick, portions),
    recipeCard(v, r),
    h("h3", "", "Dafür brauchst du"),
    h("ul", "needs", ...needs.map((x) => h("li", x.have < x.need ? "danger" : "", `${x.name}: ${x.need} (da: ${x.have})${x.have < x.need && x.process !== "none" ? ` · an der Station ${stationFor(x.process)?.name ?? "?"}` : ""}`))),
    changes.length ? h("p", "notice", "Anders als beim ersten Mal: " + changes.join(" · ") + ". Es kann anders ausgehen.") : null,
    mitGratis(s, r, kettle.n) ? h("p", "success small", `Diesen Ansatz kannst du sicher: ${mitGratis(s, r, kettle.n)} Fläschchen gratis dazu.`) : null,
    why ? h("p", "danger", why) : null,
    row(go));
}

/** At a processing station: recipes that still lack something made here, with one button each (for the kettle's portion count). */
export function forRecipes(v: View, process: Exclude<Process, "none">) {
  const s = v.g.s, n = kettle.n;
  const rows = s.recipes.map((r) => ({ r, miss: missingFor(s, r, n, process) })).filter((x) => x.miss.length);
  if (!rows.length) return null;
  return h("div", "for-recipes", h("h3", "", `Für Rezepte (${n} ${n === 1 ? "Portion" : "Portionen"}, wie am Kessel eingestellt)`),
    h("div", "item-grid", ...rows.map(({ r, miss }) => card(h("strong", "", r.name),
      h("p", "small dim", "fehlt: " + miss.map((m) => `${m.missing}× ${matName(s, m.material)}`).join(", ")),
      row(button("Dafür verarbeiten", () => { const res = processForRecipe(s, r.id, n, process); v.changed(res.text, res.ok ? "info" : "danger"); }, { key: "for-recipe-" + r.id }))))));
}
