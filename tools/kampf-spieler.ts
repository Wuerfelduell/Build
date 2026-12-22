// How long and how hard fights are for a keeper who plays like a person, not like the fight bot: strikes sometimes miss,
// dodges mostly work, parries often, and the bag holds a few useful bottles, not the perfect ones.
//   node --experimental-transform-types --no-warnings tools/kampf-spieler.ts [seeds=2] [bottles=4] [fights per kind=12] [first seed=0]
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import { canAct, endRound, enemyPlan, enemyResolve, reachableWeapons, resolveHit, rollBoss, rollCreature, playerAct, startFight, isMirroring, type Action, type Creature } from "../src/combat/fight.ts";
import { kindsForRing } from "../src/combat/wesen.ts";
import { KAMPF, type Grade } from "../src/combat/werte.ts";
import { makeRng, stream, type Conditions, type World } from "../src/magic/index.ts";

const [seeds, flaschen, proArt, ab] = [Number(process.argv[2] ?? 2), Number(process.argv[3] ?? 4), Number(process.argv[4] ?? 12), Number(process.argv[5] ?? 0)];
const COND: Conditions = { phase: "night", weather: "clear", moon: "new", fog: "thin" };
type Zeile = { n: number; siege: number; runden: number; leben: number; sek: number; lang: number };
const tafel = new Map<string, Zeile>();

function spiele(w: World, ring: number, c: Creature, key: string) {
  const rng = makeRng(stream(w.seed, `spieler-${key}`).next);
  const f = startFight(w, ring, c, KAMPF.keeperHp, key);
  const wert = (D: readonly number[]) => { const r = resolveHit(w, ring, D, f.creature.C); return r.damage - r.heal; };
  const gut = [...reachableWeapons(w, Math.min(3, ring))].sort((a, b) => wert(b.D) - wert(a.D));
  const oben = gut.slice(0, Math.max(1, Math.ceil(gut.length * 0.3)));
  let tasche = Array.from({ length: flaschen }, (_, i) => ({ id: i, w: rng.pick(oben) }));
  let sek = 0;
  while (!f.outcome && f.round < 40) {
    const grade: Grade = rng.next() < 0.07 ? "meister" : rng.next() < 0.3 ? "perfect" : rng.next() < 0.8 ? "good" : "miss";
    const wurf = tasche.map((t) => ({ t, v: wert(t.w.D) })).filter((x) => x.v > 3).sort((a, b) => b.v - a.v)[0];
    let a: Action = { kind: "strike", grade };
    const wirf: Action | null = wurf ? { kind: "throw", grade, potion: { id: wurf.t.id, name: "Trank", form: wurf.t.w.form, exp: wurf.t.w.exp } } : null;
    if (wirf && !canAct(f, wirf) && !isMirroring(f.creature) && f.creature.intent !== "schwinden") { a = wirf; tasche = tasche.filter((t) => t !== wurf!.t); }
    else if (!wurf && !canAct(f, { kind: "schwung", grade })) a = { kind: "schwung", grade };
    else if (f.creature.intent === "schwinden" || (f.keeper.hp <= 8 && f.lage.last !== "wappnen")) a = { kind: "wappnen" };
    playerAct(f, a);
    sek += 2.2;
    if (f.outcome) break;
    const plan = enemyPlan(f), fenster = f.lage.gewappnet ? 0.12 : 0;
    if (plan.length) sek += (KAMPF.telegraph[f.round > 2 ? 1 : 0] + plan.reduce((s, b) => s + b.lead + b.gap + 80, 0) + 650) / 1000;
    for (const b of plan) {
      const parieren = !b.unparryable && rng.next() < 0.45;
      enemyResolve(f, b, parieren ? (rng.next() < 0.6 + fenster ? "parry" : "miss") : rng.next() < 0.78 + fenster ? "dodge" : "miss");
    }
    endRound(f);
  }
  return { f, sek };
}

for (let i = ab; i < ab + seeds; i++) {
  let cw = generateCheckedWorld(`LOESBAR-${i}`);
  for (let r = 0; r < 4; r++) {
    if (r) cw = solveRing(cw.world, r);
    const w = cw.world, arten = new Map<string, Creature[]>();
    for (let k = 0; k < 4000 && arten.size < kindsForRing(r).length + 1; k++) {
      const c = rollCreature(w, r, `spieler${k}`, COND), l = arten.get(c.id) ?? [];
      if (l.length < 4) arten.set(c.id, [...l, c]);
      if ([...arten.values()].length === kindsForRing(r).length && [...arten.values()].every((x) => x.length === 4)) break;
    }
    const alle: [string, Creature][] = [...arten].flatMap(([id, l]) => l.map((c) => [`R${r} ${id}`, c] as [string, Creature]));
    const bosse = r === 3 ? [rollBoss(w, 3, COND), rollBoss(w, 4, COND)] : [rollBoss(w, r, COND)];
    for (const b of bosse) if (b) for (let k = 0; k < 4; k++) alle.push([`R${b.ring} BOSS ${b.id}`, b]);
    alle.forEach(([name, c], j) => {
      for (let k = 0; k < Math.ceil(proArt / 4); k++) {
        const { f, sek } = spiele(w, r, c, `${name}-${j}-${k}`);
        const z = tafel.get(name) ?? { n: 0, siege: 0, runden: 0, leben: 0, sek: 0, lang: 0 };
        z.n++; if (f.outcome === "won") { z.siege++; z.leben += f.keeper.hp; } z.runden += f.round; z.sek += sek; z.lang = Math.max(z.lang, f.round);
        tafel.set(name, z);
      }
    });
  }
}
console.log(`${flaschen} Fläschchen`.padEnd(26), "Siege  Runden  längster  Sekunden  Leben übrig");
for (const [k, z] of [...tafel].sort()) console.log(k.padEnd(26), `${Math.round((z.siege / z.n) * 100)}%`.padStart(5), (z.runden / z.n).toFixed(1).padStart(7), String(z.lang).padStart(9), (z.sek / z.n).toFixed(0).padStart(9), (z.leben / Math.max(1, z.siege)).toFixed(0).padStart(12));
