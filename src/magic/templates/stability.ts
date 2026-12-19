// STABILITY templates (MAGIC.md 6.6). Capacity itself is grammar (per vessel), done by the engine.
import { LAW_TAGS } from "../grammar/tags.ts";
import { PHASES } from "../grammar/invariants.ts";
import type { BrewState, Template } from "./types.ts";
import { awake, axisName, num, pairsOf, phaseName, pole, str, tagName, tagsUpTo } from "./util.ts";

const hasTag = (s: BrewState, tag: string) => s.exp.steps.some((st) => s.world.materials.find((m) => m.id === st.material)?.tags.includes(tag as never));

export const taboo: Template = {
  id: "taboo", stage: "stability", name: "Tabu", difficulty: 2, minRing: 1,
  generate(rng, w, ring) {
    const tags = rng.shuffle(tagsUpTo(w, ring, LAW_TAGS));
    return tags.length >= 2 ? { a: tags[0]!, b: tags[1]! } : null;
  },
  apply(s, p) {
    if (!hasTag(s, str(p, "a")) || !hasTag(s, str(p, "b"))) return false;
    // Probes only warn (12.2): a unique smell instead of a backfire
    if (s.exp.probe) s.signs.push("es riecht nach verbranntem Haar");
    else s.forcedBackfire = `${tagName(str(p, "a"))} und ${tagName(str(p, "b"))}: niemals. Ein Fluch liegt auf der Werkstatt.`;
    return true;
  },
  describe: (p) => `${tagName(str(p, "a"))} und ${tagName(str(p, "b"))}: niemals zusammen.`,
  paramSpace(w, ring) {
    const tags = tagsUpTo(w, ring, LAW_TAGS);
    return tags.flatMap((a, i) => tags.slice(i + 1).map((b) => ({ a, b })));
  },
  subject: (p) => `taboo:${[p.a, p.b].sort().join(":")}`,
};

export const volatilePair: Template = {
  id: "volatilePair", stage: "stability", name: "Unruhiges Paar", difficulty: 2, minRing: 1,
  generate: (rng, w, ring) => { const [a, b] = rng.pick(pairsOf(awake(w, ring))); return { a, b, value: rng.int(2, 3) }; },
  apply(s, p) {
    const va = s.essence[num(p, "a")]!, vb = s.essence[num(p, "b")]!;
    if (Math.abs(va) < num(p, "value") || Math.abs(vb) < num(p, "value") || Math.sign(va) === Math.sign(vb)) return false;
    s.volatility += 3;
    return true;
  },
  describe: (p, w) => `${axisName(w, num(p, "a"))} und ${axisName(w, num(p, "b"))} gegeneinander, beide ab ${num(p, "value")}: das zerreißt fast jedes Gefäß.`,
  paramSpace: (w, ring) => pairsOf(awake(w, ring)).flatMap(([a, b]) => [2, 3].map((value) => ({ a, b, value }))),
  subject: (p) => `pair:${p.a}:${p.b}`,
};

export const fogCall: Template = {
  id: "fogCall", stage: "stability", name: "Nebelruf", difficulty: 3, minRing: 1,
  generate: (rng, w, ring) => ({ axis: rng.pick(awake(w, ring)), sign: rng.pick([1, -1]), value: rng.int(3, 4), phase: rng.pick(["dusk", "night"]) }),
  apply(s, p) {
    if (s.exp.cond.phase !== str(p, "phase") || s.essence[num(p, "axis")]! * num(p, "sign") < num(p, "value")) return false;
    s.fogCall = true;
    s.signs.push("draußen bewegt sich der Nebel");
    return true;
  },
  describe: (p, w) => `${num(p, "value")} ${pole(w, num(p, "axis"), num(p, "sign"))} bei ${phaseName(str(p, "phase"))} ruft den Nebel.`,
  paramSpace: (w, ring) => awake(w, ring).flatMap((axis) => [1, -1].flatMap((sign) => [3, 4].flatMap((value) => ["dusk", "night"].map((phase) => ({ axis, sign, value, phase }))))),
  subject: (p) => `fogcall:${p.axis}`,
};

export { PHASES };
