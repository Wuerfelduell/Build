// Who pressed what: the split of one keyboard (and up to two gamepads) between two players. Pure, no DOM.
export type Spieler = 1 | 2;
export type Richtungstat = "hoch" | "runter" | "links" | "rechts";
/** What a player wants, whatever the key: the half of the screen decides what it means there (seite.ts). */
export type Tat = Richtungstat | "ja" | "zurueck" | "parade" | "buchVor" | "buchNach" | "pause";
export const RICHTUNGEN: readonly Richtungstat[] = ["hoch", "runter", "links", "rechts"];

/** By position (KeyboardEvent.code), so QWERTZ and QWERTY sit the same. Player 2's "-" is the key left of right Shift. */
const TASTEN: Record<string, readonly [Spieler, Tat]> = {
  KeyW: [1, "hoch"], KeyS: [1, "runter"], KeyA: [1, "links"], KeyD: [1, "rechts"],
  KeyE: [1, "ja"], Space: [1, "ja"], Escape: [1, "zurueck"], KeyF: [1, "parade"],
  ArrowUp: [2, "hoch"], ArrowDown: [2, "runter"], ArrowLeft: [2, "links"], ArrowRight: [2, "rechts"],
  Enter: [2, "ja"], NumpadEnter: [2, "ja"], Numpad0: [2, "ja"], Backspace: [2, "zurueck"],
  Slash: [2, "parade"], NumpadDecimal: [2, "parade"], Period: [2, "buchVor"], Comma: [2, "buchNach"],
};

export function tatVon(code: string, umschalt = false): { n: Spieler; tat: Tat } | null {
  if (code === "Space" && umschalt) return { n: 1, tat: "pause" };
  const t = TASTEN[code];
  return t ? { n: t[0], tat: t[1] } : null;
}

/**
 * The digits (moves and bottles in a fight, answers on a page) go to whoever has something to choose. With both choosing,
 * the row above the letters is player 1's and the number pad player 2's.
 */
export function zahlVon(code: string, waehlt: (n: Spieler) => boolean): { n: Spieler; zahl: string } | null {
  const m = /^(Digit|Numpad)([1-9])$/.exec(code);
  if (!m) return null;
  const [zuerst, dann]: [Spieler, Spieler] = m[1] === "Digit" ? [1, 2] : [2, 1];
  const n = waehlt(zuerst) ? zuerst : waehlt(dann) ? dann : null;
  return n && { n, zahl: m[2]! };
}

/** While player 1 writes a note, the letters belong to the text; player 2 keeps these. */
export const BEIM_SCHREIBEN_FREI = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "NumpadEnter"]);

/** Key names shown on screen, per player. */
export const TASTENNAMEN: Record<Spieler, { ja: string; schlag: string; parade: string; zurueck: string }> = {
  1: { ja: "E", schlag: "Leertaste", parade: "F", zurueck: "Esc" },
  2: { ja: "Enter", schlag: "Enter", parade: "-", zurueck: "Rück" },
};

/** One gamepad belongs to player 2 (player 1 stays on the keyboard); with two, the first is player 1's (Nebelakten's rule). */
export function padSpieler(index: number, alle: readonly number[]): Spieler {
  return alle.length < 2 || index !== Math.min(...alle) ? 2 : 1;
}

type PadLage = { buttons: readonly { pressed: boolean }[]; axes: readonly number[] };
const TOT = 0.5;
/** What a pad (standard layout) holds down right now. */
export function padTaten(p: PadLage): Set<Tat> {
  const b = (i: number) => !!p.buttons[i]?.pressed, ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
  const an: [Tat, boolean][] = [
    ["hoch", b(12) || ay < -TOT], ["runter", b(13) || ay > TOT], ["links", b(14) || ax < -TOT], ["rechts", b(15) || ax > TOT],
    ["ja", b(0)], ["zurueck", b(1)], ["parade", b(2)], ["buchNach", b(4)], ["buchVor", b(5) || b(3)], ["pause", b(9)],
  ];
  return new Set(an.filter(([, x]) => x).map(([t]) => t));
}

/** Held directions repeat in windows: first after 380 ms, then every 130 ms. */
export class Halter {
  private seit = new Map<string, number>();
  constructor(private los: (n: Spieler, tat: Tat, an: boolean, wieder: boolean) => void) {}
  /** `quelle` keeps a key and a pad button for the same action apart. */
  private quellen = new Map<string, Set<string>>();
  druck(n: Spieler, tat: Tat, quelle: string, jetzt: number) {
    const k = `${n}:${tat}`, q = this.quellen.get(k) ?? new Set();
    this.quellen.set(k, q);
    if (q.has(quelle)) return;
    q.add(quelle);
    if (q.size > 1) return;
    this.seit.set(k, jetzt + 380);
    this.los(n, tat, true, false);
  }
  loslassen(n: Spieler, tat: Tat, quelle: string) {
    const k = `${n}:${tat}`, q = this.quellen.get(k);
    if (!q?.delete(quelle) || q.size) return;
    this.seit.delete(k);
    this.los(n, tat, false, false);
  }
  allesLos(vorsatz = "") {
    for (const [k, q] of [...this.quellen]) {
      const [n, tat] = k.split(":") as [string, Tat];
      for (const s of [...q]) if (s.startsWith(vorsatz)) this.loslassen(Number(n) as Spieler, tat, s);
    }
  }
  takt(jetzt: number) {
    for (const [k, wann] of this.seit) {
      const [n, tat] = k.split(":") as [string, Tat];
      if (jetzt < wann || !RICHTUNGEN.includes(tat as Richtungstat)) continue;
      this.seit.set(k, jetzt + 130);
      this.los(Number(n) as Spieler, tat, true, true);
    }
  }
}

export type Kasten = { left: number; top: number; right: number; bottom: number };
/** The next control from `von` in a direction: nearest along the way, sideways distance counts more. -1 if none. */
export function naechstes(kaesten: readonly Kasten[], von: number, dir: Richtungstat): number {
  const a = kaesten[von];
  if (!a) return kaesten.length ? 0 : -1;
  const luecke = (lo1: number, hi1: number, lo2: number, hi2: number) => Math.max(0, lo2 - hi1, lo1 - hi2);
  let best = -1, wert = Infinity;
  kaesten.forEach((b, i) => {
    if (i === von) return;
    const quer = dir === "links" || dir === "rechts";
    const mitteA = quer ? (a.left + a.right) / 2 : (a.top + a.bottom) / 2, mitteB = quer ? (b.left + b.right) / 2 : (b.top + b.bottom) / 2;
    const vor = dir === "rechts" || dir === "runter" ? mitteB - mitteA : mitteA - mitteB;
    if (vor <= 2) return;
    const seit = quer ? luecke(a.top, a.bottom, b.top, b.bottom) : luecke(a.left, a.right, b.left, b.right);
    // Sideways only within the same row: left and right never jump to another line
    if (quer && seit > 0) return;
    const schief = quer ? Math.abs((a.top + a.bottom - b.top - b.bottom) / 2) : Math.abs(a.left - b.left);
    const w = vor + seit * 3 + schief * 0.15;
    if (w < wert) { wert = w; best = i; }
  });
  return best;
}
