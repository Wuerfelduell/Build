// World generator: seed -> axes, effects, materials, vessels, instruments, laws, schools.
// Each stage draws from its own named stream (rng.ts), so stages can change independently.
import { stream, type Rng } from "./rng.ts";
import { ARCHETYPES, CHANNEL_POLES, EFFECTS, INSTRUMENT_NAMES, MATERIALS, SCHOOL_NAMES, VESSELS } from "./pools.ts";
import { TEMPLATES } from "./templates.ts";
import { CHANNELS, GENERATOR_VERSION, type Axis, type Effect, type Instrument, type Law, type Material, type School, type World } from "./types.ts";

export type GenOptions = {
  /** Materials per ring: [ring0, ring1, ...]. */
  readonly materialsPerRing?: readonly number[];
  /** New laws per ring: [ring0, ring1, ...]. */
  readonly lawsPerRing?: readonly number[];
  readonly axes?: number;
};

export const DEFAULTS = { materialsPerRing: [10, 6, 6, 6], lawsPerRing: [6, 2, 2, 2] } as const;

/** How often each template is picked for a new law. */
const TEMPLATE_WEIGHTS: Readonly<Record<string, number>> = {
  opposition: 3, catalyst: 3, vessel: 3, time: 3, threshold: 2, order: 2, resonance: 2, transmutation: 2, process: 3,
};

function genAxes(rng: Rng, count: number): Axis[] {
  const archetypes = rng.shuffle(ARCHETYPES).slice(0, count);
  const channels = rng.shuffle(CHANNELS);
  const effects = rng.shuffle(EFFECTS);
  return archetypes.map((arch, index) => {
    const channel = channels[index % channels.length]!;
    const [p, n] = rng.shuffle(CHANNEL_POLES[channel]);
    return {
      index,
      archetype: arch.id,
      name: rng.pick(arch.names),
      channel,
      pos: { effect: effects[index * 2]!.id, word: p![0], sense: p![1], side: p![2] },
      neg: { effect: effects[index * 2 + 1]!.id, word: n![0], sense: n![1], side: n![2] },
    };
  });
}

function genMaterials(rng: Rng, axisCount: number, perRing: readonly number[]): Material[] {
  const pool = rng.shuffle(MATERIALS);
  const fog = pool.filter((m) => m.tags.includes("nebel"));
  const plain = pool.filter((m) => !m.tags.includes("nebel"));
  const out: Material[] = [];
  perRing.forEach((count, ring) => {
    for (let i = 0; i < count; i++) {
      // Fog-touched materials only beyond the first ring
      const src = (ring >= 1 && fog.length > 0 && rng.chance(0.3) ? fog.shift() : plain.shift()) ?? plain.shift() ?? fog.shift();
      if (!src) throw new Error("Materialpool erschöpft");
      const props = new Array<number>(axisCount).fill(0);
      const nonzero = rng.shuffle([...Array(axisCount).keys()]).slice(0, rng.chance(0.6) ? 2 : 3);
      for (const a of nonzero) props[a] = rng.pick([-3, -2, -2, -1, -1, 1, 1, 2, 2, 3]);
      out.push({ id: slug(src.name), name: src.name, props, tags: src.tags, ring, where: src.where });
    }
  });
  // Every pole must be reachable from the starting materials: each axis needs a +2 and a -2 somewhere in ring 0
  const start = out.filter((m) => m.ring === 0);
  for (let a = 0; a < axisCount; a++) {
    for (const s of [1, -1]) {
      if (start.some((m) => m.props[a]! * s >= 2)) continue;
      const zero = start.filter((m) => m.props[a] === 0);
      const safe = start.filter((m) => m.props[a]! * -s < 2);
      const from = zero.length > 0 ? zero : safe.length > 0 ? safe : start;
      const victim = from[rng.int(0, from.length - 1)]!;
      (victim.props as number[])[a] = 2 * s;
    }
  }
  return out;
}

function genInstruments(rng: Rng, axes: readonly Axis[]): Instrument[] {
  const names = rng.shuffle(INSTRUMENT_NAMES);
  return rng.shuffle(axes).map((a, i) => ({
    id: slug(names[i % names.length]!.name),
    name: names[i % names.length]!.name,
    text: names[i % names.length]!.text,
    axis: a.index,
    ring: Math.min(3, Math.floor(i / 2)),
    price: 10 + i * 8,
  }));
}

function genLaws(rng: Rng, world: World, perRing: readonly number[]): Law[] {
  const laws: Law[] = [];
  const subjects = new Set<string>();
  const weighted = Object.entries(TEMPLATE_WEIGHTS).flatMap(([t, w]) => Array<string>(w).fill(t));
  let n = 0;
  perRing.forEach((count, ring) => {
    for (let i = 0; i < count; i++) {
      for (let tries = 0; tries < 60; tries++) {
        const t = TEMPLATES[rng.pick(weighted)]!;
        const params = t.generate(rng, { ...world, laws }, ring);
        const subject = t.subject(params);
        if (subjects.has(subject)) continue;
        subjects.add(subject);
        laws.push({ id: `law-${++n}`, template: t.id, stage: t.stage, params, ring, school: "" });
        break;
      }
    }
  });
  return laws;
}

function genSchools(rng: Rng, laws: Law[]): { schools: School[]; laws: Law[] } {
  const names = rng.shuffle(SCHOOL_NAMES);
  const groups: Record<string, number> = { interact: 0, environment: 1, prepare: 2, mix: 2, stability: 2 };
  const schools = [0, 1, 2].map((i) => ({ id: `school-${i + 1}`, name: names[i]! }));
  return { schools, laws: laws.map((l) => ({ ...l, school: schools[groups[l.stage] ?? 2]!.id })) };
}

/** Generates a world without the solvability check (see scientist.ts: generateCheckedWorld). */
export function generateWorld(seed: number, opts: GenOptions = {}): World {
  const axisCount = opts.axes ?? stream(seed, "axis-count").int(4, 6);
  const axes = genAxes(stream(seed, "axes"), axisCount);
  const effects: Effect[] = axes.flatMap((a) => [a.pos.effect, a.neg.effect]).map((id) => EFFECTS.find((e) => e.id === id)!);
  const materials = genMaterials(stream(seed, "materials"), axisCount, opts.materialsPerRing ?? DEFAULTS.materialsPerRing);
  const base: World = {
    version: GENERATOR_VERSION,
    seed,
    axes,
    effects,
    materials,
    vessels: VESSELS.map((v) => ({ ...v })),
    instruments: genInstruments(stream(seed, "instruments"), axes),
    laws: [],
    schools: [],
    capacity: 12,
  };
  const { schools, laws } = genSchools(stream(seed, "schools"), genLaws(stream(seed, "laws"), base, opts.lawsPerRing ?? DEFAULTS.lawsPerRing));
  return { ...base, laws, schools };
}

export function slug(name: string): string {
  return name.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
