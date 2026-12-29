import { CHANNEL_LABEL, sinnWort, type Fall } from "../grammar/channels.ts";
import { PHASE_WANN, PROCESS_LABEL, type Phase, type Process } from "../grammar/invariants.ts";
import { TAG_LABEL, TAG_MIT, TAG_WORT, type Tag } from "../grammar/tags.ts";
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

// Laws speak of what the keeper perceives, never of the forces' names or numbers: a page or a rumour must be of use
// to someone who has no instrument.
/** One side of a sense, e.g. pole(w, 2, 1) = "hoher Klang". */
export const pole = (w: World, axis: number, sign: number, fall: Fall = "wer") => { const a = w.axes[axis]; return a?.channel ? sinnWort(a.channel, sign, fall) : a?.poles[sign > 0 ? 1 : 0] ?? "?"; };
/** The sense an axis shows on, e.g. "Klang". */
export const axisName = (w: World, axis: number) => { const a = w.axes[axis]; return a?.channel ? CHANNEL_LABEL[a.channel] : a ? `${a.poles[1]}/${a.poles[0]}` : "?"; };
/** Which side of one sense goes with which side of another: same = both the plain way round. */
export const seiten = (w: World, a: number, b: number, same: 1 | -1, fall: Fall = "wem") => [1, -1].map((s) => [pole(w, a, s), pole(w, b, s * same, fall)] as const);
export const wann = (p: string) => PHASE_WANN[p as Phase] ?? p;
export const processName = (p: string) => PROCESS_LABEL[p as Process] ?? p;
/** A tag as a thing ("Flüssiges"), after "mit" ("Flüssigem"), and by its label ("Flüssig"). */
export const tagWort = (t: string) => TAG_WORT[t as Tag] ?? t;
export const tagMit = (t: string) => TAG_MIT[t as Tag] ?? t;
export const tagName = (t: string) => TAG_LABEL[t as Tag] ?? t;
export const vesselName = (id: string) => vesselById(id).name;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);


export const materialOf = (s: BrewState, id: string) =>
  s.materials ? s.materials.get(id) : s.world.materials.find((m) => m.id === id);

export const hasTag = (s: BrewState, tag: string) =>
  s.exp.steps.some((st) => materialOf(s, st.material)?.tags.includes(tag as Tag));
