// The screens that come up by themselves: the morning report, an event in the village, the loss, the epilogue. In co-op each half shows its own.
import { lostScreen, type App, type Game } from "./app.ts";
import { epilogScreen } from "./nebel-ort.ts";
import { morgenBericht } from "./morgenbericht.ts";
import { ereignisSeite, ereignisWartet } from "./ereignis.ts";
import { pruefeEreignis } from "../game/ereignisse.ts";
import { nebensachen } from "../game/einfuehrung.ts";
import { nebelOf } from "../game/nebel.ts";
import { HAELFTE, partner } from "../koop/partner.ts";
import { weltWahl } from "./neue-welt.ts";

export class Ereignisse {
  private nachtGezeigt: number;
  private lostShown = false;
  private ruhe = 0;
  constructor(private g: Game, private blockiert: () => boolean) { this.nachtGezeigt = g.s.nacht?.day ?? 0; }

  neueWelt() { this.lostShown = false; this.nachtGezeigt = 0; }

  /** Morning report once per night, when nothing else is on screen (not during a fight or journey). True when it opened. */
  morgen(): boolean {
    const g = this.g;
    if (g.s.nacht && g.s.nacht.day !== this.nachtGezeigt && !g.s.lost && nebelOf(g.s).epilog !== "offen" && !this.blockiert() && !document.querySelector(".seite,.titel,.kampf,.lost")) {
      this.nachtGezeigt = g.s.nacht.day;
      morgenBericht(g, g.s.nacht);
      return true;
    }
    return false;
  }

  /** A new world waits for the choice of its circumstance: both halves see the page in co-op, the first one decides. */
  wahl(app: App) {
    weltWahl(this.g, () => { app.renderHud(); app.render(); });
  }

  /** An event in the village (every two or three days): only at home with empty hands, after a few quiet seconds.
   * In co-op it calls whichever of the two is free first; the other one is told. */
  dorf(dt: number, app: App) {
    const g = this.g;
    if (g.paused || g.halte || g.s.lost || g.s.journey || app.isOpen() || this.blockiert() || document.querySelector(".seite,.titel,.kampf,.lost")) { this.ruhe = 0; return; }
    this.ruhe += dt;
    if (this.ruhe <= 4) return;
    this.ruhe = 0;
    if (nebensachen(g.s)) pruefeEreignis(g.s, g.c);
    if (!ereignisWartet(g)) return;
    ereignisSeite(g, () => { app.renderHud(); app.render(); });
    partner()?.g.toast(`${HAELFTE === 1 ? "Grün" : "Rot"} wird im Dorf gerufen. Solange steht die Zeit.`, "info");
  }

  ende() {
    const g = this.g;
    if (g.s.lost && !this.lostShown) { this.lostShown = true; g.save(); lostScreen(g); }
    if (nebelOf(g.s).epilog === "offen" && !document.querySelector(".lost")) { g.save(); epilogScreen(g); }
  }
}
