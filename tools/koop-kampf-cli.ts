// Bosses alone and for two, played by the same human-like keepers with the same bag: a second keeper must never make a
// boss harder, and it should still be a fight. Joining happens in the round given last.
//   node --experimental-transform-types --no-warnings tools/koop-kampf-cli.ts [seeds=2] [fights=60] [joins in round=1] [first seed=0]
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import { endRound, enemyPlan, enemyResolve, playerAct, reachableWeapons, resolveHit, rollBoss, startFight, type Attack, type Creature, type Fight } from "../src/combat/fight.ts";
import { KAMPF } from "../src/combat/werte.ts";
import { dazu, durch, handle, neueRunde } from "../src/combat/zuzweit.ts";
import { makeRng, stream, type Conditions, type World } from "../src/magic/index.ts";
import { abwehr, zug, type Flasche } from "./kampf-mensch.ts";

const [seeds, kaempfe, ab2, ab] = [Number(process.argv[2] ?? 2), Number(process.argv[3] ?? 60), Number(process.argv[4] ?? 1), Number(process.argv[5] ?? 0)];
const COND: Conditions = { phase: "night", weather: "clear", moon: "new", fog: "thin" };
const FLASCHEN = [0, 2, 4];

function tasche(w: World, ring: number, c: Creature, n: number, key: string): Flasche[] {
  const rng = makeRng(stream(w.seed, `tasche-${key}`).next);
  const wert = (D: readonly number[]) => { const r = resolveHit(w, ring, D, c.C); return r.damage - r.heal; };
  const gut = [...reachableWeapons(w, Math.min(3, ring))].sort((a, b) => wert(b.D) - wert(a.D)), oben = gut.slice(0, Math.max(1, Math.ceil(gut.length * 0.3)));
  return Array.from({ length: n }, (_, i) => ({ id: i, w: rng.pick(oben) }));
}
const schlagzeit = (f: Fight, plan: readonly Attack[]) => (plan.length ? (KAMPF.telegraph[f.round > 2 ? 1 : 0] + plan.reduce((s, b) => s + b.lead + b.gap + KAMPF.ringGap, 0) + 650) / 1000 : 0);

function allein(w: World, c: Creature, bag: Flasche[], key: string) {
  const rng = makeRng(stream(w.seed, key).next), f = startFight(w, Math.min(c.ring, 4), c, KAMPF.keeperHp, key);
  let sek = 0;
  while (!f.outcome && f.round < 60) {
    playerAct(f, zug(f, bag.filter((t) => !f.spent.includes(t.id)), rng));
    sek += 2.2;
    const plan = enemyPlan(f);
    sek += schlagzeit(f, plan);
    for (const b of plan) enemyResolve(f, b, abwehr(f, b, rng));
    endRound(f);
  }
  return { sieg: f.outcome === "won", runden: f.round, sek, lag: 0 };
}

function zuZweit(w: World, c: Creature, bag: Flasche[], key: string) {
  const rng = makeRng(stream(w.seed, key).next), a = startFight(w, Math.min(c.ring, 4), c, KAMPF.keeperHp, key), r = neueRunde(a, "Grün");
  let sek = 0, lag = 0;
  while (!a.outcome && a.round < 60) {
    if (a.round >= ab2 && r.dabei.length < 2) dazu(r, "Rot", KAMPF.keeperHp, {});
    for (const f of [...r.dabei]) if (f.keeper.hp > 0 && !a.outcome) handle(r, f, f.mit && f.mit.keeper.hp <= 0 ? { kind: "helfen" } : zug(f, bag.filter((t) => !f.spent.includes(t.id)), rng));
    sek += 2.2 + Math.max(0, ...r.dabei.map((f) => schlagzeit(f, r.plan.get(f) ?? [])));
    // Blow by blow in turns, as it happens on the two screens
    const n = Math.max(0, ...r.dabei.map((f) => r.plan.get(f)?.length ?? 0));
    for (let i = 0; i < n; i++) for (const f of r.dabei) { const b = r.plan.get(f)?.[i]; if (b && f.keeper.hp > 0) { enemyResolve(f, b, abwehr(f, b, rng)); if (f.keeper.hp <= 0) lag++; } }
    for (const f of [...r.dabei]) durch(r, f);
  }
  return { sieg: a.outcome === "won", runden: a.round, sek, lag };
}

console.log("Boss           Fläschchen | allein: Siege Runden Sekunden | zu zweit: Siege Runden Sekunden  am Boden je Kampf");
const tafel = new Map<string, { n: number; a: number[]; z: number[] }>();
for (let i = ab; i < ab + seeds; i++) {
  let cw = generateCheckedWorld(`LOESBAR-${i}`);
  for (let r = 0; r < 4; r++) {
    if (r) cw = solveRing(cw.world, r);
    for (const c of r === 3 ? [rollBoss(cw.world, 3, COND)!, rollBoss(cw.world, 4, COND)!] : [rollBoss(cw.world, r, COND)!]) for (const n of FLASCHEN) {
      const k = `${c.ring} ${c.id}`.padEnd(16) + String(n).padStart(8), z = tafel.get(k) ?? { n: 0, a: [0, 0, 0, 0], z: [0, 0, 0, 0] };
      tafel.set(k, z);
      for (let j = 0; j < kaempfe; j++) {
        const key = `${c.id}-${n}-${j}`, bag = tasche(cw.world, r, c, n, key);
        z.n++;
        for (const [e, t] of [[allein(cw.world, c, bag, key), z.a], [zuZweit(cw.world, c, bag, key), z.z]] as const) { t[0]! += e.sieg ? 1 : 0; t[1]! += e.runden; t[2]! += e.sek; t[3]! += e.lag; }
      }
    }
  }
}
for (const [k, z] of [...tafel].sort()) {
  const t = (x: number[]) => `${Math.round((x[0]! / z.n) * 100)}%`.padStart(9) + (x[1]! / z.n).toFixed(1).padStart(8) + (x[2]! / z.n).toFixed(0).padStart(8);
  console.log(`${k}   |      ${t(z.a)}   |        ${t(z.z)}   ${(z.z[3]! / z.n).toFixed(2).padStart(8)}`);
}
