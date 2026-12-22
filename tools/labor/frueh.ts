// Wird im optionalen Startabbild VOR den Spielmodulen geladen. Jeder
// schon beim Laden oder Vorwärmen gelesene Wert braucht einen Kaltstart.
import { felder } from "./stellen.ts";

const alle = felder();
const gelesen = new Set<string>();
for (const [pfad, f] of alle) {
  Object.defineProperty(f.objekt, f.key, {
    configurable: true, enumerable: true, get() { gelesen.add(pfad); return f.wert; },
  });
}

export function fertig() {
  for (const f of alle.values()) {
    Object.defineProperty(f.objekt, f.key, { value: f.wert, configurable: true, enumerable: true, writable: true });
  }
  return [...gelesen];
}
