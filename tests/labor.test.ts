import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as kampf from "../src/combat/werte.ts";
import * as balance from "../src/game/balance.ts";
import * as nebel from "../src/game/nebel-werte.ts";
import * as gerede from "../src/game/gerede-werte.ts";
import * as umstand from "../src/game/umstand.ts";
import * as wege from "../src/game/wege-werte.ts";
import { stufen, verzeichnis } from "../tools/labor/katalog.ts";
import { setzen } from "../tools/labor/stellen.ts";
import { loadContent } from "../src/dorf/load.ts";
import { generateWorld } from "../src/magic/generate/world.ts";
import { newRun } from "../src/game/run.ts";
import { nebelOf } from "../src/game/nebel.ts";
import { Labor, Zeitlimit, schluessel } from "../tools/labor/messen.ts";
import { spaeteres } from "../tools/labor/spieler-spaet.ts";
import { starte } from "../tools/labor/start.ts";
import { sicht } from "../tools/labor/sicht.ts";
import { effekt } from "../tools/labor/statistik.ts";
import { protokoll } from "../tools/labor/verlauf.ts";
import { bericht } from "../tools/labor/bericht.ts";
import { spieler } from "../tools/labor/typen.ts";

describe("Stellwerte", () => {
  it("erfasst jede Zahl der sechs Module genau einmal, auch in verschachtelten Listen", () => {
    const soll: Record<string, number> = {};
    function sammeln(pfad: string, wert: unknown) {
      if (typeof wert === "number") soll[pfad] = wert;
      else if (wert && typeof wert === "object")
        for (const [k, v] of Object.entries(wert)) sammeln(pfad + "." + k, v);
    }
    for (const modul of [balance, nebel, kampf, gerede, umstand, wege])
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

describe("Spieler und Labor", () => {
  const c = loadContent(), world = generateWorld("Laborprobe", { rings: 1 });
  it("enthält ausschließlich Bildschirmdaten und keine Verweise in den Spielstand", () => {
    const s = newRun(world.seed, c, { world });
    const v = sicht(s, c);
    const verboten = ["world", "laws", "effects", "vec", "outcome", "essence", "lawId", "needs",
      "brew", "lampTest", "solvable", "brewableNow", "lampCandidates", "RunState"];
    const intern = new WeakSet<object>();
    function merken(obj: unknown) {
      if (!obj || typeof obj !== "object" || intern.has(obj)) return;
      intern.add(obj);
      Object.values(obj).forEach(merken);
    }
    merken(s);
    function kontrollieren(obj: unknown) {
      if (!obj || typeof obj !== "object") return;
      expect(intern.has(obj)).toBe(false);
      for (const [k, x] of Object.entries(obj)) {
        expect(verboten).not.toContain(k);
        kontrollieren(x);
      }
    }
    kontrollieren(v);
    const r = v.brauen({ vessel: "clay", heat: "none", steps: [{ material: Object.keys(v.vorrat)[0]!, dose: 1, process: "none" }] });
    expect(r).not.toBeNull();
    kontrollieren(r);
    kontrollieren(v.pfahl());
    kontrollieren(v);
    // Die beiden Dateien der Spieler dürfen nur den Zufall laden und einander
    const zufall = 'import { stream } from "../../src/magic/rng.ts";';
    for (const [datei, importe] of [["spieler", [zufall, 'import { spaeteres } from "./spieler-spaet.ts";']], ["spieler-spaet", [zufall]]] as const) {
      const code = readFileSync(`tools/labor/${datei}.ts`, "utf8");
      for (const name of verboten) expect(code).not.toMatch(new RegExp("\\b" + name + "\\b"));
      expect(code.match(/^import (?!type).*$/gm)).toEqual(importe);
      expect(code).not.toContain("import(");
    }
  });

  it("speichert auch eine nur kurz erreichte Nebelspitze und zählt volle Tage", () => {
    const s = newRun(world.seed, c, { world });
    const p = protokoll(s, c, "forscher", 0);
    s.fog = 9;
    s.fog = 2;
    const tag = balance.BALANCE.daySeconds;
    s.time += tag;
    s.time += tag;
    s.codex.push("beispiel");
    s.time += tag;
    s.lost = true;
    expect(p.ergebnis().lauf).toMatchObject({ nebel: 9, tag: 4, durst: 2, leer: [1, 2], gesetze: 1 });
  });

  it("ignoriert jede weitere Aktion nach dem Sieg oder dem letzten vollen Tag", () => {
    for (const sieg of [true, false]) {
      const s = newRun(world.seed, c, { world });
      const p = protokoll(s, c, "kenner", 0);
      for (let i = 0; i < (sieg ? 10 : 40); i++) s.time += balance.BALANCE.daySeconds;
      if (sieg) nebelOf(s).erinnert = true;
      const ende = structuredClone(p.ergebnis());
      expect(ende.lauf.ergebnis).toBe(sieg ? "Sieg" : "Zeitlimit");
      expect(ende.lauf.tag).toBe(sieg ? 11 : 40);
      expect(ende.lauf.muenzen).toHaveLength(ende.lauf.tag);
      if (s.requests[0]) s.requests[0].status = "done";
      s.coins += 10;
      s.fog += 5;
      s.ring++;
      s.codex.push("nachher");
      s.time += balance.BALANCE.daySeconds;
      p.notiz("Epilog");
      expect(p.ergebnis()).toEqual(ende);
    }
  });

  it("liefert nach einer Unterbrechung dieselben Verläufe wie aus frischen Prozessen", async () => {
    // Ein Ring und nur ein gespielter Tag. Die lange Generatorprüfung ist
    // separat getestet. Die Kindprozesse spielen mit der echten Uhr.
    class Kurz extends Labor {
      protected override async welt() { return world; }
    }
    const ordner = mkdtempSync(join(tmpdir(), "labor-"));
    const werte: Record<string, number>[] = [{ "balance.fogBase": 100 }, { "balance.fogBase": 100, "balance.startCoins": 51 }];
    const gruppe = (l: Labor) => l.gruppen(werte, [world.seed], ["forscher"]);
    try {
      const anfang = new Kurz("test", { ordner, parallel: 1 });
      const a = await anfang.lauf(world.seed, "forscher", werte[0]);
      const pause = new Kurz("test", { ordner, bis: 0, parallel: 1 });
      await expect(gruppe(pause)).rejects.toBeInstanceOf(Zeitlimit);
      expect(pause.anzahl).toBe(1);
      const weiter = new Kurz("test", { ordner, parallel: 1 });
      const neu = new Kurz("test", { ordner: join(ordner, "neu"), parallel: 2 });
      const ergebnis = await gruppe(weiter);
      expect(weiter.neu).toBe(1);
      expect(ergebnis).toEqual(await gruppe(neu));
      expect(neu.neu).toBe(2);
      expect(a.tagebuch).toEqual((await neu.lauf(world.seed, "forscher", werte[0])).tagebuch);
      expect(ergebnis[1]!.laeufe[0]!.muenzen[0]).toBeGreaterThan(a.lauf.muenzen[0]!);
      expect(a.lauf.ergebnis).toBe("Verlust");
      expect(balance.BALANCE.startCoins).not.toBe(51);
    } finally { rmSync(ordner, { recursive: true, force: true }); }
  });

  it("beginnt den Lauf mit seinem Umstand und unterscheidet Fälle im Schlüssel", () => {
    const job = { seed: world.seed, spieler: "helfer" as const, patzer: 0, werte: {} };
    expect(schluessel("x", { ...job, fall: {} })).toBe(schluessel("x", job));
    expect(schluessel("x", { ...job, fall: { ohne: ["orte", "regal"], stufe: 0 } })).toBe(schluessel("x", { ...job, fall: { ohne: ["regal", "orte"] } }));
    expect(schluessel("x", { ...job, fall: { stufe: 2 } })).not.toBe(schluessel("x", job));
    const leicht = starte(world, c), schwer = starte(world, c, { umstaende: ["belagerung"], stufe: 6 });
    expect(leicht.lauf).toBeUndefined();
    expect(schwer.lauf).toEqual({ umstaende: ["belagerung"], stufe: 6 });
    expect(schwer.fog).toBe(leicht.fog + 2);
    // Die Theke gibt es nur in besonderen Läufen
    expect(sicht(leicht, c).theke).toBeNull();
    expect(sicht(schwer, c).theke!.ware.length).toBeGreaterThan(0);
  });

  it("zeigt vom Regal nur, was das Tonbuch sicher weiß, und lässt ausgelassene Teile in Ruhe", () => {
    for (const ohne of [undefined, ["regal"] as const]) {
      const s = starte(world, c), v = sicht(s, c);
      s.ring = 1;
      s.coins = 40;
      const m = Object.keys(s.stock)[0]!;
      for (let i = 0; i < 4; i++) v.brauen({ vessel: "clay", heat: "none", steps: [{ material: Object.keys(s.stock)[i] ?? m, dose: 1, process: "none" }] });
      const n = s.potions.length, spaet = spaeteres(v, "forscher", "x", 0, () => {}, { ohne: [...ohne ?? []] });
      expect(v.neigung(0, 1)).toBeNull();
      spaet.abends(1);
      // Stumme Fläschchen und das dritte vom selben Ton bleiben in der Tasche
      expect(s.potions.length < n).toBe(!ohne);
      spaet.morgens(2);
      expect(s.potions.length).toBe(n);
    }
  });

  it("zieht paarweise dieselben Seeds und lässt einzelne Siegtage nicht als Beleg gelten", () => {
    const s = newRun(world.seed, c, { world });
    const { lauf } = protokoll(s, c, "helfer", 0).ergebnis();
    const a = { ...lauf, seed: "a", ergebnis: "Sieg" as const, tag: 8 };
    const b = { ...lauf, seed: "b", ergebnis: "Sieg" as const, tag: 18 };
    const basis = { werte: {}, laeufe: [a, b] };
    const neu = { werte: {}, laeufe: [{ ...b, tag: 19 }, { ...a, tag: 9 }] };
    expect(effekt(basis, neu, "helfer", "siegtag")).toEqual({ wert: 14, delta: 1, paare: 2, von: 1, bis: 1 });
    neu.laeufe.pop();
    expect(effekt(basis, neu, "helfer", "siegtag")).toEqual({ wert: 19, delta: 1, paare: 1, von: null, bis: null });
  });

  it("zeigt nur gemessene Stufen und unterscheidet einen Münzeffekt von völlig gleichen Läufen", () => {
    const zahlen = verzeichnis();
    const fog = zahlen.find(z => z.pfad === "balance.fogBase")!;
    const geld = zahlen.find(z => z.pfad === "balance.startCoins")!;
    const s = newRun(world.seed, c, { world });
    const { lauf } = protokoll(s, c, "kenner", 0).ergebnis();
    const laeufe = spieler.flatMap(wer => ["a", "b"].map(seed => ({ ...lauf, spieler: wer, seed })));
    const fein = stufen(fog, true).map(w => ({
      werte: { [fog.pfad]: w }, laeufe: laeufe.map(l => ({ ...l, nebel: w })),
    }));
    const grob = stufen(geld, false).map(w => ({
      werte: { [geld.pfad]: w }, laeufe: laeufe.map(l => ({ ...l, muenzen: [w] })),
    }));
    const { md, html } = bericht({
      commit: "abc", inhalt: "probe", sekunden: 1, anzLaeufe: 70, katalog: zahlen,
      basis: { werte: {}, laeufe }, grob: [{ pfad: geld.pfad, staerke: 0, gruppen: grob }],
      fein: [{ pfad: fog.pfad, staerke: 1, gruppen: fein }], vorschlaege: [],
    });
    expect(html).not.toMatch(/<script[^>]+src=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    expect(html.match(/class="messung"/g)).toHaveLength(5);
    expect(html.match(/class="messung" hidden/g)).toHaveLength(4);
    expect(html).toContain('max="4" step="1" value="2"');
    for (const text of [md, html]) {
      expect(text).toContain("Änderungen nur bei anderen Messwerten");
      expect(text).toContain("Münzverlauf");
      expect(text).toContain("kein messbarer Unterschied");
      expect(text).toContain(fog.datei + ", Zeile " + fog.zeile);
    }
  });
});
