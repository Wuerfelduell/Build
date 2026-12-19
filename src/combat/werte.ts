// Combat numbers (Seb balances these). Timing constants copied from Nebelakten src/core/kampfWerte.js
// (WINDOW, QTE, GRADE_MULT, PARRY_GAIN, DODGE_COST, AP_MAX, AP_START, COUNTER_MULT), the rest is new.

/** ± milliseconds around the impact for a parry (narrow) and a dodge (wide). From Nebelakten. */
export const WINDOW = { parry: 80, dodge: 140 };
/** Attack timing bar: duration in ms, perfect and good half-widths as a share of the bar. From Nebelakten. */
export const QTE = { dur: 950, perfect: 0.045, good: 0.13, centerMin: 0.55, centerSpan: 0.3 };
export const GRADE_MULT = { perfect: 1.3, good: 1, miss: 0.4 } as const;
export type Grade = keyof typeof GRADE_MULT;

export const KAMPF = {
  keeperHp: 24,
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
  /** Losing a fight: you come to at the path's start, the fog rises. */
  fogOnDefeat: 1,
  /** Enemy attack: lead time before impact (ms), jitter. */
  impactLead: 1100,
  jitter: 160,
  /** Haut (crust): your hits do this share of damage while it holds. */
  hautMult: 0.5,
  /** Enthüllt (reveal): the creature takes this much more damage. */
  revealMult: 1.25,
  /** The heavy blow after "sammeln": damage × this. */
  heavyMult: 2.5,
  /** Echoes called by "ruf": at most this many, each a blow of dmg × echoMult every round. */
  echoMax: 2,
  echoMult: 0.5,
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
};

/** The fight bot that proves every fight can be won (Seb: everything must be solvable). */
export const BOT = {
  /** Potions the bot may throw per fight, by ring; bosses get bossExtra more. */
  maxPotions: [5, 6, 7, 8],
  bossExtra: 4,
  /** Round limit before the bot counts as lost. */
  maxRounds: 60,
};
