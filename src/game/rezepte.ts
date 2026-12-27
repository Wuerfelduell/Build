// Recipe book and brewing kettle (Seb: "Crafting ausbauen"). A brew that worked can be written down as a recipe; the
// bench lays it out again in one go, and the kettle (Braukessel, a station of its own) brews several portions of a
// recipe at once. The magic does not know recipes: a recipe is only the steps, vessel and flame. Brewed under other
// conditions (hour, weather, moon) it can come out differently, so the book remembers when it was first made.
import { MOON_LABEL, PHASE_LABEL, PROCESS_LABEL, WEATHER_LABEL, type Conditions, type EffectId, type Heat, type Process, type Step } from "../magic/index.ts";
import { maxBatchOf } from "./ausbau.ts";
import { BALANCE } from "./balance.ts";
import { SECONDS_PER_MINUTE } from "./clock.ts";
import { advance, conditions, doBrew, flaschenNummer, matName, type BrewResult, type PotionForm, type RunState } from "./run.ts";
import { STATIONEN, usable } from "./stationen.ts";
import { mitGratis, uebe } from "./kunst.ts";
import { have, processMaterial, take } from "./verarbeiten.ts";

export type Recipe = {
  readonly id: number;
  name: string;
  readonly steps: readonly Step[];
  readonly vessel: string;
  readonly heat: Heat;
  /** Conditions of the brew it was written down from. */
  readonly made: Conditions;
  readonly effect: EffectId | null;
  readonly potency: number;
  readonly form: PotionForm;
  readonly sign: string | null;
  readonly day: number;
  /** Bottles made by it so far (kunst.ts uebung). Optional for older saves. */
  gebraut?: number;
};

/** Steps, vessel and flame as one key: the same key is the same recipe. */
export const schluessel = (steps: readonly Step[], vessel: string, heat: Heat) => `${vessel}|${heat}|${steps.map((s) => `${s.material}:${s.dose}:${s.process}`).join(",")}`;

/** Write a bottled potion down as a recipe. The same steps, vessel and flame are written only once. */
export function noteRecipe(s: RunState, potionId: number, name?: string): { ok: boolean; text: string; recipe?: Recipe } {
  const p = s.potions.find((x) => x.id === potionId);
  if (!p) return { ok: false, text: "Dieses Fläschchen gibt es nicht mehr." };
  const k = schluessel(p.exp.steps, p.exp.vessel, p.exp.heat);
  const old = s.recipes.find((r) => schluessel(r.steps, r.vessel, r.heat) === k);
  if (old) return { ok: false, text: `Steht schon im Rezeptbuch: ${old.name}.`, recipe: old };
  const recipe: Recipe = {
    id: s.nextId++, name: name?.trim() || rezeptName(s, p.exp.steps), steps: p.exp.steps.map((st) => ({ ...st })), vessel: p.exp.vessel, heat: p.exp.heat,
    made: { ...p.exp.cond }, effect: p.effect, potency: p.basis ?? p.potency, form: p.form, sign: p.sign, day: p.day, gebraut: 1,
  };
  s.recipes.push(recipe);
  return { ok: true, text: `Ins Rezeptbuch geschrieben: ${recipe.name}.`, recipe };
}

/** The recipe a brew already stands in, if any. */
export function imBuch(s: RunState, e: { steps: readonly Step[]; vessel: string; heat: Heat }): Recipe | undefined {
  const k = schluessel(e.steps, e.vessel, e.heat);
  return s.recipes.find((r) => schluessel(r.steps, r.vessel, r.heat) === k);
}

/** A first name one can tell apart in a list: what is in it, numbered if the book has the same mix already. */
function rezeptName(s: RunState, steps: readonly Step[]): string {
  const zutaten = [...new Set(steps.map((st) => matName(s, st.material)))];
  const name = (zutaten.length > 1 ? `${zutaten.slice(0, -1).join(", ")} und ${zutaten.at(-1)}` : zutaten[0] ?? "Rezept").slice(0, 36);
  if (!s.recipes.some((r) => r.name === name)) return name;
  let n = 2;
  while (s.recipes.some((r) => r.name === `${name} ${n}`)) n++;
  return `${name} ${n}`;
}

export function renameRecipe(s: RunState, id: number, name: string): boolean {
  const r = s.recipes.find((x) => x.id === id);
  if (!r || !name.trim()) return false;
  r.name = name.trim().slice(0, 40);
  return true;
}

export function forgetRecipe(s: RunState, id: number): boolean {
  const n = s.recipes.length;
  s.recipes = s.recipes.filter((r) => r.id !== id);
  return s.recipes.length < n;
}

export type Need = { readonly material: string; readonly process: Process; readonly need: number; readonly have: number; readonly name: string };

/** What n portions of a recipe take from the stock (raw and processed). */
export function recipeNeeds(s: RunState, r: Recipe, n = 1): Need[] {
  const m = new Map<string, { material: string; process: Process; need: number }>();
  for (const st of r.steps) {
    const k = `${st.material}|${st.process}`;
    m.set(k, { material: st.material, process: st.process, need: (m.get(k)?.need ?? 0) + st.dose * n });
  }
  return [...m.values()].map((x) => ({ ...x, have: have(s, x.material, x.process), name: matName(s, x.material) + (x.process === "none" ? "" : `, ${PROCESS_LABEL[x.process]}`) }));
}

/** Conditions that differ from the day the recipe was first brewed (the outcome may differ too). */
export function conditionChanges(s: RunState, r: Recipe): string[] {
  const now = conditions(s), out: string[] = [];
  if (now.phase !== r.made.phase) out.push(`damals ${PHASE_LABEL[r.made.phase]}, jetzt ${PHASE_LABEL[now.phase]}`);
  if (now.weather !== r.made.weather) out.push(`damals ${WEATHER_LABEL[r.made.weather]}, jetzt ${WEATHER_LABEL[now.weather]}`);
  if (now.moon !== r.made.moon) out.push(`damals ${MOON_LABEL[r.made.moon]}, jetzt ${MOON_LABEL[now.moon]}`);
  return out;
}

/** Why the kettle cannot brew n portions now, or null. */
export function batchBlocker(s: RunState, r: Recipe, n: number): string | null {
  if (s.lost) return "Die Werkstatt ist verloren.";
  if (n > 1 && !usable("braukessel", s.ring)) return "Der Braukessel ist noch kalt. Er kommt mit dem ersten Ring.";
  if (n < 1 || n > maxBatchOf(s)) return `Der Kessel fasst 1 bis ${maxBatchOf(s)} Portionen.`;
  if (!s.vessels.includes(r.vessel)) return "Das Gefäß aus dem Rezept hast du nicht.";
  if (r.heat !== "none" && s.ring < 1) return "Für die Flamme fehlt dir noch die Feuerstelle.";
  const lack = recipeNeeds(s, r, n).find((x) => x.have < x.need);
  return lack ? `Zu wenig ${lack.name} (${lack.have} von ${lack.need}).` : null;
}

/**
 * Brew n portions of a recipe in one go: one brew, n bottles. All portions share the outcome. A backfire spoils the
 * whole batch (all ingredients are gone). Takes brewMinutes plus kettle minutes per extra portion.
 */
export function brewBatch(s: RunState, recipeId: number, n: number): BrewResult & { potions?: number } {
  const r = s.recipes.find((x) => x.id === recipeId);
  if (!r) return { ok: false, error: "Dieses Rezept steht nicht im Buch." };
  const why = batchBlocker(s, r, n);
  if (why) return { ok: false, error: why };
  const res = doBrew(s, { steps: r.steps.map((st) => ({ ...st })), vessel: r.vessel, heat: r.heat, probe: false });
  if (!res.ok || n === 1) return { ...res, potions: res.ok && res.potion ? 1 : 0 };
  for (const x of recipeNeeds(s, r, n - 1)) take(s, x.material, x.process, x.need);
  advance(s, BALANCE.kettle.minutesPerExtra * (n - 1) * SECONDS_PER_MINUTE, null);
  if (!res.potion) return { ...res, potions: 0 };
  const flaschen = n + mitGratis(s, r, n);
  for (let i = 1; i < flaschen; i++) s.potions.push({ ...res.potion, id: s.nextId++, name: `${res.potion.name.replace(/ Nr\. \d+$/, "")} Nr. ${flaschenNummer(s)}` });
  uebe(s, r, flaschen - 1);
  return { ...res, potions: flaschen };
}

/** What is still missing of one process for n portions of a recipe (material -> missing processed units). */
export function missingFor(s: RunState, r: Recipe, n: number, process: Process): { material: string; missing: number }[] {
  return recipeNeeds(s, r, n).filter((x) => x.process === process && x.have < x.need).map((x) => ({ material: x.material, missing: x.need - x.have }));
}

/** At a processing station: process exactly what n portions of a recipe still lack there (as far as raw stock allows). */
export function processForRecipe(s: RunState, recipeId: number, n: number, process: Exclude<Process, "none">): { ok: boolean; text: string } {
  const r = s.recipes.find((x) => x.id === recipeId);
  if (!r) return { ok: false, text: "Dieses Rezept steht nicht im Buch." };
  const todo = missingFor(s, r, n, process);
  if (!todo.length) return { ok: false, text: "Dafür liegt schon alles bereit." };
  const texts: string[] = [];
  for (const t of todo) {
    const k = Math.min(t.missing, s.stock[t.material] ?? 0);
    if (k < 1) { texts.push(`${matName(s, t.material)} fehlt roh`); continue; }
    const res = processMaterial(s, t.material, process, k);
    if (!res.ok) return res;
    texts.push(res.text.replace(/\.$/, ""));
  }
  return { ok: texts.some((t) => !t.endsWith("fehlt roh")), text: texts.join(" · ") + "." };
}

/** The station that makes a processed ingredient, for "go there" hints. */
export const stationFor = (process: Process) => STATIONEN.find((st) => st.process === process) ?? null;
