// npm run gerede -- [worlds] [days]: how far talk spreads by itself, and what a keeper with two words a day makes of it.
import { loadContent } from "../src/dorf/load.ts";
import { BALANCE } from "../src/game/balance.ts";
import { abend, geredeAbend, geredeMorgen, gewicht, glaubt, laufend, sagen, worteUebrig } from "../src/game/gerede.ts";
import { redeStufe } from "../src/game/gerede-werte.ts";
import { newRun, type RunState } from "../src/game/run.ts";
import type { World } from "../src/magic/index.ts";
import { generateWorld } from "../src/magic/index.ts";

const [welten = 40, tage = 16] = process.argv.slice(2).map(Number);
const c = loadContent() as unknown as Parameters<typeof newRun>[1];

/** Talk does not depend on the magic: one world does for all, the seed of the run deals who tells things how. */
const world: World = generateWorld("GEREDE");

type Spieler = "niemand" | "planlos" | "geplant";
/** Without a plan: courage to whoever comes first. With one: tries each person and each side on a copy, looks two evenings ahead. */
function rede(s: RunState, wie: Spieler) {
  while (wie !== "niemand" && worteUebrig(s)) {
    const ziele = laufend(s);
    if (!ziele.length) return;
    const t = [...ziele].sort((a, b) => Object.values(a.r.glaube).reduce((n, x) => n + x.w, 0) - Object.values(b.r.glaube).reduce((n, x) => n + x.w, 0))[0]!.t;
    const leute = s.villagers.filter((v) => !v.lost && gewicht(s, v.id) && Math.abs(glaubt(s, t, v.id)) < 3);
    if (!leute.length) return;
    let bester: { id: string; seite: 1 | -1 } = { id: leute[0]!.id, seite: 1 };
    if (wie === "geplant") {
      let max = -Infinity;
      for (const v of leute) for (const seite of [1, -1] as const) {
        const p = structuredClone(s);
        sagen(p, c, v.id, t, seite);
        for (let i = 0; i < 2; i++) { geredeAbend(p, c); p.time += BALANCE.daySeconds; }
        const n = p.villagers.reduce((a, x) => a + glaubt(p, t, x.id), 0);
        if (n > max) { max = n; bester = { id: v.id, seite }; }
      }
    }
    sagen(s, c, bester.id, t, bester.seite);
  }
}

for (const wie of ["niemand", "planlos", "geplant"] as const) {
  const n = { "-2": 0, "-1": 0, "0": 0, "1": 0, "2": 0 } as Record<string, number>;
  let brauch = 0, themen = 0, worte = 0;
  for (let i = 0; i < welten; i++) {
    const s = newRun(`GEREDE-${i}`, c, { world, ohneErbe: true });
    // Trust as it grows in a run
    for (let d = 1; d <= tage; d++) {
      for (const v of s.villagers) v.trust = Math.min(80, v.trust + 5);
      rede(s, wie);
      for (const { t } of laufend(s)) worte += abend(s, c, t).length;
      geredeAbend(s, c);
      s.time += BALANCE.daySeconds;
      geredeMorgen(s, c, { knall: d % 5 === 0 ? 1 : 0, gerufen: d % 7 === 0 ? 1 : 0, hielten: d % 4 ? 1 : 0, flackerten: d % 6 === 0 ? 1 : 0, fort: 0, neu: d % 6 === 5 ? 1 : 0, ring: d % 6 === 4 });
      for (const { t } of laufend(s)) { n[String(redeStufe(s, t))]!++; themen++; }
    }
    brauch += s.gerede?.brauch.length ?? 0;
  }
  const p = (k: string) => `${Math.round((n[k]! / themen) * 100)} %`;
  console.log(`${wie.padEnd(8)} Themen je Tag ${(themen / welten / tage).toFixed(1)} · Worte je Abend ${(worte / welten / tage).toFixed(1)} · volle Angst ${p("-2")} · Angst ${p("-1")} · nichts ${p("0")} · Mut ${p("1")} · voller Mut ${p("2")} · Bräuche je Welt ${(brauch / welten).toFixed(1)}`);
}
