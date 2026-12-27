// Einführung: a keeper's very first run shows things one after the other instead of all at once. Pure, derived from the
// run state (RunState.neuling, set when the run begins), so nothing here needs saving and a reload changes nothing.
// Hidden means "not pointed at yet": every key and every rule works from the first minute, nothing is locked.
import { BALANCE } from "./balance.ts";
import { raetsel } from "./entdeckung.ts";
import { gehoert } from "./gehoert.ts";
import { geschichteOf } from "./geschichte.ts";
import { day, type RunState } from "./run.ts";
import { zaehlerOf } from "./statistik.ts";

/** Still in the first days of the first run? A ring opened in the very first night does not end it at once. */
export const istNeu = (s: RunState): boolean => !!s.neuling && day(s) <= (s.ring === 0 ? BALANCE.einstieg.neulingTage : BALANCE.einstieg.neulingRing);

const laterneBrannte = (s: RunState) => (zaehlerOf(s).lampsLit ?? 0) > 0;
const geholfen = (s: RunState) => s.requests.some((r) => r.status === "done");

export type Buch = "notizbuch" | "anliegen" | "leute" | "blaetter" | "inventar" | "protokoll";

/** The books on the belt: each appears when there is something in it to read. */
export function buecher(s: RunState): ReadonlySet<Buch> {
  if (!istNeu(s)) return new Set<Buch>(["notizbuch", "anliegen", "leute", "blaetter", "inventar", "protokoll"]);
  const da = new Set<Buch>(["inventar"]);
  if (s.facts.length) da.add("notizbuch");
  if (laterneBrannte(s) || day(s) >= 2 || s.requests.some((r) => (r.told ?? 0) > 0 || r.status !== "open")) da.add("anliegen");
  if (geholfen(s) || day(s) >= 2) da.add("leute");
  if (geschichteOf(s).seiten.length) da.add("blaetter");
  if (day(s) >= 2) da.add("protokoll");
  return da;
}

export type NotizSeite = "befunde" | "uebersicht" | "theorien" | "kodex";

/** The notebook's pages: findings first, theories once there is enough to suspect something, the codex with the first theory. */
export function notizSeiten(s: RunState): ReadonlySet<NotizSeite> {
  const da = new Set<NotizSeite>(["befunde", "uebersicht"]);
  const angefangen = s.theories.length > 0 || s.codex.length > 0;
  if (!istNeu(s) || angefangen || s.facts.length >= BALANCE.einstieg.theorienAb || raetsel(s).length > 0 || gehoert(s).length > 0) da.add("theorien");
  if (!istNeu(s) || angefangen) da.add("kodex");
  return da;
}

/** After the first person was helped (or on day 2): the old master's pages, and signs over heads that are no request. */
export const nebensachen = (s: RunState): boolean => !istNeu(s) || geholfen(s) || day(s) >= 2;

/** Weather, moon, the pace of time and tonight's forecast: once a lamp of one's own burns, they mean something. */
export const nachtWichtig = (s: RunState): boolean => !istNeu(s) || laterneBrannte(s) || day(s) >= 2;

/** The bench's extras (a mere probe, what to expect, empty lists): after a few brews. */
export const werkbankGanz = (s: RunState): boolean => !istNeu(s) || s.facts.length >= BALANCE.einstieg.werkbankAb;

/** The very first fight of a first run is still to come: it gets a plain creature (combat/fight.ts). */
export const ersterKampfOffen = (s: RunState): boolean => {
  const z = zaehlerOf(s);
  return !!s.neuling && s.ring <= 1 && !z.fightsWon && !z.fightsFled && !z.fightsLost;
};
