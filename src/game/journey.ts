// Expeditions (Seb 2026-12-19): outside Letzthof you only walk a narrow path to a destination after a villager's
// assignment. Stepping into the fog off the path starts a fight. Pure rules; src/world draws the path.
import { plus } from "./umstand.ts";
import { stream } from "../magic/index.ts";
import { spoils, type Fight } from "../combat/fight.ts";
import { BEUTE, KAMPF } from "../combat/werte.ts";
import { wen } from "../combat/wesen.ts";
import type { GameContent } from "./content.ts";
import { BALANCE } from "./balance.ts";
import { log, matName, type RunState } from "./run.ts";
import { kann } from "./handgriffe.ts";
import { zaehle } from "./statistik.ts";
import { T as NEBEL_TEXT, kompassFinden, nebelOf } from "./nebel.ts";
import { gabe, wegOf } from "./wege.ts";

/** The border journey has no request: it uses this id. */
export const GRENZE_ID = -1;

export function startJourney(s: RunState, c: GameContent, requestId: number): { ok: boolean; text: string } {
  const ar = s.requests.find((r) => r.id === requestId && r.status === "open");
  const r = ar && c.requests.find((x) => x.id === ar.request);
  if (!ar || !r?.journey) return { ok: false, text: "Für dieses Anliegen gibt es keinen Weg hinaus." };
  if (ar.journeyDone) return { ok: false, text: "Den Weg bist du schon gegangen." };
  s.journey = { requestId, ring: r.journey.ring, destination: r.journey.destination };
  log(s, `Du gehst ${r.journey.nameTo}. ${r.journey.directions[r.journey.directions.length - 1] ?? ""}`, "fog");
  return { ok: true, text: r.journey.directions[0] ?? r.journey.goal };
}

/** Materials of the journey's ring that carry a tag (fetch_material), or any of that ring. */
function ringMaterials(s: RunState, ring: number, tag?: string) {
  const all = s.world.materials.filter((m) => m.ring <= Math.max(ring, s.ring));
  const tagged = tag ? all.filter((m) => m.tags.includes(tag as never)) : [];
  return tagged.length ? tagged : all.filter((m) => m.ring === Math.min(ring, 3)).length ? all.filter((m) => m.ring === Math.min(ring, 3)) : all;
}

/** The path to the Nebelgrenze, open once the lamps of the last ring hold (src/game/nebel.ts). */
export function startGrenze(s: RunState): { ok: boolean; text: string } {
  const n = nebelOf(s);
  if (n.grenze === "zu") return { ok: false, text: "Ohne Auftrag führt kein Pfad hinaus." };
  s.journey = { requestId: GRENZE_ID, ring: 4, destination: "grenze" };
  log(s, `Du gehst ${NEBEL_TEXT.grenze.pfadNameZu}.`, "fog");
  return { ok: true, text: `Du gehst ${NEBEL_TEXT.grenze.pfadNameZu}.` };
}

export function arrive(s: RunState, c: GameContent): string {
  const j = s.journey;
  if (!j) return "";
  if (j.requestId === GRENZE_ID) return kompassFinden(s);
  const ar = s.requests.find((r) => r.id === j.requestId);
  const r = ar && c.requests.find((x) => x.id === ar.request);
  if (!ar || !r?.journey) return "";
  if (ar.journeyDone) return "Hier warst du schon.";
  ar.journeyDone = true;
  zaehle(s, "journeys");
  let extra = "";
  if (r.journey.task === "fetch_material") {
    const m = stream(s.seed, `fund-ziel-${ar.id}`).pick(ringMaterials(s, j.ring, r.journey.materialTag));
    s.stock[m.id] = (s.stock[m.id] ?? 0) + 3;
    extra = ` Du nimmst etwas mit: ${matName(s, m.id)} (3).`;
  }
  log(s, `${r.journey.atDestination}${extra}`, "voice");
  s.achievements.push("journey");
  return `${r.journey.atDestination}${extra}`;
}

export function find(s: RunState, index: number): string {
  const j = s.journey;
  if (!j) return "";
  const w = wegOf(s)!;
  if (w.funde.includes(index)) return "";
  const m = stream(s.seed, `fund-${j.requestId}-${index}`).pick(ringMaterials(s, j.ring));
  // Keepsakes for gatherers make the first find of a path worth more
  const n = 1 + (w.funde.length ? 0 : gabe(s, "sammler") + (kann(s, "wegkunde") ? BALANCE.handgriffe.funde : 0) + plus(s, "funde"));
  w.funde.push(index);
  s.stock[m.id] = (s.stock[m.id] ?? 0) + n;
  return `Am Wegrand: ${matName(s, m.id)}${n > 1 ? ` (${n})` : ""}.`;
}

export function endJourney(s: RunState): void {
  s.journey = null;
}

/**
 * The ring's boss guards the destination of the first journey into that ring (docs/KAMPF.md): returns the ring whose
 * boss stands at this journey's destination, or null. Beaten bosses stay beaten for the run.
 */
export function bossAt(s: RunState): number | null {
  const j = s.journey;
  if (!j) return null;
  // The Nebelgrenze (ring 4) has its own boss, the Nebelkern, guarding the compass
  // (only until the compass is found: later visits to the border are for nebelwand's materials)
  if (j.requestId === GRENZE_ID && nebelOf(s).grenze === "kompass") return null;
  const ring = j.requestId === GRENZE_ID ? 4 : Math.min(j.ring, s.ring);
  return (s.bossesBeaten ?? []).includes(ring) ? null : ring;
}

/**
 * After a fight: spent potions are gone; a loss sends you home and the fog rises. A win leaves spoils, a clean win
 * (no wound taken) one more (BEUTE.cleanBonus). Returns the spoils as lines for the result screen.
 */
/** `unterwegs`: co-op, the other keeper is still out there, so the journey goes on without this one. */
export function afterFight(s: RunState, f: Fight, unterwegs = false): string[] {
  let lines: string[] = [];
  s.potions = s.potions.filter((p) => !f.spent.includes(p.id));
  zaehle(s, "potionsUsed", f.spent.length);
  zaehle(s, f.outcome === "won" ? "fightsWon" : f.outcome === "fled" ? "fightsFled" : "fightsLost");
  if (f.outcome === "won" && f.creature.boss) {
    s.bossesBeaten = [...(s.bossesBeaten ?? []), f.creature.ring];
    s.achievements.push("boss");
    log(s, `${f.creature.name.charAt(0).toUpperCase() + f.creature.name.slice(1)} ist fort. Der Weg dahinter liegt offen, und in Letzthof erzählt man es sich bis in die Nacht.`, "win");
  } else if (f.outcome === "won") { s.achievements.push("fight"); log(s, `Du hast ${wen(f.creature.name)} im Nebel vertrieben.`, "win"); }
  if (f.outcome === "won") {
    const drop = spoils(s.world, f.creature, `${s.seed}:${s.time}:${f.creature.id}`, f.startC);
    if (drop.length && f.stats.taken === 0) drop[0] = [drop[0]![0], drop[0]![1] + BEUTE.cleanBonus];
    if (drop.length && f.stats.finish) { const i = drop.length - 1; drop[i] = [drop[i]![0], drop[i]![1] + BEUTE.styleBonus]; }
    const mehr = gabe(s, "beute");
    if (drop.length && mehr) drop[0] = [drop[0]![0], drop[0]![1] + mehr];
    for (const [id, n] of drop) s.stock[id] = (s.stock[id] ?? 0) + n;
    if (drop.length) log(s, `Wo es stand, liegt etwas im Matsch: ${drop.map(([id, n]) => `${matName(s, id)} (${n})`).join(", ")}. Es war daraus gemacht.`, "win");
    lines = drop.map(([id, n]) => `${matName(s, id)} × ${n}`);
  }
  if (f.outcome === "lost") {
    s.fog = Math.max(s.fog, Math.min(BALANCE.fogLossLevel, s.fog + KAMPF.fogOnDefeat));
    if (!unterwegs) s.journey = null;
    log(s, "Jemand findet dich am Tor, nass bis auf die Knochen. Du weißt nicht, wie du zurückgekommen bist. Der Nebel ist näher.", "danger");
  }
  return lines;
}
