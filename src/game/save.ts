// Saves: the run as JSON in localStorage (one slot plus an autosave). The world is stored whole, so a save
// survives generator changes (MAGIC.md 13.1: freeze worlds as data).
import { SAVE_VERSION, type RunState } from "./run.ts";

const KEY = "letzte-werkstatt:spielstand";

export function saveRun(s: RunState, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(KEY, JSON.stringify(s));
}

export function loadRun(storage: Pick<Storage, "getItem"> = localStorage): RunState | null {
  try {
    const raw = storage.getItem(KEY);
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
}
