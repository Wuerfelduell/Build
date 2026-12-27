// Someone vanishes when a missed request says so (src/game/fort.ts), and nothing a story needs is lost with them
import { afterEach, describe, expect, it } from "vitest";
import { loadContent } from "../src/dorf/load.ts";
import { deliver, newRun, resolveNight, type RunState } from "../src/game/run.ts";
import { chainOpen } from "../src/game/run.ts";
import { gebraucht, verschwinden } from "../src/game/fort.ts";
import { SEITEN, geschichteOf } from "../src/game/geschichte.ts";
import { generateCheckedWorld } from "../src/magic/solver/identify.ts";
import { BALANCE } from "../src/game/balance.ts";

const content = loadContent();
const world = generateCheckedWorld("TEST-1").world;
const F = BALANCE.fort as { an: boolean; naechte: number; mindestens: number };
const W = "bewohner:wendelin-faehr";
const vs = (s: RunState, id: string) => s.villagers.find((v) => v.id === id)!;
const nacht = (s: RunState) => { s.fog = 0; s.time = (Math.floor(s.time / 600) + 1) * 600; resolveNight(s, content); };
let nr = 5000;
const offen = (s: RunState, request: string, villager: string, deadline: number) => {
  const ar = { id: nr++, request, villager, symptom: "", day: 1, deadline, status: "open" as const, lines: [] };
  s.requests.push(ar);
  return s.requests.at(-1)!;
};
/** Everything only this person can tell is told. */
const auserzaehlt = (s: RunState, id: string) => {
  s.secretsKnown = content.villagers.flatMap((v) => v.secrets.map((x) => `${v.id}#${x.id}`));
  geschichteOf(s).seiten = SEITEN.map((p) => p.id);
  for (const r of content.requests) if (r.askers.villagers?.includes(id) || r.reveals?.some((x) => x.villager === id)) offen(s, r.id, "bewohner:agnes-ruoff", 99).status = "done";
};

afterEach(() => { F.an = true; });

describe("Fort im Nebel", () => {
  it("a missed request takes the person it names; the report says so; they come back while still needed", () => {
    const s = newRun("TEST-1", content, { world });
    offen(s, "das-lange-seil", W, 1);
    const anderes = offen(s, "das-kalte-knie", W, 9);
    nacht(s);
    expect(vs(s, W).lost).toBe(true);
    expect(s.nacht!.lost).toContain("Wendelin Fähr");
    expect(anderes.deadline).toBe(9 + F.naechte);
    s.potions.push({ ...s.lamps[0]!.fuel, id: 7000 });
    expect(deliver(s, content, anderes.id, 7000).text).toContain("fort");
    expect(s.potions.some((p) => p.id === 7000)).toBe(true);
    for (let i = 0; i < F.naechte - 1; i++) nacht(s);
    expect(vs(s, W).lost).toBe(true);
    nacht(s);
    expect(vs(s, W)).toMatchObject({ lost: false });
    expect(vs(s, W).fort).toBeUndefined();
    expect(s.nacht!.ankunft!.some((t) => t.includes("Wendelin"))).toBe(true);
  });
  it("whoever has nothing left to tell stays gone, and what they had asked for ends", () => {
    const s = newRun("TEST-1", content, { world });
    auserzaehlt(s, W);
    expect(gebraucht(s, content, W)).toBe(false);
    const rest = offen(s, "das-kalte-knie", W, 9);
    verschwinden(s, content, content.requests.find((r) => r.id === "das-lange-seil")!);
    expect(vs(s, W).fort!.bis).toBeNull();
    expect(rest.status).toBe("expired");
  });
  it("the village never empties this way: below the minimum everyone comes back", () => {
    const s = newRun("TEST-1", content, { world });
    auserzaehlt(s, W);
    s.villagers = s.villagers.filter((v) => v.id === W || s.villagers.indexOf(v) < F.mindestens - 1).slice(-F.mindestens);
    verschwinden(s, content, content.requests.find((r) => r.id === "das-lange-seil")!);
    expect(vs(s, W).fort!.bis).not.toBeNull();
  });
  it("a story waits for the one who vanished in it, then goes on", () => {
    const s = newRun("TEST-1", content, { world });
    s.ring = 1;
    const weiter = content.requests.find((r) => r.id === "der-andere-am-holzschlag")!;
    offen(s, "jost-geht-im-schlaf", "bewohner:walburga-imhof", 1);
    nacht(s);
    expect(vs(s, "bewohner:jost-imhof").lost).toBe(true);
    expect(chainOpen(s, content, weiter)).toBe(false);
    for (let i = 0; i < F.naechte; i++) nacht(s);
    expect(chainOpen(s, content, weiter)).toBe(true);
  });
  it("the switch turns it off, and brings back who was gone", () => {
    const s = newRun("TEST-1", content, { world });
    offen(s, "das-lange-seil", W, 1);
    nacht(s);
    expect(vs(s, W).lost).toBe(true);
    F.an = false;
    nacht(s);
    expect(vs(s, W).lost).toBe(false);
    offen(s, "der-tau-am-strick", W, 1);
    nacht(s);
    expect(vs(s, W).lost).toBe(false);
  });
  it("every request that calls a resident's loss in its text names real people", () => {
    const mit = content.requests.filter((r) => r.ifIgnored.gone);
    expect(mit).toHaveLength(18);
    for (const r of mit) for (const id of r.ifIgnored.gone!) expect(content.villagers.some((v) => v.id === id), r.id).toBe(true);
  });
});
