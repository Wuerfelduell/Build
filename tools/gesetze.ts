// The check behind `npm run gesetze` and tests/entdeckung.test.ts.
import { PHASES, vesselById, describeLaw, type Experiment, type World } from "../src/magic/index.ts";
import { BALANCE } from "../src/game/balance.ts";
import type { GameContent } from "../src/game/content.ts";
import { abweichungen, braue, pruefversuch, schreibeGesetz } from "../src/game/entdeckung.ts";
import { theorieFuer } from "../src/game/knowledge.ts";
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
        const p = pruefversuch(s, t, 3000);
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
