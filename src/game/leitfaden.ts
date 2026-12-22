// Leitfaden: what the keeper should do next, and what tonight will do to the fog. Pure, derived from the run state
// only (no DOM), so it never gets out of step with the rules. Shown in the HUD (src/ui/leitfaden.ts).
import { raetsel } from "./entdeckung.ts";
import { BALANCE } from "./balance.ts";
import { conditions, day, lampTest, phase, villagerOf, theoryStatus, type RunState } from "./run.ts";
import type { GameContent } from "./content.ts";
import { lampenNoetig, lampenRing, naechteNoetig, nebelOf, nebelRuhig, ringNaechte } from "./nebel.ts";
import { GRENZE_ID } from "./journey.ts";
import { NEBEL } from "./nebel-werte.ts";
import { meisterBrennt, zettelAktiv, zettelFlasche, zettelText } from "./einstieg.ts";
import { zaehlerOf } from "./statistik.ts";
import { have } from "./verarbeiten.ts";

export type Schritt = { readonly ziel: string; readonly tipp: string; readonly id: string };

/** Fog change tonight, as far as the keeper can know it (tongues roll at night and are only hinted). */
export type Vorschau = { readonly delta: number; readonly teile: readonly string[]; readonly zungen: boolean; readonly hausFaellt: boolean };

export function nachtVorschau(s: RunState): Vorschau {
  const d = day(s);
  const teile: string[] = [`+${BALANCE.fogBase} jede Nacht`];
  let delta: number = BALANCE.fogBase;
  const overdue = s.requests.filter((r) => r.status === "open" && r.deadline !== null && r.deadline <= d).length;
  if (overdue) { delta += overdue * BALANCE.fogPerOverdue; teile.push(`+${overdue * BALANCE.fogPerOverdue} unerledigte Anliegen mit Frist heute`); }
  const calls = s.fogCalls * BALANCE.fogPerCall + s.backfires * BALANCE.fogPerBackfire;
  if (calls) { delta += calls; teile.push(`+${calls} Gebräu, die der Nebel gehört hat`); }
  const night = { ...conditions(s), phase: "night" as const };
  const holding = s.lamps.filter((l) => l.nightsLeft > 0 && lampTest(s, l.fuel, l.frame, night, l.ring)).length;
  if (holding) { delta += holding * BALANCE.fogPerLamp; teile.push(`${holding * BALANCE.fogPerLamp} Laternen, die heute halten`); }
  const unsure = s.lamps.length - holding;
  if (unsure > 0) teile.push(`${unsure} ${unsure === 1 ? "Laterne hält" : "Laternen halten"} bei diesem Wetter nicht`);
  if (nebelRuhig(s)) delta = Math.min(0, delta);
  const after = Math.max(0, Math.min(BALANCE.fogLossLevel, s.fog + delta));
  const hausFaellt = Math.floor(after / BALANCE.fogLevelsPerHouse) - 1 > s.housesLost;
  return { delta, teile, zungen: nebelOf(s).zungen.length > 0, hausFaellt };
}

const front = (s: RunState) => s.lamps.filter((l) => l.ring === lampenRing(s) && l.nightsLeft > 0).length;

function ziel(s: RunState): string {
  const n = nebelOf(s);
  if (n.epilog) return "Letzthof ist frei. Spiel weiter, so lange du magst.";
  const target = lampenRing(s);
  if (target >= 4) return `Halte die Nebelgrenze: ${lampenNoetig(4)} Grenzlaternen müssen halten.`;
  const naechte = naechteNoetig(target), folge = naechte > 1 ? `, ${naechte} Nächte in Folge (${ringNaechte(s)}/${naechte})` : "";
  if (s.ring >= 3) return n.grenze === "zu" ? `Halte Ring 3: ${lampenNoetig(3)} Laternen an seiner Front${folge}.` : "Geh durchs Tor zur Nebelgrenze.";
  return `Öffne Ring ${s.ring + 1}: ${lampenNoetig(target)} Laternen müssen ${naechte > 1 ? `halten${folge}` : "in einer Nacht halten"}. Es ${front(s) === 1 ? "brennt" : "brennen"} ${front(s)}.`;
}

/** The single most useful next step. `where` is where the keeper stands. */
export function naechsterSchritt(s: RunState, c: GameContent | null, where: "werkstatt" | "dorf" | "garten"): Schritt {
  const z = ziel(s);
  const d = day(s);
  const done = s.requests.some((r) => r.status === "done");
  const signed = s.potions.filter((p) => p.sign);
  const open = s.requests.filter((r) => r.status === "open");
  if (s.lost) return { id: "verloren", ziel: z, tipp: "Letzthof ist verloren. Das Lehrbuch bleibt für die nächste Welt." };
  if (!s.facts.length && where !== "werkstatt") return { id: "werkstatt", ziel: z, tipp: "Geh in die Werkstatt: die Tür in der Mitte des Platzes, dort E drücken (oder hinklicken)." };
  if (!s.facts.length) return { id: "brauen", ziel: z, tipp: "Geh an die Werkbank (hinten an der Wand) und drück E. Klick zwei, drei Zutaten an, dann Brauen." };
  if (s.journey) {
    const ar = s.requests.find((r) => r.id === s.journey!.requestId);
    const rq = ar && c?.requests.find((x) => x.id === ar.request);
    const ziel = s.journey.requestId === GRENZE_ID ? "zur Nebelgrenze" : rq?.journey?.nameTo ?? "zum Ziel";
    const done = !!ar?.journeyDone || (s.journey.requestId === GRENZE_ID && nebelOf(s).grenze === "kompass");
    return { id: "unterwegs", ziel: z, tipp: done
      ? "Am Ziel warst du. Zurück geht es über die Steine zum Tor (E am Tor)."
      : `Du bist unterwegs ${ziel}. Bleib auf den Steinen: Daneben wartet der Nebel. Was am Wegrand liegt, hebst du mit E auf. Am Ziel drückst du E.` };
  }
  const urgent = open.find((r) => r.deadline !== null && r.deadline <= d);
  if (urgent) {
    const who = (c && villagerOf(c, urgent.villager)?.name) ?? "Jemand";
    return { id: "frist", ziel: z, tipp: `${who} braucht heute noch Hilfe (Q). Läuft die Frist ab, steigt der Nebel.` };
  }
  const pfad = open.find((r) => !r.journeyDone && c?.requests.find((x) => x.id === r.request)?.journey);
  if (pfad && (zaehlerOf(s).journeys ?? 0) === 0 && s.potions.some((p) => !!p.sign)) {
    const who = (c && villagerOf(c, pfad.villager)?.name) ?? "Jemand";
    return { id: "pfad", ziel: z, tipp: `${who} schickt dich in den Nebel. Im Anliegen (Q) auf „Aufbrechen“, dann durchs Tor. Bleib auf den Steinen: Wer daneben tritt, muss kämpfen. Nimm Fläschchen mit Zeichen mit, sie sind deine Waffen. Am Ziel wartet ein Wächter; du kannst jederzeit fliehen und wiederkommen.` };
  }
  const night = phase(s) === "dusk" || phase(s) === "night";
  const needed = lampenNoetig(lampenRing(s));
  const nachZettel = zettelFlasche(s);
  if (nachZettel && !s.lamps.some((l) => l.ring === s.ring && l.fuel.name !== "Des Meisters Licht")) return { id: "zettel-pfahl", ziel: z, tipp: `„${nachZettel.name}“ ist nach dem Zettel gebraut. Bring es zu einem Laternenpfahl am Rand (E): Dort steht, ob es heute Nacht hält. Wenn nicht, sagt dir der Pfahl, welche verwischte Menge du ändern musst.` };
  if (!done && signed.length && open.length && s.knownEffects.length === 0) return { id: "uebergeben", ziel: z, tipp: "Du hast ein Fläschchen mit Zeichen. Lies die Anliegen (Q) und gib es jemandem, dessen Leiden dazu passen könnte: Wirkt es, lernst du das Zeichen. Oder zeig es an einem Laternenpfahl am Rand (E): Ein Bann gibt sich dort zu erkennen." };
  const ownLit = (zaehlerOf(s).lampsLit ?? 0) > 0;
  const zettel = zettelAktiv(s);
  const ownFront = s.lamps.some((l) => l.ring === s.ring && l.fuel.name !== "Des Meisters Licht");
  const fehlt = zettel && front(s) < needed
    ? zettel.materials.find((m, j) => have(s, m, zettel.processes?.[j] ?? "none") < (zettel.doses?.[j] ?? 1)) : undefined;
  if (fehlt) {
    const mat = s.world.materials.find((m) => m.id === fehlt);
    const name = mat?.name ?? fehlt;
    const growing = s.beds.some((b) => b.material === fehlt);
    return { id: "zettel-fehlt", ziel: z, tipp: mat?.plant
      ? (growing ? `Dir geht ${name} aus. Im Garten wächst schon welches nach; bis dahin hilft Nachfragen und Probieren.`
        : (s.stock[fehlt] ?? 0) > 0 ? `Dir geht ${name} aus, und der Zettel braucht es. Säe den Rest im Garten (südlich vom Platz): Nach ${BALANCE.growDays} Tagen erntest du ${BALANCE.harvest}.`
        : `${name} ist alle, und der Zettel braucht es. Morgen früh wächst am Zaun ein Schössling: Säe ihn im Garten (südlich vom Platz).`)
      : `Dir geht ${name} aus, und der Zettel braucht es. Hol Nachschub am Brunnen (E): Jeden Morgen liegt dort neues bereit.` };
  }
  if (zettel && !ownFront && (s.ring > 0 || !ownLit)) {
    const left = s.lamps.find((l) => l.fuel.name === "Des Meisters Licht")?.nightsLeft ?? 0;
    const brennt = s.ring === 0 && meisterBrennt(s) ? ` Seine Laterne brennt noch ${left} ${left === 1 ? "Nacht" : "Nächte"}.` : "";
    const wer = zettel.von ? `Zettel von ${zettel.von}` : "Zettel des Meisters";
    return { id: "zettel", ziel: z, tipp: `${wer}: ${zettelText(s)} Brau es nach (an der Werkbank: „Zettel auflegen“), probier die Mengen, und prüf die Fläschchen am Laternenpfahl (E).${brennt}` };
  }
  if (!s.lamps.some((l) => l.fuel.name !== "Des Meisters Licht") && !ownLit && (night || d >= 2 || s.fog >= 3)) return s.potions.length
    ? { id: "laterne", ziel: z, tipp: "Der Nebel steigt jede Nacht. Geh zu einem Laternenpfahl am Rand (E) und prüf deine Fläschchen: Dort steht, ob eins gegen die Nebelfront halten wird. Nur ein bannendes Fläschchen mit Zeichen hält." }
    : { id: "laterne-brauen", ziel: z, tipp: "Der Nebel steigt jede Nacht. Brau Fläschchen, bis welche ein Zeichen tragen, und prüf sie an einem Laternenpfahl am Rand (E). Nur ein bannendes Gebräu hält den Nebel." };
  if (!done && !signed.length && s.facts.length < 8) return { id: "probieren", ziel: z, tipp: "Brau weiter mit anderen Zutaten, Mengen und Reihenfolgen. Nur ein Fläschchen mit einem Zeichen wirkt bei den Leuten." };
  if (!done && signed.length && open.length) return { id: "uebergeben", ziel: z, tipp: "Du hast ein Fläschchen mit Zeichen. Lies die Anliegen (Q) und gib es jemandem, dessen Leiden dazu passen könnte. Wirkt es, lernst du das Zeichen." };
  if (!done && !signed.length) return { id: "notizbuch", ziel: z, tipp: "Noch kein Zeichen? Schau ins Notizbuch (N): Welche Zutat macht was? Probier Paare, die sich ähnlich anfühlen." };
  if (lampenRing(s) >= 4 && front(s) >= needed && !nebelOf(s).erinnert) {
    const n = nebelOf(s).grenzeNaechte, soon = s.lamps.filter((l) => l.ring >= 4 && l.nightsLeft <= 1).length;
    return { id: "grenze-halten", ziel: z, tipp: `Die Grenzlaternen halten (${n} von ${NEBEL.grenzeNaechte} Nächten in Folge). Reißt die Reihe, beginnt sie von vorn.${soon ? ` ${soon === 1 ? "Eine Laterne erlischt" : `${soon} Laternen erlöschen`} nach dieser Nacht: brenn rechtzeitig nach.` : ""}` };
  }
  if (front(s) < needed && s.lamps.length && night) return { id: "mehr-laternen", ziel: z, tipp: `Erst ${front(s)} von ${needed} Laternen brennen an der Front. Am Pfahl siehst du, welches Fläschchen halten wird; was einmal hält, kannst du nachbrauen.` };
  if (nebelOf(s).grenze === "offen" && !s.journey) return { id: "grenze-weg", ziel: z, tipp: "Hinter dem Tor beginnt der Grenzpfad. An seinem Ende wacht der Nebelkern über den Nebelkompass. Nimm starke Fläschchen mit, am besten welche mit bekannter Wirkung; fliehen kannst du jederzeit." };
  if (s.ring >= 1 && lampenRing(s) <= 3 && front(s) < needed && !s.lamps.some((l) => l.ring === lampenRing(s))) return { id: "neue-front", ziel: z, tipp: `An diesem Ring ist der Nebel anders. Was am letzten hielt, hält hier selten. Am Laternenpfahl (E) steht oben, woraus diese Front gemacht ist, und darunter für jedes deiner Fläschchen, ob es heute Nacht hält. Ein Bann muss genau dagegen stehen.` };
  const seeds = s.world.materials.filter((m) => m.plant && (s.stock[m.id] ?? 0) > 0);
  if (seeds.length && s.beds.some((b) => !b.material)) return { id: "garten", ziel: z, tipp: "Im Garten (südlich vom Platz) liegt ein Beet leer. Säen bringt Nachschub an Zutaten." };
  const reif = s.theories.some((t) => { const r = theoryStatus(s, t); return r.status === "bewiesen" && !!r.lawId && !s.codex.includes(r.lawId); });
  if (reif) return { id: "kodex", ziel: z, tipp: "Eine deiner Theorien ist bewiesen und ein Gesetz dieser Welt. Schreib sie im Notizbuch (N) in den Kodex: Das drängt den Nebel zurück und macht deine Vorhersagen genauer." };
  const offen = s.codex.length < 2 ? raetsel(s)[0] : undefined;
  if (offen) return { id: "raetsel", ziel: z, tipp: `Im Notizbuch (N) steht ein Rätsel: ${offen.titel}. Dort wirkt ein Gesetz, das du noch nicht kennst. Schau, was die Befunde gemeinsam haben, und schreib eine Theorie auf.` };
  if (!s.theories.length && s.facts.length >= 5) return { id: "theorie", ziel: z, tipp: "Schreib im Notizbuch (N) unter Theorien eine Vermutung auf. Bewiesene Gesetze im Kodex drängen den Nebel zurück." };
  if (open.length) return { id: "anliegen", ziel: z, tipp: `${open.length} ${open.length === 1 ? "Anliegen wartet" : "Anliegen warten"} (Q). Nachfragen verrät, was verboten ist und wann es wirken soll.` };
  return { id: "laternen", ziel: z, tipp: "Brenn mehr Laternen gegen die Front. Wenn genug in einer Nacht halten, weicht der Nebel einen Ring zurück." };
}
