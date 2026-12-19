// PREPARE templates (MAGIC.md 6.1): processes change each step's vector before mixing.
import { PROCESSES_BY_RING } from "../grammar/invariants.ts";
import { LAW_TAGS } from "../grammar/tags.ts";
import type { World } from "../types.ts";
import type { Template } from "./types.ts";
import { awake, axisName, cap, num, processName, str, tagName, tagsUpTo } from "./util.ts";

const procs = (ring: number) => (PROCESSES_BY_RING[Math.min(ring, PROCESSES_BY_RING.length - 1)] ?? []).filter((p) => p !== "none");
const stepTags = (w: World, material: string) => w.materials.find((m) => m.id === material)?.tags ?? [];

export const processInvert: Template = {
  id: "processInvert", stage: "prepare", name: "Umkehr durch Zubereitung", difficulty: 3, minRing: 1,
  generate: (rng, w, ring) => (procs(ring).length ? { process: rng.pick(procs(ring)), axis: rng.pick(awake(w, ring)) } : null),
  apply(s, p) {
    let fired = false;
    s.exp.steps.forEach((st, i) => {
      if (st.process !== str(p, "process") || s.parts[i]![num(p, "axis")] === 0) return;
      s.parts[i]![num(p, "axis")] = -s.parts[i]![num(p, "axis")]!;
      fired = true;
    });
    return fired;
  },
  describe: (p, w) => `${cap(processName(str(p, "process")))} kehrt sich ${axisName(w, num(p, "axis"))} um.`,
  paramSpace: (w, ring) => procs(ring).flatMap((process) => awake(w, ring).map((axis) => ({ process, axis }))),
  subject: (p) => `process:${p.process}`,
};

export const processShift: Template = {
  id: "processShift", stage: "prepare", name: "Verschiebung durch Zubereitung", difficulty: 2, minRing: 1,
  generate(rng, w, ring) {
    if (!procs(ring).length) return null;
    const ax = rng.shuffle(awake(w, ring));
    return { process: rng.pick(procs(ring)), from: ax[0]!, to: ax[1]! };
  },
  apply(s, p) {
    let fired = false;
    s.exp.steps.forEach((st, i) => {
      const part = s.parts[i]!;
      if (st.process !== str(p, "process") || part[num(p, "from")] === 0) return;
      part[num(p, "to")]! += part[num(p, "from")]!;
      part[num(p, "from")] = 0;
      fired = true;
    });
    return fired;
  },
  describe: (p, w) => `${cap(processName(str(p, "process")))} wird ${axisName(w, num(p, "from"))} zu ${axisName(w, num(p, "to"))}.`,
  paramSpace: (w, ring) => procs(ring).flatMap((process) => awake(w, ring).flatMap((from) => awake(w, ring).filter((to) => to !== from).map((to) => ({ process, from, to })))),
  subject: (p) => `process:${p.process}`,
};

export const processAmplify: Template = {
  id: "processAmplify", stage: "prepare", name: "Verstärkung durch Zubereitung", difficulty: 2, minRing: 1,
  generate: (rng, w, ring) => (procs(ring).length && tagsUpTo(w, ring, LAW_TAGS).length ? { process: rng.pick(procs(ring)), tag: rng.pick(tagsUpTo(w, ring, LAW_TAGS)) } : null),
  apply(s, p) {
    let fired = false;
    s.exp.steps.forEach((st, i) => {
      if (st.process !== str(p, "process") || !stepTags(s.world, st.material).includes(str(p, "tag") as never)) return;
      s.parts[i] = s.parts[i]!.map((v) => v * 2);
      fired = s.parts[i]!.some((v) => v !== 0) || fired;
    });
    return fired;
  },
  describe: (p) => `${cap(processName(str(p, "process")))} wirkt alles mit ${tagName(str(p, "tag"))} doppelt.`,
  paramSpace: (w, ring) => procs(ring).flatMap((process) => tagsUpTo(w, ring, LAW_TAGS).map((tag) => ({ process, tag }))),
  subject: (p) => `process:${p.process}`,
};
