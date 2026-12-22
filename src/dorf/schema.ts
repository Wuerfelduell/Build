import {
  BOND_KINDS, CONSEQUENCES, DESTINATIONS, DOMAINS, EFFECTS, FEELINGS, FOG_RELATIONS, FORMS, HINT_DISTORTIONS, HINT_TOPICS, JOURNEY_TASKS,
  MATERIAL_TAGS, NAME_STYLES, OCCASIONS, PAYMENTS, PLACES, PROBLEM_HONESTY, REWARD_KINDS, SIDE_EFFECTS, TAGS, TEMPERAMENTS, TIERS, TIMES,
  type Destination, type Domain, type Effect, type Form, type Feeling, type FogRelation, type MaterialTag, type Occasion, type SideEffect, type Tag,
  type Place, type Temperament, type TimeOfDay,
} from "./vocab.ts";

// Data shapes of the village layer (Bewohner, Anliegen, Textbausteine) plus a small validator with
// no dependencies, so `node src/dorf/check-cli.ts` runs before any package is installed.
// Adapted from Forge's src/village/register.ts and voice/blocks.ts: same ideas (secrets, standing
// lie, voice rules, occasion x feeling x stance bank), new occasions for a workshop in the fog.

// ---------- Types ----------

export type Secret = { id: string; text: string; severity: number; knownBy: string[] };

export type Villager = {
  id: string; // "bewohner:<slug>", from the file name
  tier: (typeof TIERS)[number];
  /** Fog ring this person lives in or comes out of (0 = the starting settlement). */
  ring: number;
  name: string;
  sex: "f" | "m";
  age: number;
  trade: string;
  home: string;
  temperament: Temperament;
  fog: FogRelation;
  secrets: Secret[];
  standingLie: { claim: string; protects: string };
  quirks: { text: string; behaviour: string }[];
  voice: { syntax: string; favouriteWord: string; tic: string; sampleLines: string[] };
  voiceRules: {
    address: string;
    nameStyle: (typeof NAME_STYLES)[number];
    prefixes: string[];
    suffixes: string[];
    affixChance: number;
    forbiddenTags: Tag[];
    replace: { from: string; to: string }[];
  };
  price: { takes: (typeof PAYMENTS)[number][]; insultedBy: (typeof PAYMENTS)[number][]; favourite: string; favourAsk: string };
  bonds: { to: string; kind: (typeof BOND_KINDS)[number]; strength: number; note: string }[];
  /** Starting trust towards the keeper, -100..100. */
  trust: number;
  /** Failed or ignored requests before she stops coming to the workshop. */
  patience: number;
  /** Which kinds of request this person brings. */
  domains: Domain[];
  problemHonesty: (typeof PROBLEM_HONESTY)[number];
  lore: { topics: (typeof HINT_TOPICS)[number][]; distortions: (typeof HINT_DISTORTIONS)[number][]; source: string };
  /**
   * Daily routine (optional): where the person is at each time of day and what someone watching sees.
   * `reveals` names one of her secrets that this sight gives away to a keeper who looks closely.
   */
  routine?: Partial<Record<TimeOfDay, RoutineStep>>;
};

export type RoutineStep = { at: Place; does: string; reveals?: string };

export type Constraint =
  | { kind: "forbidTag"; tag: MaterialTag; clues: string[] }
  | { kind: "requireTag"; tag: MaterialTag; clues: string[] }
  | { kind: "useAt"; time: TimeOfDay; clues: string[] }
  | { kind: "forbidSideEffect"; sideEffect: SideEffect; clues: string[] };

export type Journey = {
  destination: Destination;
  /** Display name with article, fills {Ziel}: "die ersoffene Mühle". */
  name: string;
  /** Fills {ZumZiel}: "zur ersoffenen Mühle". */
  nameTo: string;
  /** Fills {AmZiel}: "an der ersoffenen Mühle". */
  nameAt: string;
  /** Fog ring the destination lies in; the path is longer and the fights harder further out. */
  ring: number;
  task: (typeof JOURNEY_TASKS)[number];
  /** fetch_material: the tag of what is fetched. */
  materialTag?: MaterialTag;
  /** What the keeper finds or must do there, one or two sentences for the journal. */
  goal: string;
  /** Directions as the asker gives them (landmarks on the path). */
  directions: string[];
  /** What waits at the destination; the creepy part. */
  atDestination: string;
};

export type Request = {
  id: string;
  domain: Domain;
  /** Earliest fog ring in which this request can come up. */
  ring: number;
  /** First-person sentences, one picked per telling; fill {Symptom}. Never name the effect or a recipe. */
  symptoms: string[];
  /** More detail on asking again; fill {Detail}. */
  details: string[];
  needs: { anyOf: Effect[]; minPotency: number; form?: Form[] };
  constraints: Constraint[];
  /** Optional assignment into the fog: opens one narrow path to a destination. */
  journey?: Journey;
  /** Days until it is too late; null = no deadline. */
  deadlineDays: number | null;
  /** Optional, who the text means: gone = has vanished and really leaves (src/game/fort.ts); hurt = is injured,
   *  house = has lost the roof over their head (src/game/folgen.ts). */
  ifIgnored: { consequence: (typeof CONSEQUENCES)[number]; text: string; gone?: string[]; hurt?: string[]; house?: string[] };
  /** Per effect from needs.anyOf: what happens after a delivery with that effect. Different effect, different story. */
  outcomes: Partial<Record<Effect, string>>;
  reward: { kind: (typeof REWARD_KINDS)[number]; amount: number };
  /** Who can bring it; all fields optional. */
  askers: { villagers?: string[]; trades?: string[]; minAge?: number; maxAge?: number };
  /**
   * Story chain (optional): request ids that come first. This one is offered only once each of them is over
   * (done, failed or run out), or never came up in this world although its ring has passed, so a chain never stalls.
   */
  after?: string[];
  /** Secrets the keeper learns when this request is solved: { villager, secret } (a story beat). */
  reveals?: { villager: string; secret: string }[];
  /** Story text for an effect outside `outcomes` (a story request bent to fit a world, see adaptRequest). Required with `reveals`. */
  outcomeOther?: string;
};

export type Block = {
  id: string;
  occasion: Occasion;
  feeling: Feeling | "*";
  stance: string;
  text: string;
  temperament?: Temperament[];
  fog?: FogRelation[];
  domain?: Domain[];
  tags: Tag[];
  villager?: string;
  secret?: string;
  weight: number;
};

// ---------- Mini validator ----------

export type Issue = { path: string; text: string };
type Ctx = { issues: Issue[]; path: string };
const at = (c: Ctx, p: string | number): Ctx => ({ issues: c.issues, path: c.path === "" ? String(p) : `${c.path}.${p}` });
const fail = (c: Ctx, text: string) => void c.issues.push({ path: c.path || "(Wurzel)", text });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function obj(c: Ctx, v: unknown, required: readonly string[], optional: readonly string[] = []): Record<string, unknown> | null {
  if (!isObj(v)) return fail(c, "Objekt erwartet"), null;
  for (const k of required) if (!(k in v)) fail(at(c, k), "fehlt");
  for (const k of Object.keys(v)) if (!required.includes(k) && !optional.includes(k)) fail(at(c, k), "unbekanntes Feld");
  return v;
}
function text(c: Ctx, v: unknown, max = 600): string {
  if (typeof v !== "string" || !/\S/.test(v)) return fail(c, "Text erwartet, nicht leer"), "";
  if (v.length > max) fail(c, `höchstens ${max} Zeichen`);
  return v;
}
function str(c: Ctx, v: unknown): string {
  if (typeof v !== "string") return fail(c, "Text erwartet"), "";
  return v;
}
function int(c: Ctx, v: unknown, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) return fail(c, `ganze Zahl ${min} bis ${max} erwartet`), min;
  return v;
}
function num(c: Ctx, v: unknown, min: number, max: number): number {
  if (typeof v !== "number" || v < min || v > max) return fail(c, `Zahl ${min} bis ${max} erwartet`), min;
  return v;
}
function oneOf<T extends string>(c: Ctx, v: unknown, list: readonly T[]): T {
  if (typeof v !== "string" || !list.includes(v as T)) return fail(c, `eins von: ${list.join(", ")}`), list[0]!;
  return v as T;
}
function arr<T>(c: Ctx, v: unknown, each: (c: Ctx, x: unknown) => T, min = 0): T[] {
  if (!Array.isArray(v)) return fail(c, "Liste erwartet"), [];
  if (v.length < min) fail(c, `mindestens ${min} Einträge`);
  return v.map((x, i) => each(at(c, i), x));
}
const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;
function slug(c: Ctx, v: unknown): string {
  if (typeof v !== "string" || !SLUG.test(v)) return fail(c, "Slug erwartet (klein, a-z 0-9 _ -)"), "";
  return v;
}
function villagerRef(c: Ctx, v: unknown): string {
  if (typeof v !== "string" || !/^bewohner:[a-z0-9][a-z0-9_-]{0,63}$/.test(v)) return fail(c, "ID der Form „bewohner:<slug>“ erwartet"), "";
  return v;
}
const TAG_KEYS = Object.keys(TAGS) as Tag[];

// ---------- Parsers ----------

export function parseVillager(slugName: string, v: unknown, issues: Issue[] = []): Villager | null {
  const c: Ctx = { issues, path: "" };
  const o = obj(c, v, ["tier", "ring", "name", "sex", "age", "trade", "home", "temperament", "fog", "secrets", "standingLie", "quirks", "voice", "voiceRules", "price", "bonds", "trust", "patience", "domains", "problemHonesty", "lore"], ["routine"]);
  if (o === null) return null;
  const before = issues.length;
  const vr = obj(at(c, "voiceRules"), o.voiceRules, [], ["address", "nameStyle", "prefixes", "suffixes", "affixChance", "forbiddenTags", "replace"]) ?? {};
  const voice = obj(at(c, "voice"), o.voice, ["syntax", "favouriteWord", "tic", "sampleLines"]) ?? {};
  const lie = obj(at(c, "standingLie"), o.standingLie, ["claim", "protects"]) ?? {};
  const price = obj(at(c, "price"), o.price, ["takes", "favourite", "favourAsk"], ["insultedBy"]) ?? {};
  const lore = obj(at(c, "lore"), o.lore, ["topics", "distortions", "source"]) ?? {};
  const result: Villager = {
    id: `bewohner:${slugName}`,
    tier: oneOf(at(c, "tier"), o.tier, TIERS),
    ring: int(at(c, "ring"), o.ring, 0, 9),
    name: text(at(c, "name"), o.name, 80),
    sex: oneOf(at(c, "sex"), o.sex, ["f", "m"] as const),
    age: int(at(c, "age"), o.age, 0, 120),
    trade: text(at(c, "trade"), o.trade, 120),
    home: text(at(c, "home"), o.home, 200),
    temperament: oneOf(at(c, "temperament"), o.temperament, TEMPERAMENTS),
    fog: oneOf(at(c, "fog"), o.fog, FOG_RELATIONS),
    secrets: arr(at(c, "secrets"), o.secrets, (c2, x) => {
      const s = obj(c2, x, ["id", "text", "severity", "knownBy"]) ?? {};
      return { id: slug(at(c2, "id"), s.id), text: text(at(c2, "text"), s.text), severity: int(at(c2, "severity"), s.severity, 1, 5), knownBy: arr(at(c2, "knownBy"), s.knownBy, villagerRef) };
    }, 1),
    standingLie: { claim: text(at(c, "standingLie.claim"), lie.claim, 300), protects: slug(at(c, "standingLie.protects"), lie.protects) },
    quirks: arr(at(c, "quirks"), o.quirks, (c2, x) => {
      const q = obj(c2, x, ["text", "behaviour"]) ?? {};
      return { text: text(at(c2, "text"), q.text), behaviour: text(at(c2, "behaviour"), q.behaviour) };
    }, 1),
    voice: {
      syntax: text(at(c, "voice.syntax"), voice.syntax, 300),
      favouriteWord: str(at(c, "voice.favouriteWord"), voice.favouriteWord),
      tic: str(at(c, "voice.tic"), voice.tic),
      sampleLines: arr(at(c, "voice.sampleLines"), voice.sampleLines, (c2, x) => text(c2, x, 320), 3),
    },
    voiceRules: {
      address: vr.address === undefined ? "" : str(at(c, "voiceRules.address"), vr.address),
      nameStyle: vr.nameStyle === undefined ? "full" : oneOf(at(c, "voiceRules.nameStyle"), vr.nameStyle, NAME_STYLES),
      prefixes: vr.prefixes === undefined ? [] : arr(at(c, "voiceRules.prefixes"), vr.prefixes, (c2, x) => text(c2, x, 80)),
      suffixes: vr.suffixes === undefined ? [] : arr(at(c, "voiceRules.suffixes"), vr.suffixes, (c2, x) => text(c2, x, 80)),
      affixChance: vr.affixChance === undefined ? 0.1 : num(at(c, "voiceRules.affixChance"), vr.affixChance, 0, 0.15),
      forbiddenTags: vr.forbiddenTags === undefined ? [] : arr(at(c, "voiceRules.forbiddenTags"), vr.forbiddenTags, (c2, x) => oneOf(c2, x, TAG_KEYS)),
      replace: vr.replace === undefined ? [] : arr(at(c, "voiceRules.replace"), vr.replace, (c2, x) => {
        const r = obj(c2, x, ["from", "to"]) ?? {};
        return { from: text(at(c2, "from"), r.from, 80), to: str(at(c2, "to"), r.to) };
      }),
    },
    price: {
      takes: arr(at(c, "price.takes"), price.takes, (c2, x) => oneOf(c2, x, PAYMENTS), 1),
      insultedBy: price.insultedBy === undefined ? [] : arr(at(c, "price.insultedBy"), price.insultedBy, (c2, x) => oneOf(c2, x, PAYMENTS)),
      favourite: text(at(c, "price.favourite"), price.favourite, 200),
      favourAsk: text(at(c, "price.favourAsk"), price.favourAsk, 300),
    },
    bonds: arr(at(c, "bonds"), o.bonds, (c2, x) => {
      const b = obj(c2, x, ["to", "kind", "strength", "note"]) ?? {};
      return { to: villagerRef(at(c2, "to"), b.to), kind: oneOf(at(c2, "kind"), b.kind, BOND_KINDS), strength: int(at(c2, "strength"), b.strength, 1, 5), note: text(at(c2, "note"), b.note, 300) };
    }),
    trust: int(at(c, "trust"), o.trust, -100, 100),
    patience: int(at(c, "patience"), o.patience, 1, 10),
    domains: arr(at(c, "domains"), o.domains, (c2, x) => oneOf(c2, x, DOMAINS), 1),
    problemHonesty: oneOf(at(c, "problemHonesty"), o.problemHonesty, PROBLEM_HONESTY),
    lore: {
      topics: arr(at(c, "lore.topics"), lore.topics, (c2, x) => oneOf(c2, x, HINT_TOPICS)),
      distortions: arr(at(c, "lore.distortions"), lore.distortions, (c2, x) => oneOf(c2, x, HINT_DISTORTIONS), 1),
      source: text(at(c, "lore.source"), lore.source, 300),
    },
  };
  if (o.routine !== undefined) {
    const r = obj(at(c, "routine"), o.routine, [], TIMES) ?? {};
    const routine: Partial<Record<TimeOfDay, RoutineStep>> = {};
    for (const t of TIMES) {
      if (r[t] === undefined) continue;
      const c2 = at(c, `routine.${t}`);
      const st = obj(c2, r[t], ["at", "does"], ["reveals"]) ?? {};
      routine[t] = { at: oneOf(at(c2, "at"), st.at, PLACES), does: text(at(c2, "does"), st.does, 300), ...(st.reveals === undefined ? {} : { reveals: slug(at(c2, "reveals"), st.reveals) }) };
    }
    result.routine = routine;
  }
  return issues.length === before ? result : null;
}

function parseConstraint(c: Ctx, x: unknown): Constraint {
  const o = isObj(x) ? x : {};
  const kind = oneOf(at(c, "kind"), o.kind, ["forbidTag", "requireTag", "useAt", "forbidSideEffect"] as const);
  const clues = (k: string): string[] => {
    obj(c, x, ["kind", k, "clues"]);
    return arr(at(c, "clues"), o.clues, (c2, y) => text(c2, y, 300), 1);
  };
  if (kind === "useAt") return { kind, time: oneOf(at(c, "time"), o.time, TIMES), clues: clues("time") };
  if (kind === "forbidSideEffect") return { kind, sideEffect: oneOf(at(c, "sideEffect"), o.sideEffect, SIDE_EFFECTS), clues: clues("sideEffect") };
  return { kind, tag: oneOf(at(c, "tag"), o.tag, MATERIAL_TAGS), clues: clues("tag") };
}

function parseJourney(c: Ctx, x: unknown): Journey {
  const o = obj(c, x, ["destination", "name", "nameTo", "nameAt", "ring", "task", "goal", "directions", "atDestination"], ["materialTag"]) ?? {};
  const task = oneOf(at(c, "task"), o.task, JOURNEY_TASKS);
  const j: Journey = {
    destination: oneOf(at(c, "destination"), o.destination, DESTINATIONS),
    name: text(at(c, "name"), o.name, 100),
    nameTo: text(at(c, "nameTo"), o.nameTo, 100),
    nameAt: text(at(c, "nameAt"), o.nameAt, 100),
    ring: int(at(c, "ring"), o.ring, 0, 9),
    task,
    goal: text(at(c, "goal"), o.goal, 400),
    directions: arr(at(c, "directions"), o.directions, (c2, y) => text(c2, y, 320), 2),
    atDestination: text(at(c, "atDestination"), o.atDestination, 600),
  };
  if (o.materialTag !== undefined) j.materialTag = oneOf(at(c, "materialTag"), o.materialTag, MATERIAL_TAGS);
  if (task === "fetch_material" && j.materialTag === undefined) fail(at(c, "materialTag"), "fetch_material braucht materialTag");
  return j;
}

export function parseRequest(x: unknown, issues: Issue[], path: string): Request | null {
  const c: Ctx = { issues, path };
  const o = obj(c, x, ["id", "domain", "ring", "symptoms", "details", "needs", "constraints", "deadlineDays", "ifIgnored", "outcomes", "reward", "askers"], ["journey", "after", "reveals", "outcomeOther"]);
  if (o === null) return null;
  const before = issues.length;
  const needs = obj(at(c, "needs"), o.needs, ["anyOf", "minPotency"], ["form"]) ?? {};
  const ign = obj(at(c, "ifIgnored"), o.ifIgnored, ["consequence", "text"], ["gone", "hurt", "house"]) ?? {};
  const rew = obj(at(c, "reward"), o.reward, ["kind", "amount"]) ?? {};
  const ask = obj(at(c, "askers"), o.askers, [], ["villagers", "trades", "minAge", "maxAge"]) ?? {};
  const outcomesRaw = isObj(o.outcomes) ? o.outcomes : (fail(at(c, "outcomes"), "Objekt erwartet"), {});
  const outcomes: Partial<Record<Effect, string>> = {};
  for (const [k, v] of Object.entries(outcomesRaw)) outcomes[oneOf(at(c, `outcomes.${k}`), k, EFFECTS)] = text(at(c, `outcomes.${k}`), v);
  const r: Request = {
    id: slug(at(c, "id"), o.id),
    domain: oneOf(at(c, "domain"), o.domain, DOMAINS),
    ring: int(at(c, "ring"), o.ring, 0, 9),
    symptoms: arr(at(c, "symptoms"), o.symptoms, (c2, y) => text(c2, y, 320), 3),
    details: arr(at(c, "details"), o.details, (c2, y) => text(c2, y, 320), 2),
    needs: {
      anyOf: arr(at(c, "needs.anyOf"), needs.anyOf, (c2, y) => oneOf(c2, y, EFFECTS), 1),
      minPotency: int(at(c, "needs.minPotency"), needs.minPotency, 1, 5),
      ...(needs.form !== undefined ? { form: arr(at(c, "needs.form"), needs.form, (c2, y) => oneOf(c2, y, FORMS), 1) } : {}),
    },
    constraints: arr(at(c, "constraints"), o.constraints, parseConstraint),
    deadlineDays: o.deadlineDays === null ? null : int(at(c, "deadlineDays"), o.deadlineDays, 1, 30),
    ifIgnored: { consequence: oneOf(at(c, "ifIgnored.consequence"), ign.consequence, CONSEQUENCES), text: text(at(c, "ifIgnored.text"), ign.text), ...(ign.gone !== undefined ? { gone: arr(at(c, "ifIgnored.gone"), ign.gone, villagerRef, 1) } : {}),
      ...(ign.hurt !== undefined ? { hurt: arr(at(c, "ifIgnored.hurt"), ign.hurt, villagerRef, 1) } : {}), ...(ign.house !== undefined ? { house: arr(at(c, "ifIgnored.house"), ign.house, villagerRef, 1) } : {}) },
    outcomes,
    reward: { kind: oneOf(at(c, "reward.kind"), rew.kind, REWARD_KINDS), amount: int(at(c, "reward.amount"), rew.amount, 1, 99) },
    askers: {
      ...(ask.villagers !== undefined ? { villagers: arr(at(c, "askers.villagers"), ask.villagers, villagerRef, 1) } : {}),
      ...(ask.trades !== undefined ? { trades: arr(at(c, "askers.trades"), ask.trades, (c2, y) => text(c2, y, 120), 1) } : {}),
      ...(ask.minAge !== undefined ? { minAge: int(at(c, "askers.minAge"), ask.minAge, 0, 120) } : {}),
      ...(ask.maxAge !== undefined ? { maxAge: int(at(c, "askers.maxAge"), ask.maxAge, 0, 120) } : {}),
    },
    ...(o.outcomeOther !== undefined ? { outcomeOther: text(at(c, "outcomeOther"), o.outcomeOther) } : {}),
    ...(o.after !== undefined ? { after: arr(at(c, "after"), o.after, slug, 1) } : {}),
    ...(o.reveals !== undefined ? { reveals: arr(at(c, "reveals"), o.reveals, (c2, y) => {
      const rv = obj(c2, y, ["villager", "secret"]) ?? {};
      return { villager: villagerRef(at(c2, "villager"), rv.villager), secret: slug(at(c2, "secret"), rv.secret) };
    }, 1) } : {}),
  };
  if (o.journey !== undefined) r.journey = parseJourney(at(c, "journey"), o.journey);
  return issues.length === before ? r : null;
}

const BLOCK_ID = /^[a-z0-9][a-z0-9._-]{2,95}$/;
export function parseBlock(x: unknown, issues: Issue[], path: string): Block | null {
  const c: Ctx = { issues, path };
  const o = obj(c, x, ["id", "occasion", "feeling", "stance", "text"], ["temperament", "fog", "domain", "tags", "villager", "secret", "weight"]);
  if (o === null) return null;
  const before = issues.length;
  const id = typeof o.id === "string" && BLOCK_ID.test(o.id) ? o.id : (fail(at(c, "id"), "id: klein, Ziffern, . _ -, 3 bis 96 Zeichen"), "");
  const b: Block = {
    id,
    occasion: oneOf(at(c, "occasion"), o.occasion, OCCASIONS),
    feeling: o.feeling === "*" ? "*" : oneOf(at(c, "feeling"), o.feeling, FEELINGS),
    stance: str(at(c, "stance"), o.stance),
    text: text(at(c, "text"), o.text, 320),
    tags: o.tags === undefined ? [] : arr(at(c, "tags"), o.tags, (c2, y) => oneOf(c2, y, TAG_KEYS)),
    weight: o.weight === undefined ? 1 : num(at(c, "weight"), o.weight, 0.01, 10),
  };
  if (o.temperament !== undefined) b.temperament = arr(at(c, "temperament"), o.temperament, (c2, y) => oneOf(c2, y, TEMPERAMENTS), 1);
  if (o.fog !== undefined) b.fog = arr(at(c, "fog"), o.fog, (c2, y) => oneOf(c2, y, FOG_RELATIONS), 1);
  if (o.domain !== undefined) b.domain = arr(at(c, "domain"), o.domain, (c2, y) => oneOf(c2, y, DOMAINS), 1);
  if (o.villager !== undefined) b.villager = villagerRef(at(c, "villager"), o.villager);
  if (o.secret !== undefined) b.secret = slug(at(c, "secret"), o.secret);
  return issues.length === before ? b : null;
}
