// Help for a keeper who is stuck: what was never tried yet, and hunches about the laws still missing. The first is plain
// bookkeeping. The second is true but names no sense, hour or vessel: it says what kind of thing to look for.
import { HEAT_AUF, PHASES, PHASE_WANN, PROCESSES_BY_RING, PROCESS_LABEL, vesselById, type Channel, type Law } from "../magic/index.ts";
import { imGefaess } from "../magic/grammar/vessels.ts";
import { BALANCE } from "./balance.ts";
import { gesetzeImRing, sinneImSpiel } from "./entdeckung.ts";
import { factRing } from "./knowledge.ts";
import type { RunState } from "./run.ts";

export type NieProbiert = { readonly umstaende: readonly string[]; readonly paare: readonly (readonly [Channel, Channel])[] };

/** Hours, vessels, preparations and flames no brew has used yet, and senses that never met in one vessel. */
export function nieProbiert(s: RunState): NieProbiert {
  const st = s.facts.flatMap((f) => f.exp.steps);
  const umstaende = [
    ...PHASES.filter((p) => !s.facts.some((f) => f.exp.cond.phase === p)).map((p) => PHASE_WANN[p]),
    ...s.vessels.filter((v) => !s.facts.some((f) => f.exp.vessel === v)).map((v) => { const x = imGefaess(vesselById(v).name); return x.charAt(0).toLowerCase() + x.slice(1); }),
    ...PROCESSES_BY_RING[Math.min(s.ring, PROCESSES_BY_RING.length - 1)]!.filter((p) => p !== "none" && !st.some((x) => x.process === p)).map((p) => PROCESS_LABEL[p]),
    ...(s.ring >= 1 ? (["low", "high"] as const).filter((x) => !s.facts.some((f) => f.exp.heat === x)).map((x) => `auf ${HEAT_AUF[x]}`) : []),
  ];
  const wach = s.world.axes.filter((a) => a.channel && !a.hidden && a.wakesAtRing <= s.ring).map((a) => a.channel!);
  const getroffen = s.facts.map((f) => sinneImSpiel(s, f));
  const paare = wach.flatMap((a, i) => wach.slice(i + 1).map((b) => [a, b] as const)).filter(([a, b]) => !getroffen.some((c) => c.includes(a) && c.includes(b)));
  return { umstaende, paare };
}

const AHNUNG: Readonly<Record<string, string>> = {
  threshold: "Wird ein Sinn sehr stark, bringt er etwas mit, das niemand hineingetan hat.",
  opposition: "Zwei Sinne vertragen sich nicht. Bring sie im selben Gefäß zusammen.",
  resonance: "Zwei Sinne treiben einander an. Bring sie im selben Gefäß zusammen.",
  dominance: "In einem Gebräu mit mehreren Sinnen geht einer verloren.",
  transmutation: "Eine bestimmte Sorte Zutat macht aus einem Sinn einen anderen.",
  mirror: "Ein Sinn hat eine seiner beiden Seiten verloren.",
  timeGate: "Manches wirkt nur zu seiner Stunde. Brau dasselbe zu einer anderen Tageszeit.",
  timeShift: "Eine Tageszeit legt etwas dazu. Brau dasselbe zu einer anderen Tageszeit.",
  vesselMute: "Ein Gefäß verschluckt etwas. Brau dasselbe in einem anderen Gefäß.",
  vesselAmplify: "Ein Gefäß macht etwas stärker. Brau dasselbe in einem anderen Gefäß.",
  heatLaw: "Eine Flamme verändert etwas. Brau dasselbe mit und ohne Feuer.",
  weatherLaw: "Das Wetter mischt sich ein.",
  moonLaw: "Der Mond mischt sich ein.",
  catalyst: "Eine bestimmte Sorte Zutat macht einen Sinn stärker, sobald sie dabei ist.",
  inhibitor: "Eine bestimmte Sorte Zutat erstickt einen Sinn, sobald sie dabei ist.",
  processInvert: "Eine Zubereitung dreht etwas um. Vergleich eine Zutat roh und zubereitet.",
  processShift: "Eine Zubereitung macht aus einem Sinn einen anderen. Vergleich eine Zutat roh und zubereitet.",
  processAmplify: "Eine Zubereitung macht eine bestimmte Sorte Zutat stärker. Vergleich roh und zubereitet.",
  doseCeiling: "Bei einer bestimmten Sorte Zutat ist mehr nicht mehr. Vergleich einen Löffel mit dreien.",
  firstSetsAspect: "Die Reihenfolge zählt. Brau dasselbe andersherum.",
  lastSeals: "Die Reihenfolge zählt. Brau dasselbe andersherum.",
  crowding: "Zu viele Zutaten stehen einander im Weg.",
  taboo: "Zwei Sorten Zutaten darf man nie zusammenbringen. Eine Probe warnt, bevor etwas platzt.",
  volatilePair: "Zwei Sinne sprengen zusammen das Gefäß, wenn sie gegeneinander ziehen.",
  fogCall: "Etwas lockt den Nebel an, wenn es dunkel wird.",
};
export const ahnungText = (l: Pick<Law, "template">): string => AHNUNG[l.template] ?? "Hier wirkt noch etwas, das du nicht kennst.";

/** Hunches about laws of this ring that are not in the codex: one more for every few findings made there. */
export function ahnungen(s: RunState, ring: number): string[] {
  const n = s.facts.filter((f) => factRing(s.world, f) === ring).length;
  return [...new Set(gesetzeImRing(s, ring).slice(0, Math.floor(n / BALANCE.entdeckung.ahnungAb)).filter((l) => !s.codex.includes(l.id)).map(ahnungText))];
}
