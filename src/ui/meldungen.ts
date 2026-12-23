// The messages at the edge of the screen (#toast). At most three stand there (two on a phone); the others wait their turn
// instead of pushing each other out unread. Only what is urgent goes first. While a page or a fight lies over the world,
// nobody can read them, so their time stands still.
import type { LogEntry } from "../game/run.ts";

type Art = LogEntry["kind"];
/** imBuch: raised while a book or station was open, so it answers what the player just did there. */
type Meldung = { text: string; kind: Art; imBuch?: boolean };

/** How long a message stands (ms): by its length, within these limits. */
export const DAUER = { min: 4500, max: 11000, sockel: 1800, jeZeichen: 55 } as const;
export const dauerVon = (text: string): number => Math.max(DAUER.min, Math.min(DAUER.max, DAUER.sockel + text.length * DAUER.jeZeichen));
/** More than this share of its time left: nobody has read it yet. */
const UNGELESEN = 0.6;
/** A page of the textbook: worth reading, never urgent. Only one at a time. */
const lehre = (m: Meldung) => m.text.startsWith("Lehrbuch: ");
const eilig = (m: Meldung) => m.kind === "danger" || m.kind === "fog";

/** Which waiting message comes next, given what stands there now. -1: none may come yet. */
export function naechste(warten: readonly Meldung[], da: readonly Meldung[], platz: number, buchOffen = false): number {
  const eil = warten.findIndex(eilig);
  // Urgent news takes the place of ordinary news, never that of other urgent news still being read
  if (eil >= 0 && (da.length < platz || !da.every(eilig))) return eil;
  if (da.length >= platz) return -1;
  const sonst = warten.findIndex((m) => !lehre(m) && (!buchOffen || m.imBuch));
  return sonst >= 0 ? sonst : buchOffen || da.some(lehre) ? -1 : warten.findIndex(lehre);
}

export class Meldungen {
  private warten: Meldung[] = [];
  private da: (Meldung & { el: HTMLElement; rest: number })[] = [];
  private zuletzt = performance.now();

  constructor(private box: HTMLElement) { setInterval(() => this.tick(), 200); }

  zeige(text: string, kind: Art = "info") {
    if ([...this.da, ...this.warten].some((m) => m.text === text)) return;
    this.warten.push({ text, kind, imBuch: this.buchOffen() });
    this.nachruecken();
  }
  /** A new world: what the old one still had to say is gone. */
  leere() {
    this.warten = [];
    for (const m of this.da) m.el.remove();
    this.da = [];
  }

  private buchOffen() { return document.getElementById("panel")?.hidden === false; }
  private verdeckt() { return document.hidden || !!document.querySelector(".seite,.kampf,.titel,.lost"); }
  private tick() {
    const jetzt = performance.now(), dt = Math.min(1000, jetzt - this.zuletzt);
    this.zuletzt = jetzt;
    if (this.verdeckt()) return;
    for (const m of this.da) if ((m.rest -= dt) <= 0) m.el.remove();
    this.da = this.da.filter((m) => m.el.isConnected);
    this.nachruecken();
  }
  private nachruecken() {
    const platz = matchMedia("(max-width:799px),(max-height:500px)").matches ? 2 : 3;
    // An open book or station needs the room itself: lessons and older news come once it is closed
    const buch = this.buchOffen();
    for (let i = naechste(this.warten, this.da, platz, buch); i >= 0; i = naechste(this.warten, this.da, platz, buch)) {
      const [m] = this.warten.splice(i, 1);
      while (this.da.length >= platz) {
        const [weg] = this.da.splice(Math.max(0, this.da.findIndex((x) => !eilig(x))), 1);
        weg!.el.remove();
        // Pushed out before anyone could read it: it comes again
        if (weg!.rest > dauerVon(weg!.text) * UNGELESEN) this.warten.unshift({ text: weg!.text, kind: weg!.kind, imBuch: weg!.imBuch });
      }
      const el = this.zeichne(m!);
      this.da.push({ ...m!, el, rest: dauerVon(m!.text) });
      this.box.append(el);
    }
  }
  private zeichne({ text, kind }: Meldung): HTMLElement {
    const d = document.createElement("div");
    d.textContent = text;
    d.dataset.kind = kind;
    // Codex event signs (public/art/effekte/ereignis_*): what kind of news this is, four frames cycling in CSS
    const ereignis = ({ win: "erkenntnis", fog: "nebelstoss", danger: "verlust" } as Record<string, string>)[kind];
    if (ereignis) {
      const span = document.createElement("span");
      span.className = "ereignis-anim";
      for (let i = 1; i <= 4; i++) {
        const img = document.createElement("img");
        img.src = `${import.meta.env.BASE_URL}art/effekte/ereignis_${ereignis}_0${i}.png`;
        img.alt = "";
        span.append(img);
      }
      d.prepend(span);
    }
    return d;
  }
}
