import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { abweichungen, erwarte, gegenprobe, grundText, raetsel, schreibeGesetz, vergleichspaar, vermutungen } from "../src/game/entdeckung.ts";
import { theorieFuer, theoryKey, type Fact } from "../src/game/knowledge.ts";
import { ideasFrom, unterschied } from "../src/game/vermuten.ts";
import { ahnungText, ahnungen, nieProbiert } from "../src/game/ahnung.ts";
import { CHANNELS, CHANNEL_LABEL, TEMPLATES } from "../src/magic/index.ts";
import { addTheory, conditions, newRun, theoryStatus } from "../src/game/run.ts";
import { generateCheckedWorld, generateSolvableWorld } from "../src/magic/solver/identify.ts";
import { braueFrei, pruefeGesetze } from "../tools/gesetze.ts";

const content = loadContent();
const plain = { vessel: "iron", heat: "none", probe: false } as const;
const roh = (...ids: string[]) => ids.map((material) => ({ material, dose: 1 as const, process: "none" as const }));

describe("discovery", () => {
  it("every law can be written down and proven with the suggested tests, and then nothing stays unexplained", () => {
    for (const seed of ["GESETZ-0", "GESETZ-1"]) {
      const { world, ok } = generateSolvableWorld(seed);
      expect(ok).toBe(true);
      const r = pruefeGesetze(world, content);
      expect(r.offen).toEqual([]);
      expect(r.unerklaert).toEqual([]);
      expect(r.gesetze).toBe(world.laws.length);
    }
  }, 60_000);

  it("what was proven in ring 0 stays proven when the next rings open, in old saves too", () => {
    const { world } = generateSolvableWorld("GESETZ-0");
    const s = newRun(world.seed, content, { world });
    const mats = world.materials.filter((m) => m.ring === 0);
    for (const phase of ["day", "night"] as const) for (const m of mats) for (const dose of [1, 2, 3] as const) braueFrei(s, { ...plain, steps: [{ material: m.id, dose, process: "none" }], phase });
    for (const l of world.laws.filter((x) => x.ring === 0)) addTheory(s, theorieFuer(world, l)!);
    for (const m of mats) addTheory(s, { kind: "prop", material: m.id, channel: world.axes[0]!.channel!, sign: Math.sign(m.vec[0]!) as 1 | -1 | 0 });
    const status = () => s.theories.map((t) => theoryStatus(s, t).status);
    const vorher = status();
    expect(vorher).toContain("bewiesen");
    expect(vorher).not.toContain("widerlegt");
    for (const ring of [1, 2, 3]) { s.ring = ring; expect(status()).toEqual(vorher); }
    s.facts = s.facts.map(({ ring: _, ...f }) => f as Fact); // saves from before facts knew their ring
    expect(status()).toEqual(vorher);
  }, 30_000);

  it("the expectation never uses a law the keeper has not found, and a found law explains the deviations", () => {
    let raetselhaft = 0, erklaert = 0;
    for (const seed of ["TEST-1", "BOT-2", "BOT-3", "BOT-4"]) {
      const { world } = generateCheckedWorld(seed);
      const s = newRun(seed, content, { world });
      const ids = world.materials.filter((m) => m.ring === 0).map((m) => m.id);
      for (const id of ids) braueFrei(s, { ...plain, steps: roh(id), phase: "day" });
      for (const phase of ["dawn", "day", "dusk", "night"] as const) ids.forEach((a, i) => braueFrei(s, { ...plain, steps: roh(a, ids[(i + 1) % ids.length]!), phase }));
      const exp = { ...plain, steps: roh(ids[0]!, ids[3]!), cond: conditions(s) };
      const e = erwarte(s, exp);
      const ohne = { ...s, world: { ...world, laws: [] }, facts: [...s.facts] };
      expect(erwarte(ohne, exp)).toEqual(e);
      const vor = s.facts.filter((f) => abweichungen(s, f).length).length;
      raetselhaft += vor;
      expect(raetsel(s).length > 0).toBe(vor > 0);
      for (const l of world.laws.filter((x) => x.ring === 0)) { const t = addTheory(s, theorieFuer(world, l)!); erklaert += schreibeGesetz(s, t).erklaert; }
    }
    expect(raetselhaft).toBeGreaterThan(0);
    expect(erklaert).toBeGreaterThan(0);
  }, 30_000);

  it("comparing two brews that differ in one thing never suggests what the facts already refute, and finds true laws", () => {
    const { world } = generateSolvableWorld("GESETZ-1");
    const s = newRun(world.seed, content, { world });
    s.ring = 1;
    const wahr = new Set(world.laws.filter((l) => l.ring <= 1).map((l) => JSON.stringify(theorieFuer(world, l))));
    let treffer = 0;
    for (const m of world.materials.filter((x) => x.ring <= 1)) {
      const brau = (o: object) => { const b = braueFrei(s, { ...plain, steps: [{ material: m.id, dose: 1, process: "none" }], phase: "day", ...o }); return b.result.ok ? b.result.fact : null; };
      const a = brau({})!;
      for (const b of [brau({ heat: "low" }), brau({ heat: "high" }), ...(["grind", "burn", "steep"] as const).map((process) => brau({ steps: [{ material: m.id, dose: 1, process }] }))]) {
        for (const t of ideasFrom(a, b!, [], (x) => theoryStatus(s, { ...x, id: -1 } as never).status !== "widerlegt", { merkmale: () => m.tags })) {
          expect(theoryStatus(s, { ...t, id: -1 } as never).status).not.toBe("widerlegt");
          if (wahr.has(JSON.stringify(t))) treffer++;
        }
      }
    }
    expect(treffer).toBeGreaterThan(0);
  }, 30_000);

  it("a puzzle leads to two findings that suggest the law behind it, or to the brew that is missing for that", () => {
    let paare = 0, genannt = 0, luecken = 0;
    for (const seed of ["TEST-1", "BOT-2", "BOT-3"]) {
      const { world } = generateCheckedWorld(seed);
      const s = newRun(seed, content, { world });
      const ids = world.materials.filter((m) => m.ring === 0).map((m) => m.id);
      for (const id of ids) braueFrei(s, { ...plain, steps: roh(id), phase: "day" });
      for (const phase of ["dawn", "day", "night"] as const) ids.forEach((a, i) => braueFrei(s, { ...plain, steps: roh(a, ids[(i + 1) % ids.length]!), phase }));
      const wahr = world.laws.filter((l) => l.ring === 0).map((l) => theoryKey(theorieFuer(world, l)!));
      for (const r of raetsel(s)) {
        const p = vergleichspaar(s, r);
        if (p) {
          expect(unterschied(...p)).not.toBeNull();
          paare++;
          if (vermutungen(s, ...p).some((t) => wahr.includes(theoryKey(t)))) genannt++;
        } else if (gegenprobe(s, r)) luecken++;
      }
    }
    expect(paare + luecken).toBeGreaterThan(5);
    expect(genannt / paare).toBeGreaterThan(0.5);
  }, 30_000);

  it("a refuted theory says what does not fit", () => {
    const { world } = generateSolvableWorld("GESETZ-1");
    const s = newRun(world.seed, content, { world });
    const m = world.materials.find((x) => x.ring === 0 && x.pure)!, a = world.axes[m.vec.findIndex((v, i) => v !== 0 && !world.axes[i]!.hidden)]!;
    for (const phase of ["day", "night"] as const) braueFrei(s, { ...plain, steps: [{ material: m.id, dose: 3, process: "none" }], phase });
    const t = addTheory(s, { kind: "prop", material: m.id, channel: a.channel!, sign: Math.sign(m.vec[a.index]!) === 1 ? -1 : 1 });
    const r = theoryStatus(s, t);
    if (r.status === "widerlegt") expect(grundText(r.grund!)).toMatch(/^Dann /);
    else expect(r.status).toBe("ungeprüft"); // the sense sleeps at both hours
  });

  it("hunches come with findings, name no sense, and end with the law; what was never tried is listed", () => {
    for (const t of Object.keys(TEMPLATES)) expect(ahnungText({ template: t })).not.toBe(ahnungText({ template: "?" }));
    for (const c of CHANNELS) if (c !== "MOTION" && c !== "SHADOW") for (const t of Object.keys(TEMPLATES)) expect(ahnungText({ template: t })).not.toContain(CHANNEL_LABEL[c]);
    const { world } = generateSolvableWorld("GESETZ-1");
    const s = newRun(world.seed, content, { world });
    expect(ahnungen(s, 0)).toEqual([]);
    expect(nieProbiert(s).umstaende).toContain("in der Nacht");
    const mats = world.materials.filter((m) => m.ring === 0);
    for (const phase of ["day", "night"] as const) for (const m of mats) for (const dose of [1, 2, 3] as const) braueFrei(s, { ...plain, steps: [{ material: m.id, dose, process: "none" }], phase });
    expect(nieProbiert(s).umstaende).not.toContain("in der Nacht");
    expect(ahnungen(s, 0).length).toBeGreaterThan(0);
    s.codex = world.laws.filter((l) => l.ring === 0).map((l) => l.id);
    expect(ahnungen(s, 0)).toEqual([]);
  }, 30_000);
});
