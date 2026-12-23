// Two keepers against one boss (docs/KOOP.md). Each keeper has a Fight of their own (life, Sammlung, bottles in hand,
// log); the creature and everything about it are one and the same object behind both. This file keeps the two in step:
// both choose, then the creature strikes, both defend, then the round ends. Pure rules, no DOM; each player's fight
// window listens (`horcher`) and shows its own side.
import { endRound, enemyPlan, meineSchlaege, playerAct, startFight, waechst, type Action, type Attack, type Fight, type Gaben } from "./fight.ts";
import { ZU_ZWEIT } from "./werte.ts";

export type Runde = {
  readonly dabei: Fight[];
  /** Came while the creature was striking: in from the next round on. */
  neu: Fight | null;
  phase: "wahl" | "abwehr";
  /** Who has chosen, or got through the blows. */
  readonly fertig: Set<Fight>;
  /** The blows of this round, by keeper. */
  readonly plan: Map<Fight, Attack[]>;
  /** Bottles someone is about to use: the bag is shared. */
  readonly vergeben: Map<number, Fight>;
  /** Whom it looks at, and for how many rounds already. */
  blick: Fight; blickSeit: number;
  /** Damage each had done when the round began. */
  readonly vorher: Map<Fight, number>;
  gehoben: number;
  readonly horcher: Set<() => void>;
  /** The spoils, once one of the two windows has booked the fight. */
  ertrag?: string[];
};

const steht = (f: Fight) => f.keeper.hp > 0;
const melde = (r: Runde) => { for (const h of [...r.horcher]) h(); };

export function neueRunde(f: Fight, wer: string): Runde {
  f.wer = wer;
  return { dabei: [f], neu: null, phase: "wahl", fertig: new Set(), plan: new Map(), vergeben: new Map(), blick: f, blickSeit: 1, vorher: new Map(), gehoben: 0, horcher: new Set() };
}

/** Makes these fields of b the ones of a. */
function teile<T extends object>(a: T, b: T, felder: readonly (keyof T)[]) {
  for (const k of felder) Object.defineProperty(b, k, { enumerable: true, configurable: true, get: () => a[k], set: (v) => { a[k] = v; } });
}

/** The second keeper steps into a boss fight that is under way. */
export function dazu(r: Runde, wer: string, leben: number, gaben: Gaben): Fight {
  const a = r.dabei[0]!;
  const b = startFight(a.world, a.ring, a.creature, leben, "zu zweit", gaben);
  teile<Fight>(a, b, ["creature", "round", "outcome", "aim", "fleeTries", "rng", "spent", "startC"]);
  teile(a.lage, b.lage, ["wankt", "fest", "zahl", "offen", "zuege"]);
  b.wer = wer;
  b.log.length = 0;
  b.log.push({ text: `Du trittst neben ${a.wer}. ${gross(a.creature.name)} richtet sich auf, als es euch beide sieht.`, kind: "danger" });
  a.log.push({ text: `${wer} ist da. ${gross(a.creature.name)} richtet sich auf, als es euch beide sieht.`, kind: "danger" });
  waechst(a, ZU_ZWEIT.leben);
  if (r.phase === "wahl") nimmAuf(r, b);
  else { r.neu = b; b.log.push({ text: "Warte, bis es zugeschlagen hat. Dann bist du dran.", kind: "info" }); }
  melde(r);
  return b;
}
const gross = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function nimmAuf(r: Runde, b: Fight) {
  const a = r.dabei[0]!;
  a.mit = b; b.mit = a;
  r.dabei.push(b);
  for (const f of r.dabei) r.vorher.set(f, f.stats.dealt);
  richte(r);
}

/** Tells both sides whom it looks at. With one of them down, everything comes to the other. */
function richte(r: Runde) {
  const da = r.dabei.filter(steht);
  if (da.length < 2) { for (const f of r.dabei) f.gesehen = undefined; return; }
  for (const f of r.dabei) f.gesehen = f === r.blick;
}
function schaue(r: Runde, f: Fight, warum: (wer: string) => string) {
  r.blickSeit = r.blick === f ? r.blickSeit + 1 : 1;
  if (r.blick !== f) for (const x of r.dabei) x.log.push({ text: warum(x === f ? "dich" : f.wer!), kind: "info" });
  r.blick = f;
}

/** This keeper's move of the round. When everyone standing has moved, the creature strikes (`plan`). */
export function handle(r: Runde, f: Fight, a: Action) {
  if (r.phase !== "wahl" || r.fertig.has(f)) return;
  const c = f.creature, leben = c.hp, gestalt = c.phase;
  playerAct(f, a);
  if (f.mit) {
    const d = leben - c.hp, was = a.kind === "helfen" ? "zieht dich hoch" : a.kind === "wappnen" ? "stellt sich davor" : a.kind === "flee" ? "will zurück auf den Pfad" : a.kind === "use" ? `nimmt ${a.potion.name}` : a.kind === "throw" ? `wirft ${a.potion.name}` : "schlägt zu";
    // Before what the move set off (a new form, a stagger), so the log reads in order
    f.mit.log.push({ text: `${f.wer} ${was}${d > 0 ? `: ${d} Schaden` : d < 0 ? `, und das nährt es (${-d})` : ""}${c.phase !== gestalt ? ", und es verwandelt sich" : ""}.`, kind: "you" });
  }
  r.fertig.add(f);
  if (!f.outcome) pruefe(r);
  melde(r);
}

function pruefe(r: Runde) {
  if (r.phase !== "wahl" || r.dabei.some((f) => steht(f) && !r.fertig.has(f))) return;
  // One braces, the other does not: it turns to the one standing in the way
  const da = r.dabei.filter(steht), davor = da.filter((f) => f.lage.gewappnet);
  if (da.length === 2 && davor.length === 1 && r.blick !== davor[0]) schaue(r, davor[0]!, (wer) => `${gross(davor[0]!.creature.name)} wendet sich um und sieht jetzt ${wer} an.`);
  richte(r);
  const alle = enemyPlan(r.dabei[0]!);
  for (const f of da) r.plan.set(f, meineSchlaege(f, alle));
  r.phase = "abwehr";
  r.fertig.clear();
}

/** This keeper is through with the blows (or on the ground). When both are, the round ends and the next begins. */
export function durch(r: Runde, f: Fight) {
  if (r.phase !== "abwehr" || f.outcome) return;
  r.fertig.add(f);
  if (r.dabei.some((x) => steht(x) && !r.fertig.has(x))) { melde(r); return; }
  const a = r.dabei[0]!;
  endRound(a);
  if (!a.outcome) {
    for (const x of r.dabei) {
      const y = x.mit;
      if (x.lage.hilft && y && steht(x) && !steht(y)) {
        const h = ZU_ZWEIT.aufhelfen;
        y.keeper.hp = Math.max(h.min, h.leben - h.jeWeniger * r.gehoben++);
        y.keeper.curses = {};
        y.open = false;
        y.log.push({ text: `${x.wer} zieht dich hoch. Du stehst wieder.`, kind: "you" });
        x.log.push({ text: `${y.wer} steht wieder.`, kind: "you" });
      }
      x.lage.hilft = false;
    }
    // It looks at whoever hurt it most, but not for ever
    if (r.dabei.length > 1) {
      const [p, q] = r.dabei as [Fight, Fight], tat = (f: Fight) => f.stats.dealt - (r.vorher.get(f) ?? 0), d = tat(p) - tat(q);
      const andere = r.blick === p ? q : p;
      const ziel = r.blickSeit >= ZU_ZWEIT.blickMax ? andere : d > 0 ? p : d < 0 ? q : andere;
      schaue(r, ziel, (wer) => `${gross(a.creature.name)} sieht jetzt ${wer} an.`);
      for (const f of r.dabei) r.vorher.set(f, f.stats.dealt);
    }
    if (r.neu) { nimmAuf(r, r.neu); r.neu = null; }
    richte(r);
    r.phase = "wahl";
    r.fertig.clear();
    r.plan.clear();
    r.vergeben.clear();
  }
  melde(r);
}

/** Takes a bottle out of the shared bag for this keeper's move. False: the other one has it in hand. */
export function greife(r: Runde, f: Fight, id: number): boolean {
  const wer = r.vergeben.get(id);
  if (wer && wer !== f) return false;
  r.vergeben.set(id, f);
  melde(r);
  return true;
}

/** Both sides as one fight, for the books (journey.ts afterFight): one win, one set of spoils, clean only if both were. */
export function vereint(r: Runde): Fight {
  const a = r.dabei[0]!;
  return { ...a, stats: { ...a.stats, taken: r.dabei.reduce((n, f) => n + f.stats.taken, 0), finish: r.dabei.map((f) => f.stats.finish).find(Boolean) ?? null } };
}

/** Something visible changed between the steps (a counter hit, a keeper fell): the other window draws again. */
export const zeigt = (r: Runde) => melde(r);
