// The painted ground: same picture for the same seed, a partial repaint fits the whole, and the painted path is honest
// about where one may walk (a step beside it is a fight).
import { describe, expect, it } from "vitest";
import { maleBoden } from "../src/world/boden.ts";
import { pfadAbstand } from "../src/world/kunst-wahl.ts";
import { T, makeLetzthof, makePfad, tileAt } from "../src/world/karte.ts";

describe("Gemalter Boden", () => {
  it("ein neu gemalter Ausschnitt passt genau ins ganze Bild", () => {
    for (const [k, opt] of [[makeLetzthof("PROBE-1", 12, 4), { salt: 5, wetter: "nass" as const }], [makePfad("P", 1, "gather"), { salt: 5, ring: 1 }]] as const) {
      const ganz = new Uint32Array(maleBoden(k, opt).data.buffer), t = maleBoden(k, opt, { x: 6, y: 9, w: 5, h: 4 }), teil = new Uint32Array(t.data.buffer);
      let anders = 0;
      for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if (teil[y * t.w + x] !== ganz[(y + t.y) * k.w * 16 + x + t.x]) anders++;
      expect(anders).toBe(0);
    }
  });
  it("jede Stelle ist deckend gemalt", () => {
    const f = maleBoden(makePfad("P", 4, "gather"), { salt: 1, ring: 4 });
    for (let i = 3; i < f.data.length; i += 4) if (f.data[i] !== 255) throw new Error(`durchsichtig bei ${i}`);
  });
  it("der Abstand zum Pfad ist auf dem Pfad null und daneben mindestens eins", () => {
    const k = makePfad("P", 2, "gather"), d = pfadAbstand(k);
    k.tiles.forEach((_, i) => { const t = tileAt(k, i % k.w, Math.floor(i / k.w)); if (t === T.pfad || t === T.ziel) expect(d[i]).toBe(0); else expect(d[i]).toBeGreaterThanOrEqual(1); });
  });
});
