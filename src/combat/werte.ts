// Combat numbers (Seb balances these). Timing constants copied from Nebelakten src/core/kampfWerte.js
// (WINDOW, QTE, GRADE_MULT, PARRY_GAIN, DODGE_COST, AP_MAX, AP_START, COUNTER_MULT), the rest is new.

/** ± milliseconds around the impact for a parry (narrow) and a dodge (wide). From Nebelakten. */
export const WINDOW = { parry: 80, dodge: 140 };
/** Attack timing bar: duration in ms, perfect and good half-widths as a share of the bar. From Nebelakten. */
export const QTE = { dur: 950, perfect: 0.045, good: 0.13, centerMin: 0.55, centerSpan: 0.3, meister: 0.2,
  /** Presses in this first share of the bar are ignored (the key that opened it, struck twice); ms the stopped bar stays in view. */
  erst: 0.15, halt: 260 };
/** Meistertreffer (Nebelakten MEISTER_WINDOW): a tiny red core in the middle of the gold, QTE.meister of its width. */
export const GRADE_MULT = { meister: 1.6, perfect: 1.3, good: 1, miss: 0.4 } as const;
export type Grade = keyof typeof GRADE_MULT;

export const KAMPF = {
  keeperHp: 24,
  /** Ring timing of the creature's blows (Nebelakten CombatGegner.prepareAttack): ms the ring is visible before impact. */
  ringLeadFirst: [560, 920] as const,
  ringLeadFollow: [380, 560] as const,
  ringLeadMin: 300,
  /** Pause between one impact and the next ring (Nebelakten RING_GAP). */
  ringGap: 80,
  /** The heavy blow: a long, readable, straight ring (Nebelakten CHARGE_LEAD). It can't be parried, only dodged. */
  heavyLead: 1100,
  /** Pause after the announcement before the first ring (ms): the first two rounds, and later when you know it. */
  telegraph: [900, 600] as const,
  /** A change of form is shown this long before the fight goes on (ms); any press goes on at once. */
  wandelPause: 1900,
  /** Presses earlier than this before an impact don't count yet (Nebelakten EARLY_LIMIT). */
  earlyLimit: 450,
  /** A press within this many ms after a blow landed unanswered was meant for it ("Zu spät") and does not spoil the next one. */
  nachDruck: 220,
  /** Two presses closer together than this are one (ms). */
  prellen: 90,
  /** Outside the window by less than this counts as "knapp" in what the fight tells you (ms). */
  knapp: 60,
  /** Bosses in their last form sometimes add one more blow to an ordinary attack (Nebelakten FOLLOWUP_CHANCE). */
  followupChance: 0.3,
  /** Every blow of a round parried: a full counter-strike (Nebelakten RIPOSTE_MULT). */
  riposteMult: 1,
  /** A precise strike (gold or red) gives this much K instead of apPerStrike (Nebelakten: +1, +2 bei präzisem Treffer). */
  apPerPerfect: 2,
  /** Concentration (K): pays for throwing and drinking. From Nebelakten (AP_MAX 6, AP_START 1). */
  apMax: 6,
  apStart: 1,
  apPerStrike: 1,
  apPerParry: 2,
  /** A dodge costs nerves in Nebelakten; here it costs nothing but gives no K. */
  counterMult: 0.3,
  /** Wucht: the walking stick. Weak against most fog things (MAGIC.md 18.1). */
  strikeBase: 3,
  wuchtMult: 0.5,
  /** Extra damage of a well-timed strike with the stick (on top of GRADE_MULT, which rounds away at the stick's small numbers). */
  strikeExtra: { meister: 3, perfect: 1, good: 0, miss: 0 } as Record<"meister" | "perfect" | "good" | "miss", number>,
  /** Blöße: got through a round unhurt (dodged or parried, not all parried: that is the Gegenschlag)? The next strike does this much more. */
  bloesse: 2,
  /** Voller Schwung: both hands on the stick. Costs Sammlung, breaks a crust, makes the creature stagger; the bar runs faster. */
  schwung: { cost: 3, dmg: { meister: 11, perfect: 8, good: 6, miss: 2 } as Record<"meister" | "perfect" | "good" | "miss", number>, dur: 760 },
  /** Wappnen: no blow of your own. Windows × fenster, wounds × wunde this round, and this much Sammlung. */
  wappnen: { fenster: 1.5, wunde: 0.5, ap: 1 },
  /**
   * Wanken (stagger): a thrown potion that does at least `ab` damage against the creature's strongest axis (the opposing
   * pole), a Voller Schwung that lands, or what its Eigenart says. A staggering creature loses its gathered strength and
   * one blow (a single blow is halved). Afterwards it stands firm for `fest` rounds (bosses `festBoss`).
   */
  wanken: { ab: 6, fest: 1, festBoss: 2, einzeln: 0.5 },
  /** Zerfasern: a long fight wears a fog thing out. From this round on every strike does 1 more, and 1 more again every `alle` rounds. */
  zerfasern: { ab: 7, alle: 3 },
  /** Hit table (MAGIC.md 18.3): opposing sign ×2, neutral ×1, same sign heals ×1. */
  opposeMult: 2,
  neutralMult: 1,
  healMult: 1,
  /** A creature loses 1 of |C| on a hit axis per this much damage on that axis. */
  substancePer: 3,
  /** Throw costs, drink costs (K). */
  throwCost: 2,
  drinkCost: 1,
  smokeCost: 2,
  /** Form scaling of a thrown potion's essence. Salbe coats the stick for N strikes. Rauch hits each turn for N turns at half strength. */
  formMult: { Tinktur: 1, Pulver: 1, Salbe: 1, Rauch: 0.5, Bannding: 0 } as Record<string, number>,
  salveStrikes: 3,
  smokeTurns: 3,
  tinctureTurns: 3,
  /** Bannding: the creature can't reach you while its vector does not beat the ward (lamp test rule), for N turns. */
  wardTurns: 2,
  /** Overload: a single turn's total |D| above the creature's capacity bursts it (Zerfall), splashing half its essence on you. */
  burstSplash: 0.5,
  fleeChance: 0.6,
  /** The very first fight of a first run: these kinds only, without a Spielart, with this share of their life. */
  ersterKampf: { arten: ["hohle", "glockenbock"] as readonly string[], leben: 0.6 },
  /** Losing a fight: you come to at the path's start, the fog rises. */
  fogOnDefeat: 1,
  /** Haut (crust): your hits do this share of damage while it holds. */
  hautMult: 0.5,
  /** Enthüllt (reveal): the creature takes this much more damage. */
  revealMult: 1.25,
  /** The heavy blow after "sammeln": damage × this. */
  heavyMult: 2.5,
  /** The heavy blow never does more than this (half the keeper's life), however strong the creature's essence is. */
  heavyMax: 12,
  /** Echoes called by "ruf": at most this many, each a blow of dmg × echoMult every round. */
  echoMax: 2,
  echoMult: 0.5,
  /** Zehren: each blow that lands takes this much Sammlung. */
  zehrAp: 2,
  /** Wüten: this many blows more than usual, each at this share of its damage. */
  wuetenExtra: 2,
  wuetenMult: 0.5,
  /** Spiegeln: a potion thrown into the mirror comes back at this share of its essence. */
  mirrorMult: 1,
  /** Curses on the keeper: rounds, and Fäule damage per round. */
  curseTurns: 3,
  faeuleDmg: 1,
  /** Status rounds from a thrown potion's effect: base + potency × perPotency (rounded down), bosses one less (min 1). */
  statusBase: 1,
  statusPerPotency: 0.5,
  /** Drunk effects on yourself: Heilen heals potency × this; Beleben gives this much Sammlung. */
  mendPerPotency: 3,
  quickenAp: 2,
  /** Locken: the creature's blows come this much slower (ms), easier to read. */
  lureLead: 300,
  /** Ring 4 (Nebelgrenze): creatures carry the fog axis at this strength; without the compass your hits do × veilMult. */
  fogAxisMin: 3,
  fogAxisMax: 5,
  veilMult: 0.6,
  /** Wake shift: the new axis gets base + ring (random sign). */
  wakeBase: 2,
  /** Creatures per ring: hp, capacity, how many attacks, damage per attack. */
  creature: [
    { hp: 14, capacity: 9, attacks: 1, dmg: 3 },
    { hp: 20, capacity: 11, attacks: 2, dmg: 4 },
    { hp: 28, capacity: 13, attacks: 2, dmg: 4 },
    { hp: 36, capacity: 15, attacks: 2, dmg: 5 },
  ],
};

/** Two keepers against one boss (zuzweit.ts). Measured with tools/koop-kampf-cli.ts. */
export const ZU_ZWEIT = {
  /** The boss's life when the second keeper steps in. */
  leben: 1.9,
  /** So many rounds in a row it looks at the same keeper at most. */
  blickMax: 2,
  /** Life a keeper gets up with, less by `jeWeniger` each further time, never under `min`. */
  aufhelfen: { leben: 10, jeWeniger: 2, min: 4 },
};

/** The numbers of the creatures' own rules (wesen.ts EIGEN, one per kind). */
export const EIGENART = {
  /** nass: after a hit, your timing bar runs this much faster (share of its time). */
  nassTempo: 0.7,
  /** wolle: a parry's counter does × this. */
  wolleKonter: 2,
  /** kachel: a precise strike into the crust does this much more and breaks it for `offen` rounds. */
  kachel: { extra: 3, offen: 2 },
  /** nachhall: the same move twice in a row does × this. */
  nachhall: 0.5,
  /** zaehlen: blows 1, 2, 3 and from the start; each at this share of its damage. */
  zaehlen: { bis: 3, mult: 0.75 },
  /** kosten: the first potion of each form does × erster, every one after it × danach. */
  kosten: { erster: 0.5, danach: 1.3 },
  /** grab: so many rounds with a wound until you slide in; costs life (never the last one) and all Sammlung. */
  grab: { tief: 3, leben: 3 },
  /** glieder: a hit of at least this much knocks a limb off (one blow less). */
  glieder: 5,
  /** waage: a throw after a strike does × wurf, a strike after a throw + schlag. */
  waage: { wurf: 1.4, schlag: 3 },
  /** rad: it turns every so many rounds. */
  rad: 3,
  /** pegel: the water rises by 1 a round; at `voll` the wave comes. */
  pegel: 4,
  /** chor: while echoes stand in front of it, your hits do × this. */
  chor: 0.5,
  /** Rounds a creature stands dazed (Benommen). */
  benommen: 1,
};

/** How often a move may repeat: the third time in a row it is this much less likely; a crust or thinning out never comes twice in a row if it can do anything else. */
export const WIEDERHOLUNG = 0.25;

/**
 * Spoils (Beute): what a beaten creature leaves behind. Materials of its ring that share its essence (it was made of
 * them), so a drop is also a hint about what it was. Bosses leave more, including one of their ring's own materials.
 */
export const BEUTE = {
  /** How many of the best-matching materials the pick is made from. */
  choices: 3,
  /** Units per drop: ordinary creature, boss. */
  amount: 1,
  bossAmount: 2,
  /** Distinct materials a boss leaves (the first is always one of its own ring's new materials, if there is one). */
  bossKinds: 2,
  /** A clean win (not a single wound taken) leaves this many more units of the first material. */
  cleanBonus: 1,
  /** Finishing with style (a master hit, a counter-strike or a parry's counter) leaves this many more of the last material. */
  styleBonus: 1,
};

/**
 * How a ring closes (Nebelakten RING_CURVES): u = elapsed share of the lead (0..1) → share closed (0..1). The impact is
 * always at u = 1, only the ring's pace deceives. Ordinary creatures use the gentle five, bosses all of them.
 */
export const RING_CURVES: Record<string, (u: number) => number> = {
  linear: (u) => u,
  schnell_langsam: (u) => 1 - (1 - u) ** 2.6,
  langsam_schnell: (u) => u ** 2.6,
  stocken: (u) => (u < 0.35 ? u * 1.6 : u < 0.65 ? 0.56 : 0.56 + (u - 0.65) * (0.44 / 0.35)),
  finte: (u) => (u < 0.45 ? u * 1.7 : u < 0.7 ? 0.765 - (u - 0.45) * 1.4 : 0.415 + (u - 0.7) * (0.585 / 0.3)),
  letzte_pause: (u) => (u < 0.55 ? u * (0.86 / 0.55) : u < 0.86 ? 0.86 : 0.86 + (u - 0.86)),
  spaeter_start: (u) => (u < 0.4 ? 0.04 * Math.sin(u * 40) : (u - 0.4) / 0.6),
  pulsieren: (u) => Math.min(1, u + 0.14 * Math.sin(u * Math.PI * 5) * (1 - u)),
  ruck: (u) => { const s = Math.floor(u * 4) / 4; return s + Math.min(1, ((u - s) * 4) / 0.3) * 0.25; },
};
export const RING_CURVES_SANFT = ["linear", "schnell_langsam", "langsam_schnell", "stocken", "finte"];

/** Rhythm of a boss's multi-blow attack (Nebelakten RHYTHMS): per blow i of n, lead × and extra gap (ms). */
export const RHYTHMS: Record<string, (i: number, n: number) => { lead: number; gap: number }> = {
  gleich: () => ({ lead: 1, gap: 0 }),
  anziehen: (i) => ({ lead: Math.max(0.6, 1.3 - 0.28 * i), gap: 0 }),
  bremsen: (i) => ({ lead: Math.min(1.6, 0.75 + 0.3 * i), gap: i ? 60 * i : 0 }),
  zoegern: (i, n) => (i === n - 1 && n > 1 ? { lead: 1.15, gap: 380 } : { lead: 0.9, gap: 0 }),
  /** Long, short, long, short: like a bell. */
  pendel: (i) => ({ lead: i % 2 ? 0.72 : 1.25, gap: 0 }),
  /** Two quick ones, a breath, two quick ones. */
  paare: (i) => ({ lead: i % 2 ? 0.7 : 1, gap: i && i % 2 === 0 ? 320 : 0 }),
  salve: (i) => ({ lead: i ? 0.78 : 1, gap: 0 }),
};

/** The fight bot that proves every fight can be won (Seb: everything must be solvable). */
export const BOT = {
  /** Potions the bot may throw per fight, by ring; bosses get bossExtra more. */
  maxPotions: [5, 6, 7, 8],
  bossExtra: 4,
  /** Round limit before the bot counts as lost. */
  maxRounds: 60,
};
