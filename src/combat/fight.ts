// Turn-based fight against fog things (MAGIC.md 18), pure TS with no Phaser and no DOM.
// The turn shape follows Nebelakten's Combat.js: you pick an action, attacks are timed on a bar (judgeTiming), then the
// creature attacks and every blow can be dodged (wide window) or parried (narrow window, gives concentration and a
// counter). Damage is physics: every pole of every awake axis is a damage type, resolved through the world's laws.
import { CHANNEL_WORDS, brew, makeRng, stream, type Experiment, type Rng, type World } from "../magic/index.ts";
import { experimentSpace } from "../magic/engine/space.ts";
import { GRADE_MULT, KAMPF, QTE, WINDOW, type Grade } from "./werte.ts";

export type Creature = {
  readonly id: string;
  readonly name: string;
  readonly ring: number;
  /** Essence vector on the world's axes (MAGIC.md 18.2). Changes during the fight as substance is stripped. */
  C: number[];
  hp: number;
  readonly hpMax: number;
  readonly capacity: number;
  readonly attacks: number;
  readonly dmg: number;
};

export type PotionLike = { readonly id: number; readonly name: string; readonly form: string; readonly exp: Parameters<typeof brew>[1] };

export type FightLog = { readonly text: string; readonly kind: "you" | "foe" | "info" | "win" | "danger" };

export type Fight = {
  readonly world: World;
  readonly ring: number;
  readonly creature: Creature;
  keeper: { hp: number; readonly hpMax: number; K: number[]; kTurns: number; ap: number };
  salve: { D: number[]; strikes: number } | null;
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
  rng: Rng;
};

export type Attack = { readonly axis: number; readonly sign: 1 | -1; readonly dmg: number; readonly lead: number };
export type Defense = "parry" | "dodge" | "miss";

// ---------- Timing (copied from Nebelakten kampfWerte.js) ----------

export type Zone = { readonly center: number; readonly perfect: number; readonly good: number };
export function makeZone(rng: () => number): Zone {
  return { center: QTE.centerMin + rng() * QTE.centerSpan, perfect: QTE.perfect, good: QTE.good };
}
/** pos 0..1 on the bar, null = never pressed. */
export function judgeTiming(pos: number | null, zone: Zone): Grade {
  if (pos === null) return "miss";
  const d = Math.abs(pos - zone.center);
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
export function resolveHit(w: World, ring: number, D: readonly number[], T: readonly number[], wucht = 0): HitResult {
  const res: HitResult = { damage: 0, heal: 0, perAxis: [], cross: 0 };
  for (const a of awakeAxes(w, ring)) {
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

// ---------- Bestiary (MAGIC.md 18.2) ----------

const BESTIARY = [
  { id: "ertrunkene", name: "die Ertrunkene" },
  { id: "hohle", name: "der Hohle" },
  { id: "nachhallding", name: "das Nachhallding" },
  { id: "hunger", name: "der Hunger" },
  { id: "gesichtslos", name: "der Gesichtslose" },
  { id: "wollkind", name: "das Wollkind" },
  { id: "krähenmutter", name: "die Krähenmutter" },
  { id: "vergessene", name: "eine Vergessene" },
] as const;

function rollCreature(w: World, ring: number, key: string): Creature {
  const rng = stream(w.seed, `kreatur-${ring}-${key}`);
  const kind = rng.pick(BESTIARY);
  const stats = KAMPF.creature[Math.min(ring, KAMPF.creature.length - 1)]!;
  const C = w.axes.map(() => 0);
  const ax = rng.shuffle(awakeAxes(w, ring)).slice(0, Math.min(2 + Math.floor(ring / 2), 4));
  for (const a of ax) C[a] = rng.pick([1, -1]) * rng.int(2, 3 + ring);
  return { id: kind.id, name: kind.name, ring, C, hp: stats.hp, hpMax: stats.hp, capacity: stats.capacity, attacks: stats.attacks, dmg: stats.dmg };
}

/**
 * A creature for a ring, seeded by world, ring and a key (e.g. the tile where you stepped off the path).
 * Only creatures the fight bot can beat with potions brewable in that ring are allowed (MAGIC.md 18, Seb: everything
 * must be solvable). If no roll passes, the last one is weakened until it does.
 */
export function spawnCreature(w: World, ring: number, key: string): Creature {
  let c = rollCreature(w, ring, key);
  for (let k = 0; k < 12; k++) {
    c = rollCreature(w, ring, k ? `${key}#${k}` : key);
    if (fightBot(w, ring, c).won) return c;
  }
  for (let n = 0; n < 6 && !fightBot(w, ring, c).won; n++) c = { ...c, C: c.C.map((v) => Math.trunc(v / 2) || Math.sign(v)), hp: Math.max(4, Math.round(c.hp * 0.7)), hpMax: Math.max(4, Math.round(c.hpMax * 0.7)) };
  return c;
}

// ---------- Fight bot: proves a creature can be beaten ----------

export type Weapon = { readonly exp: Experiment; readonly form: string; readonly D: readonly number[] };
const weaponCache = new Map<string, Weapon[]>();

/** Throwable potions (Pulver, Rauch) brewable in a ring, one per distinct essence. */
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
    const k = `${o.form}:${o.essence.join(",")}`;
    if (seen.has(k) || o.essence.every((v) => v === 0)) continue;
    seen.add(k);
    out.push({ exp: e, form: o.form, D: o.essence });
  }
  weaponCache.set(key, out);
  return out;
}

/**
 * A fair player: good (not perfect) timing, parries every other blow, strikes to gather concentration and throws the
 * potion that hurts the creature most right now. At most `maxPotions` potions. Deterministic.
 */
export function fightBot(w: World, ring: number, creature: Creature, maxPotions = 6): { won: boolean; rounds: number; potions: number } {
  const weapons = reachableWeapons(w, ring);
  const f = startFight(w, ring, creature, KAMPF.keeperHp, `bot:${creature.id}:${creature.C.join(",")}`);
  let used = 0, blow = 0;
  for (let round = 0; round < 40 && !f.outcome; round++) {
    let best: Weapon | null = null, bestNet = 0;
    if (used < maxPotions && f.keeper.ap >= KAMPF.throwCost) {
      for (const wp of weapons) {
        const D = wp.D.map((v) => v * (wp.form === "Rauch" ? KAMPF.formMult.Rauch ?? 0.5 : 1));
        const r = resolveHit(w, ring, D, f.creature.C);
        const total = D.reduce((s, v) => s + Math.abs(v), 0);
        const net = total > f.creature.capacity ? f.creature.hp : r.damage - r.heal;
        if (net > bestNet) { bestNet = net; best = wp; }
      }
    }
    if (best) { used++; playerAct(f, { kind: "throw", potion: { id: -used, name: "Trank", form: best.form, exp: best.exp }, grade: "good" }); }
    else playerAct(f, { kind: "strike", grade: "good" });
    for (const a of enemyPlan(f)) enemyResolve(f, a, blow++ % 2 ? "parry" : "miss");
    endRound(f);
  }
  return { won: f.outcome === "won", rounds: f.round, potions: used };
}

/** What the creature looks, sounds and smells like: its vector read through the senses (same bins as the bench). */
export function tells(w: World, ring: number, C: readonly number[]): string[] {
  const out: string[] = [];
  for (const a of awakeAxes(w, ring)) {
    const v = C[a] ?? 0, ch = w.axes[a]!.channel;
    if (!v || !ch) continue;
    const words = v > 0 ? CHANNEL_WORDS[ch].pos : CHANNEL_WORDS[ch].neg;
    out.push(words[Math.abs(v) <= 2 ? 0 : 1].replace("das Gefäß", "die Luft um es"));
  }
  return out.length ? out : ["Es ist kaum da. Ein Loch in der Luft."];
}

// ---------- Fight ----------

export function startFight(w: World, ring: number, creature: Creature, keeperHp = KAMPF.keeperHp, seed = `${w.seed}:${creature.id}`): Fight {
  const f: Fight = {
    world: w, ring, creature: { ...creature, C: [...creature.C] },
    keeper: { hp: keeperHp, hpMax: KAMPF.keeperHp, K: w.axes.map(() => 0), kTurns: 0, ap: KAMPF.apStart },
    salve: null, smoke: null, ward: null, round: 1, log: [], outcome: null, fleeTries: 0, spent: [], facts: [],
    rng: makeRng(stream(seed, "kampf").next),
  };
  say(f, `Aus dem Nebel löst sich ${creature.name}. ${cap(tells(w, ring, creature.C).join(", "))}.`, "danger");
  return f;
}

const say = (f: Fight, text: string, kind: FightLog["kind"] = "info") => { f.log.push({ text, kind }); };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function essenceOf(f: Fight, p: PotionLike): number[] {
  const o = brew(f.world, p.exp, { ring: f.ring });
  return [...o.essence];
}

function hitCreature(f: Fight, D: readonly number[], wucht: number, mult: number, what: string) {
  const c = f.creature;
  const scaled = D.map((v) => Math.trunc(v * mult));
  const r = resolveHit(f.world, f.ring, scaled, c.C, wucht * mult);
  f.facts.push({ D: scaled, C: [...c.C], result: r });
  const net = Math.round(r.damage - r.heal);
  const total = scaled.reduce((s, v) => s + Math.abs(v), 0);
  if (total > c.capacity) {
    c.hp = 0;
    const splash = c.C.map((v) => Math.trunc(v * KAMPF.burstSplash));
    const back = resolveHit(f.world, f.ring, splash, f.keeper.K);
    f.keeper.hp = Math.max(0, f.keeper.hp - Math.max(0, back.damage - back.heal));
    say(f, `${cap(what)} ist zu viel für ${c.name}. Es zerfällt, und ein Teil davon spritzt auf dich (${back.damage}).`, "win");
  } else {
    c.hp = Math.max(0, Math.min(c.hpMax, c.hp - net));
    strip(c.C, r);
    const fed = r.perAxis.filter((p) => p.kind === "feed");
    if (net > 0) say(f, `${cap(what)} trifft: ${net} Schaden${r.cross ? `, ${r.cross} davon über einen Gegensatz` : ""}.`, "you");
    else if (fed.length) say(f, `${cap(what)} nährt ${c.name}. Es wächst (${-net}).`, "danger");
    else say(f, `${cap(what)} prallt ab.`, "info");
  }
  if (c.hp <= 0) { f.outcome = "won"; say(f, `${cap(c.name)} ist fort. Nur Nebel, wo es stand.`, "win"); }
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

/** The player's turn. Afterwards, if the fight goes on, call enemyPlan and resolve each attack with enemyResolve, then endRound. */
export function playerAct(f: Fight, a: Action): void {
  const why = canAct(f, a);
  if (why) { say(f, why); return; }
  const k = f.keeper;
  if (a.kind === "strike") {
    k.ap = Math.min(KAMPF.apMax, k.ap + KAMPF.apPerStrike);
    const mult = GRADE_MULT[a.grade];
    if (f.salve) { hitCreature(f, f.salve.D, KAMPF.strikeBase, mult, "der gesalbte Stock"); if (--f.salve.strikes <= 0) f.salve = null; }
    else hitCreature(f, [], KAMPF.strikeBase, mult, a.grade === "miss" ? "dein Stock streift es nur" : "dein Stock");
  } else if (a.kind === "throw") {
    const D = essenceOf(f, a.potion);
    f.spent.push(a.potion.id);
    if (a.potion.form === "Rauch") {
      k.ap -= KAMPF.smokeCost;
      f.smoke = { D: D.map((v) => v * (KAMPF.formMult.Rauch ?? 0.5)), turns: KAMPF.smokeTurns };
      say(f, `Du zerschlägst ${a.potion.name}. Rauch legt sich um ${f.creature.name}.`, "you");
      hitCreature(f, f.smoke.D, 0, GRADE_MULT[a.grade], "der Rauch");
    } else {
      k.ap -= KAMPF.throwCost;
      hitCreature(f, D.map((v) => v * (KAMPF.formMult[a.potion.form] ?? 1)), 0, GRADE_MULT[a.grade], a.potion.name);
    }
  } else if (a.kind === "use") {
    const D = essenceOf(f, a.potion);
    f.spent.push(a.potion.id);
    k.ap -= KAMPF.drinkCost;
    if (a.potion.form === "Salbe") { f.salve = { D, strikes: KAMPF.salveStrikes }; say(f, `Du reibst ${a.potion.name} auf den Stock.`, "you"); }
    else if (a.potion.form === "Bannding") { f.ward = { D, turns: KAMPF.wardTurns }; say(f, `Du legst ${a.potion.name} vor dich in den Matsch.`, "you"); }
    else { k.K = D; k.kTurns = KAMPF.tinctureTurns; say(f, `Du trinkst ${a.potion.name}. Etwas in dir verschiebt sich.`, "you"); }
  } else {
    if (f.fleeTries++ > 0 || f.rng.chance(KAMPF.fleeChance)) { f.outcome = "fled"; say(f, "Du rennst zurück auf den Pfad. Es folgt dir nicht über die Steine.", "info"); }
    else say(f, "Der Nebel hält dich fest. Du kommst nicht weg.", "danger");
  }
}

/** The creature's blows this round: each carries its own essence on one axis (it attacks with what it is). */
export function enemyPlan(f: Fight): Attack[] {
  if (f.outcome) return [];
  const c = f.creature;
  const axes = c.C.map((v, i) => [v, i] as const).filter(([v]) => v !== 0);
  if (!axes.length) return [{ axis: -1, sign: 1, dmg: c.dmg, lead: KAMPF.impactLead }];
  const out: Attack[] = [];
  for (let i = 0; i < c.attacks; i++) {
    const [v, axis] = f.rng.pick(axes);
    out.push({ axis, sign: v > 0 ? 1 : -1, dmg: Math.max(1, Math.round(c.dmg * Math.min(1.5, Math.abs(v) / 3))), lead: KAMPF.impactLead + Math.round((f.rng.next() * 2 - 1) * KAMPF.jitter) });
  }
  return out;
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
  const typ = a.axis < 0 ? "Wucht" : w.axes[a.axis]!.poles[a.sign > 0 ? 1 : 0];
  if (wardHolds(f)) { say(f, `${cap(c.name)} stößt gegen den Bann und weicht zurück.`, "info"); return; }
  if (d === "parry") {
    k.ap = Math.min(KAMPF.apMax, k.ap + KAMPF.apPerParry);
    const counter = Math.max(1, Math.round(KAMPF.strikeBase * KAMPF.counterMult * 2));
    c.hp = Math.max(0, c.hp - counter);
    say(f, `Pariert (${typ}). Konter: ${counter}.`, "you");
    if (c.hp <= 0) { f.outcome = "won"; say(f, `${cap(c.name)} ist fort.`, "win"); }
    return;
  }
  if (d === "dodge") { say(f, `Ausgewichen (${typ}).`, "you"); return; }
  const D = w.axes.map(() => 0);
  if (a.axis >= 0) D[a.axis] = a.sign * a.dmg;
  const r = resolveHit(w, f.ring, D, k.K, a.axis < 0 ? a.dmg / KAMPF.wuchtMult : 0);
  const net = Math.round(r.damage - r.heal);
  // Keeper defence (18.5): neutral K takes the hit ×1; shared sign absorbs; opposed sign doubles.
  const taken = a.axis < 0 ? a.dmg : Math.max(0, net);
  k.hp = Math.max(0, Math.min(k.hpMax, k.hp - taken));
  if (net < 0) say(f, `${cap(c.name)} trifft mit ${typ}, aber es fließt in dich hinein, ohne zu schaden.`, "info");
  else say(f, `${cap(c.name)} trifft mit ${typ}: ${taken}.`, "foe");
  if (k.hp <= 0) { f.outcome = "lost"; say(f, "Der Nebel schließt sich über dir.", "danger"); }
}

export function endRound(f: Fight): void {
  if (f.outcome) return;
  if (f.smoke) { hitCreature(f, f.smoke.D, 0, 1, "der Rauch"); if (--f.smoke.turns <= 0) f.smoke = null; }
  if (f.keeper.kTurns > 0 && --f.keeper.kTurns === 0) { f.keeper.K = f.world.axes.map(() => 0); say(f, "Die Wirkung des Tranks lässt nach."); }
  if (f.ward && --f.ward.turns <= 0) { f.ward = null; say(f, "Der Bann ist verbraucht."); }
  f.round++;
  if (!f.outcome) say(f, cap(tells(f.world, f.ring, f.creature.C).join(", ")) + ".", "info");
}
