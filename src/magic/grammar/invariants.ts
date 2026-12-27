// Fixed grammar and tuning numbers (MAGIC.md 20.3, 23). Seb balances: all knobs live here.
export const GENERATOR_VERSION = 9; // 9: jeder Ring hat einen Laternen-Brennstoff, der bei Tag braubar ist; 8: mindestens zwei Laternen-Brennstoffe auch in Ring 2 und 3; 7: gleiche Welt in jedem Browser und in Node (kein Zufalls-Vergleicher beim Sortieren); 5: Gesetzessätze ohne Laterne/Wirkung übersprungen, Front aus haltendem Brennstoff; 6: Front zur Not auf der Bannachse

export const STAGES = ["prepare", "mix", "interact", "environment", "catalyse", "stability", "resolve", "manifest"] as const;
export type Stage = (typeof STAGES)[number];

export const PHASES = ["dawn", "day", "dusk", "night"] as const;
export type Phase = (typeof PHASES)[number];
export const PHASE_LABEL: Record<Phase, string> = { dawn: "Morgengrauen", day: "Tag", dusk: "Abenddämmerung", night: "Nacht" };

/** The hour in a sentence. */
export const PHASE_WANN: Record<Phase, string> = { dawn: "im Morgengrauen", day: "am Tag", dusk: "in der Abenddämmerung", night: "in der Nacht" };

export const PROCESSES = ["none", "grind", "burn", "steep", "distil", "freeze", "bury", "moonlight"] as const;
export type Process = (typeof PROCESSES)[number];
export const PROCESS_LABEL: Record<Process, string> = { none: "roh", grind: "gemahlen", burn: "verbrannt", steep: "eingeweicht", distil: "destilliert", freeze: "gefroren", bury: "vergraben", moonlight: "mondbeschienen" };
/** Processes available per ring (the bench offers more as stations are built). */
export const PROCESSES_BY_RING: readonly (readonly Process[])[] = [["none"], ["none", "grind", "burn", "steep"], ["none", "grind", "burn", "steep", "distil", "freeze"], [...PROCESSES]];

export const HEATS = ["none", "low", "high"] as const;
export type Heat = (typeof HEATS)[number];
export const HEAT_LABEL: Record<Heat, string> = { none: "kalt", low: "kleine Flamme", high: "große Flamme" };

/** The flame in a sentence, after "auf". */
export const HEAT_AUF: Record<Heat, string> = { none: "kalter Asche", low: "kleiner Flamme", high: "großer Flamme" };

export const WEATHERS = ["clear", "rain", "storm", "frost", "mist"] as const;
export type Weather = (typeof WEATHERS)[number];
export const WEATHER_LABEL: Record<Weather, string> = { clear: "klar", rain: "Regen", storm: "Sturm", frost: "Frost", mist: "Dunst" };

export const MOONS = ["new", "waxing", "full", "waning"] as const;
export type Moon = (typeof MOONS)[number];
export const MOON_LABEL: Record<Moon, string> = { new: "Neumond", waxing: "zunehmend", full: "Vollmond", waning: "abnehmend" };

export const FOGS = ["thin", "dense", "crushing"] as const;
export type FogDensity = (typeof FOGS)[number];

export const TUNING = {
  /** Material component range. */
  componentMax: 3,
  /** Share of materials with 1, 2, 3 non-zero components. */
  sparsity: [0.15, 0.6, 0.25] as readonly number[],
  /** Bins without instrument: |v| 0 -> 0, 1..faintMax -> 1, above -> 2. */
  faintMax: 2,
  maxSteps: [3, 4, 4, 5] as readonly number[],
  sideThreshold: 3,
  warningMargin: 1,
  clamp: 9,
  /** Axes awake per ring (the rest are dormant). */
  awakeByRing: [3, 4, 5, 6] as readonly number[],
  materialsPerRing: [9, 8, 8, 6] as readonly number[],
  lawsPerRing: [[3, 4], [4, 5], [4, 5], [4, 4]] as readonly (readonly [number, number])[],
  budgetPerRing: [[6, 8], [10, 12], [12, 14], [14, 16]] as readonly (readonly [number, number])[],
  effectsPerRing: [5, 3, 3, 3] as readonly number[],
  /** Apprentice acceptance (14.4). */
  ring0Experiments: [15, 35] as readonly [number, number],
  lawWindow: [3, 15] as readonly [number, number],
  rerolls: 40,
  /** Fun check: distinct lamp fuels (vessel + steps) per ring that hold the front; ring 0 also needs one of at most two
   * steps. A world with a single needle-in-the-haystack fuel is rerolled (first-time keepers must find a ward in time). */
  lampFuelsMin: [5, 2, 2, 2] as readonly number[],
} as const;
