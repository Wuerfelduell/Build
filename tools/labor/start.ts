// Der Anfang eines Laufs mit seinem Umstand und seiner Prüfung, für den kalten Start und das Startabbild gleich.
import { BALANCE } from "../../src/game/balance.ts";
import type { GameContent } from "../../src/game/content.ts";
import { beginne } from "../../src/game/lauf.ts";
import { newRun, type RunState } from "../../src/game/run.ts";
import type { World } from "../../src/magic/types.ts";
import type { Fall } from "./typen.ts";

export function starte(world: World, c: GameContent, fall: Fall = {}): RunState {
  // Übung zählt das Spiel von selbst. Auslassen kann man sie nur, wenn sie nie voll wird.
  if (fall.ohne?.includes("uebung")) Reflect.set(BALANCE.kunst, "uebungAb", [Infinity, Infinity, Infinity]);
  const s = newRun(world.seed, c, { world });
  if (fall.umstaende?.length || fall.stufe) beginne(s, c, { umstaende: fall.umstaende ?? [], stufe: fall.stufe ?? 0 });
  return s;
}
