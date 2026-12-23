import { describe, expect, it } from "vitest";
import { DAUER, dauerVon, naechste } from "../src/ui/meldungen.ts";

const win = { text: "Am Wegrand: Torf.", kind: "win" } as const, lehre = { text: "Lehrbuch: Ein Topf trägt acht.", kind: "win" } as const, fog = { text: "Etwas horcht.", kind: "fog" } as const;

describe("Meldungen am Rand", () => {
  it("wartet, wenn kein Platz ist, statt andere ungelesen zu verdrängen", () => {
    expect(naechste([win], [win, win, win], 3)).toBe(-1);
    expect(naechste([win], [win, win], 3)).toBe(0);
  });
  it("lässt Eiliges sofort vor", () => {
    expect(naechste([win, lehre, fog], [win, win, win], 3)).toBe(2);
  });
  it("lässt Eiliges warten, solange überall Eiliges steht", () => {
    expect(naechste([win, fog], [fog, fog, fog], 3)).toBe(-1);
    expect(naechste([win, fog], [fog, win, fog], 3)).toBe(1);
    expect(naechste([fog], [fog, fog], 3)).toBe(0);
  });
  it("zeigt Seiten des Lehrbuchs einzeln und nach allem anderen", () => {
    expect(naechste([lehre, win], [], 3)).toBe(1);
    expect(naechste([lehre], [lehre], 3)).toBe(-1);
    expect(naechste([lehre], [win], 3)).toBe(0);
    expect(naechste([lehre], [], 3, true)).toBe(-1);
  });
  it("lässt über einem offenen Buch nur, was dort gerade passiert ist, und Eiliges", () => {
    expect(naechste([win], [], 3, true)).toBe(-1);
    expect(naechste([win, { ...win, imBuch: true }], [], 3, true)).toBe(1);
    expect(naechste([win, fog], [], 3, true)).toBe(1);
  });
  it("steht so lange, wie man zum Lesen braucht", () => {
    expect(dauerVon("Kurz.")).toBe(DAUER.min);
    expect(dauerVon("x".repeat(120))).toBeGreaterThan(8000);
    expect(dauerVon("x".repeat(900))).toBe(DAUER.max);
  });
});
