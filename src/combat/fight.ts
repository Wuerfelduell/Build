// Turn-based fight against fog things (MAGIC.md 18, docs/KAMPF.md), pure TS with no Phaser and no DOM.
// The turn shape follows Nebelakten's Combat.js: you pick an action, attacks are timed on a bar (judgeTiming), then the
// creature attacks and every blow can be dodged (wide window) or parried (narrow window, gives concentration and a
// counter). Damage is physics: every pole of every awake axis is a damage type, resolved through the world's laws.
//
// Depth on top of the physics (numbers in werte.ts, creatures in wesen.ts):
// - Creatures have phases. Damage never carries past a phase line in one hit, and entering a phase changes the creature
//   (it flips, grows, wakes a new axis or copies you), so you have to read it again.
// - Every round the creature announces what it does next (telegraph): gather for a heavy blow, crust over, call echoes,
//   drink from you, thin out, curse you.
// - A potion's effect is a status: Besänftigen makes it skip a round, Enthüllen exposes it, Verstummen stops its calls...
// - The night (hour, weather, moon) shifts creatures through the world's own environment laws: what you learned on
//   the bench about rain and the full moon is also true out there.
import { CHANNEL_WORDS, activeLaws, brew, makeRng, stream, templateOf, type Conditions, type EffectId, type Experiment, type Rng, type World } from "../magic/index.ts";
import type { BrewState } from "../magic/templates/index.ts";
import { experimentSpace } from "../magic/engine/space.ts";
import { BEUTE, BOT, GRADE_MULT, KAMPF, QTE, RHYTHMS, RING_CURVES, RING_CURVES_SANFT, WINDOW, type Grade } from "./werte.ts";
import { ATTACK_NAME, BESTIARY, CURSE_TEXT, INTENT_SHORT, INTENT_TEXT, TRAITS, TRAIT_CHANCE, bossOfRing, kindById, kindsForRing, traitName, type Behaviour, type Curse, type KindDef, type PhaseDef, type Trait } from "./wesen.ts";

/** Statuses a creature can carry (rounds left). Most come from a thrown potion's effect. */
export type CStatus = "calm" | "bind" | "repel" | "silence" | "seal" | "reveal" | "open" | "anchor" | "lure" | "quick";
export const STATUS_NAME: Record<CStatus, string> = {
  calm: "Besänftigt", bind: "Gebunden", repel: "Zurückgedrängt", silence: "Verstummt", seal: "Versiegelt",
  reveal: "Enthüllt", open: "Aufgebrochen", anchor: "Verankert", lure: "Gelockt", quick: "Belebt",
};

export type Creature = {
  readonly id: string;
  readonly name: string;
  readonly ring: number;
  readonly boss: boolean;
  /** Essence vector on the world's axes (MAGIC.md 18.2). Changes during the fight as substance is stripped. */
  C: number[];
  hp: number;
  readonly hpMax: number;
  readonly capacity: number;
  readonly attacks: number;
  readonly dmg: number;
  readonly phases: readonly PhaseDef[];
  readonly curse: Curse | null;
  /** Current phase index. */
  phase: number;
  /** What it does next round (telegraphed). */
  intent: Behaviour;
  /** Gathered last round: the next intent is the heavy blow. */
  charged: boolean;
  /** Echoes it has called (one weak blow each per round). */
  echoes: number;
  status: Partial<Record<CStatus, number>>;
  /** The night changed it (environment laws). */
  readonly envChanged: boolean;
  /**
   * Ring 4 (the Nebelgrenze): it carries the fog's own hidden axis. Without the Nebelkompass it is veiled: you can't
   * read or hit that part, and everything you throw does less (KAMPF.veilMult). With the compass the fog axis is a
   * damage type like any other.
   */
  readonly veiled: boolean;
  /** Spielart (wesen.ts TRAITS), or null. */
  readonly trait: string | null;
  /** Name of its ordinary attack (wesen.ts `strike`). */
  readonly strike?: string;
};

/** Options for spawning at the Nebelgrenze. */
export type SpawnOpts = { readonly kompass?: boolean };

/** The fog axis can be hit (and read) in this fight: ring 4 creature, keeper holds the compass. */
const fogHittable = (w: World, c: Creature) => (c.ring >= 4 && !c.veiled ? w.fog.axis : -1);

export type PotionLike = { readonly id: number; readonly name: string; readonly form: string; readonly exp: Parameters<typeof brew>[1] };

export type FightLog = { readonly text: string; readonly kind: "you" | "foe" | "info" | "win" | "danger" };

export type Keeper = {
  hp: number;
  readonly hpMax: number;
  K: number[];
  kTurns: number;
  ap: number;
  curses: Partial<Record<Curse, number>>;
  /** Bewahren drunk: curses can't take hold for N rounds. */
  guard: number;
};

export type Fight = {
  readonly world: World;
  readonly ring: number;
  readonly creature: Creature;
  keeper: Keeper;
  salve: { D: number[]; strikes: number; effect: Eff | null } | null;
  smoke: { D: number[]; turns: number } | null;
  ward: { D: number[]; turns: number } | null;
  round: number;
  log: FightLog[];
  outcome: "won" | "lost" | "fled" | null;
  /** Failed escapes so far: the second try always works (Seb: everything must be solvable, a fight is never a trap). */
  fleeTries: number;
  /** Potion ids spent in this fight; the caller removes them from the run. */
  readonly spent: number[];
  /** Combat facts for the notebook: what each hit did. */
  readonly facts: { readonly D: readonly number[]; readonly C: readonly number[]; readonly result: HitResult }[];
  /** The creature's essence when it stepped out of the fog (spoils follow it, not what is left of it). */
  readonly startC: readonly number[];
  rng: Rng;
  /** Seed of this round's blows (which axis, ring curve, rhythm): rolled with the announcement, so the telegraph can show them. */
  aim: number;
  /** Blows and parries of the round so far: every blow parried earns a counter-strike (Gegenschlag). */
  turn: { blows: number; parried: number; hit?: boolean };
  /** Blöße: the keeper came through the last round unhurt, the next strike does KAMPF.bloesse more. */
  open?: boolean;
  /** What the keeper's keepsakes add (src/game/wege.ts). */
  readonly gaben: Gaben;
  /** For the result screen and the notebook. */
  readonly stats: FightStats;
  /** Which kind of blow is landing right now (for FightStats.finish). */
  blowBy: FightStats["finish"];
};

/** What keepsakes and encounters bring into a fight: life, starting Sammlung, stick damage, a sure escape. */
export type Gaben = { readonly leben?: number; readonly sammlung?: number; readonly stock?: number; readonly flucht?: boolean };

export type FightStats = {
  taken: number; dealt: number; parries: number; dodges: number; precise: number; ripostes: number; rounds: number;
  /** How the last blow fell: a master hit, a counter-strike or a parry's counter ends a fight with style (BEUTE.styleBonus). */
  finish?: "meister" | "gegenschlag" | "konter" | null;
};
/** The finishing blows that count as style. */
export const STIL: Record<string, string> = { meister: "Meistertreffer zum Schluss", gegenschlag: "Gegenschlag zum Schluss", konter: "Konter zum Schluss" };

export type AttackKind = "normal" | "heavy" | "echo" | "curse";
/**
 * One blow. lead = ms the ring is visible before impact, gap = extra pause before the ring appears, curve = how the ring
 * closes (werte.ts RING_CURVES). The heavy blow can't be parried, only dodged (Nebelakten: "nicht parierbar, ausweichen!").
 */
export type Attack = {
  readonly axis: number; readonly sign: 1 | -1; readonly dmg: number; readonly lead: number; readonly kind: AttackKind; readonly drain: boolean;
  readonly curve: string; readonly gap: number; readonly unparryable: boolean;
  /** Zehren: if it lands, it takes KAMPF.zehrAp Sammlung. */
  readonly steal?: boolean;
};
export type Defense = "parry" | "dodge" | "miss";
type Eff = { readonly id: EffectId; readonly potency: number };

// ---------- Timing (copied from Nebelakten kampfWerte.js) ----------

export type Zone = { readonly center: number; readonly perfect: number; readonly good: number };
export function makeZone(rng: () => number): Zone & { readonly meister: number } {
  return { center: QTE.centerMin + rng() * QTE.centerSpan, perfect: QTE.perfect, good: QTE.good, meister: QTE.perfect * QTE.meister };
}
/** pos 0..1 on the bar, null = never pressed. */
export function judgeTiming(pos: number | null, zone: Zone & { readonly meister?: number }): Grade {
  if (pos === null) return "miss";
  const d = Math.abs(pos - zone.center);
  if (zone.meister && d <= zone.meister) return "meister";
  if (d <= zone.perfect) return "perfect";
  if (d <= zone.good) return "good";
  return "miss";
}
/** offset = press time minus impact time (ms); kind = which key was pressed. */
export function judgeDefense(kind: "parry" | "dodge" | null, offset: number): Defense {
  const a = Math.abs(offset);
  if (kind === "parry" && a <= WINDOW.parry) return "parry";
  if (kind === "dodge" && a <= WINDOW.dodge) return "dodge";
  return "miss";
}

// ---------- Hit resolution (MAGIC.md 18.3) ----------

export type HitResult = { damage: number; heal: number; perAxis: { axis: number; kind: "oppose" | "neutral" | "feed"; amount: number }[]; cross: number };

const awakeAxes = (w: World, ring: number) => w.axes.filter((a) => !a.hidden && a.wakesAtRing <= ring).map((a) => a.index);

/**
 * Runs a damage vector D against a target vector T (a creature's C, or the keeper's K).
 * Per axis: opposing sign ×2, target zero ×1, same sign heals ×1. Opposition laws of the world turn into cross-axis
 * damage: if A and B cancel each other, D on A also unmakes T's B component.
 */
export function resolveHit(w: World, ring: number, D: readonly number[], T: readonly number[], wucht = 0, fogAxis = -1): HitResult {
  const res: HitResult = { damage: 0, heal: 0, perAxis: [], cross: 0 };
  for (const a of fogAxis >= 0 ? [...awakeAxes(w, ring), fogAxis] : awakeAxes(w, ring)) {
    const d = Math.trunc(D[a] ?? 0), t = T[a] ?? 0;
    if (!d) continue;
    if (t === 0) { res.damage += Math.abs(d) * KAMPF.neutralMult; res.perAxis.push({ axis: a, kind: "neutral", amount: Math.abs(d) }); }
    else if (Math.sign(d) !== Math.sign(t)) { res.damage += Math.abs(d) * KAMPF.opposeMult; res.perAxis.push({ axis: a, kind: "oppose", amount: Math.abs(d) * KAMPF.opposeMult }); }
    else { res.heal += Math.abs(d) * KAMPF.healMult; res.perAxis.push({ axis: a, kind: "feed", amount: Math.abs(d) }); }
  }
  for (const law of w.laws) {
    if (law.template !== "opposition" || law.ring > ring) continue;
    const a = law.params.a as number, b = law.params.b as number;
    const x = Math.min(Math.abs(D[a] ?? 0), Math.abs(T[b] ?? 0)) + Math.min(Math.abs(D[b] ?? 0), Math.abs(T[a] ?? 0));
    res.cross += x;
    res.damage += x;
  }
  if (wucht) { res.damage += Math.max(1, Math.round(wucht * KAMPF.wuchtMult)); }
  return res;
}

/** Strips substance: |C| shrinks by 1 per KAMPF.substancePer damage on an axis (the creature changes as you fight it). */
function strip(C: number[], r: HitResult) {
  for (const p of r.perAxis) if (p.kind === "oppose") {
    const loss = Math.floor(p.amount / KAMPF.substancePer);
    const v = C[p.axis] ?? 0;
    C[p.axis] = Math.sign(v) * Math.max(0, Math.abs(v) - loss);
  }
  for (const p of r.perAxis) if (p.kind === "feed") { const v = C[p.axis] ?? 0; C[p.axis] = Math.sign(v) * Math.min(9, Math.abs(v) + 1); }
}

// ---------- The night shifts creatures (environment laws, MAGIC.md 18.3 step 1) ----------

/** Environment laws that also act on creatures: the hour, the weather, the moon. Vessel and heat laws don't. */
const ENV_TEMPLATES = new Set(["timeShift", "weatherLaw", "moonLaw"]);
export const NIGHT: Conditions = { phase: "night", weather: "clear", moon: "new", fog: "thin" };

export function applyEnvironment(w: World, ring: number, C: readonly number[], cond: Conditions): number[] {
  const exp: Experiment = { steps: [], vessel: "", heat: "none", probe: false, cond };
  const st: BrewState = { parts: [], essence: [...C], exp, world: w, aspect: null, aspectRules: false, volatility: 0, signs: [], forcedBackfire: null, fogCall: false };
  for (const law of activeLaws(w, exp, ring)) if (ENV_TEMPLATES.has(law.template)) templateOf(law).apply(st, law.params);
  const awake = new Set(awakeAxes(w, ring));
  return st.essence.map((v, i) => (awake.has(i) ? Math.max(-9, Math.min(9, Math.trunc(v))) : 0));
}

// ---------- Creatures ----------

const phaseCeil = (c: Creature) => Math.round((c.phases[c.phase]?.at ?? 1) * c.hpMax);
const phaseFloor = (c: Creature) => (c.phase + 1 < c.phases.length ? Math.round(c.phases[c.phase + 1]!.at * c.hpMax) : 0);

function makeCreature(w: World, ring: number, kind: KindDef, rng: Rng, cond: Conditions, opts: SpawnOpts = {}): Creature {
  const stats = KAMPF.creature[Math.min(ring, KAMPF.creature.length - 1)]!;
  const awake = awakeAxes(w, ring);
  const C0: number[] = w.axes.map(() => 0);
  const ax = rng.shuffle(awake).slice(0, Math.min(2 + Math.floor(ring / 2) + (kind.axes ?? 0), 4, awake.length));
  for (const a of ax) C0[a] = rng.pick([1, -1]) * rng.int(2, 3 + Math.min(ring, 3));
  const C = applyEnvironment(w, ring, C0, cond);
  if (!C.some((v) => v !== 0)) C[ax[0]!] = C0[ax[0]!]!;
  if (ring >= 4) C[w.fog.axis] = rng.pick([1, -1]) * rng.int(KAMPF.fogAxisMin, KAMPF.fogAxisMax);
  const hp = Math.max(4, Math.round(stats.hp * kind.hp));
  return {
    id: kind.id, name: kind.name, ring, boss: !!kind.boss, C, hp, hpMax: hp,
    capacity: Math.round(stats.capacity * (kind.boss ? 1.5 : 1)),
    attacks: stats.attacks + (kind.attacks ?? 0), dmg: Math.max(1, Math.round(stats.dmg * kind.dmg)),
    phases: kind.phases, curse: kind.curse ?? null, phase: 0, intent: "schlag", charged: false, echoes: 0, status: {},
    envChanged: C.some((v, i) => i !== w.fog.axis && v !== C0[i]),
    veiled: ring >= 4 && !opts.kompass,
    trait: (kind as KindDef & { trait?: string }).trait ?? null,
    strike: kind.strike,
  };
}

const cloneCreature = (c: Creature): Creature => ({ ...c, C: [...c.C], status: { ...c.status } });

export function rollCreature(w: World, ring: number, key: string, cond: Conditions, opts: SpawnOpts = {}): Creature {
  const rng = stream(w.seed, `kreatur-${ring}-${key}`);
  const kinds = kindsForRing(ring);
  const kind = rng.pick(kinds.length ? kinds : BESTIARY.filter((k) => !k.boss));
  const traits = TRAITS.filter((t) => t.minRing <= ring && !(t.curse && kind.curse));
  const trait = traits.length && rng.chance(TRAIT_CHANCE[Math.min(ring, TRAIT_CHANCE.length - 1)] ?? 0) ? rng.pick(traits) : null;
  return makeCreature(w, ring, trait ? withTrait(kind, trait) : kind, rng, cond, opts);
}

/** A kind with a trait folded in: name, numbers, behaviour weights, curse. */
function withTrait(k: KindDef, t: Trait): KindDef & { trait: string } {
  const add = t.behaviours ?? {};
  return {
    ...k, trait: t.id, name: traitName(k.name, t.adj),
    hp: k.hp * (t.hp ?? 1), dmg: k.dmg * (t.dmg ?? 1), attacks: (k.attacks ?? 0) + (t.attacks ?? 0), curse: k.curse ?? t.curse,
    intro: `${k.intro} ${t.text}`,
    phases: k.phases.map((p) => ({ ...p, behaviours: Object.fromEntries([...new Set([...Object.keys(p.behaviours), ...Object.keys(add)])].map((b) => [b, (p.behaviours[b as Behaviour] ?? 0) + (add[b as Behaviour] ?? 0)])) })),
  };
}

/** Weakens a creature one step (fallback when no roll is winnable): halves its vector and cuts its life. */
function weaken(c: Creature): Creature {
  const hp = Math.max(4, Math.round(c.hpMax * 0.75));
  return { ...c, C: c.C.map((v) => Math.trunc(v / 2) || Math.sign(v)), hp, hpMax: hp, dmg: Math.max(1, Math.round(c.dmg * 0.85)) };
}

/**
 * A creature for a ring, seeded by world, ring and a key (e.g. the tile where you stepped off the path), shaped by
 * tonight's conditions. Only creatures the fight bot can beat with potions brewable in that ring are allowed (MAGIC.md
 * 18, Seb: everything must be solvable). If no roll passes, the last one is weakened until it does.
 */
export function spawnCreature(w: World, ring: number, key: string, cond: Conditions = NIGHT, opts: SpawnOpts = {}): Creature {
  let c = rollCreature(w, ring, key, cond, opts);
  for (let k = 0; k < 12; k++) {
    if (k) c = rollCreature(w, ring, `${key}#${k}`, cond, opts);
    if (fightBot(w, ring, c).won) return c;
  }
  for (let n = 0; n < 8 && !fightBot(w, ring, c).won; n++) c = weaken(c);
  return c;
}

/** The ring's boss as rolled, before any weakening. */
export function rollBoss(w: World, ring: number, cond: Conditions = NIGHT, opts: SpawnOpts = {}): Creature | null {
  const kind = bossOfRing(ring);
  return kind ? makeCreature(w, ring, kind, stream(w.seed, `boss-${ring}`), cond, opts) : null;
}

/** The ring's boss (wesen.ts), shaped by tonight's conditions; weakened until the fight bot can beat it. */
export function spawnBoss(w: World, ring: number, cond: Conditions = NIGHT, opts: SpawnOpts = {}): Creature | null {
  let c = rollBoss(w, ring, cond, opts);
  if (!c) return null;
  for (let n = 0; n < 8 && !fightBot(w, ring, c).won; n++) c = weaken(c);
  return c;
}

// ---------- Fight bot: proves a creature can be beaten ----------

export type Weapon = { readonly exp: Experiment; readonly form: string; readonly D: readonly number[]; readonly effect: Eff | null };
const weaponCache = new Map<string, Weapon[]>();

/** Throwable potions (Pulver, Rauch) brewable in a ring, one per distinct essence and effect. */
export function reachableWeapons(w: World, ring: number): Weapon[] {
  const key = `${w.seed}:${w.version}:${JSON.stringify(w.meta.salts ?? [])}:${ring}`;
  const hit = weaponCache.get(key);
  if (hit) return hit;
  const seen = new Set<string>();
  const out: Weapon[] = [];
  for (const e of experimentSpace(w, ring)) {
    if (e.probe) continue;
    const o = brew(w, e, { ring });
    if (o.backfire || (o.form !== "Pulver" && o.form !== "Rauch")) continue;
    const k = `${o.form}:${o.essence.join(",")}:${o.effect?.id ?? ""}`;
    if (seen.has(k) || o.essence.every((v) => v === 0)) continue;
    seen.add(k);
    out.push({ exp: e, form: o.form, D: o.essence, effect: o.effect });
  }
  weaponCache.set(key, out);
  return out;
}

/** Statuses that stop the creature's next blows: worth a throw when a heavy blow is coming. */
const STOPPERS: readonly EffectId[] = ["calm", "repel", "ward", "forget"];

/**
 * A fair player: good (not perfect) timing, reads the telegraph (dodges the heavy blow, doesn't waste potions on a
 * crust or a thinned-out creature), parries every other ordinary blow, strikes to gather concentration and throws the
 * potion that hurts the creature most right now. At most BOT.maxPotions potions. Deterministic.
 */
export function fightBot(w: World, ring: number, creature: Creature, maxPotions = (BOT.maxPotions[Math.min(ring, BOT.maxPotions.length - 1)] ?? 6) + (creature.boss ? BOT.bossExtra : 0)): { won: boolean; rounds: number; potions: number; log: FightLog[] } {
  // Potions come from what the keeper can brew: the bench never goes past Ring 3's materials
  const weapons = reachableWeapons(w, Math.min(ring, 3));
  const f = startFight(w, ring, creature, KAMPF.keeperHp, `bot:${creature.id}:${creature.C.join(",")}`);
  let used = 0, blow = 0;
  for (let round = 0; round < BOT.maxRounds && !f.outcome; round++) {
    const c = f.creature;
    let best: Weapon | null = null, bestVal = 0;
    if (used < maxPotions) {
      const strikeVal = previewStrike(f);
      for (const wp of weapons) {
        if (f.keeper.ap < (wp.form === "Rauch" ? KAMPF.smokeCost : KAMPF.throwCost)) continue;
        let val = previewThrow(f, wp.D, wp.form, wp.effect);
        if (wp.effect && c.intent === "schwer" && STOPPERS.includes(wp.effect.id)) val += c.dmg * KAMPF.heavyMult;
        if (val > bestVal && val > strikeVal) { bestVal = val; best = wp; }
      }
    }
    if (best) { used++; playerAct(f, { kind: "throw", potion: { id: -used, name: "Trank", form: best.form, exp: best.exp }, grade: "good" }); }
    else playerAct(f, { kind: "strike", grade: "good" });
    for (const a of enemyPlan(f)) enemyResolve(f, a, a.kind === "heavy" ? "dodge" : blow++ % 2 ? "parry" : "miss");
    endRound(f);
  }
  return { won: f.outcome === "won", rounds: f.round, potions: used, log: f.log };
}

/** What a hit of D would take off the creature right now (phase lines, crust, reveal, bursting included). */
function previewNet(f: Fight, D: readonly number[], wucht: number, smoke: boolean, effect: Eff | null): number {
  const c = f.creature;
  if (isVanished(c) && !smoke) return 0;
  const r = resolveHit(f.world, f.ring, D, c.C, wucht, fogHittable(f.world, c));
  const total = D.reduce((s, v) => s + Math.abs(v), 0);
  if (total > c.capacity) return c.hp - phaseFloor(c);
  let net = r.damage - r.heal;
  if (net > 0) net = Math.round(net * dmgMult(c));
  if (effect?.id === "mend") net -= effect.potency * KAMPF.mendPerPotency;
  return net > 0 ? Math.min(net, c.hp - phaseFloor(c)) : net;
}
function previewStrike(f: Fight) {
  const n = f.salve ? previewNet(f, f.salve.D, KAMPF.strikeBase, false, null) : previewNet(f, [], KAMPF.strikeBase, false, null);
  return n > 0 ? n + strikeBonus(f) : n;
}
function previewThrow(f: Fight, D: readonly number[], form: string, effect: Eff | null) {
  if (isMirroring(f.creature)) return -1;
  const s = form === "Rauch" ? (KAMPF.formMult.Rauch ?? 0.5) : (KAMPF.formMult[form] ?? 1);
  const sD = D.map((v) => Math.trunc(v * s));
  const once = previewNet(f, sD, 0, form === "Rauch", effect);
  return form === "Rauch" ? once * Math.min(2, KAMPF.smokeTurns) : once;
}

// ---------- Reading a creature ----------

/** What the creature looks, sounds and smells like: its vector read through the senses (same bins as the bench). */
export function tells(w: World, ring: number, C: readonly number[], exact = false): string[] {
  const out: string[] = [];
  for (const a of awakeAxes(w, ring)) {
    const v = C[a] ?? 0, ch = w.axes[a]!.channel;
    if (!v || !ch) continue;
    const words = v > 0 ? CHANNEL_WORDS[ch].pos : CHANNEL_WORDS[ch].neg;
    const t = words[Math.abs(v) <= 2 ? 0 : 1].replace("das Gefäß", "die Luft um es");
    out.push(exact ? `${t} (${w.axes[a]!.poles[v > 0 ? 1 : 0]} ${Math.abs(v)})` : t);
  }
  return out.length ? out : ["Es ist kaum da. Ein Loch in der Luft."];
}

/** The tells as the keeper reads them in this fight: exact under Enthüllt, nothing while Taub. */
export function fightTells(f: Fight): string[] {
  if (f.keeper.curses.taub) return ["Du kannst es nicht lesen. Alles an ihm verschwimmt."];
  const fog = fogTell(f.world, f.creature);
  const seen = tells(f.world, f.ring, f.creature.C, !!f.creature.status.reveal);
  const plain = f.creature.C.some((v, i) => v && i !== f.world.fog.axis);
  return fog.length && !plain ? fog : [...seen, ...fog];
}

/** The fog axis as the keeper reads it: a blur without the compass, a number with it. */
function fogTell(w: World, c: Creature): string[] {
  const v = c.C[w.fog.axis] ?? 0;
  if (c.ring < 4 || !v) return [];
  if (c.veiled) return ["Um es ist der Nebel dichter. Woraus es noch gemacht ist, kannst du nicht sehen."];
  const ax = w.axes[w.fog.axis]!;
  return [`Der Kompass zittert: ${ax.poles[v > 0 ? 1 : 0]} ${Math.abs(v)}`];
}

const fill = (t: string, c: Creature) => t.replaceAll("{Name}", cap(c.name)).replaceAll("{name}", c.name);

export type Telegraph = {
  behaviour: Behaviour; short: string; text: string;
  /** The attack's name and its blows as they stand right now (statuses and your drunk essence included). */
  attack: string;
  blows: { type: string; dmg: number; note: "" | "fängt" | "doppelt"; kind: AttackKind }[];
  /** Warnings like Nebelakten's: "nicht parierbar, ausweichen!", "setzt nach!" */
  tags: string[];
};

/** The telegraph for the next round, or null while Taub hides it. */
export function intentOf(f: Fight): Telegraph | null {
  if (f.keeper.curses.taub || f.outcome) return null;
  const c = f.creature, b = c.intent;
  const { attacks, calls } = plannedBlows(f);
  const blows = attacks.map((a) => ({ type: blowType(f, a), ...blowPreview(f, a), kind: a.kind }));
  const tags: string[] = [];
  const stopped = stoppedBy(c);
  if (stopped) tags.push(`${cap(stopped)}.`);
  if (attacks.some((a) => a.unparryable)) tags.push("⚠ nicht parierbar, ausweichen!");
  if (b === "sammeln" && !stopped) tags.push("⚡ nächste Runde kommt der schwere Schlag");
  if (calls) tags.push("ruft ein Echo");
  if (attacks.some((a) => a.kind === "curse")) tags.push("Treffer hinterlässt einen Fluch");
  if (attacks.some((a) => a.drain)) tags.push("Treffer heilen es");
  if (attacks.some((a) => a.steal)) tags.push(`Treffer kosten ${KAMPF.zehrAp} Sammlung`);
  if (isMirroring(c)) tags.push("⚠ ein Wurf jetzt fliegt zu dir zurück");
  else if (b === "spiegeln") tags.push("Enthüllt: du siehst durch die Spiegel");
  if (b === "wueten" && !c.status.bind && !stopped) tags.push("viele schwache Schläge: alle parieren gibt Gegenschlag");
  const own = attacks.filter((a) => a.kind !== "echo").length;
  const expected = Math.max(1, c.attacks + (c.phases[c.phase]?.attacks ?? 0) + (c.status.quick ? 1 : 0) - (c.status.bind ? 1 : 0));
  if (c.boss && own > expected && (b === "schlag" || b === "saugen")) tags.push("in Rage: setzt nach!");
  return { behaviour: b, short: INTENT_SHORT[b], text: fill(INTENT_TEXT[b], c), attack: attackName(c, b), blows, tags };
}

/** Status chips for the UI: creature and keeper. */
export function statusList(f: Fight): { creature: string[]; keeper: string[] } {
  const c = f.creature, k = f.keeper;
  const creature = (Object.entries(c.status) as [CStatus, number][]).filter(([, n]) => n > 0).map(([s, n]) => `${STATUS_NAME[s]} · ${n}`);
  if (c.echoes) creature.push(`Echos · ${c.echoes}`);
  if (c.phases.length > 1) creature.push(`Gestalt ${c.phase + 1}/${c.phases.length}`);
  const keeper = (Object.entries(k.curses) as [Curse, number][]).filter(([, n]) => n > 0).map(([s, n]) => `${CURSE_TEXT[s].name} · ${n}`);
  if (k.guard) keeper.push(`Bewahrt · ${k.guard}`);
  return { creature, keeper };
}

// ---------- Fight ----------

export function startFight(w: World, ring: number, creature: Creature, keeperHp = KAMPF.keeperHp, seed = `${w.seed}:${creature.id}`, gaben: Gaben = {}): Fight {
  const f: Fight = {
    world: w, ring, creature: cloneCreature(creature),
    keeper: { hp: keeperHp, hpMax: KAMPF.keeperHp + (gaben.leben ?? 0), K: w.axes.map(() => 0), kTurns: 0, ap: Math.min(KAMPF.apMax, KAMPF.apStart + (gaben.sammlung ?? 0)), curses: {}, guard: 0 },
    salve: null, smoke: null, ward: null, round: 1, log: [], outcome: null, fleeTries: 0, spent: [], facts: [], startC: [...creature.C],
    rng: makeRng(stream(seed, "kampf").next), aim: 0, turn: { blows: 0, parried: 0 }, blowBy: null, gaben,
    stats: { taken: 0, dealt: 0, parries: 0, dodges: 0, precise: 0, ripostes: 0, rounds: 0 },
  };
  const base = kindById(creature.id), trait = TRAITS.find((t) => t.id === creature.trait);
  const intro = base ? (trait ? `${base.intro} ${trait.text}` : base.intro) : undefined;
  say(f, `Aus dem Nebel löst sich ${creature.name}.${intro ? " " + intro : ""}`, "danger");
  say(f, `${cap(tells(w, ring, creature.C).join(", "))}.`, "info");
  if (creature.veiled) say(f, "Es ist mehr Nebel als Ding. Ohne etwas, das den Nebel misst, triffst du nur, was du sehen kannst.", "danger");
  if (creature.envChanged) say(f, "Die Nacht färbt es. Heute ist es nicht ganz, was es sonst wäre.", "info");
  nextIntent(f);
  return f;
}

const say = (f: Fight, text: string, kind: FightLog["kind"] = "info") => { f.log.push({ text, kind }); };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function essenceOf(f: Fight, p: PotionLike): { D: number[]; effect: Eff | null } {
  const o = brew(f.world, p.exp, { ring: f.ring });
  return { D: [...o.essence], effect: o.effect };
}

/** Extra stick damage right now: an opening, a worn-out creature, a keepsake. */
export function strikeBonus(f: Fight): number {
  const z = KAMPF.zerfasern;
  return (f.open ? KAMPF.bloesse : 0) + (f.round >= z.ab ? 1 + Math.floor((f.round - z.ab) / z.alle) : 0) + (f.gaben.stock ?? 0);
}

const isVanished = (c: Creature) => c.intent === "schwinden" && !c.status.reveal && !c.status.seal && !c.status.bind;
/** Spiegeln: a potion thrown this round flies back, unless Enthüllt shows the real one among the shards. */
export const isMirroring = (c: Creature) => c.intent === "spiegeln" && !c.status.reveal;
const isHardened = (c: Creature) => c.intent === "haut" && !c.status.open;
const dmgMult = (c: Creature) => (isHardened(c) ? KAMPF.hautMult : 1) * (c.status.reveal ? KAMPF.revealMult : 1) * (c.veiled ? KAMPF.veilMult : 1);

/** Takes life off the creature, never past the next phase line; crossing it starts the next phase. */
function damageCreature(f: Fight, net: number): number {
  const c = f.creature;
  const floor = phaseFloor(c);
  const before = c.hp;
  c.hp = Math.max(floor, c.hp - net);
  f.stats.dealt += before - c.hp;
  if (c.hp <= 0) { c.hp = 0; f.outcome = "won"; f.stats.finish = f.blowBy; say(f, `${cap(c.name)} ist fort. Nur Nebel, wo es stand.`, "win"); }
  else if (c.hp <= floor && floor > 0) enterPhase(f, c.phase + 1);
  return before - c.hp;
}

function healCreature(f: Fight, n: number): number {
  const c = f.creature;
  if (c.status.seal || n <= 0) return 0;
  const before = c.hp;
  c.hp = Math.min(phaseCeil(c), c.hp + n);
  return c.hp - before;
}

function strongestAxis(C: readonly number[]): number {
  let a = -1;
  for (let i = 0; i < C.length; i++) if (C[i] && (a < 0 || Math.abs(C[i]!) > Math.abs(C[a]!))) a = i;
  return a;
}

function enterPhase(f: Fight, i: number) {
  const c = f.creature, def = c.phases[i];
  if (!def) return;
  c.phase = i;
  say(f, fill(def.text || "{Name} verändert sich.", c), "danger");
  let shift = def.shift;
  if (shift === "none") return;
  if (c.status.anchor) { say(f, `${cap(c.name)} zerrt an sich selbst, aber es bleibt, was es war.`, "you"); return; }
  if (shift === "mimic") {
    if (f.keeper.K.some((v) => v !== 0)) { c.C = c.C.map((v, a) => Math.max(-9, Math.min(9, v + (f.keeper.K[a] ?? 0)))); }
    else shift = "grow";
  }
  if (shift === "wake") {
    const free = awakeAxes(f.world, f.ring).filter((a) => !c.C[a]);
    if (free.length) { const a = f.rng.pick(free); c.C[a] = f.rng.pick([1, -1]) * (KAMPF.wakeBase + f.ring); }
    else shift = "grow";
  }
  if (shift === "flip") { const a = strongestAxis(c.C); if (a >= 0) c.C[a] = -c.C[a]!; }
  if (shift === "grow") c.C = c.C.map((v) => (v ? Math.sign(v) * Math.min(9, Math.abs(v) + 1) : 0));
  say(f, `${cap(tells(f.world, f.ring, c.C).join(", "))}.`, "info");
}

/** A potion's effect on the creature it hits (docs/KAMPF.md). */
function applyEffect(f: Fight, e: Eff) {
  const c = f.creature;
  const turns = Math.max(1, KAMPF.statusBase + Math.floor(e.potency * KAMPF.statusPerPotency) - (c.boss ? 1 : 0));
  const put = (s: CStatus, text: string) => { c.status[s] = Math.max(c.status[s] ?? 0, turns); say(f, `${text} (${STATUS_NAME[s]}, ${turns} ${turns === 1 ? "Runde" : "Runden"}).`, "you"); };
  switch (e.id) {
    case "calm": put("calm", `${cap(c.name)} wird still`); break;
    case "bind": put("bind", `Fäden legen sich um ${c.name}`); break;
    case "repel": case "ward": put("repel", `${cap(c.name)} weicht vor dir zurück`); break;
    case "silence": put("silence", `${cap(c.name)} verstummt, und seine Echos mit ihm`); break;
    case "seal": put("seal", `Eine Kruste schließt ${c.name}, es kann nichts mehr in sich aufnehmen`); break;
    case "reveal": put("reveal", `Du siehst ${c.name} plötzlich ganz deutlich`); break;
    case "open": put("open", `${cap(c.name)} bricht auf`); break;
    case "anchor": case "preserve": put("anchor", `${cap(c.name)} wird schwer und fest`); break;
    case "lure": put("lure", `${cap(c.name)} sieht nur noch das Fläschchen, nicht dich`); break;
    case "quicken": put("quick", `${cap(c.name)} zuckt und wird schneller. Das war ein Fehler`); break;
    case "mend": { const n = healCreature(f, e.potency * KAMPF.mendPerPotency); say(f, `Das Heilmittel schließt die Wunden von ${c.name} (${n}).`, "danger"); break; }
    case "purify": c.C = c.C.map((v) => (v ? Math.sign(v) * (Math.abs(v) - 1) : 0)); say(f, `${cap(c.name)} wird blasser.`, "you"); break;
    case "purge": {
      const a = strongestAxis(c.C);
      if (a >= 0) { c.C[a] = c.boss ? Math.trunc(c.C[a]! / 2) : 0; say(f, `Etwas Dunkles wird aus ${c.name} getrieben: ${f.world.axes[a]!.poles[0]}/${f.world.axes[a]!.poles[1]} ${c.boss ? "wird schwächer" : "ist fort"}.`, "you"); }
      break;
    }
    case "forget":
      if (c.charged || c.intent === "schwer" || c.intent === "haut" || c.intent === "sammeln") { c.charged = false; c.intent = "schlag"; say(f, `${cap(c.name)} vergisst, was es vorhatte.`, "you"); }
      else say(f, `${cap(c.name)} blinzelt verwirrt.`, "you");
      break;
    case "sever": if (c.echoes) say(f, `Die Fäden zu den Echos reißen. Sie sind fort.`, "you"); c.echoes = 0; put("seal", `${cap(c.name)} ist von allem abgeschnitten`); break;
  }
}

function hitCreature(f: Fight, D: readonly number[], wucht: number, mult: number, what: string, opts: { smoke?: boolean; thrown?: boolean; effect?: Eff | null; extra?: number } = {}) {
  const c = f.creature;
  if (isVanished(c) && !opts.smoke) { say(f, `${cap(what)} geht durch ${c.name} hindurch, als wäre es nicht da.`, "info"); return; }
  const scaled = D.map((v) => Math.trunc(v * mult));
  const r = resolveHit(f.world, f.ring, scaled, c.C, wucht * mult, fogHittable(f.world, c));
  f.facts.push({ D: scaled, C: [...c.C], result: r });
  let net = Math.round(r.damage - r.heal) + (opts.extra ?? 0);
  if (net > 0) net = Math.round(net * dmgMult(c));
  const total = scaled.reduce((s, v) => s + Math.abs(v), 0);
  const last = c.phase + 1 >= c.phases.length;
  if (total > c.capacity) {
    const splash = c.C.map((v) => Math.trunc(v * KAMPF.burstSplash));
    const back = resolveHit(f.world, f.ring, splash, f.keeper.K);
    const splashed = Math.min(f.keeper.hp, Math.max(0, back.damage - back.heal));
    f.keeper.hp -= splashed;
    f.stats.taken += splashed;
    if (last) { say(f, `${cap(what)} ist zu viel für ${c.name}. Es zerfällt, und ein Teil davon spritzt auf dich (${back.damage}).`, "win"); damageCreature(f, c.hp); }
    else { say(f, `${cap(what)} ist zu viel für ${c.name}. Es reißt auf, ein Teil spritzt auf dich (${back.damage}), aber es fügt sich neu zusammen.`, "you"); damageCreature(f, c.hp); }
    if (f.keeper.hp <= 0 && f.outcome !== "won") { f.outcome = "lost"; say(f, "Der Nebel schließt sich über dir.", "danger"); }
  } else {
    const fed = r.perAxis.filter((p) => p.kind === "feed");
    strip(c.C, r);
    if (net > 0) {
      const crust = isHardened(c) ? " Die Kruste fängt viel ab." : "";
      const done = damageCreature(f, net);
      const lost = net - done;
      say(f, `${cap(what)} trifft: ${done} Schaden${r.cross ? `, ${r.cross} davon über einen Gegensatz` : ""}.${crust}${lost > 0 && !f.outcome ? " Der Rest verpufft, während es sich wandelt." : ""}`, "you");
    } else if (fed.length || net < 0) { const n = healCreature(f, -net); say(f, `${cap(what)} nährt ${c.name}. Es wächst (${n}).`, "danger"); }
    else say(f, `${cap(what)} prallt ab.`, "info");
  }
  if (f.outcome) return;
  if (opts.effect) applyEffect(f, opts.effect);
  if (opts.thrown && c.echoes) { c.echoes = opts.smoke ? 0 : c.echoes - 1; say(f, opts.smoke ? "Der Rauch verschluckt die Echos." : "Ein Echo zerfällt im Staub.", "you"); }
}

export type Action =
  | { kind: "strike"; grade: Grade }
  | { kind: "throw"; potion: PotionLike; grade: Grade }
  | { kind: "use"; potion: PotionLike }
  | { kind: "flee" };

/** Which actions a potion form allows: Tinktur is drunk, Salbe coats the stick, Rauch and Pulver are thrown, Bannding is set down. */
export const potionAction = (form: string): "throw" | "use" => (form === "Pulver" || form === "Rauch" ? "throw" : "use");

export function canAct(f: Fight, a: Action): string | null {
  if (f.outcome) return "Der Kampf ist vorbei.";
  if (a.kind === "throw") return f.keeper.ap < (a.potion.form === "Rauch" ? KAMPF.smokeCost : KAMPF.throwCost) ? "Zu wenig Sammlung." : null;
  if (a.kind === "use") return f.keeper.ap < KAMPF.drinkCost ? "Zu wenig Sammlung." : null;
  return null;
}

/** What drinking a tincture's effect does to you, on top of shifting your essence. */
function drinkEffect(f: Fight, e: Eff | null) {
  if (!e) return;
  const k = f.keeper;
  if (e.id === "mend") { const before = k.hp; k.hp = Math.min(k.hpMax, k.hp + e.potency * KAMPF.mendPerPotency); say(f, `Wärme läuft durch dich (+${k.hp - before} Leben).`, "you"); }
  else if (e.id === "quicken") { k.ap = Math.min(KAMPF.apMax, k.ap + KAMPF.quickenAp); say(f, `Dein Herz schlägt schneller (+${KAMPF.quickenAp} Sammlung).`, "you"); }
  else if (e.id === "purify") { if (Object.values(k.curses).some((n) => n)) say(f, "Was an dir klebte, wäscht sich ab.", "you"); k.curses = {}; }
  else if (e.id === "preserve") { k.guard = KAMPF.curseTurns; say(f, "Du fühlst dich fest und unverrückbar. Kein Fluch hält an dir.", "you"); }
  else if (e.id === "reveal") applyEffect(f, e);
}

/** The player's turn. Afterwards, if the fight goes on, call enemyPlan and resolve each attack with enemyResolve, then endRound. */
export function playerAct(f: Fight, a: Action): void {
  const why = canAct(f, a);
  if (why) { say(f, why); return; }
  const k = f.keeper;
  if (a.kind === "strike") {
    const precise = a.grade === "perfect" || a.grade === "meister";
    if (precise) f.stats.precise++;
    if (!k.curses.klamm) k.ap = Math.min(KAMPF.apMax, k.ap + (precise ? KAMPF.apPerPerfect : KAMPF.apPerStrike));
    const mult = GRADE_MULT[a.grade];
    f.blowBy = a.grade === "meister" ? "meister" : null;
    const extra = a.grade === "miss" ? 0 : strikeBonus(f) + KAMPF.strikeExtra[a.grade];
    f.open = false;
    if (f.salve) {
      const eff = f.salve.effect;
      f.salve.effect = null;
      hitCreature(f, f.salve.D, KAMPF.strikeBase, mult, "der gesalbte Stock", { effect: eff, extra });
      if (f.salve && --f.salve.strikes <= 0) f.salve = null;
    } else hitCreature(f, [], KAMPF.strikeBase, mult, a.grade === "miss" ? "der Streifschlag" : "dein Stock", { extra });
  } else if (a.kind === "throw") {
    f.blowBy = null;
    const { D, effect } = essenceOf(f, a.potion);
    f.spent.push(a.potion.id);
    if (isMirroring(f.creature)) {
      k.ap -= a.potion.form === "Rauch" ? KAMPF.smokeCost : KAMPF.throwCost;
      const back = resolveHit(f.world, f.ring, D.map((v) => Math.trunc(v * KAMPF.mirrorMult * (KAMPF.formMult[a.potion.form] ?? 1))), k.K);
      const n = Math.min(k.hp, Math.max(0, Math.round(back.damage - back.heal)));
      k.hp -= n; f.stats.taken += n;
      say(f, `${cap(a.potion.name)} fliegt in die Scherben und kommt zu dir zurück (${n}).`, "danger");
      if (k.hp <= 0) { f.outcome = "lost"; say(f, "Der Nebel schließt sich über dir.", "danger"); }
      return;
    }
    if (a.potion.form === "Rauch") {
      k.ap -= KAMPF.smokeCost;
      f.smoke = { D: D.map((v) => v * (KAMPF.formMult.Rauch ?? 0.5)), turns: KAMPF.smokeTurns };
      say(f, `Du zerschlägst ${a.potion.name}. Rauch legt sich um ${f.creature.name}.`, "you");
      hitCreature(f, f.smoke.D, 0, GRADE_MULT[a.grade], "der Rauch", { smoke: true, thrown: true, effect });
    } else {
      k.ap -= KAMPF.throwCost;
      hitCreature(f, D.map((v) => v * (KAMPF.formMult[a.potion.form] ?? 1)), 0, GRADE_MULT[a.grade], a.potion.name, { thrown: true, effect: a.grade === "miss" ? null : effect });
    }
  } else if (a.kind === "use") {
    const { D, effect } = essenceOf(f, a.potion);
    f.spent.push(a.potion.id);
    k.ap -= KAMPF.drinkCost;
    if (a.potion.form === "Salbe") { f.salve = { D, strikes: KAMPF.salveStrikes, effect }; say(f, `Du reibst ${a.potion.name} auf den Stock.`, "you"); }
    else if (a.potion.form === "Bannding") { f.ward = { D, turns: KAMPF.wardTurns }; say(f, `Du legst ${a.potion.name} vor dich in den Matsch.`, "you"); }
    else { k.K = D; k.kTurns = KAMPF.tinctureTurns; say(f, `Du trinkst ${a.potion.name}. Etwas in dir verschiebt sich.`, "you"); drinkEffect(f, effect); }
  } else {
    if (f.gaben.flucht || f.fleeTries++ > 0 || f.rng.chance(KAMPF.fleeChance)) { f.outcome = "fled"; say(f, "Du rennst zurück auf den Pfad. Es folgt dir nicht über die Steine.", "info"); }
    else say(f, "Der Nebel hält dich fest. Du kommst nicht weg.", "danger");
  }
}

/** This round's own randomness (axis, curve, rhythm), from the seed rolled with the announcement; never touches f.rng. */
function aimRng(f: Fight): Rng {
  let a = Math.floor(f.aim * 4294967296) | 0;
  return makeRng(() => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

/** Why the creature does nothing this round, or null. */
function stoppedBy(c: Creature): string | null {
  return c.status.calm ? "ist besänftigt und rührt sich nicht" : c.status.repel ? "kommt nicht an dich heran" : null;
}

/**
 * The blows the creature will strike this round, from its announced intent and its current state. Pure: the UI calls
 * it for the telegraph (attack, blows, damage per blow, damage type), enemyPlan calls it to attack. Each blow carries
 * the creature's essence on one axis (it attacks with what it is). Bosses strike in changing rhythms with every ring
 * curve and, in their last form, now and then add a blow; ordinary creatures use the gentle curves (Nebelakten
 * prepareAttack).
 */
export function plannedBlows(f: Fight): { attacks: Attack[]; calls: boolean } {
  const c = f.creature;
  if (f.outcome || stoppedBy(c)) return { attacks: [], calls: false };
  const r = aimRng(f);
  const axes = c.C.map((v, i) => [v, i] as const).filter(([v]) => v !== 0);
  const curves = c.boss ? Object.keys(RING_CURVES) : RING_CURVES_SANFT;
  const one = (dmg: number, kind: AttackKind, drain: boolean, steal = false) => {
    const pick = r.next(), curve = curves[Math.floor(r.next() * curves.length)]!;
    const lead = KAMPF.ringLeadFirst[0] + r.next() * (KAMPF.ringLeadFirst[1] - KAMPF.ringLeadFirst[0]);
    const follow = KAMPF.ringLeadFollow[0] + r.next() * (KAMPF.ringLeadFollow[1] - KAMPF.ringLeadFollow[0]);
    if (!axes.length) return { axis: -1, sign: 1 as const, dmg: Math.max(1, Math.round(dmg)), kind, drain, steal, curve, lead, follow };
    const [v, axis] = kind === "heavy" ? ([c.C[strongestAxis(c.C)]!, strongestAxis(c.C)] as const) : axes[Math.floor(pick * axes.length)]!;
    return { axis, sign: (v > 0 ? 1 : -1) as 1 | -1, dmg: Math.max(1, Math.round(dmg * Math.min(1.5, Math.abs(v) / 3))), kind, drain, steal, curve, lead, follow };
  };
  const phaseAttacks = c.phases[c.phase]?.attacks ?? 0;
  const n = Math.max(1, c.attacks + phaseAttacks + (c.status.quick ? 1 : 0) - (c.status.bind ? 1 : 0));
  const raw: ReturnType<typeof one>[] = [];
  let calls = false;
  switch (c.intent) {
    case "sammeln": break;
    case "schwer": raw.push(one(c.dmg * KAMPF.heavyMult, "heavy", false)); break;
    case "schwinden": raw.push(one(c.dmg, "normal", false)); break;
    case "fluch": raw.push(one(c.dmg, c.curse && !c.status.silence ? "curse" : "normal", false)); break;
    case "ruf":
      calls = !c.status.silence && c.echoes < KAMPF.echoMax;
      for (let i = 0; i < n - 1; i++) raw.push(one(c.dmg, "normal", false));
      break;
    case "saugen": for (let i = 0; i < n; i++) raw.push(one(c.dmg, "normal", !c.status.seal)); break;
    case "spiegeln": raw.push(one(c.dmg, "normal", false)); break;
    case "zehren": for (let i = 0; i < n; i++) raw.push(one(c.dmg, "normal", false, !c.status.silence)); break;
    case "wueten":
      if (c.status.bind) { for (let i = 0; i < n; i++) raw.push(one(c.dmg, "normal", false)); break; }
      for (let i = 0; i < n + KAMPF.wuetenExtra; i++) raw.push(one(c.dmg * KAMPF.wuetenMult, "normal", false));
      break;
    default: for (let i = 0; i < n; i++) raw.push(one(c.dmg, "normal", false));
  }
  if (c.boss && c.phase === c.phases.length - 1 && (c.intent === "schlag" || c.intent === "saugen") && r.next() < KAMPF.followupChance) raw.push(one(c.dmg, "normal", c.intent === "saugen" && !c.status.seal));
  const echoes = c.status.silence ? 0 : c.echoes + (calls ? 1 : 0);
  for (let i = 0; i < echoes; i++) raw.push(one(Math.max(1, Math.round(c.dmg * KAMPF.echoMult)), "echo", false));
  const names = Object.keys(RHYTHMS);
  const rolled = c.boss && raw.length > 1 ? names[Math.floor(r.next() * names.length)]! : "gleich";
  const rhythm = c.intent === "wueten" && !c.status.bind ? "salve" : rolled;
  const slow = c.status.lure ? KAMPF.lureLead : 0;
  const attacks = raw.map((b, i): Attack => {
    const beat = RHYTHMS[rhythm]!(i, raw.length);
    const heavy = b.kind === "heavy";
    const lead = heavy ? KAMPF.heavyLead : Math.max(KAMPF.ringLeadMin, Math.round((i ? b.follow : b.lead) * beat.lead));
    return { axis: b.axis, sign: b.sign, dmg: b.dmg, kind: b.kind, drain: b.drain, steal: b.steal, curve: heavy ? "linear" : b.curve, lead: lead + slow, gap: beat.gap, unparryable: heavy };
  });
  return { attacks, calls };
}

/**
 * The creature's blows this round, from its announced intent. Gathering and calling happen here, so call this exactly
 * once per round.
 */
export function enemyPlan(f: Fight): Attack[] {
  if (f.outcome) return [];
  const c = f.creature;
  const stopped = stoppedBy(c);
  if (stopped) {
    if (c.intent === "schwer" || c.charged) { c.charged = false; say(f, `${cap(c.name)} ${stopped}. Die gesammelte Kraft verläuft im Nebel.`, "you"); }
    else say(f, `${cap(c.name)} ${stopped}.`, "you");
    return [];
  }
  const { attacks, calls } = plannedBlows(f);
  if (c.intent === "sammeln") { c.charged = true; say(f, `${cap(c.name)} sammelt sich und schlägt nicht zu.`, "danger"); }
  if (c.intent === "schwer") c.charged = false;
  if (c.intent === "ruf") {
    if (c.status.silence) say(f, `${cap(c.name)} ruft, aber kein Laut kommt heraus.`, "you");
    else if (calls) { c.echoes++; say(f, `Aus dem Nebel antwortet etwas. Ein Echo steht neben ${c.name}.`, "danger"); }
  }
  return attacks;
}

/** The name of the attack it announces (Nebelakten: "Gegner: Attacke"). */
export function attackName(c: Creature, b: Behaviour = c.intent): string {
  return b === "schlag" && c.strike ? c.strike : ATTACK_NAME[b];
}

/** Damage type of a blow as the keeper names it: the pole, or Wucht, or Nebel while veiled. */
export function blowType(f: Fight, a: Attack): string {
  return a.axis < 0 ? "Wucht" : a.axis === f.world.fog.axis && f.creature.veiled ? "Nebel" : f.world.axes[a.axis]!.poles[a.sign > 0 ? 1 : 0]!;
}

/** What a blow would do to the keeper as things stand: wounds, and whether the drunk essence takes it in or makes it worse. */
export function blowPreview(f: Fight, a: Attack): { dmg: number; note: "" | "fängt" | "doppelt" } {
  const k = f.keeper, w = f.world;
  if (a.axis < 0 || a.axis === w.fog.axis) return { dmg: a.dmg, note: "" };
  const kv = k.K[a.axis] ?? 0;
  const D = w.axes.map(() => 0); D[a.axis] = a.sign * a.dmg;
  const r = resolveHit(w, f.ring, D, k.K);
  const dmg = Math.max(0, Math.round(r.damage - r.heal));
  return { dmg, note: !kv ? "" : Math.sign(kv) === a.sign ? "fängt" : "doppelt" };
}

/** Ward rule from the lamp test: the creature can't reach you while the ward opposes each of its strong axes at least as strongly. */
export function wardHolds(f: Fight): boolean {
  if (!f.ward) return false;
  const D = f.ward.D;
  return f.creature.C.every((v, i) => !v || Math.sign(D[i] ?? 0) === -Math.sign(v) && Math.abs(D[i] ?? 0) >= Math.abs(v));
}

export function enemyResolve(f: Fight, a: Attack, d: Defense): void {
  if (f.outcome) return;
  const w = f.world, c = f.creature, k = f.keeper;
  const who = a.kind === "echo" ? "Ein Echo" : cap(c.name);
  const typ = blowType(f, a);
  f.turn.blows++;
  if (wardHolds(f)) { f.turn.parried++; say(f, `${who} stößt gegen den Bann und weicht zurück.`, "info"); return; }
  if (d === "parry" && a.unparryable) { d = "miss"; say(f, "Zu schwer zum Parieren. Der Stock wird dir aus der Hand geschlagen.", "danger"); }
  if (d === "parry") {
    f.turn.parried++;
    f.stats.parries++;
    k.ap = Math.min(KAMPF.apMax, k.ap + KAMPF.apPerParry);
    if (a.kind === "echo") { say(f, `Pariert (${typ}).`, "you"); return; }
    const counter = Math.max(1, Math.round(KAMPF.strikeBase * KAMPF.counterMult * 2));
    f.blowBy = "konter";
    const done = isVanished(c) ? 0 : damageCreature(f, counter);
    f.blowBy = null;
    say(f, `Pariert (${typ}).${done ? ` Konter: ${done}.` : ""}`, "you");
    return;
  }
  if (d === "dodge") { f.stats.dodges++; say(f, `Ausgewichen (${typ}).`, "you"); return; }
  const D = w.axes.map(() => 0);
  if (a.axis >= 0) D[a.axis] = a.sign * a.dmg;
  const r = resolveHit(w, f.ring, D, k.K, a.axis < 0 ? a.dmg / KAMPF.wuchtMult : 0);
  const net = Math.round(r.damage - r.heal);
  // Keeper defence (18.5): neutral K takes the hit ×1; shared sign absorbs; opposed sign doubles.
  const taken = a.axis < 0 || a.axis === w.fog.axis ? a.dmg : Math.max(0, net);
  k.hp = Math.max(0, Math.min(k.hpMax, k.hp - taken));
  f.stats.taken += Math.max(0, taken);
  if (taken > 0) f.turn.hit = true;
  const heavy = a.kind === "heavy" ? " mit aller Kraft" : "";
  if (net < 0) say(f, `${who} trifft${heavy} mit ${typ}, aber es fließt in dich hinein, ohne zu schaden.`, "info");
  else say(f, `${who} trifft${heavy} mit ${typ}: ${taken}.`, "foe");
  if (a.steal && taken > 0 && k.ap > 0) { const n = Math.min(k.ap, KAMPF.zehrAp); k.ap -= n; say(f, `${cap(c.name)} zieht dir die Gedanken ab (−${n} Sammlung).`, "danger"); }
  if (a.drain && taken > 0) { const n = healCreature(f, taken); if (n) say(f, `${cap(c.name)} trinkt davon (+${n}).`, "danger"); }
  if (a.kind === "curse" && c.curse) {
    if (k.guard) say(f, "Der Fluch findet keinen Halt an dir.", "you");
    else { k.curses[c.curse] = KAMPF.curseTurns; say(f, `${CURSE_TEXT[c.curse].onHit} (${CURSE_TEXT[c.curse].name}: ${CURSE_TEXT[c.curse].desc})`, "danger"); }
  }
  if (k.hp <= 0) { f.outcome = "lost"; say(f, "Der Nebel schließt sich über dir.", "danger"); }
}

/** Picks and announces the creature's next move (telegraph), and rolls the seed of its blows so they can be shown. */
function nextIntent(f: Fight) {
  const c = f.creature;
  f.aim = f.rng.next();
  f.turn = { blows: 0, parried: 0 };
  if (c.charged) { c.intent = "schwer"; }
  else {
    const ph = c.phases[c.phase] ?? c.phases[0]!;
    const opts = (Object.entries(ph.behaviours) as [Behaviour, number][])
      .filter(([b, wgt]) => wgt > 0 && b !== "schwer" && !(b === "ruf" && c.echoes >= KAMPF.echoMax) && !(b === "fluch" && !c.curse));
    const sum = opts.reduce((s, [, wgt]) => s + wgt, 0);
    let roll = f.rng.next() * sum;
    c.intent = "schlag";
    for (const [b, wgt] of opts) { roll -= wgt; if (roll < 0) { c.intent = b; break; } }
  }
  if (!f.keeper.curses.taub) say(f, fill(INTENT_TEXT[c.intent], c), c.intent === "schwer" ? "danger" : "info");
}

export function endRound(f: Fight): void {
  if (f.outcome) return;
  const k = f.keeper, c = f.creature;
  // Every blow of the round parried: Gegenschlag (Nebelakten riposte), with the salve if the stick is coated
  if (f.turn.blows > 0 && f.turn.parried === f.turn.blows && !isVanished(c)) {
    f.stats.ripostes++;
    say(f, "Alles pariert. Du setzt nach.", "you");
    f.blowBy = "gegenschlag";
    hitCreature(f, f.salve?.D ?? [], KAMPF.strikeBase, KAMPF.riposteMult, "dein Gegenschlag");
    f.blowBy = null;
    if (f.outcome) return;
  }
  // Through the round unhurt: an opening for the next strike
  else if (f.turn.blows > 0 && !f.turn.hit) { f.open = true; say(f, `${cap(c.name)} greift ins Leere. Du siehst eine Blöße.`, "you"); }
  if (f.round + 1 === KAMPF.zerfasern.ab) say(f, `${cap(c.name)} zerfasert an den Rändern. Von jetzt an trifft dein Stock tiefer.`, "you");
  if (f.smoke) { hitCreature(f, f.smoke.D, 0, 1, "der Rauch", { smoke: true }); if (f.smoke && --f.smoke.turns <= 0) f.smoke = null; }
  if (f.outcome) return;
  if (k.curses.faeule) { k.hp = Math.max(0, k.hp - KAMPF.faeuleDmg); f.stats.taken += KAMPF.faeuleDmg; say(f, `Die Fäule frisst an dir (${KAMPF.faeuleDmg}).`, "foe"); if (k.hp <= 0) { f.outcome = "lost"; say(f, "Der Nebel schließt sich über dir.", "danger"); return; } }
  for (const key of Object.keys(k.curses) as Curse[]) if (k.curses[key] && --k.curses[key]! <= 0) { delete k.curses[key]; say(f, `${CURSE_TEXT[key].name} lässt nach.`); }
  if (k.guard) k.guard--;
  for (const key of Object.keys(c.status) as CStatus[]) if (c.status[key] && --c.status[key]! <= 0) { delete c.status[key]; say(f, `${cap(c.name)}: ${STATUS_NAME[key]} lässt nach.`); }
  if (k.kTurns > 0 && --k.kTurns === 0) { k.K = f.world.axes.map(() => 0); say(f, "Die Wirkung des Tranks lässt nach."); }
  if (f.ward && --f.ward.turns <= 0) { f.ward = null; say(f, "Der Bann ist verbraucht."); }
  f.round++;
  f.stats.rounds = f.round - 1;
  if (!k.curses.taub) say(f, cap(tells(f.world, f.ring, c.C, !!c.status.reveal).join(", ")) + ".", "info");
  nextIntent(f);
}

// ---------- Spoils ----------

/** How much a material shares a creature's essence: per axis, the overlap of same-signed components. */
function kinship(m: readonly number[], C: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < C.length; i++) if (C[i] && m[i] && Math.sign(C[i]!) === Math.sign(m[i]!)) s += Math.min(Math.abs(C[i]!), Math.abs(m[i]!));
  return s;
}

/**
 * What a beaten creature leaves behind (BEUTE): materials up to its ring that share its (original) essence, so the drop
 * tells you what it was made of. Deterministic per key. Returns [materialId, amount] pairs.
 */
export function spoils(w: World, c: Creature, key: string, startC: readonly number[] = c.C): [string, number][] {
  const rng = stream(w.seed, `beute-${key}`);
  const mats = w.materials.filter((m) => m.ring <= Math.min(c.ring, 3));
  const ranked = mats.map((m) => [m, kinship(m.vec, startC)] as const).filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1] || a[0].id.localeCompare(b[0].id));
  const pool = (ranked.length ? ranked.map(([m]) => m) : mats).slice(0, BEUTE.choices);
  if (!pool.length) return [];
  if (!c.boss) return [[rng.pick(pool).id, BEUTE.amount]];
  const out: [string, number][] = [];
  const own = mats.filter((m) => m.ring === Math.min(c.ring, 3) && m.rarity !== "common");
  if (own.length) out.push([rng.pick(own).id, BEUTE.bossAmount]);
  for (const m of rng.shuffle(pool)) if (out.length < BEUTE.bossKinds && !out.some(([id]) => id === m.id)) out.push([m.id, BEUTE.bossAmount]);
  return out;
}
