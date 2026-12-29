// The check behind `npm run gesetze` and tests/entdeckung.test.ts.
import { PHASES, PROCESSES_BY_RING, brew, describeLaw, observe, stream, vesselById, type Channel, type Experiment, type Heat, type Law, type World } from "../src/magic/index.ts";
import { BASE_COND } from "../src/magic/engine/space.ts";
import { LAW_TAGS } from "../src/magic/grammar/tags.ts";
import { BALANCE } from "../src/game/balance.ts";
import type { GameContent } from "../src/game/content.ts";
import { abweichungen, braue, pruefversuch, schreibeGesetz } from "../src/game/entdeckung.ts";
import { angepinnt, theorieFuer, type Fact, type Theory } from "../src/game/knowledge.ts";
import { ideasFrom, type Kenntnis } from "../src/game/vermuten.ts";
import { addTheory, newRun, theoryStatus, type RunState } from "../src/game/run.ts";

/** Full shelves, the right hour, then brew. */
export function braueFrei(s: RunState, e: Pick<Experiment, "steps" | "vessel" | "heat" | "probe"> & { phase: Experiment["cond"]["phase"] }) {
  for (const m of s.world.materials) if (m.ring <= s.ring) s.stock[m.id] = 60;
  for (const st of e.steps) if (st.process !== "none") s.processed[`${st.material}|${st.process}`] = 9;
  const i = PHASES.indexOf(e.phase), vor = BALANCE.phaseShares.slice(0, i).reduce((a, b) => a + b, 0);
  s.time = (Math.floor(s.time / BALANCE.daySeconds) + vor + BALANCE.phaseShares[i]! * 0.3) * BALANCE.daySeconds;
  return braue(s, { steps: [...e.steps], vessel: e.vessel, heat: e.heat, probe: e.probe });
}

export function pruefeGesetze(world: World, content: GameContent) {
  const s = newRun(world.seed, content, { world });
  const offen: string[] = [], unerklaert: string[] = [];
  let gesetze = 0, meisteVersuche = 0;
  for (let ring = 0; ring < 4; ring++) {
    s.ring = ring;
    s.vessels = world.vessels.filter((v) => vesselById(v).ring <= ring);
    for (const m of world.materials) if (m.ring <= ring) braueFrei(s, { steps: [{ material: m.id, dose: 1, process: "none" }], vessel: "iron", heat: "none", probe: false, phase: "day" });
    for (const l of world.laws.filter((x) => x.ring === ring)) {
      gesetze++;
      const idee = theorieFuer(world, l);
      if (!idee) { offen.push(`Ring ${ring}, keine Theorieform: ${describeLaw(l, world)}`); continue; }
      const t = addTheory(s, idee);
      let n = 0;
      for (; n < 30 && theoryStatus(s, t).status !== "bewiesen"; n++) {
        const p = pruefversuch(s, t);
        if (!p) break;
        braueFrei(s, { ...p.exp, phase: p.exp.cond.phase });
      }
      meisteVersuche = Math.max(meisteVersuche, n);
      if (!schreibeGesetz(s, t).ok) offen.push(`Ring ${ring}, nicht beweisbar (${theoryStatus(s, t).status}): ${describeLaw(l, world)}`);
    }
    const rest = s.facts.filter((f) => abweichungen(s, f).length);
    if (rest.length) unerklaert.push(`Ring ${ring}: ${rest.length} Befunde bleiben unerklärt, z. B. ${abweichungen(s, rest[0]!)[0]!.text}`);
  }
  return { gesetze, offen, unerklaert, meisteVersuche, s };
}

/** Is there a comparison of two brews (alike but for one thing) in which the notebook names this very law? Random brews, seeded. */
export function vergleichNennt(world: World, law: Law, versuche = 1500): boolean {
  const ring = law.ring, w = { ...world, laws: world.laws.filter((l) => l.ring <= ring) }, theorie = theorieFuer(world, law);
  if (!theorie) return false;
  const rng = stream(world.seed, `vergleich-${law.id}`), stoffe = w.materials.filter((m) => m.ring <= ring), gefaesse = w.vessels.filter((v) => vesselById(v).ring <= ring);
  const zub = PROCESSES_BY_RING[Math.min(ring, PROCESSES_BY_RING.length - 1)]!, flammen: Heat[] = ring ? ["none", "low", "high"] : ["none"];
  const befund = (exp: Experiment, id = 1): Fact => {
    const obs = observe(w, exp, brew(w, exp, { ring }), { ring });
    return { id, day: 1, exp, obs, key: "", opts: { instruments: [], known: [] }, ring };
  };
  const roh = (material: string): Experiment => ({ steps: [{ material, dose: 1, process: "none" }], vessel: "iron", heat: "none", probe: false, cond: { ...BASE_COND } });
  const lone = new Map(stoffe.map((m) => [m.id, befund(roh(m.id)).obs.readings]));
  const kanal = (a: unknown) => world.axes[a as number]?.channel;
  const wissen: Kenntnis = {
    merkmale: (id) => (stoffe.find((m) => m.id === id)?.tags ?? []).filter((t) => LAW_TAGS.includes(t)), allein: (id) => lone.get(id),
    stundengesetze: w.laws.filter((l) => l !== law).map((l) => ({ id: l.id, sinne: [l.params.axis, l.params.a, l.params.b, l.params.target].map(kanal).filter((c): c is Channel => !!c) })),
  };
  const dosis = () => rng.pick([1, 1, 2, 3]) as 1 | 2 | 3;
  for (let i = 0; i < versuche; i++) {
    const a: Experiment = {
      ...roh(""), vessel: rng.pick(gefaesse), heat: rng.pick(["none", ...flammen]), cond: { ...BASE_COND, phase: rng.pick(PHASES) },
      steps: rng.shuffle(stoffe).slice(0, rng.pick([1, 1, 2, 2])).map((m) => ({ material: m.id, dose: dosis(), process: "none" })),
    };
    const [st, ...rest] = a.steps;
    const mehr = rng.pick(stoffe.filter((m) => a.steps.every((x) => x.material !== m.id)));
    const b: Experiment = rng.pick([
      { ...a, cond: { ...a.cond, phase: rng.pick(PHASES) } }, { ...a, vessel: rng.pick(gefaesse) }, { ...a, heat: rng.pick(flammen) }, { ...a, steps: [...a.steps].reverse() },
      { ...a, steps: [{ ...st!, process: rng.pick(zub) }, ...rest] }, { ...a, steps: [{ ...st!, dose: dosis() }, ...rest] }, { ...a, steps: [...a.steps, { material: mehr.id, dose: 1, process: "none" }] },
    ]);
    if (angepinnt(ideasFrom(befund(a), befund(b, 2), [], undefined, wissen).map((x) => ({ ...x, id: 0 }) as Theory), theorie)) return true;
  }
  return false;
}
