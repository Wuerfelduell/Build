// World generator (MAGIC.md 13.2): seed -> axes, channels, effects, materials, vessels, laws, fog, schools.
// Every stage draws from its own named stream, so stages change independently.
import { ARCHETYPES, ARCHETYPE_IDS, NEUTRAL_NAMES, type Archetype } from "../grammar/archetypes.ts";
import { CHANNELS, CLEAR_CHANNELS, type Channel } from "../grammar/channels.ts";
import { EFFECTS, EFFECT_IDS, type EffectId } from "../grammar/effects.ts";
import { GENERATOR_VERSION, TUNING } from "../grammar/invariants.ts";
import { MATERIAL_POOL } from "../grammar/materials.ts";
import { VESSELS } from "../grammar/vessels.ts";
import { stream, weighted, type Rng } from "../rng.ts";
import { TEMPLATES } from "../templates/index.ts";
import type { Axis, Cond, EffectSignature, Law, Material, School, World } from "../types.ts";
import { genFog } from "./fog.ts";

export type GenOptions = { readonly axes?: number; readonly rings?: number };

const SCHOOL_NAMES = ["Die Gesetze des Brunnens", "Die Lehre vom Schatten", "Das Eisenbuch", "Die Mondordnung", "Die Gesetze der Asche", "Die Ordnung der Stunden", "Das Knochenbuch", "Die Lehre vom Sog"];
const RING0_TEMPLATES = ["threshold", "opposition", "timeGate", "timeShift"];

function genAxes(rng: Rng, count: number): Axis[] {
  for (let tries = 0; tries < 200; tries++) {
    const picked = rng.shuffle(ARCHETYPE_IDS).slice(0, count) as Archetype[];
    const has = (xs: Archetype[]) => picked.some((a) => xs.includes(a));
    if (!has(["LIGHT", "ECHO", "MEMORY"]) || !has(["TIDE", "ROT", "HUNGER"]) || !has(["LIGHT", "THRESHOLD"])) continue;
    // Ring 0: the ward axis first (lamps need it), then a reveal-type and a purify-type axis if possible
    const wardAx = rng.pick(picked.filter((a) => a === "LIGHT" || a === "THRESHOLD"));
    const rest = rng.shuffle(picked.filter((a) => a !== wardAx));
    const order = [wardAx, ...rest];
    const r0 = order.slice(0, 3);
    if (r0.includes("HEAT") && r0.includes("LIGHT") && r0.includes("DREAM")) continue;
    const usedStems = new Set<string>();
    const channels = [...rng.shuffle(CLEAR_CHANNELS), ...rng.shuffle(CHANNELS.filter((c) => !CLEAR_CHANNELS.includes(c)))];
    const r0channels = channels.slice(0, 3);
    const laterChannels = rng.shuffle(CHANNELS.filter((c) => !r0channels.includes(c)));
    const axes: Axis[] = order.map((archetype, index) => {
      const bank = rng.chance(0.2) ? [...NEUTRAL_NAMES, ...ARCHETYPES[archetype].names] : ARCHETYPES[archetype].names;
      let poles = rng.pick(bank);
      for (let k = 0; k < 10 && (usedStems.has(poles[0]) || usedStems.has(poles[1])); k++) poles = rng.pick(ARCHETYPES[archetype].names);
      usedStems.add(poles[0]);
      usedStems.add(poles[1]);
      const channel: Channel = index < 3 ? r0channels[index]! : laterChannels[index - 3]!;
      return { index, archetype, poles, channel, wakesAtRing: index < 3 ? 0 : index - 2 };
    });
    if (new Set(axes.flatMap((a) => a.poles)).size !== axes.length * 2) continue;
    axes.push({ index: axes.length, archetype: "FOG", poles: ["?", "?"], channel: null, wakesAtRing: 4, hidden: true });
    return axes;
  }
  throw new Error("Keine gültigen Achsen gefunden");
}

const awakeAt = (axes: readonly Axis[], ring: number) => axes.filter((a) => !a.hidden && a.wakesAtRing <= ring).map((a) => a.index);

function genEffects(rng: Rng, axes: readonly Axis[], rings: number): EffectSignature[] {
  const out: EffectSignature[] = [];
  const used = new Set<EffectId>();
  // Each effect gets its own primary pole, so two effects never fight over the same pole (8.2)
  const takenPoles = new Set<string>();
  const thematic = (e: EffectId, ring: number) => EFFECTS[e].themes
    .flatMap(([arch, sign]) => axes.filter((a) => a.archetype === arch && awakeAt(axes, ring).includes(a.index)).map((a) => [a.index, sign] as const))
    .filter(([a, s]) => !takenPoles.has(`${a}:${s}`));
  for (let ring = 0; ring < rings; ring++) {
    const want = TUNING.effectsPerRing[ring] ?? 3;
    const picked: EffectId[] = ring === 0 ? ["ward"] : [];
    for (const e of rng.shuffle(EFFECT_IDS.filter((x) => !used.has(x) && x !== "ward"))) if (picked.length < want && thematic(e, ring).length > 0) picked.push(e);
    for (const effect of picked) {
      used.add(effect);
      const options = thematic(effect, ring);
      const free = awakeAt(axes, ring).flatMap((a) => [[a, 1], [a, -1]] as const).filter(([a, sg]) => !takenPoles.has(`${a}:${sg}`));
      const choice = options.length ? rng.pick(options) : free.length ? rng.pick(free) : null;
      if (!choice) continue;
      const [axis, sign] = choice;
      takenPoles.add(`${axis}:${sign}`);
      const conds: Cond[] = [{ axis, op: sign > 0 ? ">=" : "<=", value: sign * 2 }];
      const others = rng.shuffle(awakeAt(axes, ring).filter((a) => a !== axis));
      const secondaries = rng.int(ring === 0 ? 0 : 1, ring === 0 ? 1 : 2);
      for (const o of others.slice(0, secondaries)) {
        conds.push(rng.pick([{ axis: o, op: "<=", value: 0 }, { axis: o, op: ">=", value: 0 }, { axis: o, op: "abs>=", value: 1 }] as Cond[]));
      }
      out.push({ effect, conds, precedence: 0, signText: rng.pick(EFFECTS[effect].signs), ring });
    }
  }
  // Precedence: the ward always wins (lamps depend on it), the rest is shuffled per world
  const prec = rng.shuffle(out.map((_, i) => i));
  return out.map((s, i) => ({ ...s, precedence: s.effect === "ward" ? 100 : prec[i]! + 1 }));
}

function genMaterials(rng: Rng, axes: readonly Axis[], rings: number): Material[] {
  const pool = rng.shuffle(MATERIAL_POOL);
  const fogPool = pool.filter((m) => m.tags.includes("fogtouched"));
  const plain = pool.filter((m) => !m.tags.includes("fogtouched"));
  const visible = axes.filter((a) => !a.hidden);
  const fogAxis = axes.find((a) => a.hidden)!.index;
  const out: Material[] = [];
  for (let ring = 0; ring < rings; ring++) {
    const count = TUNING.materialsPerRing[ring] ?? 6;
    for (let i = 0; i < count; i++) {
      const src = (ring >= 1 && fogPool.length && rng.chance(0.25) ? fogPool.shift() : plain.shift()) ?? plain.shift() ?? fogPool.shift();
      if (!src) throw new Error("Materialpool erschöpft");
      const vec = new Array<number>(axes.length).fill(0);
      const k = weighted(rng, [[1, TUNING.sparsity[0]!], [2, TUNING.sparsity[1]!], [3, TUNING.sparsity[2]!]] as const);
      // Prefer axes that are awake in this ring, but allow dormant components (they wake later)
      const choice = rng.shuffle(visible.map((a) => a.index)).sort((a, b) => Number(axes[a]!.wakesAtRing > ring) - Number(axes[b]!.wakesAtRing > ring) || (rng.chance(0.5) ? 1 : -1));
      for (const a of choice.slice(0, k)) vec[a] = rng.pick([-3, -2, -2, -1, -1, 1, 1, 2, 2, 3]);
      if (src.tags.includes("fogtouched")) vec[fogAxis] = rng.pick([-2, -1, 1, 2]);
      else if (rng.chance(0.08)) vec[fogAxis] = rng.pick([-1, 1]);
      out.push({ id: slug(src.name), name: src.name, vec, tags: src.tags, ring, rarity: ring === 0 ? "common" : ring < 3 ? "uncommon" : "rare", source: src.source, ...(src.plant ? { plant: true } : {}) });
    }
    // Coverage (13.4): one pure material per awake axis, and both signs (|v| >= 2) on every awake axis
    const isPureOn = (m: Material, a: number) => m.vec.filter((v, i) => v !== 0 && !axes[i]!.hidden).length === 1 && m.vec[a] !== 0;
    const pureIds = new Set<string>();
    for (const a of awakeAt(axes, ring)) {
      const avail = out.filter((m) => m.ring <= ring);
      const have = avail.find((m) => isPureOn(m, a));
      if (have) { pureIds.add(have.id); continue; }
      const fresh = out.filter((m) => m.ring === ring && !pureIds.has(m.id));
      const victim = rng.pick(fresh) as unknown as { vec: number[]; id: string };
      for (let i = 0; i < victim.vec.length; i++) if (!axes[i]!.hidden) victim.vec[i] = 0;
      victim.vec[a] = rng.pick([2, -2, 1, -1]);
      pureIds.add(victim.id);
    }
    for (const a of awakeAt(axes, ring)) {
      for (const sg of [1, -1]) {
        if (out.some((m) => m.ring <= ring && m.vec[a]! * sg >= 2)) continue;
        const fresh = out.filter((m) => m.ring === ring && !pureIds.has(m.id));
        const from = fresh.filter((m) => m.vec[a] === 0);
        const victim = (from.length ? rng.pick(from) : rng.pick(fresh)) as unknown as { vec: number[] };
        victim.vec[a] = 2 * sg;
      }
    }
  }
  const fogIdx = fogAxis;
  return out.map((m) => ({ ...m, ...(m.vec.filter((v, i) => v !== 0 && i !== fogIdx).length === 1 ? { pure: true } : {}) }));
}

function genLaws(rng: Rng, base: World, rings: number): Law[] {
  const laws: Law[] = [];
  let n = 0;
  for (let ring = 0; ring < rings; ring++) {
    const [lo, hi] = TUNING.lawsPerRing[ring] ?? [3, 4];
    const [blo, bhi] = TUNING.budgetPerRing[ring] ?? [10, 12];
    const eligible = Object.values(TEMPLATES).filter((t) => (ring === 0 ? RING0_TEMPLATES.includes(t.id) : t.minRing <= ring));
    let best: Law[] | null = null;
    let closest: { laws: Law[]; miss: number } | null = null;
    for (let attempt = 0; attempt < 200 && !best; attempt++) {
      const count = rng.int(lo, hi);
      const pick: Law[] = [];
      const subjects = new Set(laws.map((l) => TEMPLATES[l.template]!.subject(l.params)));
      let budget = 0;
      for (let tries = 0; tries < 80 && pick.length < count; tries++) {
        // Newer templates are more likely in their own ring, so each ring brings new kinds of law
        const t = weighted(rng, eligible.map((x) => [x, x.minRing === ring ? 3 : 1] as const));
        const params = t.generate(rng, { ...base, laws: [...laws, ...pick] }, ring);
        if (!params) continue;
        const subject = t.subject(params);
        if (subjects.has(subject)) continue;
        // Lamps burn at night: a time gate must not switch the ward's axis off at night
        const ward = base.effects.find((e) => e.effect === "ward")?.conds[0]!.axis;
        if (t.id === "timeGate" && params.target === "axis" && params.axis === ward && !(params.phases as readonly string[]).includes("night")) continue;
        subjects.add(subject);
        budget += t.difficulty;
        pick.push({ id: `L${n + pick.length + 1}`, template: t.id, stage: t.stage, priority: 0, params, ring, school: "" });
      }
      if (pick.length >= lo && budget >= blo && budget <= bhi) best = pick;
      const miss = budget < blo ? blo - budget : Math.max(0, budget - bhi);
      if (pick.length >= lo && (!closest || miss < closest.miss)) closest = { laws: pick, miss };
    }
    // Late rings may not hit the budget exactly; the closest set is fine there (ring 0 must fit)
    if (!best && ring > 0 && closest) best = closest.laws;
    if (!best) throw new Error(`Ring ${ring}: kein Gesetzessatz im Budget`);
    n += best.length;
    laws.push(...best);
  }
  return laws.map((l, i) => ({ ...l, priority: i }));
}

function genSchools(rng: Rng, laws: Law[]): { schools: School[]; laws: Law[] } {
  const names = rng.shuffle(SCHOOL_NAMES);
  const group: Record<string, number> = { interact: 0, environment: 1, prepare: 2, mix: 2, catalyse: 2, stability: 3 };
  const used = [...new Set(laws.map((l) => group[l.stage] ?? 0))].sort();
  const schools = used.map((g, i) => ({ id: `S${g}`, name: names[i]! }));
  return { schools, laws: laws.map((l) => ({ ...l, school: `S${group[l.stage] ?? 0}` })) };
}

/** Generates a world without validation (solver/identify.ts: generateCheckedWorld validates and rerolls). */
export function generateWorld(seed: string | number, opts: GenOptions = {}): World {
  const s = String(seed);
  const rings = opts.rings ?? 4;
  const count = opts.axes ?? stream(s, "axis-count", GENERATOR_VERSION).int(4, 6);
  const axes = genAxes(stream(s, "axes", GENERATOR_VERSION), count);
  const effects = genEffects(stream(s, "effects", GENERATOR_VERSION), axes, rings);
  const materials = genMaterials(stream(s, "materials", GENERATOR_VERSION), axes, rings);
  const base: World = { seed: s, version: GENERATOR_VERSION, axes, materials, vessels: VESSELS.map((v) => v.id), laws: [], effects, schools: [], fog: { axis: axes.length - 1, fronts: [] }, meta: { scores: {} } };
  const { schools, laws } = genSchools(stream(s, "schools", GENERATOR_VERSION), genLaws(stream(s, "laws", GENERATOR_VERSION), base, rings));
  const withLaws = { ...base, laws, schools };
  return { ...withLaws, fog: genFog(stream(s, "fog", GENERATOR_VERSION), withLaws, rings) };
}

export function slug(name: string): string {
  return name.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
