// Shared vocabulary of the village layer: every list a villager file, a request or a text block may
// use. Content is written in bulk by Codex against these lists, so they change rarely and only on
// purpose. Format description for authors: docs/codex/format.md.
//
// MAGIC LINK: EFFECTS, MATERIAL_TAGS, SIDE_EFFECTS and TIMES must match the ids of src/magic
// (docs/MAGIC.md). Requests name what they need only through these ids, never through a world's
// generated axis names, so a request works in every seed.

/** What a crafted item does, as villagers need it (docs/MAGIC.md). Ring 0 uses only 4-5 of them. */
export const EFFECTS = ["purify", "bind", "reveal", "calm", "mend", "repel", "preserve", "lure", "anchor", "open", "seal", "purge", "forget", "quicken", "silence", "ward", "sever"] as const;
export type Effect = (typeof EFFECTS)[number];

/** Material tags a request may forbid or require (docs/MAGIC.md). */
export const MATERIAL_TAGS = ["metal", "salt", "ash", "organic", "liquid", "living", "bone", "glass", "perishable", "fogtouched", "hollow", "sacred", "twin"] as const;
/** Tags the player cannot see on a material at first; a request may still need them (a harder puzzle). */
export const HIDDEN_TAGS: readonly MaterialTag[] = ["fogtouched", "hollow", "sacred", "twin"];
export type MaterialTag = (typeof MATERIAL_TAGS)[number];

/**
 * Side effects, keyed by axis archetype because axis names are per world (docs/MAGIC.md).
 * "forbid hunger" means: no strong hunger-archetype axis left in the brew.
 */
export const SIDE_EFFECTS = ["heat", "weight", "memory", "hunger", "echo", "light", "rot", "tide", "blood", "dream", "bone", "threshold"] as const;
export type SideEffect = (typeof SIDE_EFFECTS)[number];

/** What shape the delivered item has (docs/MAGIC.md). */
export const FORMS = ["tincture", "powder", "salve", "smoke", "ward_object"] as const;
export type Form = (typeof FORMS)[number];

/** Potency 1-5: schwach, ordentlich, stark, mächtig, ungeheuer. Ring 0 requests use 1-2. */
export const POTENCY_MAX = 5;

/** Times of day (the real-time clock): when an item is used or a villager comes by. */
export const TIMES = ["dawn", "day", "dusk", "night"] as const;
export type TimeOfDay = (typeof TIMES)[number];

/** What a request is about; decides who brings it and which frames fit. */
export const DOMAINS = [
  "water", // Brunnen, Bach, Regentonne
  "livestock", // Vieh, Hunde, Hühner
  "field", // Acker, Garten, Vorräte
  "body", // Krankheit, Wunden, Schlaf
  "mind", // Träume, Angst, Erinnerung, Wahn
  "child", // Kinder (nie Gewalt gegen Kinder beschreiben)
  "house", // Haus, Herd, Wände, Dach
  "dead", // Tote, Gräber, Totenwache
  "trade", // Werkzeug, Ware, Handwerk
  "fog", // der Nebel selbst, der Rand, Laternen
  "visitor", // etwas, das nachts kommt
] as const;
export type Domain = (typeof DOMAINS)[number];

/** How a person shows feelings (same five as Forge). */
export const TEMPERAMENTS = ["soft", "hard", "cold", "sly", "mad"] as const;
export type Temperament = (typeof TEMPERAMENTS)[number];

/** How a person stands to the fog: hat Angst, fühlt sich hingezogen, ist gezeichnet, leugnet ihn, weiß etwas. */
export const FOG_RELATIONS = ["afraid", "drawn", "touched", "denies", "knows"] as const;
export type FogRelation = (typeof FOG_RELATIONS)[number];

/** anchor: always there from day one, never lost before ring 1. core: the starting village. settler: comes out of the fog later. */
export const TIERS = ["anchor", "core", "settler"] as const;

export const BOND_KINDS = ["family", "love", "loyalty", "owes", "owed", "feud", "complicity"] as const;

/** What a person pays with: Münzen, Waren (Material für die Werkbank), Gefallen, Arbeit, Gerede. */
export const PAYMENTS = ["coin", "goods", "favour", "labour", "gossip"] as const;

/** How often a person lies about her own problem (the symptom she brings). */
export const PROBLEM_HONESTY = ["never", "sometimes", "often"] as const;

/** What a villager may leak hints about. Filled at runtime from the world's real laws. */
export const HINT_TOPICS = ["vessel", "time", "weather", "moon", "order", "dose", "process", "fog", ...MATERIAL_TAGS.map((t) => `tag:${t}` as const)] as const;

/**
 * How a villager bends what she knows (docs/MAGIC.md rumour distortions): wahr, halb, verschoben,
 * verkehrt, Aberglaube. The game picks one of hers each time she gives a hint.
 */
export const HINT_DISTORTIONS = ["true", "partial", "shifted", "inverted", "superstition"] as const;

/**
 * Places in the settlement a villager can be at a time of day (field `routine`). The world maps them to
 * spots on the Letzthof map (src/world/karte.ts); "haus" is the person's own house, "rand" the fog edge,
 * "unterwegs" means out of sight (not on the map).
 */
export const PLACES = ["haus", "werkstatt", "brunnen", "kapelle", "kraemer", "schaenke", "beet", "tor", "rand", "schmiede", "backstube", "friedhof", "unterwegs"] as const;
export type Place = (typeof PLACES)[number];

export const NAME_STYLES = ["full", "surname", "firstname"] as const;

/** What happens when a request runs out. */
export const CONSEQUENCES = ["none", "trust_loss", "villager_hurt", "villager_lost", "house_lost", "fog_gain", "visitor"] as const;

/**
 * Places in the fog an assignment can lead to. A request with a `journey` opens one narrow path from
 * the settlement to such a place; stepping off the path means a fight (Seb, 2026-12-19).
 */
export const DESTINATIONS = ["ruin", "grave", "well", "grove", "bog", "shrine", "farm", "camp", "wreck", "bridge", "mill", "cave"] as const;
export type Destination = (typeof DESTINATIONS)[number];

/** What the keeper does at the destination. */
export const JOURNEY_TASKS = [
  "fetch_material", // ein Material holen, das es nur dort gibt (tag)
  "place_item", // das gefertigte Ding dort anbringen, vergraben, versenken
  "find_person", // jemanden (oder etwas von jemandem) suchen und zurückbringen
  "retrieve_object", // einen bestimmten Gegenstand holen (Erbstück, Werkzeug, Notizbuchseite)
  "witness", // etwas mit eigenen Augen ansehen und berichten
] as const;

export const REWARD_KINDS = ["coin", "goods", "favour", "settler", "clarity", "hint"] as const;

// ---- Text blocks ----

/** When a block is spoken. */
export const OCCASIONS = [
  "greeting", // Morgenbesuch an der Werkstatttür
  "arrival", // Neuankömmling, gerade aus dem Nebel gekommen (nur settler)
  "bring_problem", // trägt ein Anliegen vor, rahmt {Symptom}
  "describe_symptom", // auf Nachfrage mehr erzählen, rahmt {Detail}; einmal pro Detail, nie öfter
  "no_more", // alles erzählt (askState "empty", Knopf „Weiß nichts Neues“): kurz abwinken
  "not_today", // für heute genug gefragt (askState "tired", BALANCE.askPerDay): morgen wieder
  "urge", // die Frist läuft ab, {Frist}
  "try_item", // nimmt das Ding entgegen, beäugt, riecht, probiert ({Ding})
  "thanks", // es hat gewirkt
  "side_effect", // es hat gewirkt, aber {Nebenwirkung}
  "failed", // es hat nicht gewirkt
  "complain", // Beschwerde: zu teuer, zu spät, Gestank, Lärm, Licht aus der Werkstatt
  "pay", // bezahlt, {Preis}
  "refuse_pay", // feilscht, zahlt nicht, zahlt weniger
  "gossip", // Gerede über {Person}: {Geruecht}
  "hint", // gibt Wissen über die Magie weiter: {Hinweis}
  "fog_fear", // Angst vor Nebel und Nacht, abends
  "fog_loss", // {Person} ist im Nebel verschwunden
  "directions", // beschreibt den Weg {ZumZiel} im Nebel (nur Anliegen mit journey)
  "journey_back", // der Meister kommt zurück, war {AmZiel}: Erleichterung, Misstrauen, Fragen
  "farewell", // geht wieder
] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const FEELINGS = ["fear", "hope", "anger", "grief", "gratitude", "greed", "distrust", "indifference", "madness"] as const;
export type Feeling = (typeof FEELINGS)[number];

/** Stances exist only where the speaker can be honest or not. */
export const STANCES_BY_OCCASION: Readonly<Partial<Record<Occasion, readonly string[]>>> = {
  bring_problem: ["honest", "lying", "hiding"], // ehrlich, lügt über das Problem, verschweigt etwas
  describe_symptom: ["honest", "lying", "hiding"],
  hint: ["sure", "unsure"], // ob die Person selbst glaubt, was sie sagt (ob es stimmt, entscheidet die Welt)
};
export const stancesFor = (o: Occasion): readonly string[] => STANCES_BY_OCCASION[o] ?? ["*"];

/** Facts a block may use. The game fills only what it has; a block with an empty slot is never picked. */
export const PLACEHOLDERS = {
  Anrede: "wie die Person den Werkstattmeister anspricht (kann leer sein, fällt dann weg)",
  Symptom: "ein ganzer Satz aus dem Anliegen, in Ich-Form: „Unser Brunnen schmeckt nach Blut.“",
  Detail: "ein ganzer Satz mit mehr Einzelheiten zum Anliegen",
  Ding: "das gelieferte Ding mit Artikel: „das graue Pulver“, „die Salbe“",
  Nebenwirkung: "ganzer Satz, was danach passiert ist: „Das Wasser leuchtet jetzt nachts.“",
  Preis: "was gezahlt wird: „drei Münzen“, „einen Sack Asche“",
  Frist: "wie lange noch: „bis morgen früh“, „heute Nacht“",
  Person: "ein anderer Bewohner, so genannt, wie die Person Namen sagt",
  Geruecht: "ein ganzer Satz Gerede über {Person}",
  Hinweis: "ganzer Satz über ein Gesetz der Magie, von der Welt erzeugt: „Eisen macht alles leiser.“",
  Tageszeit: "„heute Nacht“, „bei Sonnenaufgang“, „in der Dämmerung“",
  Siedlung: "Name der Siedlung",
  Ziel: "der Ort im Nebel, Nominativ mit Artikel: „die alte Mühle“, „das Grab der Hebamme“",
  ZumZiel: "wohin, mit Präposition: „zur alten Mühle“, „zum Grab der Hebamme“",
  AmZiel: "wo, mit Präposition: „an der alten Mühle“, „am Grab der Hebamme“",
} as const;
export type Placeholder = keyof typeof PLACEHOLDERS;

/** Placeholders a block of this occasion must contain. */
export const REQUIRED_PLACEHOLDERS: Readonly<Partial<Record<Occasion, Placeholder>>> = {
  bring_problem: "Symptom",
  describe_symptom: "Detail",
  side_effect: "Nebenwirkung",
  urge: "Frist",
  gossip: "Geruecht",
  hint: "Hinweis",
  fog_loss: "Person",
  pay: "Preis",
  directions: "ZumZiel",
};

/** Style tags; a villager's voice rules can forbid any of them. */
export const TAGS = {
  sitting: "bietet einen Platz an oder setzt sich",
  food: "Essen oder Trinken",
  drink: "Schnaps, Bier",
  religious: "Gott, Heilige, Gebet",
  fog: "der Nebel als Wesen, das etwas will",
  occult: "Flüche, Zeichen, Geister, Hexerei",
  workshop: "redet über die Werkstatt, den Geruch, die Geräte",
  crude: "derb, Körpersprache",
  flirt: "anzüglich, neckend (nur Erwachsene)",
  threat: "offene Drohung",
  violence: "beschreibt Gewalt (nie gegen Kinder)",
  laugh: "lacht an falscher Stelle",
  money: "Geld, Preise, Handel",
  gossip: "Gerücht über Dritte",
  child: "kindlicher Ton, nur für Sprecher unter 16",
  old: "Ton alter Leute, nur für Sprecher über 70",
} as const;
export type Tag = keyof typeof TAGS;

/** Never write these (0815 lines). */
export const FORBIDDEN_PHRASES: readonly string[] = [
  "ich habe nichts gesehen",
  "das ist ja schrecklich",
  "hier passiert doch sonst nie etwas",
  "vielen dank für deine hilfe",
  "du bist meine letzte hoffnung",
  "ich weiß nicht, was ich ohne dich",
  "es ist etwas seltsames passiert",
];
