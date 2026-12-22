// The fog paths (docs/WEGE.md): everything on them can be avoided or got through, and what they promise is really there.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { EFFECTS } from "../src/magic/index.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { KAMPF } from "../src/combat/werte.ts";
import { endRound, enemyPlan, enemyResolve, playerAct, rollBoss, startFight, strikeBonus } from "../src/combat/fight.ts";
import { afterFight, find } from "../src/game/journey.ts";
import { newRun, type RunState } from "../src/game/run.ts";
import { WEGE } from "../src/game/wege-werte.ts";
import { BEGEGNUNGEN, FUNDSTUECKE, WEGE_TEXT, begegnungAn, beuteNehmen, gabe, lebenMax, preisText, slotOffen, waehle, wegOf, type LageId } from "../src/game/wege.ts";
import { T, findPath, makePfad, tileAt } from "../src/world/karte.ts";
import { ATLANTEN, type Atlas } from "../src/world/kunst-wahl.ts";

const content = loadContent();
const { world } = generateCheckedWorld("LOESBAR-0");
const lauf = (): RunState => newRun("LOESBAR-0", content, { world });
/** Puts the keeper on a path of this ring, as if request `id` led there. */
const unterwegs = (s: RunState, id: number, ring = 0) => { s.journey = { requestId: id, ring, destination: "well" }; return wegOf(s)!; };
const offen = (t: number) => t === T.pfad || t === T.ziel;

describe("Wege: Karte", () => {
  it("everything on a path can be reached over the stones, and side arms are never needed", () => {
    for (let i = 0; i < 200; i++) for (const ring of [0, 1, 2, 3, 4]) {
      const k = makePfad(`WEG-${i}`, ring, "witness"), wo = `WEG-${i} Ring ${ring}`;
      for (const sp of k.spots) if (sp.kind !== "tor") expect(findPath(k, k.start, sp, offen).length, `${wo} ${sp.kind}`).toBeGreaterThan(0);
      expect(k.spots.filter((x) => x.art === "n").length, wo).toBe(WEGE.arme[ring]);
      expect(k.spots.filter((x) => x.art === "w").length, wo).toBe(WEGE.begegnungen[ring]);
      // Take every arm away: the destination is still there
      const arme = k.spots.filter((x) => x.art === "n");
      const ohne = findPath(k, k.start, k.center, (t, x, y) => offen(t) && arme.every((a) => Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) > 1));
      expect(ohne.length, wo).toBeGreaterThan(0);
    }
  });
  it("drifting fog lies on the way itself, never where someone waits, and opens long enough to cross", () => {
    for (let i = 0; i < 200; i++) for (const ring of [0, 1, 2, 3, 4]) {
      const k = makePfad(`WEG-${i}`, ring, "witness");
      for (const p of k.schwaden!.flat()) {
        expect(tileAt(k, p.x, p.y)).toBe(T.pfad);
        expect(k.spots.every((s) => s.x !== p.x || s.y !== p.y)).toBe(true);
      }
    }
    // The keeper walks 4 tiles a second (szene.ts SPEED / TILE)
    expect((WEGE.schwaden.lang + 1) / 4).toBeLessThan(WEGE.schwaden.offen - WEGE.schwaden.warnung);
    expect(WEGE.folgt.tempo).toBeLessThan(4);
  });
});

describe("Wege: Begegnungen", () => {
  it("every encounter has a last choice that costs nothing, hurts nobody and starts no fight", () => {
    expect(new Set(BEGEGNUNGEN.map((b) => b.id)).size).toBe(BEGEGNUNGEN.length);
    for (const b of BEGEGNUNGEN) {
      const letzte = b.wahl.at(-1)!;
      expect(letzte.braucht, b.id).toBeUndefined();
      expect(letzte.folgen.every((f) => !f.kampf && !f.leben), b.id).toBe(true);
      for (const w of b.wahl) for (const e of w.braucht?.wirkung ?? []) expect(EFFECTS[e], `${b.id} ${e}`).toBeDefined();
    }
  });
  it("every picture exists and every ring has enough to meet", () => {
    for (const b of BEGEGNUNGEN) {
      const [a, f] = b.bild.split(":") as [Atlas, string];
      const datei = `public/art/atlas/${ATLANTEN[a]}.json`;
      expect(existsSync(datei), b.id).toBe(true);
      const j = JSON.parse(readFileSync(datei, "utf8")) as { frames: Record<string, unknown> };
      expect(j.frames[f], `${b.id} ${b.bild}`).toBeDefined();
    }
    for (const ring of [0, 1, 2, 3, 4]) for (const [wo, n] of [["weg", WEGE.begegnungen[ring]!], ["nische", WEGE.arme[ring]!]] as const)
      expect(BEGEGNUNGEN.filter((b) => b.wo === wo && b.ringe[0]! <= ring && b.ringe[1]! >= ring).length, `Ring ${ring} ${wo}`).toBeGreaterThanOrEqual(n * 2);
  });
  it("the first path is quiet, a path stays the same when left and walked again, and new ones bring new faces", () => {
    const s = lauf();
    const w = unterwegs(s, 1, 1);
    expect(w.lage).toBe("still");
    s.journey = null;
    expect(unterwegs(s, 1, 1)).toBe(w);
    const gesehen = new Set([...w.weg, ...w.nischen]);
    for (let id = 2; id < 6; id++) { const x = unterwegs(s, id, 1); for (const b of [...x.weg, ...x.nischen]) { if (b === "schatz" || b === "hinterhalt") continue; expect(gesehen.has(b), b).toBe(false); gesehen.add(b); } }
  });
  it("the chalk tells the truth: the light it warns of is the ambush, the other one the treasure", () => {
    const s = lauf();
    let n = 0;
    for (let id = 1; id < 80; id++) {
      const w = unterwegs(s, id, 2);
      if (w.lage !== "lichter") continue;
      n++;
      w.nischen.forEach((b, i) => expect(b).toBe(w.lichter[i] === w.luege ? "hinterhalt" : "schatz"));
      expect(new Set(w.lichter).size).toBe(2);
    }
    expect(n).toBeGreaterThan(5);
  });
  it("every choice of every encounter works, pays its price once and gives what it says", () => {
    for (const b of BEGEGNUNGEN) b.wahl.forEach((wahl, i) => {
      const s = lauf();
      s.ring = Math.min(3, b.ringe[1]!);
      s.coins = 50;
      const w = unterwegs(s, 1, b.ringe[0]!);
      (w.weg as string[])[0] = b.id;
      const slot = { art: "w", index: 0 } as const;
      if (wahl.braucht?.trank || wahl.braucht?.wirkung) { expect(preisText(s, wahl.braucht).geht, b.id).toBe(false); return; }
      const summe = () => Object.values(s.stock).reduce((x, y) => x + y, 0);
      const coins = s.coins, stock = summe();
      const e = waehle(s, content, slot, i, () => null)!;
      expect(e, b.id).not.toBeNull();
      expect(e.text).not.toMatch(/\{|undefined/);
      expect(e.zeilen.join()).not.toMatch(/\{|undefined/);
      if (e.kampf) { expect(e.zeilen).toEqual([]); beuteNehmen(s, e.kampf, e.key); }
      const f = wahl.folgen.find((x) => e.text.startsWith(x.text.split("{")[0]!))!;
      expect(s.coins).toBe(coins - (wahl.braucht?.muenzen ?? 0) + (f.muenzen ?? 0));
      if (!f.fundstueck && !f.kunde) expect(summe()).toBe(stock - (wahl.braucht?.zutat ?? 0) + (f.zutat ?? 0) + (f.selten ?? 0) + (f.saat ?? 0));
      expect(slotOffen(s, slot)).toBe(false);
      expect(waehle(s, content, slot, i, () => null)).toBeNull();
      expect(begegnungAn(s, slot)!.id).toBe(b.id);
    });
  });
});

describe("Wege: Funde und Fundstücke", () => {
  it("a find is taken once, also after going home and coming back", () => {
    const s = lauf();
    unterwegs(s, 1);
    expect(find(s, 0)).not.toBe("");
    expect(find(s, 0)).toBe("");
    s.journey = null;
    unterwegs(s, 1);
    expect(find(s, 0)).toBe("");
  });
  it("all keepsakes can be found, each helps, and afterwards there are materials instead", () => {
    const s = lauf();
    unterwegs(s, 1);
    for (let i = 0; i < FUNDSTUECKE.length; i++) beuteNehmen(s, { text: "", fundstueck: true }, `t${i}`);
    expect(new Set(s.fundstuecke).size).toBe(FUNDSTUECKE.length);
    for (const x of FUNDSTUECKE) expect(gabe(s, x.gabe), x.id).toBeGreaterThan(0);
    expect(lebenMax(s)).toBeGreaterThan(KAMPF.keeperHp);
    expect(beuteNehmen(s, { text: "", fundstueck: true }, "voll")[0]).toBe(WEGE_TEXT.alleGefunden);
  });
  it("keepsakes count in the fight", () => {
    const f = startFight(world, 0, rollBoss(world, 0)!, 30, "g", { leben: 6, sammlung: 2, stock: 2, flucht: true });
    expect(f.keeper.hpMax).toBe(KAMPF.keeperHp + 6);
    expect(f.keeper.ap).toBe(KAMPF.apStart + 2);
    expect(strikeBonus(f)).toBe(2);
    playerAct(f, { kind: "flee" });
    expect(f.outcome).toBe("fled");
    expect(() => afterFight(lauf(), f)).not.toThrow();
  });
  it("every mood has its texts and a chance in some ring", () => {
    for (const l of Object.keys(WEGE_TEXT.lagen) as LageId[]) expect(WEGE.lagen.some((r) => r[l] > 0), l).toBe(true);
  });
});

describe("Kampf nur mit dem Stock", () => {
  it("a keeper who dodges well beats the first boss with the stick alone in about ten rounds", () => {
    let runden = 0;
    for (let i = 0; i < 40; i++) {
      const f = startFight(world, 0, rollBoss(world, 0)!, KAMPF.keeperHp, `stock-${i}`);
      while (!f.outcome && f.round < 60) {
        playerAct(f, { kind: "strike", grade: f.round % 3 ? "good" : "perfect" });
        for (const a of enemyPlan(f)) enemyResolve(f, a, "dodge");
        endRound(f);
      }
      expect(f.outcome).toBe("won");
      runden += f.round;
    }
    expect(runden / 40).toBeLessThan(12);
  });
});
