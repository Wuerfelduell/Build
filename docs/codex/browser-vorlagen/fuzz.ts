import { readFileSync } from "node:fs";
import { loadContent } from "../src/dorf/load.ts";
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import * as R from "../src/game/run.ts";
import * as N from "../src/game/nebel.ts"; import * as G from "../src/game/gespraech.ts"; import * as J from "../src/game/journey.ts"; import * as V from "../src/game/verarbeiten.ts"; import * as Z from "../src/game/rezepte.ts"; import * as A from "../src/game/ausbau.ts"; import * as E from "../src/game/einstieg.ts"; import * as M from "../src/game/meisterschritte.ts"; import * as H from "../src/game/geschichte.ts";
import { brew } from "../src/magic/index.ts"; import { experimentSpace } from "../src/magic/engine/space.ts"; import { STATIONEN } from "../src/game/stationen.ts"; import { loadRun, saveRun } from "../src/game/save.ts";
import { naechsterSchritt, nachtVorschau } from "../src/game/leitfaden.ts"; import { statistik } from "../src/game/statistik.ts";
const c = loadContent(); const [, , quelle, saat, sek] = process.argv; let x = Number(saat) * 7919 + 1; const r = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), w = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
let world: any; if (quelle!.endsWith(".json")) world = JSON.parse(readFileSync(quelle!, "utf8")).world; else { world = generateCheckedWorld(quelle!).world; }
for (let k = (world.meta.checked ?? 0) + 1; k < 4; k++) world = solveRing(world, k).world;
const ende = Date.now() + Number(sek) * 1000; const gesehen = new Map<string, number>(); let hell = 0, ringe = [0,0,0,0], grenzen = 0; const kc = new Map<string, any>(); const kand = (s: any, ring: number) => { const k = ring + ':' + s.ring; if (!kc.has(k)) { const f = N.frontFor(s, ring); kc.set(k, experimentSpace(s.world, s.ring).find((e: any) => { const o = brew(s.world, e, { ring: s.ring }); if (o.backfire || !o.effect) return false; return N.lampHoldsTonight(s, ring, { ...R.potionLike(s, o, e) } as any, e.vessel, { ...R.conditions(s), phase: 'night' } as any); }) ?? null); } return kc.get(k); }; let laeufe = 0, siege = 0, verl = 0, tage = 0, maxTag = 0, saveMax = 0;
const melde = (k: string, spur: string[]) => { const q = k.replace(/\d+/g, "#"); gesehen.set(q, (gesehen.get(q) ?? 0) + 1); if (gesehen.get(q) === 1) console.log("!!", k, "|", spur.slice(-6).join(" ; ")); };
while (Date.now() < ende) {
  laeufe++; const gut = r(); let s = R.newRun(world.seed, c, { world: structuredClone(world) }); const spur: string[] = []; const helfer = r() < 0.7;
  for (let i = 0; i < 2500 && Date.now() < ende; i++) {
    let was = "";
    try {
      const a = r(), mats = Object.keys(s.stock).filter((k) => s.stock[k]! > 0), p = s.potions.length ? w(s.potions) : null, v = w(s.villagers);
      if (a < .22 && mats.length) { was = "brau"; const n = 1 + Math.floor(r() * 3); R.doBrew(s, { steps: Array.from({ length: n }, () => ({ material: w(mats), dose: 1 + Math.floor(r() * 3), process: "none" })) as any, vessel: w(s.vessels), heat: s.ring ? w(["none", "low", "high"]) as any : "none", probe: r() < .2 }); }
      else if (a < .3) { was = "sammle"; const k = w(Object.keys(s.sources)); if (k) R.gather(s, k); }
      else if (a < .36) { was = "beet"; const b = Math.floor(r() * s.beds.length); if (!R.harvest(s, b) && mats.length) R.plant(s, b, w(mats)); }
      else if (a < .42) { const st = w(STATIONEN.filter((q) => q.process && q.fromRing <= s.ring)); if (st && mats.length) { was = "station " + st.id; V.processMaterial(s, w(mats), st.process as any, 1 + Math.floor(r() * 3)); } }
      else if (a < .47) { was = "laden"; const q = r(); if (q < .3) R.buyVessel(s, w(s.world.vessels as string[])); else if (q < .5) R.buyInstrument(s, w(Object.keys(R.INSTRUMENT_FOR)) as any); else if (q < .7) { const m = w(R.seedsForSale(s)); if (m) R.buySeed(s, m.id); } else if (q < .85) A.kaufeAusbau(s, w(A.AUSBAU).id); else if (p) R.sellPotions(s, [p.id]); }
      else if (a < .57) { was = "liefere"; const ar = w(s.requests.filter((q) => q.status === "open")); if (ar && p) R.deliver(s, c, ar.id, p.id); }
      else if (a < .65) { was = "frage"; const ar = w(s.requests.filter((q) => q.status === "open")); if (ar) R.askMore(s, c, ar); }
      else if (a < .8 && !v.lost) { was = "rede " + v.id; R.villagerOf(c, v.id)!; G.gruss(s, c, v.id); G.begegnung(s, c, v.id, r() < .7); const t = w(G.themen(s, c, v.id).filter((q) => q.offen)); if (t) { was += " " + t.id; const an = G.reden(s, c, v.id, t.id); if (!an || !an.zeilen.every((z: any) => typeof z === "string" && z)) melde("leere Antwort " + t.id, spur); } G.abschied(s, c, v.id); }
      else if (a < .85) { was = "reise"; const ar = w(s.requests.filter((q) => q.status === "open" && !q.journeyDone && c.requests.find((z) => z.id === q.request)!.journey)); if (N.nebelOf(s).grenze !== "zu" && r() < .5) J.startGrenze(s); else if (ar) J.startJourney(s, c, ar.id); if (s.journey) { J.find(s, 0); if (r() < .3) R.advance(s, r() * 700, c); if (!s.lost) { const j = s.journey as any; if (j.requestId >= 0) N.merkmalSehen(s, j.ring, 0); J.arrive(s, c); if (j.requestId >= 0) H.zielBlatt(s, c, j.destination); else H.grenzBlatt(s); } J.endJourney(s); } }
      else if (a < .92 && p) { was = "laterne"; const best = [...s.potions].find((q) => s.vessels.some((f) => R.lampTest(s, q, f, { ...R.conditions(s), phase: "night" } as any))); const q = helfer && best ? best : p; const f = s.vessels.find((f) => R.lampTest(s, q, f, { ...R.conditions(s), phase: "night" } as any)) ?? w(s.vessels); R.lightLamp(s, q.id, f); H.laternenBlatt(s); }
      else if (a < .95 && p) { was = "zunge/bann"; const z = w(N.nebelOf(s).zungen); if (z) N.vertreiben(s, z.id, p.id); else N.bannen(s, w(N.orte(s)), p.id); }
      else if (a < .97 && p) { was = "rezept"; const q = Z.noteRecipe(s, p.id); if (s.recipes.length) { const y = w(s.recipes); Z.recipeNeeds(s, y); Z.brewBatch(s, y.id, 1 + Math.floor(r() * 3)); if (r() < .3) Z.forgetRecipe(s, y.id); } }
      else { was = "warte"; const d = R.day(s); R.advance(s, 60 + r() * 540, c); if (R.day(s) !== d) { tage++; if (helfer) { s.fog = Math.min(s.fog, 2 + Math.floor(r() * 7)); for (let q = 0; q < 3 && r() < .8; q++) { const ring = N.lampenRing(s); let y: any = ring < 4 ? E.rezeptFuer(s, ring) : null; if (!y) { const cand = kand(s, ring); if (cand) y = cand; } if (y) { if (!s.vessels.includes(y.vessel)) s.vessels.push(y.vessel); const o = brew(s.world, { ...y, cond: { ...R.conditions(s), phase: "night" } }, { ring: s.ring }); const po = { ...R.potionLike(s, o, y), id: s.nextId++, name: "Trick" }; s.potions.push(po as any); R.lightLamp(s, po.id, y.vessel); hell++; } } } } }
      for (const f of [G.besuch, G.nachtZeichen, G.verlustStimme, G.nachtRuf, G.pruefeFaeden]) f(s, c); E.pruefeSchritte(s); M.pruefeMeister(s); s.achievements.length = 0;
      naechsterSchritt(s, c, "dorf"); nachtVorschau(s);
      if (s.nacht) H.traumDerNacht(s, s.nacht.day);
      if (i % 40 === 0) { G.chronik(s, c); statistik(s); const box: any = {}; saveRun(s, { setItem: (k: string, t: string) => { box[k] = t; } }); saveMax = Math.max(saveMax, JSON.stringify(s).length); const l = loadRun({ getItem: (k: string) => box[k] ?? null }); if (JSON.stringify(l) !== JSON.stringify(s)) melde("Speichern veraendert", spur); s = l!; }
    } catch (e: any) { melde("WURF " + was + " " + String(e.stack).split("\n").slice(0, 3).join(" "), spur); break; }
    spur.push(was + "@" + R.day(s));
    for (const [k, n] of Object.entries({ ...s.stock, ...s.processed, ...s.sources })) if (!(n >= 0) || !Number.isInteger(n)) melde("Vorrat " + k + " " + n, spur);
    for (const vs of s.villagers) { if (!(Math.abs(vs.trust) <= 100)) melde("Vertrauen " + vs.trust, spur); if (vs.fort && !vs.lost) melde("fort aber da", spur); }
    if (new Set(s.villagers.map((q) => q.house)).size !== s.villagers.length) melde("Haus doppelt", spur);
    if (s.fog < 0 || s.fog > 10 || !Number.isInteger(s.fog)) melde("Nebel " + s.fog, spur);
    if (!Number.isInteger(s.coins)) melde("Muenzen " + s.coins, spur); else if (s.coins < -R.villagerOf.length * 1000) melde("Schulden", spur);
    for (const q of s.requests) if (q.status === "open" && s.villagers.find((y) => y.id === q.villager)?.lost && !s.villagers.find((y) => y.id === q.villager)?.fort) melde("Anliegen von Verlorenem offen", spur);
    for (const t of [...s.log.slice(-6).map((l) => l.text), ...s.requests.flatMap((q) => q.lines.slice(-2))]) if (/undefined|NaN|\{[A-Z]\w*\}|\[object/.test(t)) melde("Text: " + t.slice(0, 160), spur);
    if (process.env.DUMPTAG && R.day(s) >= Number(process.env.DUMPTAG)) { (await import("node:fs")).writeFileSync("/home/user/jagd/st-lang.json", JSON.stringify(s)); process.exit(0); }
    maxTag = Math.max(maxTag, R.day(s));
    if (i % 50 === 0) { ringe[s.ring]++; if (N.nebelOf(s).grenze === 'kompass') grenzen++; } if (s.lost) { verl++; H.waehleEnde(s, c, "niederlage", H.verlustGrund(s)); break; }
    if (N.nebelOf(s).epilog === "offen") { siege++; N.epilog(s); H.waehleEnde(s, c, "sieg"); N.weiterspielen(s); }
  }
}
if (process.env.LANG_) console.log("dump");
console.log(quelle, saat, JSON.stringify({ laeufe, hell, ringe, grenzen, siege, verl, tage, maxTag, saveMax }), [...gesehen].map(([k, n]) => n + "x " + k.slice(0, 90)));
