// Co-op for two (docs/KOOP.md): who a key belongs to, how held keys repeat, how the selection moves, and that the
// second half works on the first one's run.
import { describe, expect, it } from "vitest";
import { Halter, naechstes, padSpieler, padTaten, tatVon, zahlVon, type Kasten, type Tat } from "../src/koop/tasten.ts";
import { spielTeilen } from "../src/koop/teilen.ts";
import type { Game } from "../src/ui/app.ts";

describe("Tasten", () => {
  it("teilt eine Tastatur nach der Lage der Tasten", () => {
    expect(tatVon("KeyW")).toEqual({ n: 1, tat: "hoch" });
    expect(tatVon("KeyE")).toEqual({ n: 1, tat: "ja" });
    expect(tatVon("ArrowUp")).toEqual({ n: 2, tat: "hoch" });
    expect(tatVon("Enter")).toEqual({ n: 2, tat: "ja" });
    expect(tatVon("Slash")).toEqual({ n: 2, tat: "parade" });
    expect(tatVon("Space")).toEqual({ n: 1, tat: "ja" });
    expect(tatVon("Space", true)).toEqual({ n: 1, tat: "pause" });
    expect(tatVon("KeyN")).toBeNull();
  });
  it("gibt Ziffern der Person, die etwas zu wählen hat", () => {
    const nur = (...wer: number[]) => (n: number) => wer.includes(n);
    expect(zahlVon("Digit2", nur(1))).toEqual({ n: 1, zahl: "2" });
    expect(zahlVon("Digit2", nur(2))).toEqual({ n: 2, zahl: "2" });
    expect(zahlVon("Digit4", nur(1, 2))).toEqual({ n: 1, zahl: "4" });
    expect(zahlVon("Numpad4", nur(1, 2))).toEqual({ n: 2, zahl: "4" });
    expect(zahlVon("Digit2", nur())).toBeNull();
    expect(zahlVon("Numpad0", nur(1, 2))).toBeNull();
  });
  it("gibt ein Gamepad der zweiten Person, zwei Gamepads jeder ihres", () => {
    expect(padSpieler(0, [0])).toBe(2);
    expect(padSpieler(1, [1, 3])).toBe(1);
    expect(padSpieler(3, [1, 3])).toBe(2);
  });
  it("liest Stick und Steuerkreuz gleich", () => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
    expect([...padTaten({ buttons, axes: [-1, 0.2] })]).toEqual(["links"]);
    buttons[14] = { pressed: true }; buttons[0] = { pressed: true };
    expect([...padTaten({ buttons, axes: [0, 0] })]).toEqual(["links", "ja"]);
  });
});

describe("Halter", () => {
  const neu = () => { const log: string[] = []; return { log, h: new Halter((n, t, an, w) => log.push(`${n}${t}${an ? "+" : "-"}${w ? "w" : ""}`)) }; };
  it("wiederholt gehaltene Richtungen, aber keine Knöpfe", () => {
    const { log, h } = neu();
    h.druck(1, "hoch", "t:KeyW", 0); h.druck(2, "ja", "t:Enter", 0);
    h.takt(379); expect(log).toEqual(["1hoch+", "2ja+"]);
    h.takt(380); h.takt(400); h.takt(511);
    expect(log.slice(2)).toEqual(["1hoch+w", "1hoch+w"]);
  });
  it("lässt erst los, wenn keine Quelle mehr drückt", () => {
    const { log, h } = neu();
    h.druck(2, "links", "t:ArrowLeft", 0); h.druck(2, "links", "p0:2", 5);
    h.loslassen(2, "links", "t:ArrowLeft"); expect(log).toEqual(["2links+"]);
    h.allesLos("p0"); expect(log).toEqual(["2links+", "2links-"]);
  });
  it("lässt bei Fokusverlust nur die Tasten los", () => {
    const { log, h } = neu();
    h.druck(1, "links", "t:KeyA", 0); h.druck(2, "rechts", "p0:2", 0);
    h.allesLos("t:"); expect(log).toEqual(["1links+", "2rechts+", "1links-"]);
  });
});

describe("Auswahl im Fenster", () => {
  const k = (left: number, top: number, w = 40, h = 20): Kasten => ({ left, top, right: left + w, bottom: top + h });
  // 0 1 2 / 3 4 / 5 (wide)
  const gitter = [k(0, 0), k(50, 0), k(100, 0), k(0, 30), k(50, 30), k(0, 60, 140)];
  const geh = (von: number, ...wege: Extract<Tat, "hoch" | "runter" | "links" | "rechts">[]) => wege.reduce((i, w) => { const n = naechstes(gitter, i, w); return n < 0 ? i : n; }, von);
  it("geht durch ein Gitter wie erwartet", () => {
    expect(geh(0, "rechts")).toBe(1);
    expect(geh(1, "runter")).toBe(4);
    expect(geh(4, "runter")).toBe(5);
    expect(geh(5, "hoch")).toBe(3);
    expect(geh(2, "rechts")).toBe(2);
    expect(geh(4, "rechts")).toBe(4);
  });
  it("erreicht von oben jede Zeile", () => { expect(geh(2, "runter", "runter")).toBe(5); });
});

describe("Geteilter Lauf", () => {
  it("teilt Lauf, Zeit und Pause, aber nicht den Ort", () => {
    const host = { s: { coins: 3 }, c: {}, known: [], where: "werkstatt", paused: false, halte: 0, speed: 1, save() {}, debugAdvance() {}, newRun() { host.s = { coins: 0 } as never; } } as unknown as Game;
    const nichts = () => {};
    const zwei = spielTeilen(host, { toast: nichts, onJourney: nichts, move: nichts, use: nichts });
    zwei.s.coins += 2; zwei.paused = true; zwei.halte++; zwei.speed = 4; zwei.known = ["x"];
    expect([host.s.coins, host.paused, host.halte, host.speed, host.known]).toEqual([5, true, 1, 4, ["x"]]);
    expect([zwei.where, host.where]).toEqual(["dorf", "werkstatt"]);
    zwei.newRun();
    expect(zwei.s).toBe(host.s);
    expect(zwei.s.coins).toBe(0);
  });
});
