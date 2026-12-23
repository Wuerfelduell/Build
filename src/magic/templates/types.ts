// Template interface (MAGIC.md 6.8). A law is data ({ template, params }); its template gives it meaning.
import type { Rng } from "../rng.ts";
import type { Experiment, Material, Params, Stage, World } from "../types.ts";

export type BrewState = {
  /** Per step, after dose (prepare and mix stages work on these). */
  parts: number[][];
  /** Summed essence (interact stage onwards). */
  essence: number[];
  readonly exp: Experiment;
  readonly world: World;
  readonly materials?: ReadonlyMap<string, Material>;
  /** Dominant axis of step 1, set at the end of mix. */
  aspect: number | null;
  /** If a mix law says only signatures on the aspect axis may resolve. */
  aspectRules: boolean;
  volatility: number;
  signs: string[];
  forcedBackfire: string | null;
  fogCall: boolean;
};

export type Distortion = "true" | "partial" | "shifted" | "inverted" | "superstition";

export type Template = {
  readonly id: string;
  readonly stage: Stage;
  readonly name: string;
  readonly difficulty: 1 | 2 | 3 | 4 | 5;
  readonly minRing: number;
  generate(rng: Rng, world: World, ring: number): Params | null;
  apply(state: BrewState, p: Params): boolean;
  describe(p: Params, world: World): string;
  paramSpace(world: World, ring: number): Params[];
  /** What the law is about; two laws of a world never share a subject. */
  subject(p: Params): string;
  rumour?(p: Params, world: World, rng: Rng, d: Distortion): string;
};
