// ENVIRONMENT templates (MAGIC.md 6.4): vessel, heat, time, weather, moon act on the essence.
import { PHASES, WEATHERS, MOONS, HEAT_LABEL, MOON_LABEL, WEATHER_LABEL, type Heat, type Moon, type Weather } from "../grammar/invariants.ts";
import type { Template } from "./types.ts";
import { imGefaess } from "../grammar/vessels.ts";
import { awake, axisName, list, num, phaseName, pole, str, trunc, vesselName, vesselsUpTo } from "./util.ts";

/** Time gate: an axis (or a whole law) only acts in some phases. Law gates are resolved by the engine. */
export const timeGate: Template = {
  id: "timeGate", stage: "environment", name: "Stundentor", difficulty: 2, minRing: 0,
  generate(rng, w, ring) {
    const gateable = w.laws.filter((l) => l.template === "opposition" || l.template === "threshold" || l.template === "resonance");
    const phases = [rng.pick(PHASES)];
    if (gateable.length > 0 && rng.chance(0.4)) return { target: "law", law: rng.pick(gateable).id, axis: -1, phases };
    return { target: "axis", law: "", axis: rng.pick(awake(w, ring)), phases };
  },
  apply(s, p) {
    if (str(p, "target") !== "axis") return false; // law gates are applied before stage 1
    const a = num(p, "axis");
    if (list(p, "phases").includes(s.exp.cond.phase) || s.essence[a] === 0) return false;
    s.essence[a] = 0;
    return true;
  },
  describe(p, w) {
    const when = list(p, "phases").map(phaseName).join(" oder ");
    if (str(p, "target") === "law") return `Das Gesetz „${p.law}“ wirkt nur bei ${when}.`;
    return `${axisName(w, num(p, "axis"))} wirkt nur bei ${when}; sonst verfliegt es.`;
  },
  paramSpace(w, ring) {
    const out = awake(w, ring).flatMap((axis) => PHASES.map((ph) => ({ target: "axis", law: "", axis, phases: [ph] })));
    for (const l of w.laws.filter((x) => x.ring <= ring && (x.template === "opposition" || x.template === "threshold" || x.template === "resonance"))) {
      for (const ph of PHASES) out.push({ target: "law", law: l.id, axis: -1, phases: [ph] });
    }
    return out;
  },
  subject: (p) => (p.target === "law" ? `gate:law:${p.law}` : `time:${p.axis}`),
  rumour: (p, w, _r, d) => (p.target === "law" ? "Manches gilt nur zu seiner Stunde." : d === "shifted" ? `${pole(w, num(p, "axis"), 1)} schläft am Tag, heißt es.` : `${pole(w, num(p, "axis"), 1)} ist nur bei ${list(p, "phases").map(phaseName).join(" oder ")} wach.`),
};

export const timeShift: Template = {
  id: "timeShift", stage: "environment", name: "Stundenzug", difficulty: 1, minRing: 0,
  generate: (rng, w, ring) => ({ phase: rng.pick(PHASES), axis: rng.pick(awake(w, ring)), delta: rng.pick([1, -1, 2, -2]) }),
  apply(s, p) {
    if (s.exp.cond.phase !== str(p, "phase")) return false;
    s.essence[num(p, "axis")]! += num(p, "delta");
    return true;
  },
  describe: (p, w) => `Bei ${phaseName(str(p, "phase"))} kommt ${Math.abs(num(p, "delta"))} ${pole(w, num(p, "axis"), num(p, "delta"))} hinzu.`,
  paramSpace: (w, ring) => PHASES.flatMap((phase) => awake(w, ring).flatMap((axis) => [1, -1, 2, -2].map((delta) => ({ phase, axis, delta })))),
  subject: (p) => `time:${p.axis}`,
  rumour: (p, w) => `Bei ${phaseName(str(p, "phase"))} kriecht ${pole(w, num(p, "axis"), num(p, "delta"))} in alles hinein.`,
};

export const vesselMute: Template = {
  id: "vesselMute", stage: "environment", name: "Gefäß dämpft", difficulty: 2, minRing: 1,
  generate: (rng, w, ring) => ({ vessel: rng.pick(vesselsUpTo(w, ring)), axis: rng.chance(0.5) ? -1 : rng.pick(awake(w, ring)) }),
  apply(s, p) {
    if (s.exp.vessel !== str(p, "vessel")) return false;
    let a = num(p, "axis");
    if (a < 0) {
      a = -1;
      for (let i = 0; i < s.essence.length; i++) if (!s.world.axes[i]!.hidden && s.essence[i] !== 0 && (a < 0 || Math.abs(s.essence[i]!) > Math.abs(s.essence[a]!))) a = i;
      if (a < 0) return false;
    }
    if (s.essence[a] === 0) return false;
    s.essence[a] = 0;
    return true;
  },
  describe: (p, w) => (num(p, "axis") < 0 ? `${vesselName(str(p, "vessel"))} bringt das Stärkste zum Schweigen.` : `${imGefaess(vesselName(str(p, "vessel")))} verstummt ${axisName(w, num(p, "axis"))}.`),
  paramSpace: (w, ring) => vesselsUpTo(w, ring).flatMap((vessel) => [-1, ...awake(w, ring)].map((axis) => ({ vessel, axis }))),
  subject: (p) => `vessel:${p.vessel}`,
};

export const vesselAmplify: Template = {
  id: "vesselAmplify", stage: "environment", name: "Gefäß verstärkt", difficulty: 1, minRing: 1,
  generate: (rng, w, ring) => ({ vessel: rng.pick(vesselsUpTo(w, ring)), axis: rng.pick(awake(w, ring)) }),
  apply(s, p) {
    if (s.exp.vessel !== str(p, "vessel") || s.essence[num(p, "axis")] === 0) return false;
    s.essence[num(p, "axis")]! *= 2;
    return true;
  },
  describe: (p, w) => `${imGefaess(vesselName(str(p, "vessel")))} verdoppelt sich ${axisName(w, num(p, "axis"))}.`,
  paramSpace: (w, ring) => vesselsUpTo(w, ring).flatMap((vessel) => awake(w, ring).map((axis) => ({ vessel, axis }))),
  subject: (p) => `vessel:${p.vessel}`,
};

const HEAT_MODES = ["plus", "minus", "invert"] as const;
export const heatLaw: Template = {
  id: "heatLaw", stage: "environment", name: "Hitze", difficulty: 1, minRing: 1,
  generate: (rng, w, ring) => ({ heat: rng.pick(["low", "high"]), axis: rng.pick(awake(w, ring)), mode: rng.pick(HEAT_MODES) }),
  apply(s, p) {
    if (s.exp.heat !== str(p, "heat")) return false;
    const a = num(p, "axis");
    const m = str(p, "mode");
    if (m === "invert") { if (s.essence[a] === 0) return false; s.essence[a] = -s.essence[a]!; return true; }
    s.essence[a]! += m === "plus" ? 1 : -1;
    return true;
  },
  describe(p, w) {
    const h = HEAT_LABEL[str(p, "heat") as Heat];
    const a = num(p, "axis");
    const m = str(p, "mode");
    return m === "invert" ? `Auf ${h} kehrt sich ${axisName(w, a)} um.` : `Auf ${h} kommt 1 ${pole(w, a, m === "plus" ? 1 : -1)} hinzu.`;
  },
  paramSpace: (w, ring) => ["low", "high"].flatMap((heat) => awake(w, ring).flatMap((axis) => HEAT_MODES.map((mode) => ({ heat, axis, mode })))),
  subject: (p) => `heat:${p.heat}`,
};

export const weatherLaw: Template = {
  id: "weatherLaw", stage: "environment", name: "Wetter", difficulty: 2, minRing: 2,
  generate: (rng, w, ring) => ({ weather: rng.pick(WEATHERS.filter((x) => x !== "clear")), axis: rng.pick(awake(w, ring)), delta: rng.pick([1, -1, 2, -2]) }),
  apply(s, p) {
    if (s.exp.cond.weather !== str(p, "weather")) return false;
    s.essence[num(p, "axis")]! += num(p, "delta");
    return true;
  },
  describe: (p, w) => `Bei ${WEATHER_LABEL[str(p, "weather") as Weather]} kommt ${Math.abs(num(p, "delta"))} ${pole(w, num(p, "axis"), num(p, "delta"))} hinzu.`,
  paramSpace: (w, ring) => WEATHERS.filter((x) => x !== "clear").flatMap((weather) => awake(w, ring).flatMap((axis) => [1, -1, 2, -2].map((delta) => ({ weather, axis, delta })))),
  subject: (p) => `weather:${p.weather}`,
};

export const moonLaw: Template = {
  id: "moonLaw", stage: "environment", name: "Mond", difficulty: 3, minRing: 2,
  generate: (rng, w, ring) => ({ moon: rng.pick(MOONS), axis: rng.pick(awake(w, ring)), mode: rng.pick(["double", "silence"]) }),
  apply(s, p) {
    if (s.exp.cond.moon !== str(p, "moon") || s.essence[num(p, "axis")] === 0) return false;
    s.essence[num(p, "axis")] = str(p, "mode") === "double" ? s.essence[num(p, "axis")]! * 2 : 0;
    return true;
  },
  describe: (p, w) => `Bei ${MOON_LABEL[str(p, "moon") as Moon]} ${str(p, "mode") === "double" ? "verdoppelt sich" : "schweigt"} ${axisName(w, num(p, "axis"))}.`,
  paramSpace: (w, ring) => MOONS.flatMap((moon) => awake(w, ring).flatMap((axis) => ["double", "silence"].map((mode) => ({ moon, axis, mode })))),
  subject: (p) => `moon:${p.moon}`,
};

export { trunc };
