// People who vanish because nobody helped in time: a missed request whose text says so (ifIgnored.gone) is true in the
// village. Nothing a story needs is ever lost for good: whoever is still needed comes back after some nights.
// Switch and numbers: BALANCE.fort. Text: content/nebel/nebel.json "zurueck".
import NEBEL_TEXTE from "../../content/nebel/nebel.json" with { type: "json" };
import type { Request } from "../dorf/schema.ts";
import { stream } from "../magic/index.ts";
import { BALANCE } from "./balance.ts";
import type { GameContent } from "./content.ts";
import { SEITEN } from "./geschichte.ts";
import { fadenBraucht } from "./gespraech.ts";
import { day, log, villagerOf, type RunState } from "./run.ts";

/** Is anything left that only this person can give: a story part, a secret of an open thread, a page of the old master? */
export function gebraucht(s: RunState, c: GameContent, id: string): boolean {
  const kette = new Set(c.requests.flatMap((r) => r.after ?? []));
  const offen = (r: Request) => { const ar = s.requests.find((x) => x.request === r.id); return !ar || ar.status === "open"; };
  return fadenBraucht(s, id) || SEITEN.some((p) => p.fund === id && !(s.geschichte?.seiten ?? []).includes(p.id))
    || c.requests.some((r) => offen(r) && (r.reveals?.some((x) => x.villager === id)
      || ((r.after?.length || r.reveals?.length || kette.has(r.id)) && r.askers.villagers?.includes(id))));
}

/** Vanished, but on the way back. */
export const kehrtZurueck = (s: RunState, id: string): boolean => typeof s.villagers.find((x) => x.id === id)?.fort?.bis === "number";

/** The people a missed request takes with it. Returns their names for the morning report. */
export function verschwinden(s: RunState, c: GameContent, r: Request): string[] {
  const F = BALANCE.fort, d = day(s);
  if (!F.an) return [];
  return (r.ifIgnored.gone ?? []).flatMap((id) => {
    const vs = s.villagers.find((x) => x.id === id), v = villagerOf(c, id);
    if (!vs || !v || vs.lost) return [];
    const da = s.villagers.filter((x) => !x.lost).length;
    const bis = gebraucht(s, c, id) || da <= F.mindestens ? d + F.naechte : null;
    vs.lost = true;
    vs.fort = { seit: d, bis };
    if (s.ruf?.villager === id) delete s.ruf;
    // What they asked for waits with them, or ends without blame: the keeper cannot deliver to someone who is not there
    for (const x of s.requests) {
      if (x.villager !== id || x.status !== "open") continue;
      if (bis === null) x.status = "expired";
      else if (x.deadline !== null && x.deadline >= d) x.deadline += F.naechte;
    }
    return [v.name];
  });
}

/** At dawn: whose nights in the fog are over stands at the gate again. */
export function heimkehr(s: RunState, c: GameContent): void {
  for (const vs of s.villagers) {
    if (!vs.fort || vs.fort.bis === null || (BALANCE.fort.an && vs.fort.bis > day(s))) continue;
    delete vs.fort;
    vs.lost = false;
    vs.heim = day(s);
    const name = (villagerOf(c, vs.id)?.name ?? "Jemand").split(" ")[0]!;
    log(s, stream(s.seed, `heimkehr-${vs.id}-${day(s)}`).pick(NEBEL_TEXTE.zurueck as string[]).replaceAll("{Name}", name), "voice");
  }
}
