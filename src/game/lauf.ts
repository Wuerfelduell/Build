// The start of a run with its Umstand and Prüfung, and how far its side goal is. The definitions stand in umstand.ts,
// what lasts beyond the run in chronik.ts. Pure rules on the run state, no DOM.
import { stream } from "../magic/index.ts";
import { stelleAuf } from "./ausbau.ts";
import { BALANCE } from "./balance.ts";
import type { GameContent } from "./content.ts";
import { log, offerRequest, day, type RunState } from "./run.ts";
import { zaehlerOf } from "./statistik.ts";
import { GRENZEN, LAEUFE, PRUEFUNGEN, UMSTAENDE, passenZusammen, plus, umstaendeOf, type LaufWahl, type Umstand } from "./umstand.ts";

/** The circumstances a new world offers: those with the fewest seals first, not the ones of the last run. */
export function anbieten(seed: string, siegelVon: (id: string) => number = () => 0, letzte: readonly string[] = []): string[] {
  const rng = stream(seed, "umstaende");
  const alle = rng.shuffle([...UMSTAENDE]).filter((u) => !letzte.includes(u.id));
  // Two of the least known, and one at random from the rest: a favourite may come back before all are done
  const wenig = alle.map((u) => ({ u, siegel: siegelVon(u.id) })).sort((a, b) => a.siegel - b.siegel).slice(0, LAEUFE.angebot - 1).map((x) => x.u);
  const rest = alle.filter((u) => !wenig.includes(u));
  return [...wenig, ...rest.slice(0, LAEUFE.angebot - wenig.length)].map((u) => u.id);
}

/** A run that waits for the keeper's choice (the page in ui/neue-welt.ts). */
export function wahlOffen(s: RunState, angebot: readonly string[]): void {
  s.lauf = { umstaende: [], stufe: 0, offen: true, angebot };
}

/** Starts the run as chosen. Only for a run in which nothing has happened yet. */
export function beginne(s: RunState, c: GameContent, wahl: Pick<LaufWahl, "umstaende" | "stufe">): void {
  const ids: string[] = [];
  for (const id of wahl.umstaende) if (UMSTAENDE.some((u) => u.id === id) && ids.every((x) => passenZusammen(x, id))) ids.push(id);
  s.lauf = { umstaende: ids, stufe: Math.max(0, Math.min(PRUEFUNGEN.length, Math.floor(wahl.stufe))) };
  const p = (k: Parameters<typeof plus>[1]) => plus(s, k);
  s.coins = Math.max(0, s.coins + p("muenzen"));
  const mat = s.world.materials.filter((m) => m.ring === 0);
  for (const m of mat) {
    const n = s.stock[m.id] ?? 0;
    s.stock[m.id] = Math.max(Math.min(n, GRENZEN.vorrat), n + p("vorrat")) + (m.plant ? p("saat") : 0);
  }
  for (const id of (["beet4", "beet5", "beet6"] as const).slice(0, p("beete"))) stelleAuf(s, id);
  if (p("nebelStart")) {
    s.fog += p("nebelStart");
    // From fog 4 on the outermost house falls: here it stood empty before the keeper came, so nobody is lost in the first night
    s.housesLost = Math.max(s.housesLost, Math.floor(s.fog / BALANCE.fogLevelsPerHouse) - 1);
  }
  for (const v of s.villagers) v.trust = Math.min(100, v.trust + p("vertrauen"));
  const sinne = stream(s.seed, "geerbte-instrumente").shuffle(s.world.axes.filter((a) => !a.hidden && a.wakesAtRing === 0).flatMap((a) => (a.channel ? [a.channel] : [])));
  for (const ch of sinne.filter((x) => !s.instruments.includes(x)).slice(0, p("instrumente"))) s.instruments.push(ch);
  const licht = s.lamps.find((l) => l.fuel.name === "Des Meisters Licht");
  if (licht) licht.nightsLeft += p("meisterNaechte");
  for (let i = 0; i < p("anliegenStart"); i++) offerRequest(s, c);
  for (const u of umstaendeOf(s)) log(s, `${u.name}. ${u.text}`, "voice");
  if (s.lauf.stufe) log(s, `Prüfung ${s.lauf.stufe}: ${PRUEFUNGEN.slice(0, s.lauf.stufe).map((x) => x.name).join(", ")}.`, "fog");
}

/** How far a side goal is. A goal with a last day counts only until then; what was reached stays reached (s.ziele). */
export function zielStand(s: RunState, u: Umstand): { zahl: number; ziel: number; fertig: boolean; vorbei: boolean } {
  const z = zaehlerOf(s), a = u.ziel;
  const zahl = {
    ernten: z.ernten, laternen: z.lampsLit, blueten: z.blueten, gesetze: s.codex.length, zungen: z.tonguesDriven, verkauft: z.verkauft,
    anliegen: s.requests.filter((r) => r.status === "done").length, klar: Number(s.fog === 0), gebraue: (z.brews ?? 0) + (z.probes ?? 0), wege: z.journeys,
    geheimnisse: (s.secretsKnown ?? []).length, vorhersagen: z.vorhersagen,
  }[a.art] ?? 0;
  const da = !!s.ziele?.includes(u.id), vorbei = !da && a.bis !== undefined && day(s) > a.bis;
  return { zahl: da ? a.n : vorbei ? 0 : Math.min(zahl, a.n), ziel: a.n, fertig: da || (!vorbei && zahl >= a.n), vorbei };
}
