// The first day of a first run: whoever does only what the guide says lights a lamp of their own and helps somebody.
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { spawnCreature } from "../src/combat/fight.ts";
import { KAMPF } from "../src/combat/werte.ts";
import { buecher, ersterKampfOffen, istNeu, notizSeiten } from "../src/game/einfuehrung.ts";
import { passt } from "../src/game/einstieg.ts";
import { naechsterSchritt } from "../src/game/leitfaden.ts";
import { advance, day, deliver, doBrew, lampTest, lightLamp, newRun, type RunState } from "../src/game/run.ts";
import { zaehle } from "../src/game/statistik.ts";

const content = loadContent();
const neu = (seed: string) => newRun(seed, content, { world: generateCheckedWorld(seed).world, neuling: true });

/** Does the guide's next step, nothing else. */
function folge(s: RunState, probiert: { n: number }): string {
  const st = naechsterSchritt(s, content, s.facts.length ? "dorf" : "werkstatt"), z = s.zettel!;
  advance(s, 8, content);
  if (st.ort && "station" in st.ort && st.ort.station === "werkbank" && st.id !== "probieren") {
    let h = -1;
    const offen = z.doses!.includes(null);
    const steps = z.materials.map((material, j) => ({ material, process: "none" as const, dose: (z.doses![j] ?? 1 + (Math.floor(probiert.n / 3 ** ++h) % 3)) as 1 | 2 | 3 }));
    const r = doBrew(s, { steps, vessel: z.vessel });
    if (r.ok && offen) probiert.n++;
  } else if (st.kurz.startsWith("Halt es")) s.knownEffects.push("ward"); // the lamp post says what the sign means
  else if (st.ort && "platz" in st.ort && st.ort.platz === "laterne") {
    const p = s.potions.find((x) => s.vessels.some((f) => lampTest(s, x, f)));
    if (!p) { s.potions = s.potions.filter((x) => !passt(z, x.exp)); return st.id; }
    if (p.effect === "ward" && !s.knownEffects.includes("ward")) s.knownEffects.push("ward");
    lightLamp(s, p.id, s.vessels.find((f) => lampTest(s, p, f))!);
  } else if (st.id === "uebergeben" && st.ort && "person" in st.ort) {
    const wer = st.ort.person, r = s.requests.find((x) => x.status === "open" && x.villager === wer)!;
    const p = s.potions.find((x) => x.effect === "ward")!;
    expect(deliver(s, content, r.id, p.id).ok).toBe(true);
  } else advance(s, 60, content);
  return st.id;
}

describe("the first day of a first run", () => {
  for (const seed of ["ERST-0", "ERST-3", "ERST-8", "ERST-14"]) it(`${seed}: the guide leads to an own lamp and to the first person helped`, () => {
    const s = neu(seed), probiert = { n: 0 };
    for (let k = 0; k < 60 && day(s) === 1 && !s.requests.some((r) => r.status === "done"); k++) folge(s, probiert);
    expect(s.lamps.some((l) => l.fuel.name !== "Des Meisters Licht")).toBe(true);
    expect(s.requests.some((r) => r.status === "done")).toBe(true);
    expect(day(s)).toBe(1);
  });

  it("shows books and pages one after the other, and everything at once to whoever played before", () => {
    const s = neu("ERST-3"), alt = newRun("ERST-3", content, { world: s.world });
    expect(istNeu(s)).toBe(true);
    expect([...buecher(s)]).toEqual(["inventar"]);
    expect(notizSeiten(s).has("kodex")).toBe(false);
    expect(istNeu(alt)).toBe(false);
    expect(buecher(alt).size).toBe(6);
    expect(notizSeiten(alt).size).toBe(4);
    // Nothing but the introduction differs: the same world asks for the same things
    expect(s.requests).toEqual(alt.requests);
    expect(s.zettel).toEqual(alt.zettel);
  });

  it("starts with a plain creature", () => {
    const s = neu("ERST-0");
    expect(ersterKampfOffen(s)).toBe(true);
    const c = spawnCreature(s.world, 0, "x", undefined, { erster: true });
    expect(KAMPF.ersterKampf.arten).toContain(c.id);
    expect(c.trait).toBeNull();
    zaehle(s, "fightsWon");
    expect(ersterKampfOffen(s)).toBe(false);
  });
});
