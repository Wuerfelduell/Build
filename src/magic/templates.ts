// Law templates: the code that gives a law (plain data) its meaning. Each template can
//   generate(rng, world, ring)  draw parameters for a new law,
//   apply(state, params)        change the brew state in its stage (returns true if it fired),
//   describe(params, world)     say the law in German, as the notebook writes it,
//   paramSpace(world, ring)     list every possible parameter set (the bot needs the alternatives),
//   subject(params)             what the law is about; two laws of a world never share a subject.
import type { Rng } from "./rng.ts";
import { TIME_LABEL, PROCESS_LABEL, type Experiment, type Law, type ParamValue, type Stage, type World, type TimeOfDay, type Process } from "./types.ts";

export type Params = Readonly<Record<string, ParamValue>>;

export type BrewState = {
  /** Per ingredient, already multiplied by its dose (prepare and mix stages work on these). */
  parts: number[][];
  /** Summed vector (interact stage onwards). */
  vec: number[];
  readonly exp: Experiment;
  readonly world: World;
};

export type Template = {
  readonly id: string;
  readonly stage: Stage;
  readonly name: string;
  generate(rng: Rng, world: World, ring: number): Params;
  apply(state: BrewState, p: Params): boolean;
  describe(p: Params, world: World): string;
  paramSpace(world: World, ring: number): Params[];
  subject(p: Params): string;
};

const num = (p: Params, k: string) => p[k] as number;
const str = (p: Params, k: string) => p[k] as string;
const axisName = (w: World, i: number) => w.axes[i]?.name ?? `Achse ${i}`;
const axes = (w: World) => w.axes.map((a) => a.index);
const pairs = (w: World) => axes(w).flatMap((a) => axes(w).filter((b) => b > a).map((b) => [a, b] as const));
const matsUpTo = (w: World, ring: number) => w.materials.filter((m) => m.ring <= ring);
const vesselsUpTo = (w: World, ring: number) => w.vessels.filter((v) => v.ring <= ring);
const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);

const ORDER_MODES = ["erste-doppelt", "letzte-kehrt"] as const;
const order: Template = {
  id: "order",
  stage: "mix",
  name: "Reihenfolge",
  generate: (rng, w) => ({ axis: rng.pick(axes(w)), mode: rng.pick(ORDER_MODES) }),
  apply(s, p) {
    const a = num(p, "axis");
    if (str(p, "mode") === "erste-doppelt") {
      const first = s.parts[0];
      if (!first || first[a] === 0) return false;
      first[a] = first[a]! * 2;
      return true;
    }
    if (s.parts.length < 2) return false;
    const last = s.parts[s.parts.length - 1]!;
    if (last[a] === 0) return false;
    last[a] = -last[a]!;
    return true;
  },
  describe: (p, w) => (str(p, "mode") === "erste-doppelt"
    ? `Die erste Zutat zählt bei ${axisName(w, num(p, "axis"))} doppelt.`
    : `Die letzte Zutat kehrt ihre ${axisName(w, num(p, "axis"))} um (nur in Mischungen).`),
  paramSpace: (w) => axes(w).flatMap((axis) => ORDER_MODES.map((mode) => ({ axis, mode }))),
  subject: (p) => `order:${p.axis}`,
};

const PROCESS_MODES = ["doppelt", "kehrt", "loescht"] as const;
const PROC: readonly Process[] = ["mahlen", "kochen", "ziehen"];
const process: Template = {
  id: "process",
  stage: "prepare",
  name: "Zubereitung",
  generate: (rng, w) => ({ process: rng.pick(PROC), axis: rng.pick(axes(w)), mode: rng.pick(PROCESS_MODES) }),
  apply(s, p) {
    if (s.exp.process !== str(p, "process")) return false;
    const a = num(p, "axis");
    let fired = false;
    for (const part of s.parts) {
      if (part[a] === 0) continue;
      const m = str(p, "mode");
      part[a] = m === "doppelt" ? part[a]! * 2 : m === "kehrt" ? -part[a]! : 0;
      fired = true;
    }
    return fired;
  },
  describe(p, w) {
    const what = PROCESS_LABEL[str(p, "process") as Process];
    const a = axisName(w, num(p, "axis"));
    const m = str(p, "mode");
    return m === "doppelt" ? `${cap(what)} verdoppelt sich die ${a} jeder Zutat.` : m === "kehrt" ? `${cap(what)} kehrt sich die ${a} jeder Zutat um.` : `${cap(what)} verliert jede Zutat ihre ${a}.`;
  },
  paramSpace: (w) => PROC.flatMap((pr) => axes(w).flatMap((axis) => PROCESS_MODES.map((mode) => ({ process: pr, axis, mode })))),
  subject: (p) => `process:${p.process}:${p.axis}`,
};

const catalyst: Template = {
  id: "catalyst",
  stage: "interact",
  name: "Katalysator",
  generate: (rng, w, ring) => ({ mat: rng.pick(matsUpTo(w, ring)).id, axis: rng.pick(axes(w)) }),
  apply(s, p) {
    if (!s.exp.ingredients.some((i) => i.mat === str(p, "mat"))) return false;
    const a = num(p, "axis");
    if (s.vec[a] === 0) return false;
    s.vec[a] = s.vec[a]! * 2;
    return true;
  },
  describe: (p, w) => `Schon ein Hauch ${matName(w, str(p, "mat"))} verdoppelt die ${axisName(w, num(p, "axis"))} der ganzen Mischung, gleich wie viel.`,
  paramSpace: (w, ring) => matsUpTo(w, ring).flatMap((m) => axes(w).map((axis) => ({ mat: m.id, axis }))),
  subject: (p) => `catalyst:${p.mat}`,
};

const opposition: Template = {
  id: "opposition",
  stage: "interact",
  name: "Gegensatz",
  generate: (rng, w) => { const [a, b] = rng.pick(pairs(w)); return { a, b }; },
  apply(s, p) {
    const a = num(p, "a");
    const b = num(p, "b");
    const va = s.vec[a]!;
    const vb = s.vec[b]!;
    if (va === 0 || vb === 0) return false;
    const m = Math.min(Math.abs(va), Math.abs(vb));
    s.vec[a] = va - sign(va) * m;
    s.vec[b] = vb - sign(vb) * m;
    return true;
  },
  describe: (p, w) => `${axisName(w, num(p, "a"))} und ${axisName(w, num(p, "b"))} heben einander auf: das Schwächere verschwindet, das Stärkere wird um so viel kleiner.`,
  paramSpace: (w) => pairs(w).map(([a, b]) => ({ a, b })),
  subject: (p) => `pair:${p.a}:${p.b}`,
};

const resonance: Template = {
  id: "resonance",
  stage: "interact",
  name: "Resonanz",
  generate: (rng, w) => { const [a, b] = rng.pick(pairs(w)); return { a, b }; },
  apply(s, p) {
    const a = num(p, "a");
    const b = num(p, "b");
    const va = s.vec[a]!;
    const vb = s.vec[b]!;
    if (va === 0 || sign(va) !== sign(vb)) return false;
    s.vec[a] = va + sign(va) * 2;
    s.vec[b] = vb + sign(vb) * 2;
    return true;
  },
  describe: (p, w) => `${axisName(w, num(p, "a"))} und ${axisName(w, num(p, "b"))} schaukeln sich auf: zeigen beide in dieselbe Richtung, wachsen beide um 2.`,
  paramSpace: (w) => pairs(w).map(([a, b]) => ({ a, b })),
  subject: (p) => `pair:${p.a}:${p.b}`,
};

const transmutation: Template = {
  id: "transmutation",
  stage: "interact",
  name: "Umschlag",
  generate: (rng, w) => { const [a, b] = rng.shuffle(rng.pick(pairs(w))); return { a: a!, b: b! }; },
  apply(s, p) {
    const a = num(p, "a");
    const b = num(p, "b");
    const va = s.vec[a]!;
    if (Math.abs(va) < 3) return false;
    s.vec[b] = s.vec[b]! + va;
    s.vec[a] = 0;
    return true;
  },
  describe: (p, w) => `Wird ${axisName(w, num(p, "a"))} stark (3 oder mehr), schlägt sie ganz in ${axisName(w, num(p, "b"))} um.`,
  paramSpace: (w) => axes(w).flatMap((a) => axes(w).filter((b) => b !== a).map((b) => ({ a, b }))),
  subject: (p) => `pair:${Math.min(num(p, "a"), num(p, "b"))}:${Math.max(num(p, "a"), num(p, "b"))}`,
};

const VESSEL_MODES = ["daempft", "doppelt", "kehrt", "loescht"] as const;
const vessel: Template = {
  id: "vessel",
  stage: "environment",
  name: "Gefäß",
  generate: (rng, w, ring) => {
    const mode = rng.pick(VESSEL_MODES);
    return { vessel: rng.pick(vesselsUpTo(w, ring)).id, mode, axis: mode === "daempft" ? -1 : rng.pick(axes(w)) };
  },
  apply(s, p) {
    if (s.exp.vessel !== str(p, "vessel")) return false;
    const m = str(p, "mode");
    if (m === "daempft") {
      let best = -1;
      for (let i = 0; i < s.vec.length; i++) if (s.vec[i] !== 0 && (best < 0 || Math.abs(s.vec[i]!) > Math.abs(s.vec[best]!))) best = i;
      if (best < 0) return false;
      s.vec[best] = 0;
      return true;
    }
    const a = num(p, "axis");
    if (s.vec[a] === 0) return false;
    s.vec[a] = m === "doppelt" ? s.vec[a]! * 2 : m === "kehrt" ? -s.vec[a]! : 0;
    return true;
  },
  describe(p, w) {
    const v = w.vessels.find((x) => x.id === str(p, "vessel"))?.name ?? str(p, "vessel");
    const a = axisName(w, num(p, "axis"));
    switch (str(p, "mode")) {
      case "daempft": return `Im ${v} verstummt die stärkste Eigenschaft ganz.`;
      case "doppelt": return `Im ${v} verdoppelt sich die ${a}.`;
      case "kehrt": return `Im ${v} kehrt sich die ${a} um.`;
      default: return `Im ${v} geht jede ${a} verloren.`;
    }
  },
  paramSpace: (w, ring) => vesselsUpTo(w, ring).flatMap((v) => [{ vessel: v.id, mode: "daempft", axis: -1 }, ...axes(w).flatMap((axis) => VESSEL_MODES.filter((m) => m !== "daempft").map((mode) => ({ vessel: v.id, mode, axis })))]),
  subject: (p) => `vessel:${p.vessel}`,
};

const TIME_MODES = ["nur", "doppelt", "kehrt"] as const;
const TIME_KEYS: readonly TimeOfDay[] = ["morgen", "tag", "abend", "nacht"];
const time: Template = {
  id: "time",
  stage: "environment",
  name: "Stunde",
  generate: (rng, w) => ({ time: rng.pick(TIME_KEYS), axis: rng.pick(axes(w)), mode: rng.pick(TIME_MODES) }),
  apply(s, p) {
    const a = num(p, "axis");
    if (s.vec[a] === 0) return false;
    const now = s.exp.time === str(p, "time");
    const m = str(p, "mode");
    if (m === "nur") {
      if (now) return false;
      s.vec[a] = 0;
      return true;
    }
    if (!now) return false;
    s.vec[a] = m === "doppelt" ? s.vec[a]! * 2 : -s.vec[a]!;
    return true;
  },
  describe(p, w) {
    const t = TIME_LABEL[str(p, "time") as TimeOfDay];
    const a = axisName(w, num(p, "axis"));
    const m = str(p, "mode");
    return m === "nur" ? `${a} wirkt nur, wenn in der Stunde „${t}“ gebraut wird.` : m === "doppelt" ? `In der Stunde „${t}“ verdoppelt sich ${a}.` : `In der Stunde „${t}“ kehrt sich ${a} um.`;
  },
  paramSpace: (w) => TIME_KEYS.flatMap((t) => axes(w).flatMap((axis) => TIME_MODES.map((mode) => ({ time: t, axis, mode })))),
  subject: (p) => `time:${p.axis}`,
};

const threshold: Template = {
  id: "threshold",
  stage: "stability",
  name: "Schwelle",
  generate: (rng, w) => ({ axis: rng.pick(axes(w)), k: rng.int(2, 4) }),
  apply(s, p) {
    const a = num(p, "axis");
    const v = s.vec[a]!;
    if (v === 0 || Math.abs(v) >= num(p, "k")) return false;
    s.vec[a] = 0;
    return true;
  },
  describe: (p, w) => `${axisName(w, num(p, "axis"))} wirkt erst ab Stärke ${num(p, "k")}; darunter verfliegt sie.`,
  paramSpace: (w) => axes(w).flatMap((axis) => [2, 3, 4].map((k) => ({ axis, k }))),
  subject: (p) => `threshold:${p.axis}`,
};

export const TEMPLATES: Readonly<Record<string, Template>> = Object.fromEntries(
  [order, process, catalyst, opposition, resonance, transmutation, vessel, time, threshold].map((t) => [t.id, t]),
);

export function templateOf(law: Law): Template {
  const t = TEMPLATES[law.template];
  if (!t) throw new Error(`Unbekannte Gesetzesvorlage ${law.template}`);
  return t;
}

export function describeLaw(law: Law, world: World): string {
  return templateOf(law).describe(law.params, world);
}

function matName(w: World, id: string) {
  return w.materials.find((m) => m.id === id)?.name ?? id;
}
function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
