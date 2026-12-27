// The seam between the game and co-op. Solo: HAELFTE is 0 and partner() is null, so every use below falls away.
// Co-op (docs/KOOP.md): the page ?koop is only a frame around two same-origin iframes (?haelfte=1 and 2). Each half is
// the normal game page with its own windows and camera; both work on the one RunState that half 1 owns.
import type { App, Game } from "../ui/app.ts";
import type { Runde } from "../combat/zuzweit.ts";
import type { WeltSzene } from "../world/szene.ts";
import { TASTENNAMEN, type Spieler, type Tat } from "./tasten.ts";

export type Seite = {
  readonly n: Spieler;
  readonly g: Game;
  readonly app: App;
  szene(): WeltSzene | null;
  tat(t: Tat, an: boolean, wieder: boolean): void;
  /** A key without a shared meaning (N, Q, I …), pressed while the other half had the browser's focus. */
  taste(e: KeyboardEvent): void;
  /** A fight or a page with numbered answers is open here, and one of its digits was pressed. */
  waehltZahl(): boolean;
  zahl(z: string): void;
  /** This player is typing into a text field. */
  schreibt(): boolean;
  /** The field took the browser's focus back; the letter that went astray is put in. */
  schreibe(e: KeyboardEvent): void;
  kaempft(): boolean;
  /** Fighting the boss at a destination. */
  amBoss(): boolean;
  /** The boss fight this player leads, to step into (combat/zuzweit.ts). */
  bossRunde(): Runde | null;
  /** When this player last did something (performance.timeOrigin based), to show gains over the right head. */
  letzteTat: number;
  /** The other player changed the run: draw again. */
  nachziehen(): void;
  neueWelt(): void;
};
export type Schale = {
  readonly seiten: Partial<Record<Spieler, Seite>>;
  bereit(s: Seite): void;
  /** Every key press of the page and both halves comes here first. True: handled, the caller stops it. */
  leite(e: KeyboardEvent, haelfte: 0 | Spieler): boolean;
  fokusWeg(): void;
  /** The village event put off for today (ereignis.ts). */
  vertagt?: { id: string; tag: number } | null;
  /** The choice on the page before a new world, while it is open (neue-welt.ts). */
  weltwahl?: Weltwahl | null;
};
/** `seiten`: draws each half's page again. */
export type Weltwahl = { gewaehlt: string[]; stufe: number; readonly seiten: Set<() => void> };

const param = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("haelfte");
export const schale = (): Schale | null => (typeof window === "undefined" ? null : (window.parent as unknown as { koopSchale?: Schale }).koopSchale ?? null);
export const HAELFTE: 0 | Spieler = param && schale() ? (param === "2" ? 2 : 1) : 0;
export const partner = (): Seite | null => (HAELFTE ? schale()?.seiten[HAELFTE === 1 ? 2 : 1] ?? null : null);
export const eigene = (): Seite | null => (HAELFTE ? schale()?.seiten[HAELFTE] ?? null : null);
/** File name of this player's figure (public/art/figuren). */
export const FIGUR = HAELFTE === 2 ? "hueter2" : "hueter";
export const TASTE = TASTENNAMEN[HAELFTE || 1];
/** The guide says "drück E"; in the right half that is Enter. */
export const tastenText = (t: string) => (HAELFTE === 2 ? t.replace(/\bE\b/g, TASTE.ja) : t);
