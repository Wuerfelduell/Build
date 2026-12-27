// One run of the game: the whole state as plain JSON plus the actions that change it. No DOM, no Phaser.
// The browser (src/ui, src/world) calls these and renders the state; tests call them directly.
import { ereignisMorgen } from "./ereignisse.ts";
import {
  ARCHETYPES, EFFECTS, PHASE_LABEL, PROCESS_LABEL, brew, describeObservation, observe, obsKey, stream, vesselById,
  type Channel, type EffectId, type Experiment, type Weather, type Outcome, type Phase, type Process, type Step, type World,
} from "../magic/index.ts";
import { experimentSpace } from "../magic/engine/space.ts";
import { generateCheckedWorld } from "../magic/solver/identify.ts";
import { pickBlock, render, type Facts } from "../dorf/voice.ts";
import type { Feeling, Occasion } from "../dorf/vocab.ts";
import { BALANCE } from "./balance.ts";
import { digUp, have, take } from "./verarbeiten.ts";
import { SECONDS_PER_MINUTE, dayOf, moonOf, phaseOf } from "./clock.ts";
import type { GameContent, Request, Villager } from "./content.ts";
import type { Recipe } from "./rezepte.ts";
import { gesetzText } from "./gesetzformen.ts";
import { evaluateTheory, type Fact, type Theory, type TheoryResult } from "./knowledge.ts";
import { zaehle } from "./statistik.ts";
import { NACHSCHUB, besonders, maxOffenOf, mitGrenze, nebelMehr, plus, wetterListe, wirksameLaternen, type LaufWahl } from "./umstand.ts";
import { STATIONEN } from "./stationen.ts";
import { brewMinutesOf, deadlineExtra, gatherMinutesOf, hatAusbau, lampNightsExtra, probeMinutesOf, sellExtra, sourceMaxOf, sourceRefillOf, stelleAuf } from "./ausbau.ts";
import { ernte, gartenMorgen, gesaet } from "./garten.ts";
import { bluetenReife, grundton, kunstKann, kunstNacht, mitReife, nutzeFreieProbe, REIFE_NAME, reifeStufe, rezeptZu, seiteMit, uebe, uebung } from "./kunst.ts";
import { kann, type HandgriffId } from "./handgriffe.ts";
import { lerneAusFehlschlag, meisterRezept, meistersErbe, ringZettel, zettelErgaenzen, type NachtBericht, type Zettel } from "./einstieg.ts";
import { folgen, folgenNacht, lohnVon, ruht } from "./folgen.ts";
import { geredeAbend, geredeMorgen, tat, themaVon } from "./gerede.ts";
import { mitGerede, redeNebel, redeStufe } from "./gerede-werte.ts";
import { heimkehr, kehrtZurueck, verschwinden } from "./fort.ts";
import { blockiert, brewableNow, grenzeNacht, grenzeRuft, naechteNoetig, nebelOf, lampHoldsTonight, lampStaerke, lampenNoetig, lampenRing, nebelNacht, nebelRuhig, ringOeffnet } from "./nebel.ts";

export const SAVE_VERSION = 5;

export type Potion = {
  readonly id: number;
  readonly name: string;
  readonly exp: Experiment;
  readonly effect: EffectId | null;
  readonly potency: number;
  readonly form: PotionForm;
  /** Side effects as archetype ids (lowercase, as the request format uses them). */
  readonly sides: readonly string[];
  readonly tags: readonly string[];
  readonly sign: string | null;
  readonly day: number;
  /** Loudest sense (axis; null = silent), ripening points, strength as brewed, and a second effect (kunst.ts). Optional for older saves. */
  readonly ton?: number | null;
  readonly reife?: number;
  readonly basis?: number;
  readonly zweit?: { readonly effect: EffectId; readonly basis: number; readonly potency: number; readonly sign: string | null };
};

export type ActiveRequest = {
  readonly id: number;
  readonly request: string;
  readonly villager: string;
  readonly symptom: string;
  readonly day: number;
  /** Moves only while the asker is gone (fort.ts). */
  deadline: number | null;
  status: "open" | "done" | "failed" | "expired";
  journeyDone?: boolean;
  /** Story requests adapt to the world when its laws make them unsolvable (see adaptRequest); fixed when offered. */
  adapt?: Adaptation;
  /** Lines spoken so far (shown in the request card). */
  lines: string[];
  /** Nachfragen: how many details were told, and how often asked on which day. */
  told?: number;
  askDay?: number;
  askedToday?: number;
  /** The villager waved off once (no_more): the follow-up option is gone. */
  saidNoMore?: boolean;
  /** Day on which the villager already said not_today. */
  refusedDay?: number;
  /** Day it was fulfilled or ran out, and day of the last bottle that did nothing: people speak of it when asked how they are. */
  ende?: number;
  daneben?: number;
};

export type Lamp = { readonly id: number; readonly ring: number; readonly frame: string; readonly fuel: Potion; nightsLeft: number; lastNight: boolean | null; /** The lantern stand already spared it a flickering night (ausbau.ts). */ geschont?: boolean };
/** What one lamp did on one night; kept after it burns out (UI wish 6). */
export type LampNightResult = { readonly lampId: number; readonly ring: number; readonly frame: string; readonly fuelName: string; readonly held: boolean; readonly burnedOut: boolean; readonly day: number };
export type Bed = { material: string | null; planted: number;
  /** Soil points; waterings of what grows here now, and the day of the last one (garten.ts). Optional for older saves. */
  boden?: number; guss?: number; nass?: number };
export type VillagerState = { readonly id: string; trust: number; patience: number; lost: boolean; readonly house: number;
  /** Vanished after a missed request (fort.ts): since that day, back on day `bis` (null: for good). Not set when the fog took the house. */
  fort?: { readonly seit: number; readonly bis: number | null };
  /** Day they came back from the fog (fort.ts). */
  heim?: number;
  /** Injured until that day, or until the keeper cares for them (folgen.ts). */
  wunde?: { readonly bis: number };
  /** House lost after a missed request (folgen.ts): parts rebuilt, last day the keeper helped, day the neighbours do the next part. */
  bau?: { stufe: number; geholfen?: number; nachbarn: number } };
export type LogEntry = { readonly day: number; readonly time: string; readonly text: string; readonly kind: "info" | "danger" | "win" | "fog" | "voice" };

/** What started a fight on a journey, and where the keeper stood. */
export type KampfAnlass = { readonly ort: { readonly x: number; readonly y: number }; /** Seed of the fight, so it is the same one after a reload. */ readonly saat?: string } & (
  | { readonly art: "nebel"; readonly x: number; readonly y: number }
  | { readonly art: "ziel" }
  | { readonly art: "begegnung"; readonly slot: import("./wege.ts").Slot; readonly key: string; readonly folge: import("./wege.ts").Folge }
);

export type RunState = {
  readonly saveVersion: number;
  readonly seed: string;
  /** Replaced only by the background ring check (earlier rings stay identical). */
  world: World;
  ring: number;
  /** The keeper's first run ever: things are introduced one after the other (einfuehrung.ts). */
  neuling?: boolean;
  time: number;
  coins: number;
  stock: Record<string, number>;
  /** Processed ingredients ("material|process" -> amount), made at the processing stations (verarbeiten.ts). */
  processed: Record<string, number>;
  /** Buried things, ready at a later dawn. */
  pending: { readonly material: string; readonly process: Exclude<Experiment["steps"][number]["process"], "none">; readonly n: number; readonly readyDay: number }[];
  /** Ring-0 village sources: material -> amount waiting to be gathered. */
  sources: Record<string, number>;
  potions: Potion[];
  /** Recipe book (rezepte.ts): brews written down to lay out again or brew in the kettle. */
  recipes: Recipe[];
  facts: Fact[];
  theories: Theory[];
  codex: string[];
  /** Ausbau der Werkstatt bought in this world (ausbau.ts). */
  ausbau?: string[];
  /** Soil, compost, fog blossoms, the Krämer's orders, apprentices (garten.ts). */
  garten?: import("./garten.ts").GartenStand;
  /** Ripening shelf, Mischkelch and Meisterstücke (kunst.ts). Optional for older saves. */
  kunst?: import("./kunst.ts").KunstStand;
  /** Handgriffe the keeper knows in this run (handgriffe.ts). */
  handgriffe?: HandgriffId[];
  /** The circumstances and the Prüfung of this run (umstand.ts); missing in a first run and in older saves. */
  lauf?: LaufWahl;
  /** Side goals reached, seals earned and things opened in this run, and whether the Chronik has counted it (chronik.ts). */
  ziele?: string[]; erworben?: string[]; eroeffnet?: string[]; gezaehlt?: boolean;
  /** Ingredients bought from under the counter today (nachschub). */
  nachschub?: { readonly tag: number; readonly n: number };
  /** Colour of the keeper's lamps (chronik.ts FARBEN). Looks only. */
  lichtfarbe?: string;
  /** Which run of the life's work this is (handgriffe.ts nachtragen), so an older save of it is known again. */
  werkNr?: number;
  knownEffects: EffectId[];
  instruments: Channel[];
  vessels: string[];
  requests: ActiveRequest[];
  villagers: VillagerState[];
  lamps: Lamp[];
  /** The last nights' lamp results, newest last (at most 24). */
  lampNights: LampNightResult[];
  beds: Bed[];
  fog: number;
  housesLost: number;
  /** Per day: fog-calling brews and backfires (count toward tonight's fog). */
  fogCalls: number;
  backfires: number;
  lost: boolean;
  log: LogEntry[];
  nextId: number;
  weather: "clear" | "rain" | "storm" | "frost" | "mist";
  /** Active assignment into the fog (journeys), see src/world/expedition. */
  journey: { readonly requestId: number; readonly ring: number; readonly destination: string; readonly weg?: string } | null;
  /** The fog paths walked in this run (wege.ts), encounters met, keepsakes found. Optional for older saves. */
  wege?: Record<string, import("./wege.ts").WegStand>;
  begegnet?: string[];
  fundstuecke?: string[];
  /** Places behind the signposts and what the keeper did there (staetten.ts), and the laws they told. */
  staetten?: Partial<Record<import("./staetten.ts").StattId, import("./staetten.ts").StattStand>>;
  stattWahrheit?: string[];
  /** Laws somebody handed over in full, with where from (gehoert.ts). */
  gesagt?: { law: string; von: string }[];
  /** The keeper's life out on the journey and the Sammlung waiting for the next fight, so a reload does not heal. */
  unterwegs?: { leben: number; mut: number; /** The place the keeper is in right now. */ statt?: import("./staetten.ts").StattId };
  /** A fight that has begun: after a reload the same one starts again instead of being escaped. */
  kampf?: KampfAnlass;
  /** Things the UI should celebrate (General Knowledge hooks): quest, lamp, codex, ring. */
  achievements: string[];
  usedLines: string[];
  /** Secrets the keeper has learned through story requests ("bewohner:<slug>#<secret>"). Optional: older saves lack it. */
  secretsKnown?: string[];
  /** What the keeper knows about each person from talking (gespraech.ts). Optional for older saves. */
  leute?: Record<string, import("./gespraech.ts").LeuteStand>;
  /** Story threads whose secrets are all known (gespraech.ts faeden). */
  faeden?: string[];
  /** Day of the last night sign (gespraech.ts nachtZeichen). */
  zeichenTag?: number;
  /** Today's sign, waiting for the hour its sentence names. */
  zeichen?: { readonly text: string; readonly phase: Phase };
  /** Day of the last evening visit check (gespraech.ts besuch). */
  besuchTag?: number;
  /** Der Ruf: a sleeper walking to the fog edge tonight (gespraech.ts nachtRuf), and the day of the last check. */
  ruf?: { villager: string; tag: number };
  rufTag?: number;
  /** Night whose losses a villager already spoke about (gespraech.ts verlustStimme). */
  verlustTag?: number;
  /** Rings whose boss (src/combat/wesen.ts) the keeper has beaten in this run. Optional for older saves. */
  bossesBeaten?: number[];
  /** The old master's note: the fuel of his lamp without the amounts (einstieg.ts). Optional for older saves. */
  zettel?: Zettel;
  /** "Erste Schritte" already ticked off (einstieg.ts). */
  ersteSchritte?: string[];
  /** Meisterschritte ticked off (meisterschritte.ts). */
  meisterSchritte?: string[];
  /** What the last night did, for the morning report (einstieg.ts). */
  nacht?: NachtBericht;
  /** The old master's pages, dreams and the chosen ending (geschichte.ts). Optional for older saves. */
  geschichte?: import("./geschichte.ts").GeschichteStand;
  /** What the village believes and passes on (gerede.ts). Optional for older saves. */
  gerede?: import("./gerede.ts").GeredeStand;
  /** Per true effect of a sign: effects a failed delivery ruled out (einstieg.ts lerneAusFehlschlag). */
  zeichenNicht?: Partial<Record<EffectId, EffectId[]>>;
};

/** Potion forms as the run stores them (and the request format uses them). The magic and combat use the German names. */
export type PotionForm = "tincture" | "powder" | "salve" | "smoke" | "ward_object";
export const FORM_ID: Record<string, PotionForm> = { Tinktur: "tincture", Pulver: "powder", Salbe: "salve", Rauch: "smoke", Bannding: "ward_object" };
export const FORM_NAME: Record<PotionForm | string, string> = { tincture: "Tinktur", powder: "Pulver", salve: "Salbe", smoke: "Rauch", ward_object: "Bannding" };

/** A potion as the fight sees it: German form name, plus what the keeper knows about it (UI wish 2). */
export function toCombatPotion(s: RunState, p: Potion): { id: number; name: string; form: string; exp: Experiment; effect: EffectId | null; known: boolean; seen?: string } {
  const key = JSON.stringify(p.exp);
  const fact = [...s.facts].reverse().find((f) => JSON.stringify(f.exp) === key);
  return { id: p.id, name: p.name, form: FORM_NAME[p.form] ?? p.form, exp: p.exp, effect: p.effect, known: !!p.effect && s.knownEffects.includes(p.effect), ...(fact ? { seen: describeObservation(fact.obs) } : {}) };
}

const fmtTime = (t: number) => {
  const f = (t % BALANCE.daySeconds) / BALANCE.daySeconds;
  const min = Math.floor((5 * 60 + f * 24 * 60) % (24 * 60));
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
};

export function log(s: RunState, text: string, kind: LogEntry["kind"] = "info"): void {
  s.log.push({ day: dayOf(s.time), time: fmtTime(s.time), text, kind });
  if (s.log.length > 300) s.log.splice(0, s.log.length - 300);
}

/** Log entries written after `letzter` (the log is cut at 300 entries, so counting its length would miss them in a long run). */
export const logSeit = (s: RunState, letzter: LogEntry | undefined): LogEntry[] => s.log.slice(letzter ? s.log.lastIndexOf(letzter) + 1 : 0);
export const phase = (s: RunState): Phase => phaseOf(s.time);
export const day = (s: RunState): number => dayOf(s.time);
export const matName = (s: RunState, id: string) => s.world.materials.find((m) => m.id === id)?.name ?? id;
export const villagerOf = (c: GameContent, id: string) => c.villagers.find((v) => v.id === id);

// ---------- New run ----------

export function newRun(seed: string, content: GameContent, opts: { world?: World; ohneErbe?: boolean; neuling?: boolean; handgriffe?: readonly HandgriffId[] } = {}): RunState {
  inhalt = content;
  const world = opts.world ?? generateCheckedWorld(seed).world;
  const start = world.materials.filter((m) => m.ring === 0);
  const s: RunState = {
    saveVersion: SAVE_VERSION,
    seed,
    world,
    ring: 0,
    time: BALANCE.daySeconds * BALANCE.phaseShares[0]! * 0.5,
    coins: BALANCE.startCoins,
    stock: Object.fromEntries(start.map((m) => [m.id, BALANCE.startStock])),
    processed: {},
    pending: [],
    sources: Object.fromEntries(start.filter((m) => !m.plant).map((m) => [m.id, 2])),
    potions: [],
    recipes: [],
    facts: [],
    theories: [],
    codex: [],
    knownEffects: [],
    instruments: [],
    vessels: world.vessels.filter((v) => vesselById(v).ring === 0 && vesselById(v).price === 0),
    requests: [],
    villagers: content.villagers.filter((v) => v.ring === 0).map((v, i) => ({ id: v.id, trust: v.trust, patience: v.patience, lost: false, house: i })),
    lamps: [],
    lampNights: [],
    beds: Array.from({ length: BALANCE.gardenBeds }, () => ({ material: null, planted: 0 })),
    fog: BALANCE.fogStart,
    housesLost: 0,
    fogCalls: 0,
    backfires: 0,
    lost: false,
    log: [],
    nextId: 1,
    weather: "clear",
    journey: null,
    achievements: [],
    usedLines: [],
  };
  log(s, `${content.settlement?.name ?? "Letzthof"}. Der alte Meister ist fort, die Werkstatt ist jetzt deine. Ringsum Nebel.`, "info");
  if (opts.neuling) s.neuling = true;
  if (opts.handgriffe?.length) mitHandgriffen(s, opts.handgriffe);
  // The first request is one the master's light helps with: the first bottle that works also makes the first person happy
  const licht = opts.ohneErbe ? null : meisterRezept(s);
  for (let i = 0; i < BALANCE.startRequests; i++) offerRequest(s, content, i === 0 && licht ? hilftBei(s, licht) : undefined);
  if (licht) meistersErbe(s, licht);
  return s;
}

/** What the keeper knows by heart from earlier worlds (handgriffe.ts) changes how this one begins. */
function mitHandgriffen(s: RunState, known: readonly HandgriffId[]) {
  const H = BALANCE.handgriffe;
  s.handgriffe = [...known];
  if (kann(s, "erdhand")) for (const b of s.beds) b.boden = H.erde;
  if (kann(s, "viertesBeet")) stelleAuf(s, "beet4");
  if (kann(s, "volleRegale")) for (const k of Object.keys(s.stock)) s.stock[k]! += H.vorrat;
  if (kann(s, "handschlag")) s.coins += H.muenzen;
  if (kann(s, "guterRuf")) for (const v of s.villagers) v.trust = Math.min(100, v.trust + H.vertrauen);
}

// ---------- Brewing ----------

/** What magic works under right now. At dawn the clock already shows the new day: the night just ended had the moon of the day before. */
export function conditions(s: RunState, tag = day(s)) {
  return { phase: phase(s), weather: s.weather, moon: moonOf(tag), fog: s.fog >= 7 ? "crushing" : s.fog >= 4 ? "dense" : "thin" } as const;
}

export type BrewResult = { ok: true; fact: Fact; potion: Potion | null; outcome: Outcome } | { ok: false; error: string };

/** The number of the next bottle: brews so far, or the next one free (a kettle fills several bottles in one brew). */
export function flaschenNummer(s: RunState): number {
  const hoechste = Math.max(0, ...[...s.potions, ...(s.kunst?.regal ?? []).flatMap((p) => p ?? [])].map((p) => Number(/ Nr\. (\d+)$/.exec(p.name)?.[1] ?? 0)));
  return Math.max(s.facts.filter((f) => !f.exp.probe).length, hoechste + 1);
}

export function doBrew(s: RunState, input: { steps: Step[]; vessel: string; heat?: Experiment["heat"]; probe?: boolean }): BrewResult {
  if (s.lost) return { ok: false, error: "Die Werkstatt ist verloren." };
  if (!input.steps.length) return { ok: false, error: "Leg erst etwas in das Gefäß." };
  if (!s.vessels.includes(input.vessel)) return { ok: false, error: "Dieses Gefäß hast du nicht." };
  // Raw steps use the stock, processed steps the processed ingredients from the stations (verarbeiten.ts)
  const need: Record<string, { material: string; process: Process; n: number }> = {};
  for (const st of input.steps) {
    const k = `${st.material}|${st.process}`;
    need[k] = { material: st.material, process: st.process, n: (need[k]?.n ?? 0) + (input.probe ? 1 : st.dose) };
  }
  for (const x of Object.values(need)) if (have(s, x.material, x.process) < x.n) return { ok: false, error: `Zu wenig ${matName(s, x.material)}${x.process === "none" ? "" : ` (${PROCESS_LABEL[x.process]})`}.` };
  if (!input.probe || !nutzeFreieProbe(s)) for (const x of Object.values(need)) take(s, x.material, x.process, x.n);
  // A recipe brewed often goes quicker, and in the end better (kunst.ts)
  const rezept = input.probe ? null : rezeptZu(s, input), geuebt = uebung(s, rezept);
  const exp: Experiment = { steps: input.steps, vessel: input.vessel, heat: input.heat ?? "none", probe: !!input.probe, cond: conditions(s) };
  const outcome = brew(s.world, exp, { ring: s.ring });
  const opts = { instruments: [...s.instruments], known: [...s.knownEffects] };
  const obs = observe(s.world, exp, outcome, { ring: s.ring, instruments: opts.instruments, knownEffects: new Set(opts.known) });
  const fact: Fact = { id: s.nextId++, day: day(s), exp, obs, key: obsKey(obs), opts, ring: s.ring };
  s.facts.push(fact);
  zaehle(s, input.probe ? "probes" : "brews");
  if (outcome.backfire) zaehle(s, "backfires");
  advance(s, (input.probe ? probeMinutesOf(s) : Math.max(1, brewMinutesOf(s) - (geuebt >= 1 ? BALANCE.kunst.uebungMinuten : 0))) * SECONDS_PER_MINUTE, null);
  let potion: Potion | null = null;
  if (outcome.backfire) {
    s.backfires++;
    log(s, `Fehlschlag: ${outcome.backfire.text}`, "danger");
    if (outcome.backfire.severe && !kunstKann(s, "zweiklang")) for (const k of Object.keys(s.stock)) s.stock[k] = Math.floor((s.stock[k] ?? 0) * 0.75);
  } else if (!input.probe) {
    const tags = [...new Set(input.steps.flatMap((st) => s.world.materials.find((m) => m.id === st.material)?.tags ?? []))];
    potion = {
      id: s.nextId++,
      name: `${outcome.form} Nr. ${flaschenNummer(s)}`,
      exp,
      effect: outcome.effect?.id ?? null,
      potency: outcome.effect?.potency ?? 0,
      form: FORM_ID[outcome.form] ?? "tincture",
      sides: outcome.sideEffects.map(([a]) => s.world.axes[a]!.archetype.toLowerCase()),
      tags,
      sign: outcome.effect ? s.world.effects.find((e) => e.effect === outcome.effect!.id)?.signText ?? null : null,
      day: day(s),
      ton: grundton(s.world, outcome.essence, fact.ring ?? s.ring),
    };
    const reife = (geuebt >= 3 ? BALANCE.kunst.uebungReife : 0) + bluetenReife(s, input.steps);
    if (reife) potion = mitReife(potion, reife);
    s.potions.push(potion);
    uebe(s, rezept, 1);
  }
  if (outcome.fogCall) { s.fogCalls++; log(s, "Draußen bewegt sich der Nebel. Er hat etwas gehört.", "fog"); }
  return { ok: true, fact, potion, outcome };
}

// ---------- Notebook ----------

export type TheoryInput = Theory extends infer T ? (T extends Theory ? Omit<T, "id"> : never) : never;

export function addTheory(s: RunState, t: TheoryInput): Theory {
  const th = { ...t, id: s.nextId++ } as Theory;
  s.theories.push(th);
  return th;
}

/** Strikes a theory from the notebook (UI wish 5). Laws already written into the codex stay. */
export function removeTheory(s: RunState, theoryId: number): boolean {
  const before = s.theories.length;
  s.theories = s.theories.filter((t) => t.id !== theoryId);
  if (s.theories.length < before) zaehle(s, "theoriesStruck");
  return s.theories.length < before;
}

export function theoryStatus(s: RunState, t: Theory): TheoryResult {
  return evaluateTheory(t, s.world, s.facts, s.ring);
}

/** Write a proven law into the codex (10.4): clarity pushes the fog a little. */
export function writeCodex(s: RunState, t: Theory): { ok: boolean; text: string } {
  const r = theoryStatus(s, t);
  if (r.status !== "bewiesen" || !r.lawId) return { ok: false, text: r.status === "bewiesen" ? (r.note ?? "Wahr, aber kein Grundgesetz.") : "Noch nicht bewiesen." };
  if (s.codex.includes(r.lawId)) return { ok: false, text: "Steht schon im Kodex." };
  s.codex.push(r.lawId);
  s.fog = Math.max(0, s.fog - BALANCE.codexRelief - plus(s, "gesetzNebel"));
  const law = s.world.laws.find((l) => l.id === r.lawId)!;
  log(s, `Kodex: „${gesetzText(law, s.world)}“ Die Tinte wird golden.`, "win");
  s.achievements.push("codex");
  return { ok: true, text: gesetzText(law, s.world) };
}

// ---------- Village ----------

function feelingFor(v: Villager, occasion: Occasion): Feeling {
  if (occasion === "thanks" || occasion === "pay") return v.temperament === "cold" ? "indifference" : "gratitude";
  if (occasion === "failed" || occasion === "complain") return v.temperament === "soft" ? "grief" : "anger";
  if (occasion === "fog_fear" || occasion === "fog_loss") return v.fog === "drawn" ? "madness" : "fear";
  if (occasion === "bring_problem" || occasion === "describe_symptom") return v.fog === "afraid" ? "fear" : v.temperament === "sly" ? "distrust" : "hope";
  return v.temperament === "cold" ? "indifference" : "distrust";
}

export function speak(s: RunState, c: GameContent, v: Villager, occasion: Occasion, facts: Facts, stance = "*", fresh = false, feeling?: Feeling): string | null {
  const rng = stream(s.seed, `voice-${s.nextId++}`);
  const used = new Set(s.usedLines);
  const before = new Set(used);
  const settlement = c.settlement?.name ?? "Letzthof";
  const f = { Siedlung: settlement, ...facts };
  const b = pickBlock(c.blocks, { occasion, feeling: feeling ?? feelingFor(v, occasion), stance }, v, f, used, () => rng.next());
  if (!b || (fresh && before.has(b.id))) return null;
  s.usedLines = [...used].slice(-5000); // per run: a block should not repeat within a run
  return render(b, v, f, () => rng.next());
}

const forms = (f: string) => FORM_NAME[f] ?? f;

/** Everything that can be brewed in this ring, as bottles (cached per world+ring: thousands of brews, asked again for every request each dawn). */
type Reichweite = { readonly flaschen: Potion[]; readonly toene: ReadonlySet<number> };
const reachCache = new Map<string, Reichweite>();
function reichweite(s: RunState): Reichweite {
  const key = `${s.world.seed}:${s.world.meta.checked ?? 0}:${s.ring}`;
  let v = reachCache.get(key);
  if (!v) {
    const truth = { ...s.world, laws: s.world.laws.filter((l) => l.ring <= s.ring) };
    const tags = new Map(s.world.materials.map((m) => [m.id, m.tags as readonly string[]]));
    const toene = new Set<number>();
    const flaschen = experimentSpace(s.world, s.ring).flatMap((e) => {
      const o = brew(truth, e, { ring: s.ring }), ton = o.backfire || e.probe ? null : grundton(s.world, o.essence, s.ring);
      if (ton !== null) toene.add(ton);
      return o.effect ? [potionLike(s, o, e, tags)] : [];
    });
    reachCache.set(key, v = { flaschen, toene });
  }
  return v;
}
export const ringOutcomes = (s: RunState): Potion[] => reichweite(s).flaschen;
/** The basic tones (kunst.ts) some brew of this ring can carry. A law can silence one for good, even one that was heard before. */
export const klingendeToene = (s: RunState): ReadonlySet<number> => reichweite(s).toene;

/** Works out this ring's brews ahead of time (a tenth of a second or more), so the next dawn does not stutter. */
export function vorwaermen(s: RunState): void {
  ringOutcomes(s);
  brewableNow(s);
}

export function solvable(s: RunState, r: Request): boolean {
  // Every clue must be hearable in time: clues come first when asking, askPerDay of them per day.
  const clues = new Set(r.constraints.flatMap((k) => k.clues)).size;
  if (r.deadlineDays !== null && Math.ceil(clues / BALANCE.askPerDay) > r.deadlineDays + 1) return false;
  // Buried ingredients are ready only at the next dawn: a request due today needs a recipe without them
  const inTime = (e: Experiment) => r.deadlineDays !== 0 || !e.steps.some((st) => st.process === "bury");
  return ringOutcomes(s).some((p) => checkNeeds(s, r, p, "any").ok && inTime(p.exp));
}

export function potionLike(s: RunState, o: Outcome, exp: Experiment, tags?: ReadonlyMap<string, readonly string[]>): Potion {
  return {
    id: 0, name: "", exp, effect: o.effect?.id ?? null, potency: o.effect?.potency ?? 0, form: FORM_ID[o.form] ?? "tincture",
    sides: o.sideEffects.map(([a]) => s.world.axes[a]!.archetype.toLowerCase()),
    tags: [...new Set(exp.steps.flatMap((st) => tags ? tags.get(st.material) ?? [] : s.world.materials.find((m) => m.id === st.material)?.tags ?? []))],
    sign: null, day: 0, ton: grundton(s.world, o.essence, s.ring),
  };
}

export function checkNeeds(s: RunState, r: Request, flasche: Potion, at: Phase | "any"): { ok: boolean; why: string } {
  // A bottle with two effects helps with either of them
  const p = flasche.zweit ? seiteMit(flasche, r.needs.anyOf, r.needs.minPotency) ?? flasche : flasche;
  if (!p.effect || !r.needs.anyOf.includes(p.effect as never)) return { ok: false, why: "wirkt nicht" };
  if (p.potency < r.needs.minPotency) return { ok: false, why: "zu schwach" };
  if (r.needs.form && !r.needs.form.includes(p.form as never)) return { ok: false, why: `falsche Form (${forms(p.form)})` };
  for (const c of r.constraints) {
    if (c.kind === "forbidTag" && p.tags.includes(c.tag)) return { ok: false, why: "verbotene Zutat" };
    if (c.kind === "requireTag" && !p.tags.includes(c.tag)) return { ok: false, why: "es fehlt etwas" };
    if (c.kind === "forbidSideEffect" && p.sides.includes(c.sideEffect)) return { ok: false, why: "unerwünschte Nebenwirkung" };
    if (c.kind === "useAt" && at !== "any" && at !== c.time) return { ok: false, why: "falsche Stunde" };
  }
  return { ok: true, why: "" };
}

/** Requests a bottle of this recipe settles at any hour and in a weak brew too, without a path into the fog. */
function hilftBei(s: RunState, exp: Experiment): (r: Request) => boolean {
  const p = potionLike(s, brew(s.world, exp, { ring: s.ring }), exp);
  return (r) => !r.journey && !r.reveals?.length && r.needs.minPotency <= 1 && !r.constraints.some((k) => k.kind === "useAt") && checkNeeds(s, r, p, "any").ok;
}

/** A new request comes to the workshop: a content request that fits this world and ring, brought by a fitting villager. */
export function offerRequest(s: RunState, c: GameContent, zuerst?: (r: Request) => boolean): ActiveRequest | null {
  if (s.requests.filter((r) => r.status === "open").length >= maxOffenOf(s)) return null;
  const rng = stream(s.seed, `request-${s.nextId}`);
  const taken = new Set(s.requests.map((r) => r.request));
  const da = c.villagers.filter((v) => s.villagers.some((x) => x.id === v.id && !x.lost && x.patience > 0));
  // The injured rest, as long as enough others can bring something
  const gesund = da.filter((v) => !ruht(s, v.id));
  const alive = gesund.length >= BALANCE.folgen.gesundMin ? gesund : da;
  const fits = (r: Request, v: Villager) => {
    const a = r.askers;
    if (a.villagers?.length) return a.villagers.includes(v.id);
    if (a.trades?.length && !a.trades.includes(v.trade)) return v.domains.includes(r.domain) && !a.trades.length;
    if (a.minAge !== undefined && v.age < a.minAge) return false;
    if (a.maxAge !== undefined && v.age > a.maxAge) return false;
    return a.trades?.length ? a.trades.includes(v.trade) : v.domains.includes(r.domain);
  };
  const mix = BALANCE.requestMix;
  // Who would bring it: the person with the fewest requests so far (none if the ones named in it are not here)
  const asker = (r: Request) => {
    const own = alive.filter((v) => fits(r, v));
    const pool = own.length ? own : r.askers.villagers?.length ? [] : alive.filter((x) => x.domains.includes(r.domain)).length ? alive.filter((x) => x.domains.includes(r.domain)) : alive;
    if (!pool.length) return null;
    const load = (v: Villager) => s.requests.reduce((n, x) => n + (x.villager === v.id ? (x.status === "open" ? mix.askerOpen : 0) + mix.askerBefore : 0), 0);
    const least = Math.min(...pool.map(load));
    return rng.pick(pool.filter((v) => load(v) === least));
  };
  const last = s.requests.at(-1), lastDomain = last && c.requests.find((r) => r.id === last.request)?.domain;
  const score = (r: Request, v: Villager) => {
    const theirs = s.requests.filter((x) => x.villager === v.id);
    return rng.next() + theirs.filter((x) => x.status === "open").length * mix.askerOpen + Math.min(4, theirs.length) * mix.askerBefore
      + (r.domain === lastDomain ? mix.sameDomain : 0) + (s.ring > 0 && r.ring === s.ring ? mix.newestRing : 0)
      + (redeStufe(s, themaVon(r.domain)) < 0 || (s.gerede?.runden[themaVon(r.domain)]?.glaube[v.id]?.w ?? 0) < 0 ? mix.angst : 0)
      + (r.after?.length ? mix.chain : 0) + (v.ring > 0 && !theirs.length ? mix.newcomer : 0);
  };
  /** Best mix first: other people, other troubles, the newest ring, chains that go on. */
  const gemischt = (rs: readonly Request[]) => rs.flatMap((r) => { const v = asker(r); return v ? [{ r, v, n: score(r, v) }] : []; }).sort((a, b) => a.n - b.n || a.r.id.localeCompare(b.r.id));
  let candidates = gemischt(c.requests.filter((r) => r.ring <= s.ring && !taken.has(r.id) && chainOpen(s, c, r) && (solvable(s, r) || !!r.reveals?.length || erstePfad(r))));
  // First days: from day reiseAbTag on, the first path into the fog (and its first fight) comes before anything else
  if (day(s) >= BALANCE.einstieg.reiseAbTag && !s.requests.some((x) => c.requests.find((r) => r.id === x.request)?.journey)) {
    candidates = [...candidates.filter((x) => x.r.journey), ...candidates.filter((x) => !x.r.journey)];
  }
  if (plus(s, "pfadZuerst") > 0) candidates = [...candidates.filter((x) => x.r.journey), ...candidates.filter((x) => !x.r.journey)];
  if (zuerst) candidates = [...candidates.filter((x) => zuerst(x.r)), ...candidates.filter((x) => !zuerst(x.r))];
  // Plain requests come back once every fresh one is taken, so a slow keeper never runs out of work (no story, no paths)
  const chained = new Set(c.requests.flatMap((r) => r.after ?? []));
  const lastDay = (id: string) => Math.max(...s.requests.filter((x) => x.request === id).map((x) => x.day));
  if (!candidates.length) candidates = gemischt(c.requests.filter((r) => r.ring <= s.ring && taken.has(r.id) && !r.journey && !r.reveals?.length && !r.after?.length && !chained.has(r.id)
    && !s.requests.some((x) => x.request === r.id && x.status === "open") && day(s) - lastDay(r.id) >= BALANCE.repeatAfterDays && solvable(s, r)));
  for (const { r, v } of candidates) {
    const symptom = rng.pick(r.symptoms);
    const stance = v.problemHonesty === "often" ? "lying" : v.problemHonesty === "sometimes" && rng.chance(0.5) ? "hiding" : "honest";
    const line = speak(s, c, v, "bring_problem", { Symptom: symptom }, stance) ?? symptom;
    const adapt = adaptRequest(s, r);
    const ar: ActiveRequest = { id: s.nextId++, request: r.id, villager: v.id, symptom, day: day(s), deadline: r.deadlineDays === null ? null : day(s) + r.deadlineDays + deadlineExtra(s), status: "open", lines: [line], ...(adapt ? { adapt } : {}) };
    s.requests.push(ar);
    log(s, `${v.name} kommt zur Werkstatt: „${line}“`, "voice");
    return ar;
  }
  return null;
}

/** Ring-0 paths into the fog bend like story steps, so the first path (and the first fight) comes in every world. */
const erstePfad = (r: Request) => !!r.journey && r.ring === 0;

/** How a story request was bent to fit this world: constraints dropped (by index), form freed, potency lowered, an effect added. */
export type Adaptation = { readonly drop?: readonly number[]; readonly anyForm?: boolean; readonly minPotency?: number; readonly add?: string };

/** The request as it holds for this active one (content plus the adaptation fixed when it was offered). */
export function requestOf(c: GameContent, ar: ActiveRequest): Request | undefined {
  const r = c.requests.find((x) => x.id === ar.request);
  return r && ar.adapt ? applyAdaptation(r, ar.adapt) : r;
}

function applyAdaptation(r: Request, a: Adaptation): Request {
  return {
    ...r,
    constraints: r.constraints.filter((_, i) => !(a.drop ?? []).includes(i)),
    needs: {
      anyOf: a.add ? [...r.needs.anyOf, a.add as Request["needs"]["anyOf"][number]] : r.needs.anyOf,
      minPotency: a.minPotency ?? r.needs.minPotency,
      ...(r.needs.form && !a.anyForm ? { form: r.needs.form } : {}),
    },
  };
}

/**
 * Seb: everything must be solvable. A story step (a request with `reveals`) must not be lost to the seed: if this
 * world's laws make it unsolvable, it bends, step by step and as little as possible: first the time of day goes, then
 * a forbidden side effect, then tag rules, then the form, then the potency drops to what is brewable, and last an
 * effect that is brewable in this ring is added (ward always is: the lamps need it). Returns null if no change is needed.
 */
export function adaptRequest(s: RunState, r: Request): Adaptation | null {
  if (!(r.reveals?.length || erstePfad(r)) || solvable(s, r)) return null;
  const order = [
    ...r.constraints.map((k, i) => [k, i] as const).filter(([k]) => k.kind === "useAt"),
    ...r.constraints.map((k, i) => [k, i] as const).filter(([k]) => k.kind === "forbidSideEffect"),
    ...r.constraints.map((k, i) => [k, i] as const).filter(([k]) => k.kind === "forbidTag" || k.kind === "requireTag"),
  ].map(([, i]) => i);
  const drop: number[] = [];
  let a: Adaptation = {};
  const ok = (x: Adaptation) => solvable(s, applyAdaptation(r, x));
  for (const i of order) {
    drop.push(i);
    a = { drop: [...drop] };
    if (ok(a)) return a;
  }
  if (r.needs.form) { a = { ...a, anyForm: true }; if (ok(a)) return a; }
  const free = applyAdaptation(r, a);
  const reach = ringOutcomes(s);
  const best = Math.max(0, ...reach.filter((p) => free.needs.anyOf.includes(p.effect as never)).map((p) => p.potency));
  if (best > 0) { a = { ...a, minPotency: Math.min(r.needs.minPotency, best) }; if (ok(a)) return a; }
  // Add the brewable effect with the strongest result (stable order for the same world), ward first
  const pot = new Map<string, number>();
  for (const p of reach) pot.set(p.effect!, Math.max(pot.get(p.effect!) ?? 0, p.potency));
  const pick = pot.has("ward") ? "ward" : [...pot].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0]?.[0];
  if (!pick) return a;
  return { ...a, add: pick, minPotency: Math.min(a.minPotency ?? r.needs.minPotency, pot.get(pick)!) };
}

/**
 * Story chains (`after`): a request waits for its predecessors. One is over when it was done, failed or ran out,
 * or when it never came up although its ring has passed (not solvable in this world), or when everyone who could
 * bring it is gone in the fog: a chain never stalls.
 */
export function chainOpen(s: RunState, c: GameContent, r: Request): boolean {
  return (r.after ?? []).every((id) => {
    const ar = s.requests.find((x) => x.request === id);
    // Who vanished in the part before must be back before the story goes on
    if (ar) return ar.status !== "open" && !requestOf(c, ar)?.ifIgnored.gone?.some((v) => kehrtZurueck(s, v));
    const p = c.requests.find((x) => x.id === id);
    if (!p) return true;
    const names = p.askers.villagers ?? [];
    if (names.length && names.every((n) => s.villagers.some((x) => x.id === n && (x.lost || x.patience <= 0)))) return true;
    return p.ring < s.ring && !solvable(s, p) && !p.reveals?.length;
  });
}

/** Story beat: what the keeper learns when a request with `reveals` is solved. */
function revealSecrets(s: RunState, c: GameContent, r: Request): void {
  for (const rv of r.reveals ?? []) {
    const key = `${rv.villager}#${rv.secret}`;
    if ((s.secretsKnown ??= []).includes(key)) continue;
    const v = c.villagers.find((x) => x.id === rv.villager);
    const sec = v?.secrets.find((x) => x.id === rv.secret);
    if (!v || !sec) continue;
    s.secretsKnown.push(key);
    log(s, `Jetzt weißt du es, über ${v.name}: ${sec.text}`, "voice");
    s.achievements.push("geheimnis");
  }
}

/** Everything a villager can still tell about a request: constraint clues first (needed to solve it), then details. */
function askPool(r: Request): string[] {
  return [...new Set([...r.constraints.flatMap((k) => k.clues), ...r.details])];
}

export type AskState = "new" | "tired" | "refused" | "empty" | "gone";

/** Can the keeper ask again? "tired" = enough for today, "empty" = all told (one no_more line left), "gone" = option disappears. */
export function askState(s: RunState, c: GameContent, ar: ActiveRequest): AskState {
  const r = requestOf(c, ar);
  if (ar.saidNoMore) return "gone";
  if (!r || (ar.told ?? 0) >= askPool(r).length) return "empty";
  if (ar.askDay === day(s) && (ar.askedToday ?? 0) >= BALANCE.askPerDay) return ar.refusedDay === day(s) ? "refused" : "tired";
  return "new";
}

export function askMore(s: RunState, c: GameContent, ar: ActiveRequest): { ok: boolean; text: string } {
  const r = requestOf(c, ar)!;
  const v = villagerOf(c, ar.villager)!;
  if (s.villagers.find((x) => x.id === v.id)?.fort) return { ok: false, text: `${v.name} ist fort.` };
  const st = askState(s, c, ar);
  if (st === "gone") return { ok: false, text: `${v.name} weiß nichts Neues mehr.` };
  if (st === "empty") {
    ar.saidNoMore = true;
    const line = speak(s, c, v, "no_more", {}, "*", true) ?? "Mehr weiß ich nicht. Wirklich nicht.";
    ar.lines.push(line);
    return { ok: true, text: line };
  }
  if (st === "refused") return { ok: false, text: `${v.name} will heute nicht mehr darüber reden. Frag morgen wieder.` };
  if (st === "tired") {
    ar.refusedDay = day(s);
    const line = speak(s, c, v, "not_today", {}, "*") ?? "Für heute reicht's. Komm morgen wieder.";
    return { ok: false, text: `${v.name}: „${line}“` };
  }
  const detail = askPool(r)[ar.told ?? 0]!;
  ar.told = (ar.told ?? 0) + 1;
  if (ar.askDay !== day(s)) { ar.askDay = day(s); ar.askedToday = 0; }
  ar.askedToday = (ar.askedToday ?? 0) + 1;
  // Every other time with a sentence of their own around it; one that was already used reads like a repeat
  const line = (ar.told % 2 ? speak(s, c, v, "describe_symptom", { Detail: detail }, "honest", true) : null) ?? detail;
  ar.lines.push(line);
  if (r.journey && !ar.lines.some((l) => l.startsWith("Weg:"))) {
    // The way itself, as the request describes it (the voice bank only knows general talk about ways)
    ar.lines.push(`Weg: ${r.journey.directions.join(" ")}`);
  }
  return { ok: true, text: line };
}

export function deliver(s: RunState, c: GameContent, requestId: number, potionId: number): { ok: boolean; text: string; /** The same line by line, once the bottle was used; speech in quotes. */ zeilen?: string[] } {
  const ar = s.requests.find((x) => x.id === requestId && x.status === "open");
  const flasche = s.potions.find((x) => x.id === potionId);
  if (!ar || !flasche) return { ok: false, text: "Das geht nicht." };
  const r = requestOf(c, ar)!;
  const p = flasche.zweit ? seiteMit(flasche, r.needs.anyOf, r.needs.minPotency) ?? flasche : flasche;
  const v = villagerOf(c, ar.villager)!;
  const vs = s.villagers.find((x) => x.id === v.id)!;
  const lohn = lohnVon(vs, r, s);
  if (vs.fort) return { ok: false, text: `${v.name} ist fort. Das Fläschchen behältst du.` };
  if (r.journey && !ar.journeyDone && (r.journey.task === "place_item" || r.journey.task === "find_person" || r.journey.task === "retrieve_object" || r.journey.task === "witness")) {
    return { ok: false, text: `Erst ${r.journey.nameTo}: ${r.journey.goal}` };
  }
  // Wrong hour: the villager says when, and the keeper keeps the bottle (first days: no punishment for asking at noon)
  const at = r.constraints.find((x) => x.kind === "useAt");
  if (at && at.kind === "useAt" && at.time !== phase(s)) {
    const when = PHASE_LABEL[at.time as Phase] ?? at.time;
    const clue = at.clues?.[0];
    const text = `${v.name}: „Nicht jetzt.“ ${clue ? `„${clue}“ ` : ""}(Es soll zur Zeit „${when}“ wirken. Das Fläschchen behältst du.)`;
    if (clue && !ar.lines.includes(clue)) ar.lines.push(clue);
    return { ok: false, text };
  }
  s.potions = s.potions.filter((x) => x !== flasche);
  zaehle(s, "potionsUsed");
  const res = checkNeeds(s, r, p, phase(s));
  const ding = p.form === "powder" ? "das Pulver" : p.form === "salve" ? "die Salbe" : p.form === "smoke" ? "den Rauch" : p.form === "ward_object" ? "das Bannding" : "die Tinktur";
  const lines: string[] = [];
  const erzaehlt = new Set<string>();
  const t = speak(s, c, v, "try_item", { Ding: ding });
  if (t) lines.push(t);
  if (res.ok) {
    ar.status = "done";
    ar.ende = day(s);
    vs.trust = Math.min(100, vs.trust + BALANCE.trustSuccess);
    // First what happened, then what they say to it
    const story = r.outcomes[p.effect as keyof typeof r.outcomes] ?? r.outcomeOther;
    if (story) { lines.push(story); erzaehlt.add(story); }
    const zeichen: string[] = [];
    if (p.effect && !s.knownEffects.includes(p.effect)) {
      s.knownEffects.push(p.effect);
      zeichen.push(`(Du weißt jetzt, was das Zeichen „${p.sign}“ bedeutet: ${EFFECTS[p.effect].name}.)`);
    }
    if (p.sides.length) {
      const side = p.sides.map((a) => ARCHETYPES[a.toUpperCase() as keyof typeof ARCHETYPES]?.side[1] ?? a).join("; ");
      lines.push(speak(s, c, v, "side_effect", { Nebenwirkung: `${cap(side)}.` }) ?? `Es hat gewirkt, aber ${side}.`);
    } else lines.push(speak(s, c, v, "thanks", {}) ?? "Es hat gewirkt.");
    const pay = r.reward.kind === "coin" ? `${lohn} ${lohn === 1 ? "Münze" : "Münzen"}` : r.reward.kind === "goods" ? "einen Korb mit Zutaten" : r.reward.kind === "clarity" ? "ein Versprechen" : "einen Gefallen";
    const ertrag = applyReward(s, { ...r, reward: { ...r.reward, amount: lohn } });
    lines.push(speak(s, c, v, "pay", { Preis: pay }) ?? `Du bekommst ${pay}.`, ...(ertrag ? [`(${ertrag})`] : []), ...zeichen);
    // Whoever is helped with a ripe bottle notices
    const st = reifeStufe(flasche), mehr = BALANCE.kunst.reifMuenzen[st] ?? 0;
    if (st) {
      s.coins += mehr;
      vs.trust = Math.min(100, vs.trust + (BALANCE.kunst.reifVertrauen[st] ?? 0));
      lines.push(`(Weil es ${REIFE_NAME[st]} war: ${mehr} ${mehr === 1 ? "Münze" : "Münzen"} dazu und mehr Vertrauen.)`);
    }
    s.achievements.push(`quest:${r.domain}`);
    revealSecrets(s, c, r);
    log(s, `${v.name}: ${lines.join(" ")}`, "win");
    // Helping with the well makes them speak well of the well (gerede.ts)
    const nun = tat(s, c, "geholfen", themaVon(r.domain), 1, v.id);
    if (nun) lines.push(nun);
  } else {
    vs.trust = Math.max(-100, vs.trust + BALANCE.trustFail);
    vs.patience--;
    zaehle(s, "failedDeliveries");
    ar.daneben = day(s);
    lines.push(speak(s, c, v, "failed", {}) ?? `Es hat nicht gewirkt (${res.why}).`);
    lines.push(`(${cap(res.why)}.)`);
    log(s, `${v.name}: ${lines.join(" ")}`, "danger");
    if (res.why === "wirkt nicht") { const learnt = lerneAusFehlschlag(s, p.effect, p.sign, r.needs.anyOf as readonly EffectId[]); if (learnt) lines.push(learnt); }
    const nun = tat(s, c, "nichts-geholfen", "flaschen", -1, v.id);
    if (nun) lines.push(nun);
  }
  ar.lines.push(...lines);
  return { ok: res.ok, text: lines.join(" "), zeilen: lines.map((x) => (erzaehlt.has(x) || /^[(„]/.test(x) ? x : `„${x}“`)) };
}

/** What a request pays, in the keeper's words (same numbers as applyReward). */
export function rewardText(r: Request): string {
  const amt = r.reward.amount;
  if (r.reward.kind === "coin") return `${amt} Münzen`;
  if (r.reward.kind === "goods") return `ein Korb mit ${Math.max(2, amt)} Zutaten`;
  if (r.reward.kind === "clarity") { const n = Math.max(1, Math.round(amt / 2)); return `der Nebel weicht um ${n} ${n === 1 ? "Stufe" : "Stufen"}`; }
  const n = Math.max(1, Math.round(amt / 2));
  return `ein Gefallen (${n} ${n === 1 ? "Münze" : "Münzen"})`;
}

/** The weather of day d (set at its dawn). Its own stream, so the keeper can be told tomorrow's weather today. */
export function wetterAm(s: RunState, d: number): Weather {
  return stream(s.seed, `wetter-${d}`).pick(wetterListe(s) ?? (["clear", "clear", "rain", "mist", "frost", "storm"] as const));
}
/** Tomorrow's weather: what the lamps lit today will face in their second night. */
export const wetterMorgen = (s: RunState): Weather => wetterAm(s, day(s) + 1);

/** Pays out; returns in plain words what a basket, a promise or a favour turned out to be. */
function applyReward(s: RunState, r: Request): string | null {
  const amt = r.reward.amount;
  if (r.reward.kind === "coin") s.coins += amt;
  else if (r.reward.kind === "goods") {
    const mats = s.world.materials.filter((m) => m.ring <= s.ring);
    const rng = stream(s.seed, `goods-${s.nextId++}`);
    const korb: Record<string, number> = {};
    for (let i = 0; i < Math.max(2, amt); i++) { const m = rng.pick(mats); s.stock[m.id] = (s.stock[m.id] ?? 0) + 1; korb[m.id] = (korb[m.id] ?? 0) + 1; }
    return `Im Korb: ${Object.entries(korb).map(([id, n]) => `${n}× ${matName(s, id)}`).join(", ")}.`;
  } else if (r.reward.kind === "clarity") {
    const vorher = s.fog;
    s.fog = Math.max(0, s.fog - Math.max(1, Math.round(amt / 2)));
    return vorher > s.fog ? `Das Versprechen gilt schon: Der Nebel weicht (−${vorher - s.fog}).` : "Der Nebel ist schon so weit fort, wie er geht.";
  } else {
    const n = Math.max(1, Math.round(amt / 2));
    s.coins += n;
    return `Der Gefallen bringt dir ${n} ${n === 1 ? "Münze" : "Münzen"} ein.`;
  }
  return null;
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

// ---------- Gathering, garden, shop ----------

/** In-game minutes one gathering takes (BALANCE.gatherMinutes). */
export const GATHER_MINUTES = BALANCE.gatherMinutes;

export function gather(s: RunState, material: string): number {
  if (blockiert(s, "brunnen")) return 0;
  const n = s.sources[material] ?? 0;
  if (n <= 0) return 0;
  s.sources[material] = 0;
  s.stock[material] = (s.stock[material] ?? 0) + n;
  advance(s, gatherMinutesOf(s) * SECONDS_PER_MINUTE, null);
  return n;
}

export function plant(s: RunState, bed: number, material: string): boolean {
  if (blockiert(s, `beet:${bed}`)) return false;
  const b = s.beds[bed];
  const m = s.world.materials.find((x) => x.id === material);
  if (!b || b.material || !m?.plant || (s.stock[material] ?? 0) < 1) return false;
  s.stock[material]!--;
  b.material = material;
  b.planted = day(s);
  gesaet(s, b);
  return true;
}

export function harvest(s: RunState, bed: number): number {
  return ernte(s, bed)?.n ?? 0;
}

export const INSTRUMENT_FOR: Record<Channel, { name: string; price: number }> = {
  COLOUR: { name: "Rauchglas", price: 10 }, GLOW: { name: "Rauchglas für Licht", price: 10 }, SOUND: { name: "Stimmgabel", price: 8 }, SMELL: { name: "Riechsalz", price: 8 },
  HEAT: { name: "Quecksilberthermometer", price: 12 }, TEXTURE: { name: "Waage", price: 12 }, MOTION: { name: "Senklot", price: 12 }, SHADOW: { name: "Schattenuhr", price: 14 },
};

export function buyInstrument(s: RunState, ch: Channel): boolean {
  if (blockiert(s, "kraemer")) return false;
  const it = INSTRUMENT_FOR[ch];
  if (s.instruments.includes(ch) || s.coins < it.price) return false;
  s.coins -= it.price;
  s.instruments.push(ch);
  log(s, `Neues Instrument: ${it.name}. Ein neuer Sinn.`, "win");
  return true;
}

const grundPreis = (p: Potion, s?: RunState): number => (p.effect ? BALANCE.sellSigned : BALANCE.sellPlain) + (s ? sellExtra(s) + plus(s, "verkauf") : 0) + (BALANCE.kunst.reifMuenzen[reifeStufe(p)] ?? 0) + (p.zweit ? BALANCE.kunst.zweiklangMuenzen : 0);

/** What the Krämer pays for a bottle. */
export const sellPrice = (p: Potion, s?: RunState): number => (s ? mitGerede(s, grundPreis(p, s), "kraemer", "verkauf") : grundPreis(p));

/** The plants the Krämer has seeds of: every garden plant of the rings open so far. */
export function seedsForSale(s: RunState) {
  return s.world.materials.filter((m) => m.plant && m.ring <= s.ring);
}
export function seedPrice(s: RunState, id: string): number {
  const m = s.world.materials.find((x) => x.id === id);
  return m ? mitGrenze(s, BALANCE.seedPrice[m.rarity], "saatPreis") : Infinity;
}
/** Buy one seed (one unit of the plant, to sow). */
export function buySeed(s: RunState, id: string): boolean {
  if (blockiert(s, "kraemer")) return false;
  if (!seedsForSale(s).some((m) => m.id === id)) return false;
  const price = seedPrice(s, id);
  if (s.coins < price) return false;
  s.coins -= price;
  s.stock[id] = (s.stock[id] ?? 0) + 1;
  return true;
}

/** What the Krämer has under the counter in a run with an Umstand or a Prüfung (umstand.ts NACHSCHUB): everything of the open rings that is no plant. */
export const nachschub = (s: RunState) => (besonders(s) ? s.world.materials.filter((m) => !m.plant && m.ring <= s.ring) : []);
export const nachschubRest = (s: RunState): number => Math.max(0, NACHSCHUB.proTag - (s.nachschub?.tag === day(s) ? s.nachschub.n : 0));
export function buyNachschub(s: RunState, id: string): boolean {
  const m = nachschub(s).find((x) => x.id === id), preis = m ? NACHSCHUB.preis[m.rarity] : Infinity;
  if (blockiert(s, "kraemer") || nachschubRest(s) < 1 || s.coins < preis) return false;
  s.coins -= preis;
  s.stock[id] = (s.stock[id] ?? 0) + 1;
  s.nachschub = { tag: day(s), n: NACHSCHUB.proTag - nachschubRest(s) + 1 };
  return true;
}

/** Sell bottles to the Krämer (clears out the shelf of failed tries; a few coins). Returns the coins earned. */
export function sellPotions(s: RunState, ids: readonly number[]): number {
  if (blockiert(s, "kraemer")) return 0;
  let coins = 0;
  for (const id of ids) {
    const i = s.potions.findIndex((p) => p.id === id);
    if (i < 0) continue;
    coins += sellPrice(s.potions[i]!, s);
    s.potions.splice(i, 1);
    zaehle(s, "verkauft");
  }
  s.coins += coins;
  return coins;
}

/**
 * Can this vessel be bought: "bar" (paid at once), "kredit" (written on the slate: coins go below 0 and every later coin
 * pays it off) or null. A new front can need a new vessel, and a keeper who spent the ring's gift must not be stuck.
 */
export function vesselKauf(s: RunState, id: string): "bar" | "kredit" | null {
  const v = vesselById(id);
  if (s.vessels.includes(id) || v.ring > s.ring) return null;
  if (s.coins >= v.price) return "bar";
  return s.coins >= 0 && s.coins - v.price >= -BALANCE.creditMax ? "kredit" : null;
}

export function buyVessel(s: RunState, id: string): boolean {
  if (blockiert(s, "kraemer")) return false;
  const v = vesselById(id), art = vesselKauf(s, id);
  if (!art) return false;
  s.coins -= v.price;
  s.vessels.push(id);
  log(s, art === "bar" ? `Neues Gefäß: ${v.name}.` : `Neues Gefäß: ${v.name}. Die Krämerin schreibt ${-s.coins} ${s.coins === -1 ? "Münze" : "Münzen"} an.`, "win");
  return true;
}

// ---------- Lamps ----------

/** Does this fuel in this frame hold a front tonight? By default the front lamps face now (the ring's, or the border's). */
export function lampTest(s: RunState, fuel: Potion, frame: string, cond = conditions(s), ring = lampenRing(s)) {
  return lampHoldsTonight(s, ring, fuel, frame, cond);
}

export function lightLamp(s: RunState, potionId: number, frame: string): { ok: boolean; text: string } {
  if (blockiert(s, "laterne")) return { ok: false, text: blockiert(s, "laterne")! };
  const p = s.potions.find((x) => x.id === potionId);
  if (!p) return { ok: false, text: "Kein Brennstoff." };
  if (!s.vessels.includes(frame)) return { ok: false, text: "Dieses Gestell hast du nicht." };
  s.potions = s.potions.filter((x) => x !== p);
  zaehle(s, "potionsUsed");
  zaehle(s, "lampsLit");
  // A lamp burns by its strength at night. By the bottle's own (brewed at noon it may show no sign at all) a fuel that
  // holds could burn a night too short, and the front would stay one lamp short for good.
  const staerke = Math.max(p.potency, lampStaerke(s, p, frame, conditions(s)));
  // Ripe fuel burns longer in any light: its stage counts on top of what the flame finds in it at night
  const reif = Math.max(staerke, Math.min(BALANCE.kunst.staerkeMax, lampStaerke(s, p, frame, conditions(s)) + reifeStufe(p) * BALANCE.kunst.reifStaerke));
  const lamp: Lamp = { id: s.nextId++, ring: lampenRing(s), frame, fuel: p, nightsLeft: mitGrenze(s, BALANCE.lampNightsBase + reif * BALANCE.lampNightsPerPotency + lampNightsExtra(s), "laternenNaechte"), lastNight: null };
  s.lamps.push(lamp);
  const ok = lampTest(s, p, frame);
  log(s, ok ? "Die Laterne brennt mit einem Licht, vor dem der Nebel zurückweicht." : "Die Laterne flackert. Ob sie die Nacht übersteht?", ok ? "win" : "fog");
  const zettel = ok ? zettelErgaenzen(s, p.exp) : null;
  return { ok, text: (ok ? "Die Laterne hält den Nebel." : "Die Laterne wird den Nebel heute Nacht nicht halten.") + (zettel ? ` ${zettel}` : "") };
}

// ---------- Time ----------

/** The content last played with: brewing or gathering across dawn passes none, but settlers and requests must still come. */
let inhalt: GameContent | null = null;

/** Advance the clock; phase changes fire their events (dawn: night resolves, new day). */
export function advance(s: RunState, seconds: number, c: GameContent | null): void {
  if (c) inhalt = c;
  else c = inhalt;
  let left = seconds;
  while (left > 0 && !s.lost) {
    const before = phase(s);
    const d0 = day(s);
    const step = Math.min(left, 5);
    s.time += step;
    left -= step;
    const after = phase(s);
    if (after !== before) onPhase(s, after, d0 !== day(s), c);
  }
}

function onPhase(s: RunState, ph: Phase, newDay: boolean, c: GameContent | null) {
  if (ph === "dusk") log(s, "Die Dämmerung kommt. Die Leute holen die Wäsche rein und verriegeln die Läden.", "fog");
  if (ph === "dusk") geredeAbend(s, c);
  if (ph === "night") log(s, "Nacht. Der Nebel kriecht über den Zaun.", "fog");
  if (ph === "dawn" && newDay) resolveNight(s, c);
}

/** Settlers of the open rings who are still on their way, in the order they come (inner rings first). */
export function unterwegs(s: RunState, c: GameContent): Villager[] {
  return c.villagers.filter((x) => x.ring > 0 && x.ring <= s.ring && !s.villagers.some((y) => y.id === x.id)).sort((a, b) => a.ring - b.ring);
}

/**
 * Settlers come out of the fog and take a house at the edge (content tier "settler"): `n` of those on their way, or
 * the ones given. Returns their names.
 */
export function settle(s: RunState, c: GameContent, who: number | readonly Villager[] = Infinity): string[] {
  const kommen = typeof who === "number" ? unterwegs(s, c).slice(0, who) : who;
  for (const v of kommen) {
    s.villagers.push({ id: v.id, trust: v.trust, patience: v.patience, lost: false, house: s.villagers.length });
    const line = speak(s, c, v, "arrival", {});
    log(s, `Jemand kommt aus dem Nebel: ${v.name}, ${v.trade}.${line ? ` „${line}“` : ""}`, "voice");
  }
  return kommen.map((v) => v.name);
}

export function resolveNight(s: RunState, c: GameContent | null): void {
  const d = day(s), nebel = nebelOf(s);
  digUp(s);
  const fogBefore = s.fog, callsBefore = s.fogCalls, backfiresBefore = s.backfires;
  const lostNames: string[] = [], neue: string[] = [];
  const zungen: string[] = [], ankunft: string[] = [], bitten: string[] = [], garten: string[] = [], verpasst: string[] = [], grenze: string[] = [], zettel: string[] = [];
  /** Runs one part of the dawn and keeps what it wrote into the log, so the morning report can say it in full. */
  const mitschreiben = <X>(wohin: string[], teil: () => X): X => {
    const letzter = s.log.at(-1), r = teil();
    wohin.push(...logSeit(s, letzter).filter((e) => e.kind !== "info").map((e) => e.text));
    return r;
  };
  let ringOpened: number | null = null;
  const overdue = s.requests.filter((r) => r.status === "open" && r.deadline !== null && r.deadline < d);
  for (const r of overdue) {
    r.status = "expired";
    r.ende = d;
    const vs = s.villagers.find((v) => v.id === r.villager);
    if (vs) { vs.trust = Math.max(-100, vs.trust + BALANCE.trustOverdue); vs.patience--; }
    const req = c?.requests.find((x) => x.id === r.request);
    if (req) { log(s, req.ifIgnored.text, "danger"); verpasst.push(req.ifIgnored.text); if (c) { lostNames.push(...verschwinden(s, c, req)); verpasst.push(...folgen(s, c, req)); tat(s, c, "versaeumt", themaVon(req.domain), -1, r.villager); } }
  }
  // Every lamp is tested against the front of the ring it was lit for; all working ones push the fog back,
  // but only those on the current front count toward opening the next ring (or holding the border)
  let working = 0, front = 0;
  const target = lampenRing(s);
  for (const l of s.lamps) {
    l.lastNight = lampTest(s, l.fuel, l.frame, { ...conditions(s, d - 1), phase: "night" }, l.ring);
    if (l.lastNight) { working++; if (l.ring === target) front++; }
    if (!l.lastNight && !l.geschont && hatAusbau(s, "staender")) l.geschont = true;
    else l.nightsLeft--;
    s.lampNights.push({ lampId: l.id, ring: l.ring, frame: l.frame, fuelName: l.fuel.name, held: l.lastNight, burnedOut: l.nightsLeft <= 0, day: d - 1 });
  }
  s.lampNights = s.lampNights.slice(-24);
  const out = s.lamps.filter((l) => l.nightsLeft <= 0);
  if (out.length) log(s, `${out.length === 1 ? "Eine Laterne ist" : `${out.length} Laternen sind`} heruntergebrannt.`, "fog");
  s.lamps = s.lamps.filter((l) => l.nightsLeft > 0);
  const burnedOut = out.length;
  const tongues = mitschreiben(zungen, () => nebelNacht(s, d));
  const mehr = nebelMehr(s), wirksam = wirksameLaternen(s, front, working - front);
  const creep = tongues + BALANCE.fogBase + mehr + overdue.length * BALANCE.fogPerOverdue + s.fogCalls * BALANCE.fogPerCall + s.backfires * BALANCE.fogPerBackfire + wirksam * BALANCE.fogPerLamp;
  // After the win the fog stays quiet (Seb: epilogue, then play on if you like)
  // Fear of the lamps never costs a house and never ends the run; courage helps like half a lamp
  let rede = redeNebel(s, d);
  const haeuserBei = (fog: number) => Math.floor(Math.min(BALANCE.fogLossLevel, fog) / BALANCE.fogLevelsPerHouse) - 1;
  if (rede > 0 && (s.fog + creep + rede >= BALANCE.fogLossLevel || haeuserBei(s.fog + creep + rede) > Math.max(s.housesLost, haeuserBei(s.fog + creep)))) rede = 0;
  const delta = nebelRuhig(s) ? Math.min(0, creep + rede) : creep + rede;
  s.fog = Math.max(0, Math.min(BALANCE.fogLossLevel, s.fog + delta));
  s.fogCalls = 0;
  s.backfires = 0;
  log(s, delta > 0 ? `Der Nebel ist über Nacht näher gekommen (${s.fog}/${BALANCE.fogLossLevel}).` : delta < 0 ? `Der Nebel ist zurückgewichen (${s.fog}/${BALANCE.fogLossLevel}).` : `Der Nebel steht still (${s.fog}/${BALANCE.fogLossLevel}).`, delta > 0 ? "fog" : "win");
  // Houses at the edge are swallowed; their people are forgotten (MAGIC.md 16.5)
  const shouldBeLost = Math.floor(s.fog / BALANCE.fogLevelsPerHouse) - 1;
  while (s.housesLost < shouldBeLost) {
    // The outermost house that still stands (settlers keep moving in, so counting back from the last one would skip some)
    const house = Math.max(-1, ...s.villagers.filter((x) => !x.lost).map((x) => x.house));
    for (const v of s.villagers.filter((x) => x.house === house && !x.lost)) {
      v.lost = true;
      // What they asked for ends with them, without blame (as in fort.ts): nobody is left to bring it to
      for (const r of s.requests) if (r.villager === v.id && r.status === "open") r.status = "expired";
      const name = c?.villagers.find((x) => x.id === v.id)?.name ?? "Jemand";
      lostNames.push(name);
      log(s, `Das Haus am Rand ist im Nebel. ${name} ist fort, und schon jetzt fällt dir der Name schwer.`, "danger");
    }
    s.housesLost++;
  }
  const teile: { text: string; n: number }[] = [{ text: "Der Nebel kriecht jede Nacht", n: BALANCE.fogBase }];
  if (mehr) teile.push({ text: "Er ist hungrig, je Ring mehr", n: mehr });
  if (overdue.length) teile.push({ text: `${overdue.length === 1 ? "Ein Anliegen ist" : `${overdue.length} Anliegen sind`} abgelaufen`, n: overdue.length * BALANCE.fogPerOverdue });
  if (callsBefore) teile.push({ text: "Gebräu, das der Nebel gehört hat", n: callsBefore * BALANCE.fogPerCall });
  if (backfiresBefore) teile.push({ text: "Fehlschläge an der Werkbank", n: backfiresBefore * BALANCE.fogPerBackfire });
  if (tongues) teile.push({ text: "Nebelzungen", n: tongues });
  if (wirksam) teile.push({ text: `${working === 1 ? "Eine Laterne hielt" : `${working} Laternen hielten`}${wirksam < working ? ", hinter der Front nur halb" : ""}`, n: wirksam * BALANCE.fogPerLamp });
  if (rede) teile.push({ text: rede > 0 ? "Aus Angst deckt jemand die Laternen ab" : "Das Dorf steht am Zaun und starrt zurück", n: rede });
  // After the win nothing pushes the fog any more: the report says so instead of listing a creep that does not happen
  if (nebelRuhig(s)) teile.splice(0, teile.length);
  const bericht = (): NachtBericht => ({
    day: d, fogBefore, fogAfter: s.fog, teile, lampsHeld: working, lampsFlickered: s.lampNights.filter((n) => n.day === d - 1 && !n.held).length,
    burnedOut, lost: lostNames, ringOpened, expired: overdue.length, neue, ankunft, bitten, garten, zungen, verpasst, grenze, zettel,
    front: { ring: target, held: front, need: lampenNoetig(target, s), nights: nebel.ringNaechte ?? 0 },
  });
  s.nacht = bericht();
  if (s.fog >= BALANCE.fogLossLevel) {
    s.lost = true;
    log(s, "Der Nebel steht vor der Werkstatt. Dann ist er drinnen. Letzthof hat dich vergessen.", "danger");
    return;
  }
  // Ring opens when enough lamps hold its front (17.2)
  // The next ring opens only once the world has been checked that far (rings 1-3 are checked in the background)
  // and has held for that many nights in a row (from ring 1 on more than one, NEBEL.naechteFuerRing)
  const held = front >= lampenNoetig(target, s);
  if (target <= 3) nebel.ringNaechte = held ? (nebel.ringNaechte ?? 0) + 1 : 0;
  const enough = held && (target > 3 || nebel.ringNaechte! >= naechteNoetig(target));
  if (held && !enough) log(s, `Die Front hält: ${nebel.ringNaechte} von ${naechteNoetig(target)} Nächten in Folge. Noch ${naechteNoetig(target) - nebel.ringNaechte! === 1 ? "eine Nacht" : `${naechteNoetig(target) - nebel.ringNaechte!} Nächte`}, dann gibt der Nebel nach.`, "win");
  if (enough && s.ring < 3 && (s.world.meta.checked ?? 0) <= s.ring) {
    log(s, "Die Laternen halten. Hinter dem Nebel ist noch nichts zu erkennen. Morgen vielleicht.", "fog");
  } else if (enough && s.ring < 3) {
    s.ring++;
    nebel.ringNaechte = 0;
    ringOpened = s.ring;
    if (s.fog > 0) teile.push({ text: `Ring ${s.ring} öffnet sich`, n: -Math.min(s.fog, BALANCE.ringOpenRelief) });
    s.fog = Math.max(0, s.fog - BALANCE.ringOpenRelief);
    const woke = s.world.axes.filter((a) => !a.hidden && a.wakesAtRing === s.ring);
    log(s, `Die Laternen halten. ${ringOeffnet(s.ring)}${woke.length ? " In der Werkstatt riecht etwas anders als gestern: Die Dinge haben eine Eigenschaft mehr." : ""}`, "win");
    // Every material of the new ring is renewable: non-plants get a source at the fog edge, plants come as seeds for the garden
    for (const m of s.world.materials.filter((x) => x.ring === s.ring)) {
      if (m.plant) s.stock[m.id] = (s.stock[m.id] ?? 0) + BALANCE.ringPlantSeeds;
      else s.sources[m.id] = BALANCE.ringSourceStart;
    }
    // What the new ring brings, said once and plainly: uncovered stations, new things at the fog edge and in the garden, new vessels
    {
      const neu = s.world.materials.filter((x) => x.ring === s.ring);
      const quellen = neu.filter((m) => !m.plant).map((m) => m.name), samen = neu.filter((m) => m.plant).map((m) => m.name);
      const stationen = STATIONEN.filter((x) => x.fromRing === s.ring).map((x) => x.name);
      const gefaesse = s.world.vessels.map((id) => vesselById(id)).filter((v) => v.ring === s.ring).map((v) => v.name);
      const teileNeu = [
        stationen.length ? `In der Werkstatt fällt das Tuch von: ${stationen.join(", ")}.` : "",
        quellen.length ? `Am Nebelrand beim Brunnen wächst jetzt: ${quellen.join(", ")}.` : "",
        samen.length ? `Neues Saatgut für den Garten: ${samen.join(", ")}. Nachkaufen kannst du es bei der Krämerin.` : "",
        gefaesse.length ? `Bei der Krämerin gibt es neue Gefäße: ${gefaesse.join(", ")}.` : "",
      ].filter(Boolean);
      if (teileNeu.length) log(s, `Ring ${s.ring}: ${teileNeu.join(" ")}`, "win");
    }
    // The first of the new ring comes at once, with the note; the others follow over the next days
    const erster = c?.villagers.find((v) => v.ring === s.ring);
    if (c && erster && !s.villagers.some((v) => v.id === erster.id)) neue.push(...mitschreiben(ankunft, () => settle(s, c, [erster])));
    mitschreiben(zettel, () => ringZettel(s, erster?.name ?? null));
    const gift = BALANCE.ringGiftCoins[s.ring] ?? 0;
    if (gift) { s.coins += gift; log(s, `Die Leute legen zusammen, damit du dir neues Werkzeug kaufen kannst (${gift} Münzen).`, "win"); }
    s.achievements.push("ring");
  } else if (enough && s.ring === 3 && target === 3) mitschreiben(grenze, () => grenzeRuft(s));
  mitschreiben(grenze, () => grenzeNacht(s, target === 4 ? front : 0));
  // Morning: sources refill, new request, garden
  for (const k of Object.keys(s.sources)) s.sources[k] = Math.min(sourceMaxOf(s), (s.sources[k] ?? 0) + sourceRefillOf(s));
  // No plant is ever lost for good: one with no seed left and nothing growing sprouts again by the fence
  for (const m of s.world.materials.filter((x) => x.plant && x.ring <= s.ring)) {
    if ((s.stock[m.id] ?? 0) === 0 && !s.beds.some((b) => b.material === m.id)) { s.stock[m.id] = 1; log(s, `Am Zaun wächst ein Schössling: ${m.name}.`, "info"); }
  }
  s.weather = wetterAm(s, d);
  const vorGarten = s.fog;
  garten.push(...gartenMorgen(s));
  const kunst = kunstNacht(s);
  if (s.fog !== vorGarten) teile.push({ text: "Nebelblüten am Trockengestell", n: s.fog - vorGarten });
  if (c) mitschreiben(ankunft, () => { heimkehr(s, c); folgenNacht(s, c); });
  if (c && ringOpened === null) neue.push(...mitschreiben(ankunft, () => settle(s, c, unterwegs(s, c).length >= BALANCE.settlersTwoFrom ? 2 : 1)));
  if (c) mitschreiben(bitten, () => {
    // "Niemand klopft": only every other morning
    if (d % (1 + plus(s, "anliegenPause"))) return;
    for (let i = 0; i < BALANCE.requestsPerDawn + plus(s, "anliegenProTag"); i++) offerRequest(s, c);
    if (s.ring >= 1 && s.requests.filter((r) => r.status === "open").length <= BALANCE.secondRequestUpTo) offerRequest(s, c);
  });
  // Decisions about the village come back (ereignisse.ts); what they do to the fog is part of the report's sum
  const vorEreignis = s.fog, ereignisse = c ? ereignisMorgen(s, c) : [];
  if (s.fog !== vorEreignis) teile.push({ text: "Was du im Dorf entschieden hast", n: s.fog - vorEreignis });
  const gerede = c ? geredeMorgen(s, c, { knall: backfiresBefore, gerufen: callsBefore, hielten: working, flackerten: s.lampNights.filter((n) => n.day === d - 1 && !n.held).length, fort: lostNames.length, neu: neue.length, ring: ringOpened !== null }) : [];
  s.nacht = { ...bericht(), ereignisse, gerede, kunst };
  log(s, `Tag ${d}. ${({ clear: "Klarer Himmel.", rain: "Es regnet.", mist: "Dunst liegt über den Feldern.", frost: "Frost auf den Fenstern.", storm: "Sturm." } as const)[s.weather]}`, "info");
}


