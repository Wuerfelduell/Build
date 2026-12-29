// MIX templates (MAGIC.md 6.2): order and doses. The additive base sum is grammar, done by the engine.
import { LAW_TAGS } from "../grammar/tags.ts";
import type { Template } from "./types.ts";
import { materialOf, awake, axisName, num, str, tagName, tagsUpTo, trunc } from "./util.ts";

export const firstSetsAspect: Template = {
  id: "firstSetsAspect", stage: "mix", name: "Das Erste bestimmt", difficulty: 3, minRing: 1,
  generate: () => ({}),
  apply(s) { s.aspectRules = true; return s.parts.length > 1; },
  describe: () => "Das Erste bestimmt, was geschieht. Der Rest nur, wie stark.",
  paramSpace: () => [{}],
  subject: () => "aspect",
};

export const lastSeals: Template = {
  id: "lastSeals", stage: "mix", name: "Das Letzte versiegelt", difficulty: 3, minRing: 2,
  generate: (rng, w, ring) => ({ axis: rng.pick(awake(w, ring)) }),
  apply(s, p) {
    if (s.parts.length < 2) return false;
    const a = num(p, "axis");
    s.parts.forEach((part, i) => { part[a] = i === s.parts.length - 1 ? part[a]! * 2 : trunc(part[a]! / 2); });
    return true;
  },
  describe: (p, w) => `Das Letzte versiegelt ${axisName(w, num(p, "axis"))}: bei der letzten Zutat zählt es doppelt, bei allen anderen halb.`,
  paramSpace: (w, ring) => awake(w, ring).map((axis) => ({ axis })),
  subject: () => "order",
};

export const doseCeiling: Template = {
  id: "doseCeiling", stage: "mix", name: "Höchstmaß", difficulty: 2, minRing: 1,
  generate: (rng, w, ring) => (tagsUpTo(w, ring, LAW_TAGS).length ? { tag: rng.pick(tagsUpTo(w, ring, LAW_TAGS)), max: rng.int(1, 2) } : null),
  apply(s, p) {
    let fired = false;
    s.exp.steps.forEach((st, i) => {
      const m = materialOf(s, st.material);
      if (!m?.tags.includes(str(p, "tag") as never) || st.dose <= num(p, "max")) return;
      s.parts[i] = m.vec.map((v) => v * num(p, "max"));
      fired = true;
    });
    return fired;
  },
  describe: (p) => `Bei Zutaten mit dem Merkmal ${tagName(str(p, "tag"))} nützt mehr als ${num(p, "max") === 1 ? "ein Löffel" : "zwei Löffel"} nichts.`,
  paramSpace: (w, ring) => tagsUpTo(w, ring, LAW_TAGS).flatMap((tag) => [1, 2].map((max) => ({ tag, max }))),
  subject: (p) => `dose:${p.tag}`,
};

export const crowding: Template = {
  id: "crowding", stage: "mix", name: "Gedränge", difficulty: 3, minRing: 2,
  generate: (rng) => ({ n: rng.int(2, 3) }),
  apply(s, p) {
    if (s.parts.length <= num(p, "n")) return false;
    let weakest = 0;
    const mag = (v: number[]) => v.reduce((x, y) => x + Math.abs(y), 0);
    s.parts.forEach((part, i) => { if (mag(part) < mag(s.parts[weakest]!)) weakest = i; });
    s.parts[weakest] = s.parts[weakest]!.map(() => 0);
    return true;
  },
  describe: (p) => `Bei mehr als ${num(p, "n") === 2 ? "zwei" : "drei"} Zutaten schweigt die schwächste.`,
  paramSpace: () => [{ n: 2 }, { n: 3 }],
  subject: () => "crowding",
};
