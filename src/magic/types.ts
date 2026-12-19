// Data model of a generated world (MAGIC.md 22.2). Plain JSON: worlds can be saved, shared and diffed.
// Vectors are arrays indexed by axis index (dormant and hidden axes included), not records.
import type { Archetype } from "./grammar/archetypes.ts";
import type { Channel } from "./grammar/channels.ts";
import type { EffectId } from "./grammar/effects.ts";
import type { Form } from "./grammar/vessels.ts";
import type { FogDensity, Heat, Moon, Phase, Process, Stage, Weather } from "./grammar/invariants.ts";
import type { Tag } from "./grammar/tags.ts";

export type { Archetype, Channel, EffectId, Form, FogDensity, Heat, Moon, Phase, Process, Stage, Weather, Tag };
export type Vec = number[];

export type Axis = {
  readonly index: number;
  readonly archetype: Archetype;
  /** [negative pole, positive pole]. */
  readonly poles: readonly [string, string];
  /** null for the hidden fog axis. */
  readonly channel: Channel | null;
  readonly wakesAtRing: number;
  readonly hidden?: boolean;
};

export type Material = {
  readonly id: string;
  readonly name: string;
  readonly vec: readonly number[];
  readonly tags: readonly Tag[];
  readonly ring: number;
  readonly rarity: "common" | "uncommon" | "rare";
  readonly source: string;
  readonly plant?: boolean;
  readonly pure?: boolean;
};

export type ParamValue = number | string | readonly string[];
export type Params = Readonly<Record<string, ParamValue>>;

export type Law = {
  readonly id: string;
  readonly template: string;
  readonly stage: Stage;
  readonly priority: number;
  readonly params: Params;
  readonly ring: number;
  readonly school: string;
};

export type Cond = { readonly axis: number; readonly op: ">=" | "<=" | "abs>="; readonly value: number };
export type EffectSignature = {
  readonly effect: EffectId;
  /** conds[0] is the primary (thematic) condition. */
  readonly conds: readonly Cond[];
  readonly precedence: number;
  readonly signText: string;
  readonly ring: number;
};

export type School = { readonly id: string; readonly name: string };

export type FogData = {
  readonly axis: number;
  /** Fog front vector per ring (17.2). */
  readonly fronts: readonly (readonly number[])[];
};

export type World = {
  readonly seed: string;
  readonly version: number;
  readonly axes: readonly Axis[];
  readonly materials: readonly Material[];
  readonly vessels: readonly string[];
  readonly laws: readonly Law[];
  readonly effects: readonly EffectSignature[];
  readonly schools: readonly School[];
  readonly fog: FogData;
  readonly meta: { readonly scores: Readonly<Record<string, number>>; readonly attempts?: number; readonly salts?: readonly number[]; readonly checked?: number };
};

export type Step = { readonly material: string; readonly dose: 1 | 2 | 3; readonly process: Process };
export type Conditions = { readonly phase: Phase; readonly weather: Weather; readonly moon: Moon; readonly fog: FogDensity };
export type Experiment = {
  readonly steps: readonly Step[];
  readonly vessel: string;
  readonly heat: Heat;
  readonly probe: boolean;
  readonly cond: Conditions;
};

export type Backfire = { readonly archetype: Archetype; readonly severe: boolean; readonly text: string; readonly curse?: boolean };
export type TraceEntry = { readonly law: string; readonly stage: Stage; readonly before: readonly number[]; readonly after: readonly number[] };

export type Outcome = {
  readonly essence: readonly number[];
  readonly aspect: number | null;
  readonly magnitude: number;
  readonly capacity: number;
  readonly effect: { readonly id: EffectId; readonly potency: number } | null;
  readonly secondary: EffectId | null;
  readonly form: Form;
  /** Axes (with sign) strong enough for a side effect. */
  readonly sideEffects: readonly (readonly [number, 1 | -1])[];
  readonly warning: boolean;
  readonly backfire: Backfire | null;
  /** Threshold signs and similar (laws that show something). */
  readonly signs: readonly string[];
  readonly fogCall: boolean;
  readonly trace: readonly TraceEntry[];
};

/** One channel reading: bin 0/1/2 (or exact with an instrument), sign, masked. */
export type Reading = { readonly channel: Channel; readonly bin: 0 | 1 | 2; readonly sign: 0 | 1 | -1; readonly exact?: number; readonly masked?: boolean };

export type Observation = {
  readonly readings: readonly Reading[];
  readonly effectSign: string | null;
  /** Only when the effect is known (10.6). */
  readonly effectName: string | null;
  readonly potency: number | null;
  readonly form: Form;
  readonly sideHints: readonly string[];
  readonly warning: string | null;
  readonly backfire: string | null;
  readonly signs: readonly string[];
};
