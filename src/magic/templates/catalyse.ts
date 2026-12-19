// CATALYSE templates (MAGIC.md 6.5): tag-keyed rules that fire once per brew.
import { LAW_TAGS } from "../grammar/tags.ts";
import type { BrewState, Template } from "./types.ts";
import { awake, axisName, num, pole, str, tagName, tagsUpTo } from "./util.ts";

const hasTag = (s: BrewState, tag: string) => s.exp.steps.some((st) => s.world.materials.find((m) => m.id === st.material)?.tags.includes(tag as never));

export const catalyst: Template = {
  id: "catalyst", stage: "catalyse", name: "Katalysator", difficulty: 2, minRing: 1,
  generate: (rng, w, ring) => (tagsUpTo(w, ring, LAW_TAGS).length ? { tag: rng.pick(tagsUpTo(w, ring, LAW_TAGS)), axis: rng.pick(awake(w, ring)) } : null),
  apply(s, p) {
    if (!hasTag(s, str(p, "tag")) || s.essence[num(p, "axis")] === 0) return false;
    s.essence[num(p, "axis")]! *= 2;
    return true;
  },
  describe: (p, w) => `Ein Körnchen ${tagName(str(p, "tag"))} verdoppelt ${axisName(w, num(p, "axis"))}, aber nur einmal, gleich wie viel.`,
  paramSpace: (w, ring) => tagsUpTo(w, ring, LAW_TAGS).flatMap((tag) => awake(w, ring).map((axis) => ({ tag, axis }))),
  subject: (p) => `tag:${p.tag}`,
  rumour: (p, w, _r, d) => (d === "inverted" ? `${tagName(str(p, "tag"))} nimmt dem ${pole(w, num(p, "axis"), 1)} die Kraft.` : `Ein bisschen ${tagName(str(p, "tag"))} macht ${pole(w, num(p, "axis"), 1)} doppelt so stark.`),
};

export const inhibitor: Template = {
  id: "inhibitor", stage: "catalyse", name: "Hemmer", difficulty: 1, minRing: 1,
  generate: (rng, w, ring) => (tagsUpTo(w, ring, LAW_TAGS).length ? { tag: rng.pick(tagsUpTo(w, ring, LAW_TAGS)), axis: rng.pick(awake(w, ring)) } : null),
  apply(s, p) {
    if (!hasTag(s, str(p, "tag")) || s.essence[num(p, "axis")] === 0) return false;
    s.essence[num(p, "axis")] = 0;
    return true;
  },
  describe: (p, w) => `${tagName(str(p, "tag"))} erstickt ${axisName(w, num(p, "axis"))}.`,
  paramSpace: (w, ring) => tagsUpTo(w, ring, LAW_TAGS).flatMap((tag) => awake(w, ring).map((axis) => ({ tag, axis }))),
  subject: (p) => `tag:${p.tag}`,
};
