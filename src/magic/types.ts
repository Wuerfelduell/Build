// Data model of a generated world. Laws are data ({ template, params }); the code that gives them
// meaning lives in templates/*.ts. Everything here is plain JSON so worlds can be saved and diffed.

/** Bump when the same seed would generate a different world. */
export const GENERATOR_VERSION = 1;

export const STAGES = ["prepare", "mix", "interact", "environment", "stability", "resolve", "manifest"] as const;
export type Stage = (typeof STAGES)[number];

export const TIMES = ["morgen", "tag", "abend", "nacht"] as const;
export type TimeOfDay = (typeof TIMES)[number];
export const TIME_LABEL: Record<TimeOfDay, string> = { morgen: "Morgengrauen", tag: "Tag", abend: "Dämmerung", nacht: "Nacht" };

export const PROCESSES = ["keiner", "mahlen", "kochen", "ziehen"] as const;
export type Process = (typeof PROCESSES)[number];
export const PROCESS_LABEL: Record<Process, string> = { keiner: "roh", mahlen: "gemahlen", kochen: "gekocht", ziehen: "ziehen lassen" };

export const CHANNELS = ["farbe", "glanz", "klang", "geruch", "waerme", "gefuehl", "bewegung", "schatten"] as const;
export type Channel = (typeof CHANNELS)[number];

export const TAGS = ["metall", "salz", "asche", "organisch", "fluessig", "lebend", "nebel", "knochen", "pflanze", "mineral"] as const;
export type Tag = (typeof TAGS)[number];

export type EffectId = string;

export type Pole = {
  readonly effect: EffectId;
  /** What you see/hear/feel when this pole dominates ("färbt sich bernstein"). */
  readonly sense: string;
  /** Short word for the notebook ("bernstein"). */
  readonly word: string;
  /** Side effect when this pole is present but not dominant ("riecht nach nassem Eisen"). */
  readonly side: string;
};

export type Axis = {
  readonly index: number;
  readonly archetype: string;
  readonly name: string;
  readonly channel: Channel;
  readonly pos: Pole;
  readonly neg: Pole;
};

export type Material = {
  readonly id: string;
  readonly name: string;
  /** One integer per axis, -3..+3, mostly zero. */
  readonly props: readonly number[];
  readonly tags: readonly Tag[];
  /** Fog ring where it can first be found (0 = the clear ground at the start). */
  readonly ring: number;
  readonly where: string;
};

export type Vessel = { readonly id: string; readonly name: string; readonly ring: number; readonly price: number };

export type ParamValue = number | string;
export type Law = {
  readonly id: string;
  readonly template: string;
  readonly stage: Stage;
  readonly params: Readonly<Record<string, ParamValue>>;
  readonly ring: number;
  readonly school: string;
};

export type School = { readonly id: string; readonly name: string };

export type Effect = { readonly id: EffectId; readonly name: string; readonly verb: string };

export type Instrument = {
  readonly id: string;
  readonly name: string;
  /** Axis it measures exactly. */
  readonly axis: number;
  readonly ring: number;
  readonly price: number;
  readonly text: string;
};

export type World = {
  readonly version: number;
  readonly seed: number;
  readonly axes: readonly Axis[];
  readonly effects: readonly Effect[];
  readonly materials: readonly Material[];
  readonly vessels: readonly Vessel[];
  readonly instruments: readonly Instrument[];
  readonly laws: readonly Law[];
  readonly schools: readonly School[];
  /** Total |value| above which a brew backfires. */
  readonly capacity: number;
};

export type Ingredient = { readonly mat: string; readonly dose: 1 | 2 | 3 };
export type Experiment = {
  readonly ingredients: readonly Ingredient[];
  readonly vessel: string;
  readonly process: Process;
  readonly time: TimeOfDay;
};

/** Coarse strength band shown to the player: 0 nichts, 1 schwach, 2 deutlich, 3 stark, 4 heftig. */
export type Band = 0 | 1 | 2 | 3 | 4;
export const BAND_LABEL = ["nichts", "schwach", "deutlich", "stark", "heftig"] as const;
export function bandOf(potency: number): Band {
  const p = Math.abs(potency);
  if (p === 0) return 0;
  if (p <= 2) return 1;
  if (p <= 4) return 2;
  if (p <= 6) return 3;
  return 4;
}

/** What the player can observe; the bot sees exactly the same. */
export type Observation = {
  /** Dominant pole as [axis, sign], or null (nothing, or a tie: "trüb"). */
  readonly dominant: readonly [number, 1 | -1] | null;
  readonly band: Band;
  /** Secondary poles with |value| >= 2, sorted by axis. */
  readonly sides: readonly (readonly [number, 1 | -1])[];
  readonly backfire: boolean;
  readonly murky: boolean;
  /** Exact readings of owned instruments: axis -> value. */
  readonly readings: Readonly<Record<number, number>>;
};

export type Outcome = {
  readonly vector: readonly number[];
  readonly effect: EffectId | null;
  readonly potency: number;
  readonly sideEffects: readonly EffectId[];
  readonly backfire: boolean;
  readonly observation: Observation;
  /** Which laws fired, in order. */
  readonly trace: readonly string[];
};
