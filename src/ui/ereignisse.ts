// The screens that come up by themselves: the morning report, the loss, the epilogue. In co-op each half shows its own.
import { lostScreen, type Game } from "./app.ts";
import { epilogScreen } from "./nebel-ort.ts";
import { morgenBericht } from "./leitfaden.ts";
import { nebelOf } from "../game/nebel.ts";

export class Ereignisse {
  private nachtGezeigt: number;
  private lostShown = false;
  constructor(private g: Game, private blockiert: () => boolean) { this.nachtGezeigt = g.s.nacht?.day ?? 0; }

  neueWelt() { this.lostShown = false; this.nachtGezeigt = 0; }

  /** Morning report once per night, when nothing else is on screen (not during a fight or journey). */
  morgen() {
    const g = this.g;
    if (g.s.nacht && g.s.nacht.day !== this.nachtGezeigt && !g.s.lost && nebelOf(g.s).epilog !== "offen" && !this.blockiert() && !document.querySelector(".seite,.titel,.kampf,.lost")) {
      this.nachtGezeigt = g.s.nacht.day;
      morgenBericht(g, g.s.nacht);
    }
  }

  ende() {
    const g = this.g;
    if (g.s.lost && !this.lostShown) { this.lostShown = true; g.save(); lostScreen(g); }
    if (nebelOf(g.s).epilog === "offen" && !document.querySelector(".lost")) { g.save(); epilogScreen(g); }
  }
}
