import { PHASE_LABEL, PROCESS_LABEL, type Phase, type Process } from "../grammar/invariants.ts";
import { TAG_LABEL, type Tag } from "../grammar/tags.ts";
import { vesselById } from "../grammar/vessels.ts";
import type { BrewState } from "./types.ts";
import type { Params, World } from "../types.ts";

export const num = (p: Params, k: string) => p[k] as number;
export const str = (p: Params, k: string) => p[k] as string;
export const list = (p: Params, k: string) => p[k] as readonly string[];
export const sgn = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);
/** Integer math, rounding toward zero (22.4). */
export const trunc = (v: number) => Math.trunc(v);

/** Axes awake in a ring (never the hidden fog axis). */
export const awake = (w: World, ring: number) => w.axes.filter((a) => !a.hidden && a.wakesAtRing <= ring).map((a) => a.index);
export const pairsOf = (xs: readonly number[]) => xs.flatMap((a) => xs.filter((b) => b > a).map((b) => [a, b] as const));
export const vesselsUpTo = (w: World, ring: number) => w.vessels.filter((v) => vesselById(v).ring <= ring);
export const tagsUpTo = (w: World, ring: number, pool: readonly Tag[]) => pool.filter((t) => w.materials.some((m) => m.ring <= ring && m.tags.includes(t)));

/** Pole name, e.g. pole(w, 2, 1) = "Glut". */
export const pole = (w: World, axis: number, sign: number) => w.axes[axis]?.poles[sign > 0 ? 1 : 0] ?? "?";
/** Axis as "Glut/Reif". */
export const axisName = (w: World, axis: number) => { const a = w.axes[axis]; return a ? `${a.poles[1]}/${a.poles[0]}` : "?"; };
export const phaseName = (p: string) => PHASE_LABEL[p as Phase] ?? p;
export const processName = (p: string) => PROCESS_LABEL[p as Process] ?? p;
export const tagName = (t: string) => TAG_LABEL[t as Tag] ?? t;
export const vesselName = (id: string) => vesselById(id).name;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);


export const materialOf = (s: BrewState, id: string) =>
  s.materials ? s.materials.get(id) : s.world.materials.find((m) => m.id === id);

export const hasTag = (s: BrewState, tag: string) =>
  s.exp.steps.some((st) => materialOf(s, st.material)?.tags.includes(tag as Tag));
