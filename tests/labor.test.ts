import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as kampf from "../src/combat/werte.ts";
import * as balance from "../src/game/balance.ts";
import * as nebel from "../src/game/nebel-werte.ts";
import { stufen, verzeichnis } from "../tools/labor/katalog.ts";
import { setzen } from "../tools/labor/stellen.ts";

describe("Stellwerte", () => {
  it("erfasst jede Zahl der drei Module genau einmal, auch in verschachtelten Listen", () => {
    const soll: Record<string, number> = {};
    function sammeln(pfad: string, wert: unknown) {
      if (typeof wert === "number") soll[pfad] = wert;
      else if (wert && typeof wert === "object")
        for (const [k, v] of Object.entries(wert)) sammeln(pfad + "." + k, v);
    }
    for (const modul of [balance, nebel, kampf])
      for (const [k, v] of Object.entries(modul)) sammeln(k.toLowerCase(), v);
    const zahlen = verzeichnis();
    expect(zahlen).toHaveLength(Object.keys(soll).length);
    expect(Object.fromEntries(zahlen.map(z => [z.pfad, z.wert]))).toEqual(soll);
    const basis = zahlen.find(z => z.pfad === "balance.fogBase")!;
    expect(basis.kommentar).toContain("base creep");
    expect(readFileSync(basis.datei, "utf8").split("\n")[basis.zeile - 1]).toContain("fogBase:");
    for (const z of zahlen) {
      const grob = stufen(z, false), fein = stufen(z, true);
      expect(new Set(grob).size, z.pfad).toBe(2);
      expect(new Set(fein).size, z.pfad).toBe(5);
      expect(fein, z.pfad).toEqual(expect.arrayContaining([z.wert, ...grob]));
    }
  });

  it("ändert selbst beim Laden kopierte Konstanten nur im neuen Prozess", () => {
    const tag = balance.BALANCE.daySeconds, dauer = balance.BALANCE.gatherMinutes;
    const anzahl = nebel.NEBEL.lampenFuerRing[2]!, offset = kampf.WINDOW.parry + 1;
    function messen(werte: Record<string, number>) {
      const code = `
        import { setzen } from "./tools/labor/stellen.ts";
        setzen(${JSON.stringify(werte)});
        const { SECONDS_PER_MINUTE } = await import("./src/game/clock.ts");
        const { GATHER_MINUTES } = await import("./src/game/run.ts");
        const { lampenNoetig } = await import("./src/game/nebel.ts");
        const { judgeDefense } = await import("./src/combat/fight.ts");
        console.log(JSON.stringify([SECONDS_PER_MINUTE, GATHER_MINUTES, lampenNoetig(2), judgeDefense("parry", ${offset})]));
      `;
      return JSON.parse(execFileSync(process.execPath, [
        "--no-warnings", "--experimental-transform-types", "--input-type=module", "-e", code,
      ], { encoding: "utf8" }));
    }
    expect(messen({
      "balance.daySeconds": tag * 2, "balance.gatherMinutes": dauer + 1,
      "nebel.lampenFuerRing.2": anzahl + 1, "window.parry": offset,
    })).toEqual([tag * 2 / 1440, dauer + 1, anzahl + 1, "parry"]);
    expect(messen({})).toEqual([tag / 1440, dauer, anzahl, "miss"]);
  });

  it("lehnt unbekannte Pfade, Schalter und gefährliche Teiler vor der ersten Änderung ab", () => {
    const vorher = balance.BALANCE.fogBase;
    expect(() => setzen({ "balance.fogBase": vorher + 1, "balance.fogLevelsPerHouse": 0 })).toThrow();
    expect(balance.BALANCE.fogBase).toBe(vorher);
    expect(() => setzen({ "balance.fort.an": 0 })).toThrow();
    expect(() => setzen({ "balance.gibtsNicht": 1 })).toThrow();
    expect(() => setzen({ "balance.daySeconds": NaN })).toThrow();
  });
});
