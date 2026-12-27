// The Kampfplatz (arena.html, only with npm run dev): any creature of the bestiary in the real fight window, without a
// run around it. ?art=hohle&ring=0&welt=LOESBAR-0&flaschen=4&gestalt=1&absicht=wueten starts one directly.
import { generateCheckedWorld, solveRing } from "../src/magic/solver/identify.ts";
import type { World } from "../src/magic/index.ts";
import { NIGHT, reachableWeapons, resolveHit, rollBoss, rollCreature, spoils, startFight, type Creature, type Fight } from "../src/combat/fight.ts";
import { BESTIARY, kindById, type Behaviour } from "../src/combat/wesen.ts";
import { KAMPF } from "../src/combat/werte.ts";
import { runFightUi } from "../src/ui/kampf.ts";
import "../src/ui/werkstatt-ui.css";
import "../src/ui/grimoire.css";
import "../src/ui/entdeckung.css";
import "../src/ui/kampf-zuege.css";
import "../src/ui/einfuehrung.css";
import "../src/ui/raster.ts";

const frage = new URLSearchParams(location.search);
const welt = frage.get("welt") ?? "LOESBAR-0";
const platz = document.getElementById("platz")!;
const welten: World[] = [];
function weltFuer(ring: number): World {
  const r = Math.min(ring, 3);
  for (let i = welten.length; i <= r; i++) welten.push(i ? solveRing(welten[i - 1]!, i).world : generateCheckedWorld(welt).world);
  return welten[r]!;
}

function wesen(id: string, ring: number): Creature {
  const w = weltFuer(ring);
  if (kindById(id)?.boss) return rollBoss(w, ring, NIGHT)!;
  for (let i = 0; i < 4000; i++) { const c = rollCreature(w, ring, `platz${i}`, NIGHT); if (c.id === id && !c.trait) return c; }
  throw new Error(`${id} kommt in Ring ${ring} nicht vor`);
}

/** Bottles a keeper might carry: two that fit, the rest at random. */
function tasche(w: World, ring: number, c: Creature, n: number) {
  const alle = reachableWeapons(w, Math.min(3, ring));
  const wert = (D: readonly number[]) => { const r = resolveHit(w, ring, D, c.C); return r.damage - r.heal; };
  const gut = [...alle].sort((a, b) => wert(b.D) - wert(a.D)).slice(0, Math.ceil(alle.length * 0.2));
  return Array.from({ length: n }, (_, i) => {
    const l = i < 2 ? gut : alle, x = l[Math.floor(((i * 7919 + 13) % 101) / 101 * l.length)]!;
    return { id: i + 1, name: `${x.form} ${i + 1}`, form: x.form, exp: x.exp, effect: x.effect?.id ?? null, known: true };
  });
}

function kampf(id: string, ring: number) {
  const w = weltFuer(ring), c = wesen(id, ring);
  const f = startFight(w, ring, c, Number(frage.get("leben") ?? KAMPF.keeperHp), frage.get("saat") ?? `${id}:${ring}`);
  // For looking at one thing: a later form, a certain move
  const g = Number(frage.get("gestalt") ?? 0);
  if (g) { f.creature.phase = g; f.creature.hp = Math.round(c.phases[g]!.at * c.hpMax); }
  if (frage.get("absicht")) f.creature.intent = frage.get("absicht") as Behaviour;
  (window as unknown as { platz: Fight }).platz = f;
  platz.hidden = true;
  runFightUi(f, tasche(w, ring, c, Number(frage.get("flaschen") ?? 4)), () => { platz.hidden = false; }, (d) => (d.outcome === "won" ? spoils(w, d.creature, "platz", d.startC).map(([m, n]) => `${n} × ${w.materials.find((x) => x.id === m)?.name ?? m}`) : []));
}

platz.style.cssText = "position:fixed;inset:0;overflow:auto;padding:16px;display:grid;gap:6px;align-content:start;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))";
for (const k of BESTIARY) for (let r = k.rings[0]; r <= k.rings[1]; r++) {
  const b = document.createElement("button");
  b.textContent = `Ring ${r}: ${k.name}${k.boss ? " (Boss)" : ""}`;
  b.onclick = () => kampf(k.id, r);
  platz.append(b);
}
const art = frage.get("art");
if (art) kampf(art, Number(frage.get("ring") ?? kindById(art)!.rings[0]));
