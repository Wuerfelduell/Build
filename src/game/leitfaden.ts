// Leitfaden: what the keeper should do next, and what tonight will do to the fog. Pure, derived from the run state
// only (no DOM), so it never gets out of step with the rules. Shown in the HUD (src/ui/leitfaden.ts).
import { raetsel } from "./entdeckung.ts";
import { BALANCE } from "./balance.ts";
import { checkNeeds, conditions, day, lampTest, phase, requestOf, seedPrice, seedsForSale, villagerOf, theoryStatus, type ActiveRequest, type Potion, type RunState } from "./run.ts";
import { vesselById } from "../magic/grammar/vessels.ts";
import type { Process } from "../magic/types.ts";
import type { GameContent } from "./content.ts";
import { lampenNoetig, lampenRing, naechteNoetig, nebelOf, nebelRuhig, ortName, ringNaechte } from "./nebel.ts";
import { istNeu } from "./einfuehrung.ts";
import { GRENZE_ID } from "./journey.ts";
import { NEBEL } from "./nebel-werte.ts";
import { banntJetzt, meisterBrennt, passt, zettelAktiv, zettelFlasche, zettelText } from "./einstieg.ts";
import { seiteMit } from "./kunst.ts";
import { zaehlerOf } from "./statistik.ts";
import { nebelMehr, plus, reifTage, wirksameLaternen } from "./umstand.ts";
import { STATIONEN, usable, type StationId } from "./stationen.ts";
import { have } from "./verarbeiten.ts";

/** Where in the world the step happens, for the arrow (szene.ts): a place by its kind, a station, or a person. */
export type Ort = { readonly platz: "werkstatt" | "laterne" | "brunnen" | "beet" | "tor" | "kraemer" } | { readonly station: StationId } | { readonly person: string };
/** One step: what to do in a few words, how, and the ring's goal behind it. */
export type Schritt = { readonly id: string; readonly kurz: string; readonly ziel: string; readonly tipp: string; readonly ort?: Ort };
type Roh = Omit<Schritt, "kurz"> & { readonly kurz?: string };

/** Fog change tonight, as far as the keeper can know it (tongues roll at night and are only hinted). */
export type Vorschau = { readonly delta: number; readonly teile: readonly string[]; readonly zungen: boolean; readonly hausFaellt: boolean };

export function nachtVorschau(s: RunState): Vorschau {
  const d = day(s);
  const grund = BALANCE.fogBase + nebelMehr(s);
  const teile: string[] = [`+${grund} jede Nacht`];
  let delta: number = grund;
  const overdue = s.requests.filter((r) => r.status === "open" && r.deadline !== null && r.deadline <= d).length;
  if (overdue) { delta += overdue * BALANCE.fogPerOverdue; teile.push(`+${overdue * BALANCE.fogPerOverdue} unerledigte Anliegen mit Frist heute`); }
  const calls = s.fogCalls * BALANCE.fogPerCall + s.backfires * BALANCE.fogPerBackfire;
  if (calls) { delta += calls; teile.push(`+${calls} Gebräu, die der Nebel gehört hat`); }
  const night = { ...conditions(s), phase: "night" as const };
  const haelt = (l: RunState["lamps"][number]) => l.nightsLeft > 0 && lampTest(s, l.fuel, l.frame, night, l.ring);
  const holding = s.lamps.filter(haelt).length;
  const vorn = s.lamps.filter((l) => haelt(l) && l.ring === lampenRing(s)).length, wirksam = wirksameLaternen(s, vorn, holding - vorn);
  if (wirksam) { delta += wirksam * BALANCE.fogPerLamp; teile.push(`${wirksam * BALANCE.fogPerLamp} Laternen, die heute halten`); }
  if (wirksam < holding) teile.push(`${holding - vorn} davon hinter der Front: Sie zählen nur halb`);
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
  if (target >= 4) return `Halte die Nebelgrenze: ${lampenNoetig(4, s)} Grenzlaternen müssen halten.`;
  const naechte = naechteNoetig(target), folge = naechte > 1 ? `, ${naechte} Nächte in Folge (${ringNaechte(s)}/${naechte})` : "";
  const stand = `${front(s)} von ${lampenNoetig(target, s)} Laternen brennen${folge}`;
  if (s.ring >= 3) return n.grenze === "zu" ? `Ring 3 halten: ${stand}.` : "Geh durchs Tor zur Nebelgrenze.";
  if (naechte === 1 && front(s) >= lampenNoetig(target, s)) return `Heute Nacht weicht der Nebel, wenn alle halten: ${stand}.`;
  return `Ring ${s.ring + 1} öffnen: ${stand}.`;
}

/** The headline of each step. A step may bring its own. */
const KURZ: Record<string, string> = {
  verloren: "Letzthof ist verloren", werkstatt: "Geh in die Werkstatt", brauen: "Geh an die Werkbank", unterwegs: "Bleib auf den Steinen",
  frist: "Heute läuft eine Frist ab", zunge: "Eine Nebelzunge liegt im Dorf", pfad: "Ein Weg in den Nebel", "zettel-pfahl": "Geh zu einem Laternenpfahl", uebergeben: "Hilf jemandem damit",
  "zettel-fehlt": "Hol Nachschub", zettel: "Brau das Licht vom Zettel", laterne: "Prüf deine Fläschchen am Pfahl", "laterne-brauen": "Brau ein Licht gegen den Nebel",
  probieren: "Brau weiter", notizbuch: "Schau ins Notizbuch", "grenze-halten": "Halt die Grenze", "mehr-laternen": "Noch mehr Laternen", "grenze-weg": "Geh durchs Tor",
  "neue-front": "Ein anderer Nebel", garten: "Säe ein Beet", kodex: "Schreib das Gesetz auf", raetsel: "Ein Rätsel im Notizbuch", theorie: "Schreib eine Vermutung auf",
  anliegen: "Hilf den Leuten", laternen: "Brenn mehr Laternen", warten: "Warte auf den Morgen",
};
const ORT: Record<string, Ort> = {
  werkstatt: { platz: "werkstatt" }, brauen: { station: "werkbank" }, "zettel-pfahl": { platz: "laterne" }, laterne: { platz: "laterne" }, zettel: { station: "werkbank" },
  "laterne-brauen": { station: "werkbank" }, probieren: { station: "werkbank" }, garten: { platz: "beet" }, "grenze-weg": { platz: "tor" }, "neue-front": { platz: "laterne" },
};

/** Whose request runs out today. The guide names them in a line of their own all day; as the next step they come up only once the lamps are cared for, or in the evening. */
export const heuteFaellig = (s: RunState): ActiveRequest[] => s.requests.filter((r) => r.status === "open" && r.deadline !== null && r.deadline <= day(s));
const vorname = (c: GameContent | null, id: string) => (c && villagerOf(c, id)?.name.split(" ")[0]) ?? "Jemand";
const aufzaehlen = (xs: readonly string[]) => xs.length > 1 ? `${xs.slice(0, -1).join(", ")} und ${xs.at(-1)}` : xs[0] ?? "";
/** Today's deadlines in one line, or null. */
export const fristZeile = (s: RunState, c: GameContent | null): string | null => {
  const wer = [...new Set(heuteFaellig(s).map((r) => vorname(c, r.villager)))];
  return wer.length ? `Heute noch: ${aufzaehlen(wer)}` : null;
};

/** The single most useful next step. `where` is where the keeper stands. */
export function naechsterSchritt(s: RunState, c: GameContent | null, where: "werkstatt" | "dorf" | "garten"): Schritt {
  const r = schritt(s, c, where);
  return { ...r, kurz: r.kurz ?? KURZ[r.id] ?? "Dein nächster Schritt", ...(r.ort || ORT[r.id] ? { ort: r.ort ?? ORT[r.id]! } : {}) };
}

/** Does this bottle settle this open request, as far as the keeper can know (a known sign, strong enough)? */
export function hilftSicher(s: RunState, c: GameContent, r: ActiveRequest, flasche: Potion): boolean {
  const q = r.status === "open" ? requestOf(c, r) : undefined, p = (q && seiteMit(flasche, q.needs.anyOf, q.needs.minPotency)) ?? flasche;
  return !!q && !!p.effect && s.knownEffects.includes(p.effect) && q.needs.anyOf.includes(p.effect as never) && p.potency >= q.needs.minPotency && (!q.journey || !!r.journeyDone);
}

/**
 * The first person to help, with the light the keeper can already brew: only before any request was done, and only a
 * request this light really settles (the first bottle handed over must not fail for a rule nobody has told yet).
 */
function ersteHilfe(s: RunState, c: GameContent): { wer: string; name: string; mit: Potion | null; jetzt: boolean } | null {
  if (s.requests.some((r) => r.status === "done") || !s.knownEffects.includes("ward")) return null;
  const da = s.potions.filter((p) => p.effect === "ward");
  const fuel = s.lamps.find((l) => l.ring === s.ring && l.fuel.effect === "ward" && l.fuel.name !== "Des Meisters Licht")?.fuel;
  for (const p of [...da, ...(fuel ? [fuel] : [])]) {
    const r = s.requests.find((x) => hilftSicher(s, c, x, p) && !requestOf(c, x)!.constraints.some((k) => k.kind === "useAt") && checkNeeds(s, requestOf(c, x)!, p, "any").ok);
    if (r) return { wer: r.villager, name: villagerOf(c, r.villager)?.name.split(" ")[0] ?? "Jemand", mit: da.includes(p) ? p : null, jetzt: banntJetzt(s, p.exp) };
  }
  return null;
}

function schritt(s: RunState, c: GameContent | null, where: "werkstatt" | "dorf" | "garten"): Roh {
  const z = ziel(s);
  const d = day(s);
  const done = s.requests.some((r) => r.status === "done");
  const signed = s.potions.filter((p) => p.sign);
  const open = s.requests.filter((r) => r.status === "open");
  if (s.lost) return { id: "verloren", ziel: z, tipp: "Das Lehrbuch bleibt für die nächste Welt." };
  if (!s.facts.length && where !== "werkstatt") return { id: "werkstatt", ziel: z, tipp: "Die Tür am großen Haus auf dem Platz. Drück davor E oder klick sie an." };
  if (!s.facts.length) return { id: "brauen", ziel: z, tipp: s.zettel ? "Dort liegt der Zettel des alten Meisters. Leg ihn auf und brau, was darauf steht." : "Sie steht hinten an der Wand. Klick zwei, drei Zutaten an, dann „Brauen“." };
  if (s.journey) {
    const ar = s.requests.find((r) => r.id === s.journey!.requestId);
    const rq = ar && c?.requests.find((x) => x.id === ar.request);
    const ziel = s.journey.requestId === GRENZE_ID ? "zur Nebelgrenze" : rq?.journey?.nameTo ?? "zum Ziel";
    const done = !!ar?.journeyDone || (s.journey.requestId === GRENZE_ID && nebelOf(s).grenze === "kompass");
    return done ? { id: "unterwegs", kurz: "Zurück zum Tor", ziel: z, tipp: "Am Ziel warst du. Geh über die Steine zurück nach Letzthof." }
      : { id: "unterwegs", ziel: z, tipp: `Du gehst ${ziel}. Neben den Steinen wartet der Nebel. Was am Weg liegt, hebst du mit E auf.` };
  }
  const night = phase(s) === "dusk" || phase(s) === "night";
  const needed = lampenNoetig(lampenRing(s), s), fehlen = needed - front(s);
  const ownLit = (zaehlerOf(s).lampsLit ?? 0) > 0;
  // Tonight's lamps first, then today's deadlines; from dusk on the other way round: a lamp can still burn tomorrow
  const faellig = heuteFaellig(s), frist: Roh | null = faellig.length ? { id: "frist", kurz: faellig.length === 1 ? `Hilf ${vorname(c, faellig[0]!.villager)} noch heute` : "Heute laufen Fristen ab", ziel: z,
    tipp: `${aufzaehlen([...new Set(faellig.map((r) => vorname(c, r.villager)))])} ${faellig.length === 1 ? "wartet" : "warten"} nur noch bis heute Nacht (Q). Läuft die Frist ab, steigt der Nebel.`, ort: { person: faellig[0]!.villager } } : null;
  if (frist && night) return frist;
  const zettel = zettelAktiv(s);
  const ownFront = s.lamps.some((l) => l.ring === s.ring && l.fuel.name !== "Des Meisters Licht");
  // First help: the light just brewed for the lamp settles someone's trouble too
  const hilfe = c && ownFront ? ersteHilfe(s, c) : null;
  if (hilfe?.mit) return { id: "uebergeben", kurz: `Hilf ${hilfe.name}`, ziel: z, tipp: `„${hilfe.mit.name}“ bannt, und genau das hilft ${hilfe.name}. Rede mit ${hilfe.name} und übergib es.`, ort: { person: hilfe.wer } };
  const zettelBraucht = (m: string, p: Process) => zettel!.materials.reduce((n, x, k) => n + (x === m && (zettel!.processes?.[k] ?? "none") === p ? zettel!.doses?.[k] ?? 1 : 0), 0);
  const knapp = zettel?.materials.find((m, j) => { const p = zettel.processes?.[j] ?? "none"; return have(s, m, p) < zettelBraucht(m, p); });
  // The note wants something ground or burnt, and it is there raw: that is work at a station, not a trip to the well
  const roh = zettel && fehlen > 0 ? zettel.materials.map((m, j) => ({ m, p: zettel.processes?.[j] ?? ("none" as Process) }))
    .find(({ m, p }) => p !== "none" && have(s, m, p) < zettelBraucht(m, p) && (s.stock[m] ?? 0) >= zettelBraucht(m, p) - have(s, m, p) && !s.pending.some((x) => x.material === m)) : undefined;
  const geraet = roh && STATIONEN.find((x) => x.process === roh.p && usable(x.id, s.ring));
  if (hilfe?.jetzt && zettel && !knapp) return { id: "nachbrauen", kurz: "Brau das Licht noch einmal", ziel: z, tipp: `Was den Nebel bannt, hilft auch ${hilfe.name}. Auf dem Zettel stehen jetzt die richtigen Mengen.`, ort: { station: "werkbank" } };
  const pfad = open.find((r) => !r.journeyDone && c?.requests.find((x) => x.id === r.request)?.journey);
  // In some worlds the light shows its sign only at certain hours: the lamp held, but the bottle looked dead
  const stumm = !done && zettel && !knapp && !s.knownEffects.includes("ward") ? s.lamps.find((l) => l.ring === s.ring && l.fuel.name !== "Des Meisters Licht" && l.fuel.effect !== "ward")?.fuel : undefined;
  const zeigt = stumm && zettel ? s.potions.find((p) => p.effect === "ward" && passt(zettel, p.exp)) : undefined;
  if (zeigt) return { id: "zettel-pfahl", kurz: "Halt es an den Laternenpfahl", ziel: z, tipp: `„${zeigt.name}“ trägt jetzt ein Zeichen. Am Pfahl erfährst du, was es bedeutet.` };
  if (stumm && banntJetzt(s, stumm.exp)) return { id: "nachbrauen", kurz: "Brau das Licht noch einmal", ziel: z, ort: { station: "werkbank" },
    tipp: `Deine Laterne hält, aber „${stumm.name}“ trug kein Zeichen dafür. Manches wirkt nur zu bestimmten Stunden. Vielleicht jetzt?` };
  const nachZettel = zettelFlasche(s);
  if (nachZettel && !ownFront) return { id: "zettel-pfahl", ziel: z, tipp: `Bring „${nachZettel.name}“ zu einem Pfahl am Dorfrand. Dort steht, ob es den Nebel heute Nacht hält.` };
  if (!done && signed.length && open.length && s.knownEffects.length === 0) return { id: "uebergeben", ziel: z, tipp: "Lies die Anliegen (Q) und gib dein Fläschchen jemandem, zu dessen Leiden das Zeichen passen könnte. Wirkt es, kennst du das Zeichen." };
  const fuerHeute = zettel && ownFront && fehlen > 0 ? s.potions.find((p) => s.vessels.some((f) => lampTest(s, p, f))) : undefined;
  const nochN = `Noch ${fehlen} ${fehlen === 1 ? "Laterne" : "Laternen"}`;
  if (fuerHeute) return { id: "mehr-laternen", kurz: nochN, ziel: z, tipp: `„${fuerHeute.name}“ hält heute Nacht. Zünd damit an einem Pfahl die nächste an.`, ort: { platz: "laterne" } };
  // Not before the first own lamp and the first person helped, and lamps for tonight come first: one thing at a time
  if (pfad && (ownLit || !zettel) && (done || d >= 2) && (fehlen <= 0 || !zettel || d >= 3) && (zaehlerOf(s).journeys ?? 0) === 0 && s.potions.some((p) => !!p.sign)) {
    const who = (c && villagerOf(c, pfad.villager)?.name.split(" ")[0]) ?? "Jemand";
    return { id: "pfad", ziel: z, tipp: `Rede mit ${who} und wähl „Aufbrechen“. Fläschchen mit Zeichen sind draußen deine Waffen. Fliehen kannst du jederzeit.`, ort: { person: pfad.villager } };
  }
  if (roh && geraet && !(roh.p === "moonlight" && phase(s) !== "night")) {
    const name = s.world.materials.find((m) => m.id === roh.m)?.name ?? roh.m;
    return { id: "verarbeiten", kurz: `${name} ${geraet.hint.split(",")[0]}`, ziel: z, ort: { station: geraet.id }, tipp: `Der Zettel will ${name} nicht roh. Das geht in der Werkstatt (${geraet.name}). Mach gleich ein paar Löffel auf Vorrat.` };
  }
  if (zettel && fehlen > 0 && !s.vessels.includes(zettel.vessel) && s.ring > 0) return { id: "gefaess", kurz: `Kauf: ${vesselById(zettel.vessel).name}`, ziel: z, ort: { platz: "kraemer" }, tipp: `Das Licht vom Zettel braucht dieses Gefäß. Am Krämerstand kostet es ${vesselById(zettel.vessel).price} Münzen.` };
  if (zettel && fehlen > 0 && knapp) {
    const mat = s.world.materials.find((m) => m.id === knapp);
    const name = mat?.name ?? knapp;
    const growing = s.beds.some((b) => b.material === knapp);
    // Nothing left to sow, but coins in the purse: seed from the Krämer beats waiting for the shoot by the fence
    const saat = mat?.plant && !growing && !(s.stock[knapp] ?? 0) && seedsForSale(s).some((m) => m.id === knapp) && s.beds.some((b) => !b.material) ? seedPrice(s, knapp) : null;
    if (saat !== null && s.coins >= saat && !nebelOf(s).zungen.some((x) => x.ort === "kraemer")) return { id: "zettel-fehlt", kurz: `Kauf Saat: ${name}`, ziel: z, ort: { platz: "kraemer" }, tipp: `Der Zettel braucht ${name}, und du hast nichts mehr davon. Der Krämer verkauft die Saat für ${saat} ${saat === 1 ? "Münze" : "Münzen"}. Säe sie im Garten südlich vom Platz.` };
    if (mat?.plant) return { id: "zettel-fehlt", kurz: growing ? "Im Garten wächst Nachschub" : `Säe ${name}`, ziel: z, ort: { platz: "beet" }, tipp: growing ? `${name} geht dir aus. Bis zur Ernte: Hilf den Leuten und probier andere Zutaten.`
      : (s.stock[knapp] ?? 0) > 0 ? `${name} geht dir aus, und der Zettel braucht es. Säe den Rest im Garten südlich vom Platz: Nach ${reifTage(s)} Tagen erntest du ${BALANCE.harvest + plus(s, "ernte")}.`
      : `${name} ist alle, und der Zettel braucht es. Morgen früh wächst am Zaun ein Schössling: Säe ihn im Garten südlich vom Platz.` };
    if ((s.sources[knapp] ?? 0) > 0) return { id: "zettel-fehlt", ziel: z, tipp: `${name} geht dir aus, und der Zettel braucht es. Am Brunnen liegt welches.`, ort: { platz: "brunnen" } };
    if (frist) return frist;
    // Nothing more to fetch today: the rest of the day is free, and the night can be waited out
    if (night && ownFront) return { id: "warten", ziel: z, tipp: `Im Morgengrauen liegt am Brunnen wieder ${name}. Mit „Bis zum Morgen“ oben (Z) vergeht die Nacht.` };
  }
  if (frist && fehlen <= 0) return frist;
  if (zettel && ownFront && fehlen <= 0 && (phase(s) === "night" || (night && istNeu(s)))) return { id: "warten", ziel: z, tipp: "Alle Laternen brennen. Mit „Bis zum Morgen“ oben (Z) vergeht die Nacht." };
  if (zettel && !ownFront && (s.ring > 0 || !ownLit)) {
    const left = s.lamps.find((l) => l.fuel.name === "Des Meisters Licht")?.nightsLeft ?? 0;
    const brennt = s.ring === 0 && meisterBrennt(s) ? ` Die Laterne des Meisters brennt noch ${left} ${left === 1 ? "Nacht" : "Nächte"}.` : "";
    const wer = zettel.von ? `Zettel von ${zettel.von}` : "Zettel des Meisters";
    const probiert = zettel.doses?.some((x) => x == null) && s.facts.some((f) => passt(zettel, f.exp));
    return { id: "zettel", ziel: z, tipp: (probiert ? "Die Mengen stimmten noch nicht. Ändere an der Werkbank eine verwischte Menge und brau noch einmal." : `${wer}: ${zettelText(s)}`) + brennt };
  }
  if (zettel && ownFront && !knapp && fehlen > 0) return { id: "mehr-laternen", kurz: nochN, ziel: z, tipp: `Wenn ${needed} in derselben Nacht halten, weicht der Nebel. ${usable("braukessel", s.ring) && fehlen > 1 ? "Schreib das Rezept im Notizbuch (N) auf, dann macht der Braukessel mehrere Lichter auf einmal." : "Brau das Licht vom Zettel nach."}`, ort: { station: "werkbank" } };
  if (!s.lamps.some((l) => l.fuel.name !== "Des Meisters Licht") && !ownLit && (night || d >= 2 || s.fog >= 3)) return s.potions.length
    ? { id: "laterne", ziel: z, tipp: "Der Nebel steigt jede Nacht. Am Laternenpfahl am Dorfrand steht, ob eins deiner Fläschchen ihn hält." }
    : { id: "laterne-brauen", ziel: z, tipp: "Der Nebel steigt jede Nacht. Brau, bis ein Fläschchen ein Zeichen trägt, und prüf es an einem Laternenpfahl." };
  if (!done && !signed.length && s.facts.length < 8) return { id: "probieren", ziel: z, tipp: "Andere Zutaten, andere Mengen, andere Reihenfolge. Nur ein Fläschchen mit Zeichen hilft den Leuten." };
  if (!done && signed.length && open.length) return { id: "uebergeben", ziel: z, tipp: "Lies die Anliegen (Q) und gib dein Fläschchen jemandem, zu dessen Leiden das Zeichen passen könnte. Wirkt es, kennst du das Zeichen." };
  if (!done && !signed.length) return { id: "notizbuch", ziel: z, tipp: "Welche Zutat macht was? Probier Paare, die sich ähnlich anfühlen (N)." };
  if (frist) return frist;
  if (lampenRing(s) >= 4 && front(s) >= needed && !nebelOf(s).erinnert) {
    const n = nebelOf(s).grenzeNaechte, soon = s.lamps.filter((l) => l.ring >= 4 && l.nightsLeft <= 1).length;
    return { id: "grenze-halten", ziel: z, tipp: `Die Grenzlaternen halten (${n} von ${NEBEL.grenzeNaechte} Nächten in Folge). Reißt die Reihe, beginnt sie von vorn.${soon ? ` ${soon === 1 ? "Eine Laterne erlischt" : `${soon} Laternen erlöschen`} nach dieser Nacht: brenn rechtzeitig nach.` : ""}` };
  }
  if (front(s) < needed && s.lamps.length && night) return { id: "mehr-laternen", ziel: z, tipp: `Erst ${front(s)} von ${needed} brennen. Was einmal hielt, kannst du nachbrauen.` };
  if (nebelOf(s).grenze === "offen" && !s.journey) return { id: "grenze-weg", ziel: z, tipp: "Hinter dem Tor beginnt der Grenzpfad. An seinem Ende wacht der Nebelkern über den Nebelkompass. Nimm starke Fläschchen mit, am besten welche mit bekannter Wirkung; fliehen kannst du jederzeit." };
  if (s.ring >= 1 && lampenRing(s) <= 3 && front(s) < needed && !s.lamps.some((l) => l.ring === lampenRing(s))) return { id: "neue-front", ziel: z, tipp: `Was am letzten Ring hielt, hält hier selten. Am Laternenpfahl steht, woraus diese Front gemacht ist und welches Fläschchen dagegen hält.` };
  return frei(s, c, z);
}

/** Nothing presses: the day belongs to the village and the garden, the evening to the notebook. So the same hint never stands there for days. */
function frei(s: RunState, c: GameContent | null, z: string): Roh {
  const abend = phase(s) === "dusk" || phase(s) === "night", offen = s.requests.filter((r) => r.status === "open");
  if (s.theories.some((t) => { const r = theoryStatus(s, t); return r.status === "bewiesen" && !!r.lawId && !s.codex.includes(r.lawId); }))
    return { id: "kodex", ziel: z, tipp: "Eine deiner Theorien ist bewiesen und ein Gesetz dieser Welt. Schreib sie im Notizbuch (N) in den Kodex: Das drängt den Nebel zurück und macht deine Vorhersagen genauer." };
  if (!abend) {
    // A bottle in the bag whose sign is known to help: the shortest way to a thank-you
    for (const r of offen) {
      const p = c && s.potions.find((x) => hilftSicher(s, c, r, x) && checkNeeds(s, requestOf(c, r)!, x, "any").ok);
      if (p) return { id: "uebergeben", kurz: `Hilf ${vorname(c, r.villager)}`, ziel: z, ort: { person: r.villager }, tipp: `„${p.name}“ könnte ${vorname(c, r.villager)} helfen. Frag nach, ob es zu einer bestimmten Stunde sein muss.` };
    }
    const zunge = nebelOf(s).zungen[0], gegen = zunge && s.knownEffects.includes(zunge.effect) ? s.potions.find((p) => !!seiteMit(p, [zunge.effect], zunge.potency)) : undefined;
    if (zunge && gegen) return { id: "zunge", ziel: z, tipp: `Sie liegt auf ${ortName(zunge.ort)}. „${gegen.name}“ könnte sie vertreiben.` };
    const seeds = s.world.materials.filter((m) => m.plant && (s.stock[m.id] ?? 0) > 0);
    if (seeds.length && s.beds.some((b) => !b.material)) return { id: "garten", ziel: z, tipp: "Im Garten südlich vom Platz liegt ein Beet leer. Säen bringt Nachschub." };
    const r = offen.find((x) => !(x.told ?? 0)) ?? offen[0];
    if (r) {
      const wer = vorname(c, r.villager), weg = !r.journeyDone && c?.requests.find((x) => x.id === r.request)?.journey, mehr = offen.length > 1 ? ` Insgesamt warten ${offen.length} (Q).` : "";
      if (weg) return { id: "pfad", kurz: `Ein Weg für ${wer}`, ziel: z, ort: { person: r.villager }, tipp: `Der Weg ${weg.nameTo ?? "in den Nebel"} steht offen. Nimm Fläschchen mit Zeichen mit, rede mit ${wer} und wähl „Aufbrechen“.${mehr}` };
      return { id: "anliegen", kurz: `Hilf ${wer}`, ziel: z, ort: { person: r.villager }, tipp: `${(r.told ?? 0) ? `Was ${wer} braucht, steht im Buch (Q). Probier an der Werkbank, was wirken könnte.` : `Frag bei ${wer} nach. Dann weißt du, was verboten ist und wann es wirken soll.`}${mehr}` };
    }
  }
  const frage = s.codex.length < 2 ? raetsel(s)[0] : undefined;
  if (frage) return { id: "raetsel", ziel: z, tipp: `Im Notizbuch (N) steht ein Rätsel: ${frage.titel}. Dort wirkt ein Gesetz, das du noch nicht kennst. Schau, was die Befunde gemeinsam haben, und schreib eine Theorie auf.` };
  if (!s.theories.length && s.facts.length >= 5) return { id: "theorie", ziel: z, tipp: "Schreib im Notizbuch (N) unter Theorien eine Vermutung auf. Bewiesene Gesetze im Kodex drängen den Nebel zurück." };
  if (abend) return { id: "warten", ziel: z, tipp: "Für heute ist getan, was getan werden muss. Probier noch etwas aus, oder lass mit „Bis zum Morgen“ oben (Z) die Nacht vergehen." };
  return { id: "laternen", ziel: z, tipp: "Brenn mehr Laternen gegen die Front. Wenn genug in einer Nacht halten, weicht der Nebel einen Ring zurück." };
}
