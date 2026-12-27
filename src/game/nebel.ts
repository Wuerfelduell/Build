// The fog system around Letzthof (CONCEPT "Fog expansion", MAGIC.md 16-17). Pure rules, no DOM, no Phaser.
//
// - Nebelzungen: from a fog level on, fog creeps onto a place in Letzthof at night (a bed, the well, the Krämer) and
//   blocks it. Only a potion with one effect drives it off. The effect (and its strength) is chosen from what can be
//   brewed right now in this ring with the vessels the keeper owns, so a tongue is always solvable. Each night it
//   stays, the fog rises.
// - Bannzeichen: a ward potion (ward, seal, repel) set at a place keeps tongues away for some nights.
// - The fog border (late game): when three lamps hold the front of the last ring, a path to the Nebelgrenze appears.
//   At its end lies the Nebelkompass. From then on lamps face the fog's own front, which includes the hidden axis.
//   When the border lamps hold for some nights, the fog gives back what it took: the run is won.
// - Merkmale and fragments: landmarks along fog paths per ring, and pages from the previous keeper's notebook.
//
// Numbers in nebel-werte.ts, texts in content/nebel/nebel.json. State lives in RunState.nebel (created on first use,
// so old saves keep working).
import { EFFECTS, brew, stream, vesselById, type EffectId, type Experiment, type Outcome, type World } from "../magic/index.ts";
import { lampNights, lampOK } from "../magic/engine/lamp.ts";
import { experimentSpace } from "../magic/engine/space.ts";
import TEXTE from "../../content/nebel/nebel.json" with { type: "json" };
import { NEBEL } from "./nebel-werte.ts";
import type { Fact } from "./knowledge.ts";
import { kunstKann, seiteMit } from "./kunst.ts";
import { BALANCE } from "./balance.ts";
import { zaehle } from "./statistik.ts";
import { GRENZEN, plus } from "./umstand.ts";
import { SECONDS_PER_MINUTE } from "./clock.ts";
import { tat } from "./gerede.ts";
import { advance, log, type Potion, type RunState } from "./run.ts";

export type OrtId = string; // "beet:0", "beet:1", ..., "brunnen", "kraemer"
/** liegt = lies there (fog +1 a night), zehrt = gnaws (no extra fog, but takes something each night), ruft = calls (fog +2). */
export type ZungenArt = "liegt" | "zehrt" | "ruft";
export type Zunge = { readonly id: number; readonly ort: OrtId; readonly effect: EffectId; readonly potency: number; readonly day: number; readonly art?: ZungenArt };
export type Bann = { readonly ort: OrtId; naechte: number };
export type NebelState = {
  zungen: Zunge[];
  banne: Bann[];
  /** Rings whose fragment of the previous keeper's notebook was found. */
  fragmente: number[];
  /** Landmarks seen ("ring:index"). */
  merkmale: string[];
  /** zu = not yet, offen = path to the border visible, kompass = Nebelkompass found (lamps face the fog's own front). */
  grenze: "zu" | "offen" | "kompass";
  /** The fog's own front the border lamps must hold, and the lamp strength it needs (fixed when the compass is found, always holdable). */
  grenzFront: number[] | null;
  grenzStaerke?: number;
  /** Nights in a row enough lamps held the current ring's front (starts over when a ring opens). */
  ringNaechte?: number;
  /** Nights in a row the border lamps held. */
  grenzeNaechte: number;
  /** Day of the last visit to the fog wall (it gives once a day). */
  wandTag?: number;
  /** The run is won: the fog gave back what it took. */
  erinnert: boolean;
  /** After the win (Seb 2026-12-19: epilogue, then choose): "offen" = epilogue showing, "weiter" = staying in this world. */
  epilog?: "offen" | "weiter";
};

export const T = TEXTE;

export function nebelOf(s: RunState): NebelState {
  const x = s as RunState & { nebel?: NebelState };
  x.nebel ??= { zungen: [], banne: [], fragmente: [], merkmale: [], grenze: "zu", grenzFront: null, grenzeNaechte: 0, erinnert: false };
  return x.nebel;
}

const fill = (t: string, f: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(f[k] ?? `{${k}}`));

// ---------- Places ----------

export function orte(s: RunState): OrtId[] {
  return [...s.beds.map((_, i) => `beet:${i}`), "brunnen", "kraemer", "laterne"];
}
type OrtArt = "beet" | "brunnen" | "kraemer" | "laterne";
const kind = (ort: OrtId) => ort.split(":")[0] as OrtArt;
export function ortName(ort: OrtId): string {
  const [k, n] = ort.split(":");
  return fill(T.zungen.ortName[k as "beet"], { Nr: Number(n ?? 0) + 1 });
}
/** Where the fog lies: "auf Beet 2", "im Brunnen", "an den Laternenpfählen". */
export function ortWo(ort: OrtId): string {
  const [k, n] = ort.split(":");
  return fill(T.zungen.ortWo[k as "beet"], { Nr: Number(n ?? 0) + 1 });
}
const ortTexte = (ort: OrtId) => ({ Ort: ortName(ort), Wo: ortWo(ort) });
export const zungeAn = (s: RunState, ort: OrtId): Zunge | undefined => nebelOf(s).zungen.find((z) => z.ort === ort);
export const gebannt = (s: RunState, ort: OrtId): boolean => nebelOf(s).banne.some((b) => b.ort === ort && b.naechte > 0);
/** Is this place blocked by fog? Then the action there does not work (run.ts asks before gather, plant, harvest, buy). */
export function blockiert(s: RunState, ort: OrtId): string | null {
  return zungeAn(s, ort) ? fill(T.zungen.blockiert, ortTexte(ort)) : null;
}

// ---------- What can be brewed now (the solvability of tongues) ----------

type Reach = { effect: EffectId; potency: number; exp: Experiment };
const reachCache = new Map<string, Reach[]>();
/** Every effect brewable in the current ring with an owned vessel (best potency per effect and recipe). */
export function brewableNow(s: RunState): Reach[] {
  const key = `${s.world.seed}:${s.world.meta.checked ?? 0}:${s.ring}`;
  let all = reachCache.get(key);
  if (!all) {
    const truth: World = { ...s.world, laws: s.world.laws.filter((l) => l.ring <= s.ring) };
    all = experimentSpace(s.world, s.ring).flatMap((e) => {
      const o = brew(truth, e, { ring: s.ring });
      return o.effect && !o.backfire && !e.probe ? [{ effect: o.effect.id, potency: o.effect.potency, exp: e }] : [];
    });
    reachCache.set(key, all);
  }
  return all.filter((r) => s.vessels.includes(r.exp.vessel));
}

/** Enough raw stock right now for this recipe (used when the well is blocked: no gathering until it is free). */
function brewableFromStock(s: RunState, e: Experiment): boolean {
  const need: Record<string, number> = {};
  for (const st of e.steps) need[st.material] = (need[st.material] ?? 0) + st.dose;
  return Object.entries(need).every(([m, n]) => {
    const plant = s.world.materials.find((x) => x.id === m)?.plant;
    return plant || (s.stock[m] ?? 0) >= n;
  });
}

/** The cure for a new tongue at a place: an effect brewable now, preferring ones the keeper already knows. */
export function chooseCure(s: RunState, ort: OrtId, rngKey: string): { effect: EffectId; potency: number } | null {
  const rng = stream(s.seed, rngKey);
  let reach = brewableNow(s);
  if (kind(ort) === "brunnen") reach = reach.filter((r) => brewableFromStock(s, r.exp));
  if (!reach.length) return null;
  const best = new Map<EffectId, number>();
  for (const r of reach) best.set(r.effect, Math.max(best.get(r.effect) ?? 0, r.potency));
  const effects = [...best.keys()].sort();
  const known = effects.filter((e) => s.knownEffects.includes(e));
  const effect = rng.pick(known.length ? known : effects);
  const want = NEBEL.zungeMinStaerke[Math.min(s.ring, NEBEL.zungeMinStaerke.length - 1)] ?? 1;
  return { effect, potency: Math.max(1, Math.min(want, best.get(effect)!)) };
}

// ---------- Night ----------

/**
 * The fog's part of the night (called from resolveNight after the lamps). Ages wards, lets tongues that stayed raise
 * the fog, and maybe sends a new tongue. Returns the extra fog for tonight.
 */
export function nebelNacht(s: RunState, d: number): number {
  const n = nebelOf(s);
  if (n.erinnert) return 0;
  let delta = 0;
  // A tongue that lay long enough lets go: a cure whose ingredients are used up must never lock a place for good
  const haelt = Math.max(1, NEBEL.zungeNaechteMax - (kunstKann(s, "edel") ? BALANCE.kunst.glockeNaechte : 0));
  for (const z of n.zungen.filter((x) => NEBEL.zungeNaechteMax > 0 && d - x.day > haelt)) {
    n.zungen = n.zungen.filter((x) => x !== z);
    log(s, fill(T.zungen.laesstLos, ortTexte(z.ort)), "fog");
  }
  for (const z of n.zungen) delta += zungeNacht(s, z);
  for (const b of n.banne) {
    b.naechte--;
    if (b.naechte <= 0) log(s, fill(T.zungen.bannAus, ortTexte(b.ort)), "fog");
  }
  n.banne = n.banne.filter((b) => b.naechte > 0);
  // A keeper who holds the fog down still meets it: a quiet night brings one tongue now and then, and the border fights back
  const ruhig = s.fog < NEBEL.zungenAbStufe;
  // The shop stays open while the next frame may be the only way on: until ring 3 on quiet nights, and whenever the front has no lamp
  const ladenOffen = (ruhig && s.ring < 3) || !s.lamps.some((l) => l.ring === s.ring);
  if (n.zungen.length < (ruhig ? 1 : NEBEL.zungenMax)) {
    const rng = stream(s.seed, `zunge-${d}`);
    const chance = !ruhig ? NEBEL.zungenChance + (s.fog - NEBEL.zungenAbStufe) * NEBEL.zungenChanceProStufe
      : n.grenze === "kompass" ? NEBEL.zungenChanceGrenze : NEBEL.zungenChanceRuhig[Math.min(s.ring, NEBEL.zungenChanceRuhig.length - 1)] ?? 0;
    const mehr = ruhig ? plus(s, "zungen") : 0;
    if (rng.chance(mehr ? Math.min(GRENZEN.zungenChance, chance + mehr) : Math.min(1, chance))) {
      const frei = orte(s).filter((o) => !zungeAn(s, o) && !(ruhig && (o === "laterne" || o === "brunnen")) && !(ladenOffen && o === "kraemer"));
      // Never block every bed and the well at once: some material must always stay reachable
      const beds = s.beds.length, bedsBlocked = n.zungen.filter((z) => kind(z.ort) === "beet").length;
      const ok = frei.filter((o) => !(kind(o) === "brunnen" && bedsBlocked >= beds - 1) && !(kind(o) === "beet" && zungeAn(s, "brunnen") && bedsBlocked + 1 >= beds));
      const target = ok.length ? rng.pick(ok) : null;
      if (target && gebannt(s, target)) log(s, fill(T.zungen.gebannt, ortTexte(target)), "win");
      else if (target) {
        const cure = chooseCure(s, target, `zunge-heil-${d}`);
        if (cure) {
          const art = rng.pick((NEBEL.zungenArten as readonly ZungenArt[]).filter((a) => !ruhig || a !== "ruft"));
          n.zungen.push({ id: s.nextId++, ort: target, effect: cure.effect, potency: cure.potency, day: d, art });
          const kommt = rng.pick((T.zungen.kommt as Record<OrtArt, string[]>)[kind(target)]);
          log(s, `${fill(kommt, ortTexte(target))} ${T.zungen.art[art]} ${zungenHinweis(cure.effect)}`, "danger");
        }
      }
    }
  }
  return delta;
}

/** One night of a tongue that stayed: its fog, and what a gnawing one takes. */
function zungeNacht(s: RunState, z: Zunge): number {
  const art = z.art ?? "liegt";
  const texte = ortTexte(z.ort);
  if (art === "ruft") { log(s, fill(T.zungen.bleibtRuft, texte), "fog"); return NEBEL.zungeRuftNebel; }
  if (art === "liegt") { log(s, fill(T.zungen.bleibt, texte), "fog"); return NEBEL.zungeNebelProNacht; }
  // zehrt: takes something from its place, no extra fog
  const k = kind(z.ort);
  if (k === "beet") { const b = s.beds[Number(z.ort.split(":")[1])]; if (b?.material) b.planted += NEBEL.zehrtWachstumTage; }
  else if (k === "brunnen") for (const m of Object.keys(s.sources)) s.sources[m] = Math.max(0, (s.sources[m] ?? 0) - NEBEL.zehrtQuelle);
  else if (k === "kraemer") s.coins = Math.min(s.coins, Math.max(0, s.coins - NEBEL.zehrtMuenzen)); // a debt stays as it is
  else if (k === "laterne") for (const l of s.lamps) l.nightsLeft = Math.max(1, l.nightsLeft - NEBEL.zehrtLaterne);
  log(s, fill(T.zungen.zehrt[k], texte), "fog");
  return 0;
}

export function zungenHinweis(effect: EffectId): string {
  return (T.wirkungsHinweis as Record<string, string>)[effect] ?? `Nur was ${EFFECTS[effect].name.toLowerCase()} kann, hilft.`;
}

// ---------- Acting at a place ----------

/** Drive a tongue off with a potion. A wrong potion is not used up (the keeper learns what does not work). */
export function vertreiben(s: RunState, zungeId: number, potionId: number): { ok: boolean; text: string } {
  const n = nebelOf(s);
  const z = n.zungen.find((x) => x.id === zungeId);
  const flasche = s.potions.find((x) => x.id === potionId);
  if (!z || !flasche) return { ok: false, text: "Das geht nicht." };
  const p = seiteMit(flasche, [z.effect], z.potency) ?? flasche;
  advance(s, NEBEL.zungeMinuten * SECONDS_PER_MINUTE, null);
  const texte = ortTexte(z.ort);
  if (p.effect !== z.effect) return { ok: false, text: fill(T.zungen.falsch, texte) };
  s.potions = s.potions.filter((x) => x !== flasche);
  if (p.potency < z.potency) return { ok: false, text: fill(T.zungen.zuSchwach, texte) };
  n.zungen = n.zungen.filter((x) => x !== z);
  s.fog = Math.max(0, s.fog - NEBEL.zungeVertriebenRelief - plus(s, "zungeNebel"));
  s.coins += plus(s, "zungeMuenzen");
  if (!s.knownEffects.includes(z.effect)) s.knownEffects.push(z.effect);
  s.achievements.push("zunge");
  zaehle(s, "tonguesDriven");
  tat(s, null, "vertrieben", ({ beet: "beete", brunnen: "brunnen", kraemer: "kraemer", laterne: "laternen" } as const)[kind(z.ort)], 1);
  zaehle(s, "potionsUsed");
  const text = fill(T.zungen.vertrieben, texte);
  log(s, text, "win");
  return { ok: true, text };
}

/** Set a ward potion at a free place: no tongue comes there for some nights. */
export function bannen(s: RunState, ort: OrtId, potionId: number): { ok: boolean; text: string } {
  const n = nebelOf(s);
  const flasche = s.potions.find((x) => x.id === potionId), p = flasche && (seiteMit(flasche, NEBEL.bannWirkungen) ?? flasche);
  if (!p || !orte(s).includes(ort)) return { ok: false, text: "Das geht nicht." };
  if (zungeAn(s, ort)) return { ok: false, text: fill(T.zungen.blockiert, ortTexte(ort)) };
  if (!p.effect || !NEBEL.bannWirkungen.includes(p.effect)) return { ok: false, text: "Das hält keinen Nebel ab." };
  s.potions = s.potions.filter((x) => x !== flasche);
  advance(s, NEBEL.zungeMinuten * SECONDS_PER_MINUTE, null);
  zaehle(s, "wardsSet");
  zaehle(s, "potionsUsed");
  const naechte = NEBEL.bannNaechteBasis + p.potency * NEBEL.bannNaechteProStaerke;
  const old = n.banne.find((b) => b.ort === ort);
  if (old) old.naechte = Math.max(old.naechte, naechte);
  else n.banne.push({ ort, naechte });
  const text = fill(T.zungen.bannGesetzt, { ...ortTexte(ort), Naechte: naechte });
  log(s, text, "win");
  return { ok: true, text };
}

// ---------- Lamps against a ring's front, and the fog border ----------

/** The front lamps lit now face: the current ring's, or the fog's own after the compass. */
export function lampenRing(s: RunState): number {
  return nebelOf(s).grenze === "kompass" ? 4 : s.ring;
}
export function frontFor(s: RunState, ring: number): readonly number[] {
  if (ring >= 4) return nebelOf(s).grenzFront ?? s.world.fog.fronts[4] ?? [];
  return s.world.fog.fronts[ring] ?? [];
}
/** Does this lamp hold its front tonight? Border lamps need potency grenzeMinStaerke and must also oppose the hidden axis. */
export function lampHoldsTonight(s: RunState, ring: number, fuel: Potion, frame: string, cond: Experiment["cond"]): boolean {
  const r = Math.min(ring, 3);
  const exp: Experiment = { ...fuel.exp, vessel: frame, cond: { ...cond, phase: "night" } };
  const o = brew(s.world, exp, { ring: s.ring });
  return lampOK(o, frontFor(s, ring), ring >= 4 ? (nebelOf(s).grenzStaerke ?? NEBEL.grenzeMinStaerke) - 1 : r, vesselById(frame).capacity);
}

/** How strong this fuel burns in this frame at night: the lamp's own strength, whatever the hour it was brewed at. */
export function lampStaerke(s: RunState, fuel: Potion, frame: string, cond: Experiment["cond"]): number {
  return brew(s.world, { ...fuel.exp, vessel: frame, cond: { ...cond, phase: "night" } }, { ring: s.ring }).effect?.potency ?? 0;
}

/** Why a lamp will not hold tonight, in the keeper's words (null: it holds). Same checks as lampOK, in its order. */
export function lampGrund(s: RunState, ring: number, fuel: Potion, frame: string, cond: Experiment["cond"]): string | null {
  if (lampHoldsTonight(s, ring, fuel, frame, cond)) return null;
  const exp: Experiment = { ...fuel.exp, vessel: frame, cond: { ...cond, phase: "night" } };
  const o = brew(s.world, exp, { ring: s.ring });
  const need = ring >= 4 ? (nebelOf(s).grenzStaerke ?? NEBEL.grenzeMinStaerke) - 1 : Math.min(ring, 3);
  if (o.backfire) return "In diesem Gestell schlägt das Gebräu zurück.";
  if (!o.effect || o.effect.id !== "ward") return "Das ist kein Bann. Nur ein Fläschchen, vor dem der Nebel zurückweicht, kann eine Laterne speisen.";
  if (o.effect.potency < need + 1) return "Ein Bann, aber zu schwach für diesen Ring.";
  if (o.magnitude > vesselById(frame).capacity) return "Zu stark für dieses Gestell. Ein Rahmen, der mehr trägt, könnte gehen.";
  return "Ein Bann, aber er stemmt sich nicht gegen diese Front. Vergleich ihn mit der Beschreibung des Nebels oben.";
}

/** A lamp tells a ward from other brews: the first ward shown at a post teaches its sign (like a working delivery does). */
export function bannErkannt(s: RunState, potions: readonly Potion[]): string | null {
  if (s.knownEffects.includes("ward")) return null;
  const p = potions.find((x) => x.effect === "ward");
  if (!p) return null;
  s.knownEffects.push("ward");
  const text = `Jetzt kennst du das Zeichen „${p.sign ?? "?"}“: Bannen. Davor weicht der Nebel.`;
  log(s, text, "win");
  return text;
}

/** Nights in a row the lamps of a ring must hold before it gives way. */
export const naechteNoetig = (ring: number) => NEBEL.naechteFuerRing[Math.min(ring, NEBEL.naechteFuerRing.length - 1)] ?? 1;
/** Nights in a row the current front has held so far. */
export const ringNaechte = (s: RunState): number => nebelOf(s).ringNaechte ?? 0;

/** Lamps needed to push on from a ring (4 = to win at the border, counted over grenzeNaechte nights). */
export const lampenNoetig = (ring: number, s?: RunState) => (NEBEL.lampenFuerRing[Math.min(ring, NEBEL.lampenFuerRing.length - 1)] ?? 3) + (s ? plus(s, "laternenMehr") : 0);

/**
 * The fog's own front, made holdable (MAGIC.md 16.4). Candidates from hardest to easiest: the generator's late front,
 * the last ring's front plus the hidden axis, then the hidden axis alone (3, 2, 1). For each, the highest lamp
 * strength (grenzeMinStaerke down to 1) at which some fuel brewable with every ring's materials holds it on every
 * night. The hidden axis is always part of it: that is what the compass is for. Null if no ward can face it at all.
 */
export function grenzFront(world: World): { front: number[]; potency: number } | null {
  const truth: World = { ...world, laws: world.laws.filter((l) => l.ring <= 3) };
  const nights = lampNights(world, 3);
  const fogAxis = world.fog.axis;
  const fuels = experimentSpace(world, 3).flatMap((e) => {
    if (e.cond.phase !== "night" || e.probe) return [];
    const o = brew(truth, { ...e, cond: { ...e.cond, weather: "clear", moon: "new" } }, { ring: 3 });
    return o.effect?.id === "ward" && !o.backfire && o.essence[fogAxis] !== 0 ? [{ e, potency: o.effect.potency }] : [];
  });
  const holds = (f: readonly number[], potency: number) => fuels.some((x) => x.potency >= potency && lampHoldsAt(truth, x.e, f, potency, nights));
  const zero = () => new Array<number>(world.axes.length).fill(0);
  const candidates: number[][] = [];
  const late = world.fog.fronts[4];
  if (late && late[fogAxis] !== 0) candidates.push([...late]);
  const last = world.fog.fronts[3] ?? zero();
  for (const mag of [2, 1]) for (const sign of [1, -1]) { const f = [...last]; f[fogAxis] = sign * mag; candidates.push(f); }
  for (const mag of [3, 2, 1]) for (const sign of [1, -1]) { const f = zero(); f[fogAxis] = sign * mag; candidates.push(f); }
  for (const f of candidates) for (let p = NEBEL.grenzeMinStaerke; p >= 1; p--) if (holds(f, p)) return { front: f, potency: p };
  return null;
}
/** Does this fuel hold front f with at least this potency on every night (every ring's laws, its own vessel as frame)? */
function lampHoldsAt(truth: World, e: Experiment, f: readonly number[], potency: number, nights: ReturnType<typeof lampNights>): boolean {
  const cap = vesselById(e.vessel).capacity;
  return nights.every((cond) => lampOK(brew(truth, { ...e, cond }, { ring: 3 }) as Outcome, f, potency - 1, cap));
}

/** Called when enough lamps hold on the last ring: the path to the border appears (once). */
export function grenzeRuft(s: RunState): void {
  const n = nebelOf(s);
  if (n.grenze !== "zu") return;
  n.grenze = "offen";
  log(s, T.grenze.ruf, "fog");
}

/** At the end of the border path: the Nebelkompass. Lamps now face the fog's own front. */
export function kompassFinden(s: RunState): string {
  const n = nebelOf(s);
  if (n.grenze === "kompass") return nebelwand(s);
  n.grenze = "kompass";
  const gf = grenzFront(s.world);
  n.grenzFront = gf?.front ?? null;
  n.grenzStaerke = gf?.potency ?? NEBEL.grenzeMinStaerke;
  s.fog = Math.max(0, s.fog - NEBEL.kompassRelief);
  s.achievements.push("kompass");
  log(s, T.grenze.ziel, "voice");
  log(s, `${T.grenze.kompass} ${T.grenze.laterneNoetig}`, "win");
  return `${T.grenze.ziel} ${T.grenze.kompass}`;
}

/**
 * Back at the border after the compass: the fog wall gives up things it touched (MAGIC.md 16.4, the fog as a
 * material). Fogtouched materials of the open rings, strongest first, once a day. They make border fuel easier.
 */
export function nebelwand(s: RunState): string {
  const n = nebelOf(s);
  const heute = Math.floor(s.time / BALANCE.daySeconds);
  if (n.wandTag === heute) return T.grenze.wandLeer;
  const fa = s.world.fog.axis;
  // The wall gives first what pushes it back: fogtouched things whose fog sign opposes the border front (else any)
  const want = -Math.sign(n.grenzFront?.[fa] ?? 0);
  const all = s.world.materials.filter((m) => m.ring <= s.ring && m.vec[fa] !== 0);
  const helps = want ? all.filter((m) => Math.sign(m.vec[fa]!) === want) : [];
  const touched = (helps.length ? helps : all).sort((a, b) => Math.abs(b.vec[fa]!) - Math.abs(a.vec[fa]!) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (!touched.length) return T.grenze.wandLeer;
  n.wandTag = heute;
  const rng = stream(s.seed, `nebelwand-${heute}`);
  const pick = rng.shuffle(touched.slice(0, 4)).slice(0, NEBEL.wandSorten);
  for (const m of pick) s.stock[m.id] = (s.stock[m.id] ?? 0) + NEBEL.wandMenge;
  const text = fill(T.grenze.wand, { Dinge: pick.map((m) => `${m.name} (${NEBEL.wandMenge})`).join(", ") });
  log(s, text, "voice");
  return text;
}

/** The border lamps' night: count nights in a row they held; enough of them wins the run. */
export function grenzeNacht(s: RunState, working: number): void {
  const n = nebelOf(s);
  if (n.grenze !== "kompass" || n.erinnert) return;
  if (working >= lampenNoetig(4, s)) {
    n.grenzeNaechte++;
    if (n.grenzeNaechte >= NEBEL.grenzeNaechte) {
      n.erinnert = true;
      n.epilog = "offen";
      n.zungen = [];
      s.fog = 0;
      s.achievements.push("erinnert");
      log(s, T.grenze.sieg, "win");
    } else log(s, `${T.grenze.haelt} Nacht ${n.grenzeNaechte} von ${NEBEL.grenzeNaechte} in Folge.`, "win");
  } else {
    if (n.grenzeNaechte > 0) log(s, `An der Grenze hielten nur ${working} von ${lampenNoetig(4, s)} Laternen. Die Reihe beginnt von vorn.`, "danger");
    n.grenzeNaechte = 0;
  }
}

/** After the win the fog stays quiet: it no longer creeps in (resolveNight keeps only what pushes it back). */
export const nebelRuhig = (s: RunState): boolean => nebelOf(s).erinnert;

/** The epilogue after the win: the text and a short look back at the run. */
export function epilog(s: RunState): { titel: string; text: string; rueckblick: string[] } {
  const n = nebelOf(s);
  const tage = Math.floor(s.time / BALANCE.daySeconds) + 1;
  return {
    titel: T.epilog.titel,
    text: T.epilog.text,
    rueckblick: [
      fill(T.epilog.tage, { Tage: tage }),
      fill(T.epilog.kodex, { Gesetze: s.codex.length }),
      fill(T.epilog.seiten, { Seiten: n.fragmente.length, Von: T.fragmente.length }),
      fill(T.epilog.leute, { Verloren: s.villagers.filter((v) => v.lost).length }),
    ],
  };
}

/** The keeper stays in this world after the epilogue: the fog stays quiet, everything else goes on. */
export function weiterspielen(s: RunState): void {
  const n = nebelOf(s);
  if (!n.erinnert) return;
  n.epilog = "weiter";
  log(s, T.epilog.weiter, "win");
}

/** What the compass shows: the hidden fog component of a brew (null before the compass). */
export function kompassWert(s: RunState, exp: Experiment): number | null {
  if (nebelOf(s).grenze !== "kompass") return null;
  return brew(s.world, exp, { ring: s.ring }).essence[s.world.fog.axis] ?? 0;
}

/** The compass reading in words, like the other instruments (exact number after the words). */
export function kompassText(wert: number): string {
  const t = T.kompass;
  if (wert === 0) return t.ruhig;
  const stark = Math.abs(wert) >= 2 ? t.stark : t.schwach;
  return `${fill(wert > 0 ? t.hin : t.weg, { Staerke: stark })} (${wert > 0 ? "+" : ""}${wert})`;
}

/**
 * Is this fact an Anomalie (MAGIC.md 16.2)? The world's laws never read the hidden axis, but the fog does: on a night
 * of dense fog (or with a strongly fogtouched brew, |value| >= anomalieStark, in any weather) a brew that carries a fog
 * component shows a sign that no law explains. So an attentive keeper sees the pattern: it is always when the fog is
 * thick, or with things from the edge. The sign is not part of the observation the notebook reasons with, so it never
 * contradicts a theory.
 */
export function istAnomalie(s: RunState, f: Fact): boolean {
  const v = brew(s.world, f.exp, { ring: s.ring }).essence[s.world.fog.axis] ?? 0;
  if (v === 0) return false;
  return f.exp.cond.fog !== "thin" || Math.abs(v) >= NEBEL.anomalieStark;
}

/** The sign an anomaly shows, by the direction of the hidden value; which sign goes with which direction is per world. */
export function anomalieZeichen(s: RunState, wert: number): string {
  const list = T.kompass.zeichen;
  const i = stream(s.seed, "anomalie-zeichen").int(0, list.length - 1);
  const pair = list[i]!;
  return wert > 0 ? pair[0]! : pair[1]!;
}

export type AnomalieInfo = { readonly factId: number; readonly wert: number | null; readonly text: string };
/** The notebook's red margin note for a fact, or null. After the compass it explains itself with the hidden value. */
export function anomalie(s: RunState, f: Fact): AnomalieInfo | null {
  if (!istAnomalie(s, f)) return null;
  const wert = kompassWert(s, f.exp);
  const zeichen = anomalieZeichen(s, brew(s.world, f.exp, { ring: s.ring }).essence[s.world.fog.axis] ?? 0);
  return { factId: f.id, wert, text: wert === null ? `${zeichen} ${T.kompass.passtNicht}` : `${zeichen} ${fill(T.kompass.erklaert, { Lesung: kompassText(wert) })}` };
}

/** Every Anomalie in the notebook (newest last). */
export function anomalien(s: RunState): AnomalieInfo[] {
  return s.facts.flatMap((f) => { const a = anomalie(s, f); return a ? [a] : []; });
}

// ---------- Fog paths: landmarks and fragments ----------

export const ringName = (ring: number) => T.ringe[Math.min(ring, T.ringe.length - 1)]!.name;
export const ringOeffnet = (ring: number) => T.ringe[Math.min(ring, T.ringe.length - 1)]!.oeffnet;

/** The landmark a path of this ring shows (seeded per journey). */
export function merkmalFuer(seed: string, ring: number): { index: number; name: string; text: string } {
  const list = T.ringe[Math.min(ring, T.ringe.length - 1)]!.merkmale;
  const index = stream(seed, `merkmal-${ring}`).int(0, list.length - 1);
  return { index, ...list[index]! };
}

/** The landmarks a path shows: one, or two different ones on the border path. */
export function merkmaleFuer(seed: string, ring: number): { index: number; name: string; text: string }[] {
  const first = merkmalFuer(seed, ring);
  if (ring < 4) return [first];
  const list = T.ringe[Math.min(ring, T.ringe.length - 1)]!.merkmale;
  const i2 = (first.index + 1 + stream(seed, `merkmal2-${ring}`).int(0, list.length - 2)) % list.length;
  return [first, { index: i2, ...list[i2]! }];
}

/** Stepping up to a landmark on a path: its text, and the first time in a ring the previous keeper's page. */
export function merkmalSehen(s: RunState, ring: number, index: number): string {
  const n = nebelOf(s);
  const r = Math.min(ring, T.ringe.length - 1);
  const m = T.ringe[r]!.merkmale[index];
  if (!m) return "";
  const key = `${r}:${index}`;
  const parts = [m.text];
  if (!n.merkmale.includes(key)) n.merkmale.push(key);
  const frag = T.fragmente.find((f) => f.ring === Math.min(r, 3));
  if (frag && !n.fragmente.includes(frag.ring)) {
    n.fragmente.push(frag.ring);
    parts.push(`Unter einem Stein liegt eine Seite aus einem alten Notizbuch: ${frag.text}`);
    s.achievements.push("fragment");
  }
  const text = parts.join(" ");
  log(s, text, "voice");
  return text;
}

/** Fog at night in a tongue's hint. Used by tests and the UI to show what is open at a place. */
export function ortStatus(s: RunState, ort: OrtId): { zunge: Zunge | null; hinweis: string | null; bann: number } {
  const z = zungeAn(s, ort) ?? null;
  return { zunge: z, hinweis: z ? zungenHinweis(z.effect) : null, bann: nebelOf(s).banne.find((b) => b.ort === ort)?.naechte ?? 0 };
}

