// Saves: the run as JSON in localStorage (one slot plus an autosave). The world is stored whole, so a save
// survives generator changes (MAGIC.md 13.1: freeze worlds as data).
import { SAVE_VERSION, type RunState } from "./run.ts";

const KEY = "letzte-werkstatt:spielstand";
/** The run as it was at the last dawn, and a save that could not be read (kept, never overwritten by a new world). */
const MORGEN = `${KEY}:morgen`, DEFEKT = `${KEY}:defekt`;

let zu = false;
/** From now on this window saves nothing (it broke, or the run goes on in another one). */
export const nichtMehrSpeichern = (): void => { zu = true; };

/** False when the browser refuses (storage full or blocked): the game goes on, the caller says so. */
export function saveRun(s: RunState, storage?: Pick<Storage, "setItem">): boolean {
  if (zu && !storage) return true;
  try {
    (storage ?? localStorage).setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

/** The save, or if it cannot be read the one of the last dawn. */
export const loadRun = (storage: Pick<Storage, "getItem"> = localStorage): RunState | null => lies(storage, KEY) ?? (hat(storage, KEY) ? lies(storage, MORGEN) : null);

const hat = (storage: Pick<Storage, "getItem">, key: string): boolean => { try { return !!storage.getItem(key); } catch { return false; } };

function lies(storage: Pick<Storage, "getItem">, key: string): RunState | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const s = JSON.parse(raw) as RunState & { saveVersion: number };
    // Version 3 -> 4: processing stations (processed ingredients, buried things)
    if (s.saveVersion === 3) Object.assign(s, { saveVersion: 4, processed: {}, pending: [] });
    // Version 4 -> 5: recipe book
    if (s.saveVersion === 4) Object.assign(s, { saveVersion: 5, recipes: [] });
    return s.saveVersion === SAVE_VERSION ? s : null;
  } catch {
    return null;
  }
}

export function clearRun(storage: Pick<Storage, "removeItem"> = localStorage): void {
  storage.removeItem(KEY);
  storage.removeItem(MORGEN);
}

/** Keeps a second copy at dawn: the way back when the save itself stops the game (ui/startfehler.ts). */
export function sichereMorgen(s: RunState, storage: Pick<Storage, "setItem" | "removeItem"> = localStorage): void {
  // No room for two: the save itself matters more
  try { storage.setItem(MORGEN, JSON.stringify(s)); } catch { try { storage.removeItem(MORGEN); } catch { /* blocked storage */ } }
}
export const morgenDa = (storage: Pick<Storage, "getItem"> = localStorage): boolean => lies(storage, MORGEN) !== null;

/** Puts the save aside; with `morgen` the copy of the last dawn takes its place. */
export function legeBeiseite(morgen: boolean, storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = localStorage): void {
  const jetzt = storage.getItem(KEY), alt = morgen ? storage.getItem(MORGEN) : null;
  storage.removeItem(KEY);
  storage.removeItem(MORGEN);
  if (alt) storage.setItem(KEY, alt);
  try { if (jetzt) storage.setItem(DEFEKT, jetzt); } catch { /* no room for it */ }
}
/** Something is stored that no version here can read: aside with it, before a new world is saved over it. */
export function unlesbarBeiseite(storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = localStorage): boolean {
  if (!hat(storage, KEY) || lies(storage, KEY)) return false;
  try { legeBeiseite(lies(storage, MORGEN) !== null, storage); } catch { /* blocked storage */ }
  return true;
}
