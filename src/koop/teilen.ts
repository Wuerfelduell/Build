import type { Game } from "../ui/app.ts";
import { partner } from "./partner.ts";

/** Half 2's game: its own place in the world and its own notes on screen, everything else is half 1's. */
export function spielTeilen(host: Game, eigen: Pick<Game, "toast" | "onJourney" | "move" | "use">): Game {
  return {
    ...eigen,
    where: "dorf",
    get s() { return host.s; }, set s(x) { host.s = x; },
    get c() { return host.c; },
    get known() { return host.known; }, set known(x) { host.known = x; },
    get paused() { return host.paused; }, set paused(x) { host.paused = x; },
    get halte() { return host.halte; }, set halte(x) { host.halte = x; },
    get speed() { return host.speed; }, set speed(x) { host.speed = x; },
    save: () => { host.save(); partner()?.nachziehen(); },
    debugAdvance: (sek) => host.debugAdvance(sek),
    newRun: () => host.newRun(),
  };
}
