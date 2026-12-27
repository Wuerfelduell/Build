// INTERACT templates (MAGIC.md 6.3): laws that relate axes to each other on the summed essence.
import type { Params } from "../types.ts";
import type { Template } from "./types.ts";
import { hasTag, awake, axisName, num, pairsOf, pole, sgn, str, tagName } from "./util.ts";

const THRESHOLD_SIGNS = ["es beginnt zu leuchten", "ein Ton steigt auf und bricht ab", "der Rand beschlägt", "ein Ring bildet sich an der Oberfläche", "es riecht plötzlich nach Gewitter", ""];

export function belowThreshold(essence: readonly number[], p: Params): boolean {
  return essence[num(p, "axis")]! * num(p, "sign") < num(p, "value");
}

export const threshold: Template = {
  id: "threshold", stage: "interact", name: "Schwelle", difficulty: 1, minRing: 0,
  generate(rng, w, ring) {
    const ax = awake(w, ring);
    const axis = rng.pick(ax);
    const target = rng.pick(ax.filter((a) => a !== axis));
    return { axis, sign: rng.pick([1, -1]), value: rng.int(3, 4), target, delta: rng.pick([2, -2, 1, -1]), signText: rng.pick(THRESHOLD_SIGNS) };
  },
  apply(s, p) {
    if (belowThreshold(s.essence, p)) return false;
    s.essence[num(p, "target")]! += num(p, "delta");
    if (str(p, "signText")) s.signs.push(str(p, "signText"));
    return true;
  },
  describe(p, w) {
    const t = num(p, "delta") > 0 ? `kommt ${num(p, "delta")} ${pole(w, num(p, "target"), 1)} hinzu` : `kommt ${-num(p, "delta")} ${pole(w, num(p, "target"), -1)} hinzu`;
    return `Ab ${num(p, "value")} ${pole(w, num(p, "axis"), num(p, "sign"))} ${t}${str(p, "signText") ? `, und ${str(p, "signText")}` : ""}.`;
  },
  paramSpace(w, ring) {
    const ax = awake(w, ring);
    return ax.flatMap((axis) => [1, -1].flatMap((sign) => [3, 4].flatMap((value) => ax.filter((t) => t !== axis).flatMap((target) => [2, -2, 1, -1].map((delta) => ({ axis, sign, value, target, delta, signText: "" }))))));
  },
  subject: (p) => `threshold:${p.axis}:${p.sign}`,
  rumour(p, w, rng, d) {
    const a = pole(w, num(p, "axis"), d === "inverted" ? -num(p, "sign") : num(p, "sign"));
    const b = pole(w, num(p, "target"), num(p, "delta"));
    if (d === "partial") return `Wo viel ${a} ist, kommt ${b} dazu, sagt man.`;
    if (d === "superstition") return `Wenn du ${a} bis zum Rand treibst, wird ${b} daraus. Aber nur, wenn du dabei nicht sprichst.`;
    return `Mein Vater sagte: Ist erst genug ${a} im Topf, wächst ${b} von allein.`;
  },
};

export const opposition: Template = {
  id: "opposition", stage: "interact", name: "Gegensatz", difficulty: 2, minRing: 0,
  generate: (rng, w, ring) => { const [a, b] = rng.pick(pairsOf(awake(w, ring))); return { a, b }; },
  apply(s, p) {
    const a = num(p, "a"), b = num(p, "b");
    const va = s.essence[a]!, vb = s.essence[b]!;
    if (va === 0 || vb === 0) return false;
    const m = Math.min(Math.abs(va), Math.abs(vb));
    s.essence[a] = va - sgn(va) * m;
    s.essence[b] = vb - sgn(vb) * m;
    return true;
  },
  describe: (p, w) => `${axisName(w, num(p, "a"))} und ${axisName(w, num(p, "b"))} löschen einander: das Schwächere verschwindet, das Stärkere verliert genauso viel.`,
  paramSpace: (w, ring) => pairsOf(awake(w, ring)).map(([a, b]) => ({ a, b })),
  subject: (p) => `pair:${p.a}:${p.b}`,
  rumour(p, w, _rng, d) {
    const a = pole(w, num(p, "a"), 1), b = pole(w, num(p, "b"), 1);
    if (d === "inverted") return `${a} und ${b} mögen sich. Gib sie zusammen, dann wird es mehr.`;
    if (d === "superstition") return `${a} und ${b} fressen einander, aber nur unter Zeugen.`;
    return `${a} und ${b} vertragen sich nicht, das weiß jedes Kind.`;
  },
};

export const resonance: Template = {
  id: "resonance", stage: "interact", name: "Resonanz", difficulty: 2, minRing: 1,
  generate: (rng, w, ring) => { const [a, b] = rng.pick(pairsOf(awake(w, ring))); return { a, b }; },
  apply(s, p) {
    const a = num(p, "a"), b = num(p, "b");
    const va = s.essence[a]!, vb = s.essence[b]!;
    if (va === 0 || sgn(va) !== sgn(vb)) return false;
    s.essence[a] = va + sgn(va);
    s.essence[b] = vb + sgn(vb);
    return true;
  },
  describe: (p, w) => `${axisName(w, num(p, "a"))} und ${axisName(w, num(p, "b"))} schaukeln einander auf: zeigen beide in dieselbe Richtung, wächst jedes um eins.`,
  paramSpace: (w, ring) => pairsOf(awake(w, ring)).map(([a, b]) => ({ a, b })),
  subject: (p) => `pair:${p.a}:${p.b}`,
};

export const dominance: Template = {
  id: "dominance", stage: "interact", name: "Vorherrschaft", difficulty: 3, minRing: 1,
  generate: () => ({}),
  apply(s) {
    let weakest = -1, min = Infinity, tied = false, count = 0;
    for (let i = 0; i < s.essence.length; i++) {
      const v = Math.abs(s.essence[i]!);
      if (v === 0 || s.world.axes[i]!.hidden) continue;
      count++;
      if (v < min) { min = v; weakest = i; tied = false; }
      else if (v === min) tied = true;
    }
    if (tied || count < 2) return false;
    s.essence[weakest] = 0;
    return true;
  },
  describe: () => "Das Stärkste verschluckt das Schwächste: die kleinste Eigenschaft verschwindet, wenn es eine eindeutig kleinste gibt.",
  paramSpace: () => [{}],
  subject: () => "dominance",
};

export const transmutation: Template = {
  id: "transmutation", stage: "interact", name: "Umwandlung", difficulty: 3, minRing: 2,
  generate(rng, w, ring) {
    const ax = rng.shuffle(awake(w, ring));
    return { a: ax[0]!, b: ax[1]!, tag: rng.pick(["salt", "metal", "ash", "bone", "liquid", "organic"]) };
  },
  apply(s, p) {
    if (!hasTag(s, str(p, "tag"))) return false;
    const a = num(p, "a"), b = num(p, "b");
    if (s.essence[a] === 0) return false;
    s.essence[b]! += s.essence[a]!;
    s.essence[a] = 0;
    return true;
  },
  describe: (p, w) => `In Gegenwart von ${tagName(str(p, "tag"))} wird ${axisName(w, num(p, "a"))} ganz zu ${axisName(w, num(p, "b"))}.`,
  paramSpace: (w, ring) => awake(w, ring).flatMap((a) => awake(w, ring).filter((b) => b !== a).flatMap((b) => ["salt", "metal", "ash", "bone", "liquid", "organic"].map((tag) => ({ a, b, tag })))),
  subject: (p) => `pair:${Math.min(num(p, "a"), num(p, "b"))}:${Math.max(num(p, "a"), num(p, "b"))}`,
};

export const mirror: Template = {
  id: "mirror", stage: "interact", name: "Spiegel", difficulty: 4, minRing: 3,
  generate: (rng, w, ring) => ({ axis: rng.pick(awake(w, ring)) }),
  apply(s, p) {
    const a = num(p, "axis");
    if (s.essence[a]! >= 0) return false;
    s.essence[a] = -s.essence[a]!;
    return true;
  },
  describe: (p, w) => `Bei ${axisName(w, num(p, "axis"))} zählt nur die Stärke, ${pole(w, num(p, "axis"), -1)} gibt es nicht: alles wird zu ${pole(w, num(p, "axis"), 1)}.`,
  paramSpace: (w, ring) => awake(w, ring).map((axis) => ({ axis })),
  subject: (p) => `mirror:${p.axis}`,
};
