import { describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { newRun, phase } from "../src/game/run.ts";
import { BALANCE } from "../src/game/balance.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { abschied, duSagst, verlustStimme, zuruf, faeden, pruefeFaeden, nachtRuf, gerufen, nichtDaheim, nachtZeichen, besuch, begegnung, chronik, geheimnisStand, geheimnisWege, reden, stand, themen } from "../src/game/gespraech.ts";
import TEXTE from "../content/dorf/gespraeche.json" with { type: "json" };

const content = loadContent();
const world = generateCheckedWorld("TEST-1").world;
const AMBROS = "bewohner:ambros-zehnder";
const fresh = () => newRun("TEST-1", content, { world, ohneErbe: true });
const at = (s: ReturnType<typeof fresh>, share: number) => { s.time = Math.floor(s.time / BALANCE.daySeconds) * BALANCE.daySeconds + share * BALANCE.daySeconds; };
const trust = (s: ReturnType<typeof fresh>, id: string, n: number) => { s.villagers.find((v) => v.id === id)!.trust = n; };

describe("Gespräche", () => {
  it("every secret can be learned without luck: watching, gossip or a story request", () => {
    for (const w of geheimnisWege(content)) expect(w.wege.length, `${w.villager}#${w.secret}`).toBeGreaterThan(0);
  });
  it("daily talk alone reaches the trust to ask about what you saw (no world can lock a routine secret)", () => {
    expect(BALANCE.leute.redenBis).toBeGreaterThanOrEqual(BALANCE.leute.gesehenAb);
  });
  it("every villager has talk texts for the lie and every secret", () => {
    const T = TEXTE as unknown as Record<string, { thema: string; beichte: string; abwehr: string; erzaehlt: Record<string, string> }>;
    for (const v of content.villagers) {
      const t = T[v.id];
      expect(t, v.id).toBeTruthy();
      expect(t!.thema && t!.beichte && t!.abwehr && (t as { abschluss?: string }).abschluss).toBeTruthy();
      for (const sec of v.secrets) expect(t!.erzaehlt[sec.id], `${v.id}#${sec.id}`).toBeTruthy();
    }
  });
  it("asking how someone is: once a day, a little trust, capped", () => {
    const s = fresh();
    const v = s.villagers.find((x) => x.id === AMBROS)!;
    const t0 = v.trust;
    const a = reden(s, content, AMBROS, "befinden");
    expect(a.zeilen.length).toBeGreaterThan(0);
    expect(v.trust).toBe(t0 + BALANCE.leute.redenPlus);
    expect(themen(s, content, AMBROS).find((t) => t.id === "befinden")!.offen).toBe(false);
    v.trust = BALANCE.leute.redenBis + 5;
    s.time += BALANCE.daySeconds;
    reden(s, content, AMBROS, "befinden");
    expect(v.trust).toBe(BALANCE.leute.redenBis + 5);
  });
  it("asked how they are, people speak of what has just happened to them, once", () => {
    const T = (TEXTE as unknown as { _befinden: Record<string, string[]> })._befinden;
    const s = fresh(), v = s.villagers.find((x) => x.id === AMBROS)!;
    v.wunde = { bis: 5 };
    expect(T.wunde).toContain(reden(s, content, AMBROS, "befinden").zeilen[0]!.slice(1, -1));
    delete v.wunde;
    s.time += BALANCE.daySeconds;
    v.heim = 2;
    expect(T.heim).toContain(reden(s, content, AMBROS, "befinden").zeilen[0]!.slice(1, -1));
    s.time += BALANCE.daySeconds;
    expect(Object.values(T).flat()).not.toContain(reden(s, content, AMBROS, "befinden").zeilen[0]!.slice(1, -1));
  });
  it("nobody chats about people who are gone or not here yet", () => {
    const s = fresh(), jost = "bewohner:jost-imhof", walburga = "bewohner:walburga-imhof";
    s.villagers.find((x) => x.id === jost)!.lost = true;
    stand(s, walburga).gehoert = [`vergessen:${jost}`];
    for (let d = 0; d < 20; d++) {
      const z = reden(s, content, walburga, "befinden").zeilen[0]!;
      expect(z).not.toMatch(/Jost|Agnes/);
      s.time += BALANCE.daySeconds;
    }
  });
  it("what people say about each other is in their own words", () => {
    // Narration ("Hat dem Jungen …", "Er schuldet ihr …") would be put in quotes
    for (const v of content.villagers) for (const b of v.bonds) expect(b.note, `${v.id} über ${b.to}`).not.toMatch(new RegExp(`^(Hat|Weiß|Kauft|Backt|Macht|Sitzt|Verkauft) |\\b${v.name.split(" ")[0]}\\b`));
  });
  it("seeing what someone does at the right hour, then asking once they trust you, reveals the secret", () => {
    const s = fresh();
    at(s, 0.6);
    expect(phase(s)).toBe("dusk");
    trust(s, AMBROS, 0);
    const out = begegnung(s, content, AMBROS, true);
    expect(out.some((a) => a.zeilen[0]!.includes("Dir fällt etwas auf"))).toBe(true);
    expect(stand(s, AMBROS).spuren).toEqual(["die-seiten"]);
    const t = themen(s, content, AMBROS).find((x) => x.id === "gesehen:die-seiten")!;
    expect(t.offen).toBe(false);
    expect(chronik(s, content).find((e) => e.id === AMBROS)!.spuren.length).toBe(1);
    trust(s, AMBROS, BALANCE.leute.gesehenAb);
    const a = reden(s, content, AMBROS, "gesehen:die-seiten");
    expect(a.kind).toBe("win");
    expect(s.secretsKnown).toContain(`${AMBROS}#die-seiten`);
    expect(s.achievements).toContain("geheimnis");
  });
  it("from afar (not next to them) nothing is noticed", () => {
    const s = fresh();
    at(s, 0.6);
    begegnung(s, content, AMBROS, false);
    expect(stand(s, AMBROS).spuren ?? []).toEqual([]);
  });
  it("a lie can be confronted once its secret is known; confession needs trust", () => {
    const s = fresh();
    reden(s, content, AMBROS, "nachbohren");
    expect(themen(s, content, AMBROS).some((t) => t.id === "vorhalten")).toBe(false);
    s.secretsKnown = [`${AMBROS}#die-glocke`];
    trust(s, AMBROS, 0);
    expect(reden(s, content, AMBROS, "vorhalten").kind).toBe("danger");
    s.time += BALANCE.daySeconds;
    trust(s, AMBROS, BALANCE.leute.beichteAb);
    expect(reden(s, content, AMBROS, "vorhalten").kind).toBe("win");
    expect(stand(s, AMBROS).beichte).toBe(true);
    expect(themen(s, content, AMBROS).some((t) => t.id === "vorhalten" || t.id === "nachbohren")).toBe(false);
  });
  it("gossip: someone who knows another's secret hints first, tells once trusted", () => {
    const s = fresh();
    const OTT = "bewohner:ottilie-brandauer"; // knows Ambros' die-seiten
    trust(s, OTT, 0);
    reden(s, content, OTT, "tratsch");
    expect(chronik(s, content).find((e) => e.id === OTT)!.ahnungen.length).toBe(1);
    s.time += BALANCE.daySeconds;
    trust(s, OTT, BALANCE.leute.wissenAb);
    reden(s, content, OTT, "tratsch");
    expect(s.secretsKnown).toContain(`${AMBROS}#die-seiten`);
  });
  it("trust gifts: ingredients, coins, then a night watch that pushes the fog back, each once", () => {
    const s = fresh();
    const stock = Object.values(s.stock).reduce((a, b) => a + b, 0), coins = s.coins;
    s.fog = 5;
    trust(s, AMBROS, 80);
    const out = begegnung(s, content, AMBROS, false);
    expect(out.filter((a) => a.kind === "win").length).toBe(3);
    expect(Object.values(s.stock).reduce((a, b) => a + b, 0)).toBe(stock + BALANCE.leute.gabeZutaten);
    expect(s.coins).toBe(coins + BALANCE.leute.gabeMuenzen);
    expect(s.fog).toBe(5 - BALANCE.leute.wacheNebel);
    expect(begegnung(s, content, AMBROS, false).length).toBe(0);
  });
  it("a known secret that hides a thing can be asked for once, with a little trust", () => {
    const s = fresh();
    const HIE = "bewohner:hieronymus-strobl";
    if (!s.villagers.some((v) => v.id === HIE)) s.villagers.push({ id: HIE, trust: 0, patience: 3, lost: false, house: s.villagers.length });
    expect(themen(s, content, HIE).some((t) => t.id === "folge:das-urteil")).toBe(false);
    s.secretsKnown = [`${HIE}#das-urteil`];
    trust(s, HIE, 0);
    expect(themen(s, content, HIE).find((t) => t.id === "folge:das-urteil")!.offen).toBe(false);
    expect(chronik(s, content).find((e) => e.id === HIE)!.folgen.length).toBe(1);
    trust(s, HIE, BALANCE.leute.folgeAb);
    s.fog = 5;
    expect(reden(s, content, HIE, "folge:das-urteil").kind).toBe("win");
    expect(s.fog).toBe(5 - BALANCE.leute.siegelNebel);
    expect(themen(s, content, HIE).some((t) => t.id === "folge:das-urteil")).toBe(false);
  });
  it("the master's cut pages show a law of this world that is not in the codex yet", () => {
    const s = fresh();
    s.secretsKnown = [`${AMBROS}#die-seiten`];
    trust(s, AMBROS, BALANCE.leute.folgeAb);
    const a = reden(s, content, AMBROS, "folge:die-seiten");
    expect(a.zeilen.join(" ")).toContain("alten Meisters");
  });
  it("when the fog takes someone, those bound to them have forgotten who it was", () => {
    const s = fresh();
    const bond = content.villagers.find((v) => v.id === AMBROS)!.bonds.find((b) => s.villagers.some((x) => x.id === b.to))!;
    s.villagers.find((x) => x.id === bond.to)!.lost = true;
    const a = reden(s, content, AMBROS, "befinden");
    const vergessen = content.villagers.find((v) => v.id === bond.to)!.name;
    expect(a.zeilen[0]).toContain(vergessen);
    // Two people have to be asked, then the village has it behind it; whoever came later never knew them
    const gefragt = s.villagers.filter((x) => !x.lost && x.id !== AMBROS).filter((x) => reden(s, content, x.id, "befinden").zeilen[0]!.includes(vergessen));
    expect(gefragt.length).toBeLessThanOrEqual(1 + content.villagers.filter((v) => v.bonds.some((b) => b.to === bond.to && (b.kind === "family" || b.kind === "love"))).length);
    expect(chronik(s, content).find((e) => e.id === bond.to)!.name).toContain("▒");
  });
  it("a chosen topic reads as what the keeper says or does", () => {
    expect(duSagst("Wie geht's dir?")).toBe("Du: Wie geht's dir?");
    expect(duSagst("Nach der Glocke fragen")).toBe("Du fragst nach der Glocke.");
    expect(duSagst("Fragen, woher das Mehl kommt")).toBe("Du fragst, woher das Mehl kommt.");
  });
  it("a denied confession is not asked for again until they trust you", () => {
    const s = fresh(), v = content.villagers.find((x) => x.id === AMBROS)!;
    s.secretsKnown = [`${AMBROS}#${v.standingLie!.protects}`];
    trust(s, AMBROS, BALANCE.leute.beichteAb - 1);
    reden(s, content, AMBROS, "nachbohren");
    expect(reden(s, content, AMBROS, "vorhalten").kind).toBe("danger");
    s.leute![AMBROS]!.heute = [];
    expect(themen(s, content, AMBROS).find((t) => t.id === "vorhalten")!.offen).toBe(false);
    trust(s, AMBROS, BALANCE.leute.beichteAb);
    expect(themen(s, content, AMBROS).find((t) => t.id === "vorhalten")!.offen).toBe(true);
  });
  it("evening visits: at most one per day, only from people who like you", () => {
    const s = fresh();
    for (const v of s.villagers) v.trust = 0;
    at(s, 0.6);
    expect(besuch(s, content)).toBeNull();
    for (const v of s.villagers) v.trust = 60;
    let visits = 0;
    for (let d = 0; d < 12; d++) {
      s.time += BALANCE.daySeconds;
      if (besuch(s, content)) visits++;
      expect(besuch(s, content)).toBeNull();
    }
    expect(visits).toBeGreaterThan(0);
    expect(visits).toBeLessThan(12);
  });
  it("a whole story told: closing scene once, more trust", () => {
    const s = fresh();
    s.secretsKnown = [`${AMBROS}#die-glocke`, `${AMBROS}#die-seiten`];
    trust(s, AMBROS, BALANCE.leute.beichteAb);
    reden(s, content, AMBROS, "nachbohren");
    const a = reden(s, content, AMBROS, "vorhalten");
    expect(a.zeilen.join(" ")).toContain("ganz erzählt");
    expect(stand(s, AMBROS).ganz).toBe(true);
    expect(begegnung(s, content, AMBROS, false).some((x) => x.zeilen.join(" ").includes("ganz erzählt"))).toBe(false);
  });
  it("a failed brew can be given away for a little trust, once a day", () => {
    const s = fresh();
    expect(themen(s, content, AMBROS).find((t) => t.id === "schenken")!.offen).toBe(false);
    const m = world.materials.find((x) => x.ring === 0)!.id;
    s.potions.push({ id: 999, name: "Trübes Gebräu", exp: { steps: [{ material: m, dose: 1, process: "none" }], vessel: "clay" } as never, effect: null, potency: 0, form: "tincture", sides: [], tags: [], sign: null, day: 0 });
    trust(s, AMBROS, 0);
    const a = reden(s, content, AMBROS, "schenken");
    expect(a.zeilen.join(" ")).toContain("wünscht");
    expect(s.potions.length).toBe(0);
    expect(s.villagers.find((v) => v.id === AMBROS)!.trust).toBe(BALANCE.leute.schenkenPlus);
  });
  it("threads and night signs name only real secrets, every secret has a night sign, the great reveal exists", () => {
    const T = TEXTE as unknown as { _faeden: Record<string, { teile?: string[]; gross?: boolean }>; _nachtzeichen: Record<string, string | string[]> };
    const all = new Set(content.villagers.flatMap((v) => v.secrets.map((x) => `${v.id}#${x.id}`)));
    for (const [id, f] of Object.entries(T._faeden)) if (typeof f === "object") for (const x of f.teile!) expect(all.has(x), `${id}: ${x}`).toBe(true);
    for (const k of Object.keys(T._nachtzeichen)) if (k !== "_info") expect(all.has(k), k).toBe(true);
    for (const k of all) expect(T._nachtzeichen[k], k).toBeTruthy();
    expect(Object.values(T._faeden).some((f) => typeof f === "object" && f.gross)).toBe(true);
  });
  it("a thread comes together once all its secrets are known: conclusion once, fog relief", () => {
    const s = fresh();
    s.fog = 6;
    s.secretsKnown = ["bewohner:gerlinde-haas#das-wasser", "bewohner:ambros-zehnder#die-glocke"];
    expect(pruefeFaeden(s, content)).toEqual([]);
    expect(faeden(s, content).find((f) => f.id === "brunnen")!.known).toBe(2);
    s.secretsKnown.push("bewohner:ottilie-brandauer#der-gruene-wagen");
    expect(pruefeFaeden(s, content).length).toBe(1);
    expect(s.fog).toBe(6 - BALANCE.leute.fadenNebel);
    expect(pruefeFaeden(s, content)).toEqual([]);
    expect(faeden(s, content).find((f) => f.id === "brunnen")!.erkenntnis).toBeTruthy();
  });
  it("after the great reveal Ambros can be called by his baptismal name, once", () => {
    const s = fresh();
    expect(themen(s, content, AMBROS).some((t) => t.id === "taufname")).toBe(false);
    s.faeden = ["urteil"];
    expect(reden(s, content, AMBROS, "taufname").kind).toBe("win");
    expect(themen(s, content, AMBROS).some((t) => t.id === "taufname")).toBe(false);
  });
  it("night signs: at most one per night, only for hidden secrets", () => {
    const s = fresh();
    let n = 0;
    for (let d = 0; d < 10; d++) { at(s, 0.8); const z = nachtZeichen(s, content); if (z) n++; expect(nachtZeichen(s, content)).toBeNull(); s.time += BALANCE.daySeconds; }
    expect(n).toBeGreaterThan(0);
  });
  it("story progress counts only people who live here", () => {
    const s = fresh();
    const g = geheimnisStand(s, content);
    expect(g.known).toBe(0);
    expect(g.total).toBe(s.villagers.length * 2);
  });
});

import { geruecht, stimmte } from "../src/game/geruechte.ts";
import { VESSELS, imGefaess } from "../src/magic/grammar/vessels.ts";
import { describeLaw } from "../src/magic/index.ts";

describe("Gerüchte über die Magie", () => {
  it("each villager hints at real laws, bent only by her own distortions; proven laws show who was right", () => {
    for (const seed of ["TEST-1", "PROBE-1"]) {
      const s = newRun(seed, content, seed === "TEST-1" ? { world } : {});
      s.ring = 1;
      for (const v of content.villagers) {
        const told: ReturnType<typeof geruecht>[] = [];
        for (let i = 0; i < 3; i++) {
          const h = geruecht(s, v, told.filter((x): x is NonNullable<typeof x> => !!x), String(i));
          if (!h) continue;
          told.push(h);
          expect(["true", "partial", "shifted", "inverted", "superstition"]).toContain(h.d);
          if (h.d !== "true" && h.d !== "partial") expect(v.lore.distortions.some((d) => d === h.d || d === "inverted")).toBe(true);
          if (h.d === "superstition") { expect(h.law).toBeNull(); continue; }
          const law = s.world.laws.find((l) => l.id === h.law)!;
          const truth = describeLaw(law, s.world);
          if (h.d === "true") expect(h.text).toContain(truth);
          if (h.d === "shifted" || h.d === "inverted") expect(h.text).not.toContain(`„${truth}“`);
          s.codex.push(law.id);
          expect(stimmte(s, h)).toBe(h.d === "true" ? "wahr" : h.d === "partial" ? "halb" : "falsch");
          s.codex.pop();
        }
      }
    }
  });
  it("asking about the old master: once a day, logged, shown in the Leute book", () => {
    const s = fresh();
    trust(s, AMBROS, 0);
    reden(s, content, AMBROS, "meister");
    expect(themen(s, content, AMBROS).find((t) => t.id === "meister")!.offen).toBe(false);
    expect(chronik(s, content).find((e) => e.id === AMBROS)!.hinweise.length).toBe(1);
  });
  it("Der Ruf: high fog calls a sleeper; waking them before dawn earns trust, missing it costs trust", () => {
    const G = BALANCE.leute;
    const run = (wake: boolean) => {
      const s = fresh();
      s.fog = G.rufNebel;
      let called: string | null = null;
      for (let d = 0; d < 40 && !called; d++) {
        s.time = (G.rufAbTag + d) * BALANCE.daySeconds; at(s, 0.9);
        expect(phase(s)).toBe("night");
        if (nachtRuf(s, content)) called = s.ruf!.villager;
        expect(nachtRuf(s, content)).toBeNull();
      }
      expect(called).toBeTruthy();
      const vs = s.villagers.find((v) => v.id === called)!;
      vs.trust = 20;
      expect(gerufen(s, called!)).toBe(true);
      expect(themen(s, content, called!).map((t) => t.id)).toEqual(["wecken"]);
      expect(nichtDaheim(s, content.villagers.find((v) => v.id === called)!)).toContain("Nebelrand");
      if (wake) reden(s, content, called!, "wecken");
      s.time += BALANCE.daySeconds; at(s, 0.1);
      nachtRuf(s, content);
      expect(s.ruf).toBeUndefined();
      return vs.trust;
    };
    expect(run(true)).toBe(20 + G.rufPlus);
    expect(run(false)).toBe(20 - G.rufMinus);
  });
  it("Der Ruf stays quiet while the fog is low or in the first days", () => {
    const s = fresh();
    s.fog = BALANCE.leute.rufNebel - 1;
    for (let d = 0; d < 30; d++) { s.time = d * BALANCE.daySeconds; at(s, 0.9); expect(nachtRuf(s, content)).toBeNull(); }
    const s2 = fresh();
    s2.fog = 9;
    for (let d = 0; d < BALANCE.leute.rufAbTag; d++) { s2.time = d * BALANCE.daySeconds; at(s2, 0.9); expect(nachtRuf(s2, content)).toBeNull(); }
  });
  it("a thread with one known part points at someone who holds a missing one", () => {
    const s = fresh();
    expect(faeden(s, content).every((f) => f.naechst === null)).toBe(true);
    const F = (TEXTE as unknown as { _faeden: Record<string, { teile: string[] } | string> })._faeden;
    const [, f] = Object.entries(F).find(([, x]) => typeof x === "object" && x.teile.length > 1 && x.teile.slice(1).some((p) => s.villagers.some((v) => v.id === p.split("#")[0]))) as [string, { teile: string[] }];
    (s.secretsKnown ??= []).push(f.teile[0]!);
    const hit = faeden(s, content).find((x) => x.known === 1)!;
    expect(hit.naechst).toBeTruthy();
  });
  it("Der Ruf texts: shared lists filled, own lines per person well formed", () => {
    const T = TEXTE as unknown as Record<string, { ruf?: { wecken?: string[]; vergessen?: string[] } }> & { _ruf: { beginn: string[]; wecken: string[]; vergessen: string[] } };
    for (const k of ["beginn", "wecken", "vergessen"] as const) expect(T._ruf[k].length, k).toBeGreaterThanOrEqual(4);
    for (const b of T._ruf.beginn) expect(b).toContain("{name}");
    for (const v of content.villagers) {
      const r = T[v.id]?.ruf;
      if (!r) continue;
      for (const x of [...(r.wecken ?? []), ...(r.vergessen ?? [])]) { expect(x.length, v.id).toBeLessThanOrEqual(300); expect(x.replaceAll("{name}", "")).not.toMatch(/\{/); }
    }
  });
  it("the idle voice banks speak: urging before a deadline, the lost, goodbyes", () => {
    const s = fresh();
    at(s, 0.4);
    const v = s.villagers[0]!;
    s.requests.push({ id: 999, request: content.requests[0]!.id, villager: v.id, symptom: "x", day: 0, deadline: Math.floor(s.time / BALANCE.daySeconds), status: "open", lines: [] } as never);
    const lines = Array.from({ length: 30 }, (_, i) => zuruf(s, content, v.id, () => (i % 2 ? 0.1 : 0.9)));
    expect(lines.some((l) => l && /heute Nacht/i.test(l))).toBe(true);
    s.nacht = { day: 3, lost: ["Hieronymus Strobl"] } as never;
    const t1 = verlustStimme(s, content);
    expect(t1).toBeTruthy();
    expect(verlustStimme(s, content)).toBeNull();
    let bye = 0;
    for (let k = 0; k < 20; k++) { s.nextId++; if (abschied(s, content, v.id)) bye++; }
    expect(bye).toBeGreaterThan(0);
  });
});

describe("Gefäße im Satz", () => {
  it("steht jedes Gefäß mit dem richtigen Artikel", () => {
    expect(VESSELS.map((v) => imGefaess(v.name))).toEqual([
      "In der Tonschale", "Im Eisentopf", "Im Glaskolben", "Im Knochenbecher", "Im Kupferkessel", "Im Zinnkrug", "In der Steinschale", "In der Silberschale", "In der Bernsteinphiole",
    ]);
  });
});
