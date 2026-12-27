// What a missed request leaves behind when its text says so: someone is injured (ifIgnored.hurt) or loses their house
// (ifIgnored.house). Mild on purpose: both mend by themselves, helping only makes it quicker and earns trust.
// Nothing here touches the fog, the lamps or the stock, so no run can get stuck on it. Switch and numbers: BALANCE.folgen.
// Texts: content/dorf/gespraeche.json "_folgen".
import { plus } from "./umstand.ts";
import { redet } from "./gerede-werte.ts";
import TEXTE from "../../content/dorf/gespraeche.json" with { type: "json" };
import type { Request, Villager } from "../dorf/schema.ts";
import { stream } from "../magic/index.ts";
import { BALANCE } from "./balance.ts";
import type { GameContent } from "./content.ts";
import type { Antwort, Thema } from "./gespraech.ts";
import { day, log, villagerOf, type ActiveRequest, type RunState, type VillagerState } from "./run.ts";

const F = BALANCE.folgen;
type Schluessel = "verletzt" | "obdachlos" | "gesund" | "nachbarn" | "vonSelbst" | "gepflegt" | "geheilt" | "gebaut" | "fertig";
const T = (TEXTE as unknown as { _folgen: Record<Schluessel, string[]> })._folgen;
const vorname = (name: string) => name.split(" ")[0]!;
const satz = (s: RunState, id: string, k: Schluessel): string => stream(s.seed, `folge-${k}-${id}-${day(s)}`).pick(T[k]);
const mit = (text: string, name: string, stufe = 0) => text.replaceAll("{Name}", vorname(name)).replaceAll("{Stufe}", `${stufe} von ${F.bauStufen} Teilen`);
const vertrauen = (vs: VillagerState, n: number) => { vs.trust = Math.min(100, vs.trust + n); };

export const ruht = (s: RunState, id: string): boolean => !!s.villagers.find((x) => x.id === id)?.wunde;

/** Coins a request pays now: less while the person has no roof. Other rewards stay as they are. */
export const lohnVon = (vs: VillagerState | undefined, r: Request, s?: RunState): number => {
  const mal = (vs?.bau ? F.ohneDachLohn : 1) * (1 + (s ? plus(s, "lohn") + redet(s, "flaschen", "lohn") : 0));
  return mal !== 1 && r.reward.kind === "coin" ? Math.max(1, Math.ceil(r.reward.amount * mal)) : r.reward.amount;
};
/** The request as it would be paid now, for the card in the book. */
export const lohnAnliegen = (s: RunState, ar: ActiveRequest, r: Request): Request =>
  ({ ...r, reward: { ...r.reward, amount: lohnVon(s.villagers.find((x) => x.id === ar.villager), r, s) } });

/** Applies what a missed request did to people. Returns one plain line each for the morning report. */
export function folgen(s: RunState, c: GameContent, r: Request): string[] {
  if (!F.an) return [];
  const out: string[] = [];
  const treffen = (ids: readonly string[] | undefined, k: "verletzt" | "obdachlos", tu: (vs: VillagerState) => boolean) => {
    for (const id of ids ?? []) {
      const vs = s.villagers.find((x) => x.id === id), v = villagerOf(c, id);
      if (vs && v && !vs.lost && tu(vs)) out.push(mit(satz(s, id, k), v.name));
    }
  };
  treffen(r.ifIgnored.hurt, "verletzt", (vs) => { vs.wunde = { bis: day(s) + F.wundeNaechte }; return true; });
  treffen(r.ifIgnored.house, "obdachlos", (vs) => { if (vs.bau) return false; vs.bau = { stufe: 0, nachbarn: day(s) + F.nachbarnAlle }; return true; });
  return out;
}

/** At dawn: wounds close, the neighbours put up the next part of a house. */
export function folgenNacht(s: RunState, c: GameContent): void {
  for (const vs of s.villagers) {
    if (!F.an) { delete vs.wunde; delete vs.bau; continue; }
    const name = villagerOf(c, vs.id)?.name ?? "Jemand";
    if (vs.wunde && vs.wunde.bis <= day(s)) {
      delete vs.wunde;
      if (!vs.lost) log(s, mit(satz(s, vs.id, "gesund"), name), "voice");
    }
    if (vs.bau && vs.bau.nachbarn <= day(s)) {
      vs.bau.stufe++;
      vs.bau.nachbarn = day(s) + F.nachbarnAlle;
      const fertig = vs.bau.stufe >= F.bauStufen;
      if (!vs.lost) log(s, mit(satz(s, vs.id, fertig ? "vonSelbst" : "nachbarn"), name, vs.bau.stufe), "voice");
      if (fertig) delete vs.bau;
    }
  }
}

const heiltrank = (s: RunState) => s.potions.filter((p) => (p.effect === "mend" || p.zweit?.effect === "mend") && s.knownEffects.includes("mend")).sort((a, b) => a.potency - b.potency)[0];
const bauOffen = (s: RunState, vs: VillagerState) => !!vs.bau && vs.bau.geholfen !== day(s);

/** Can the keeper do something for them right now (the mark over their head)? */
export const brauchtHilfe = (s: RunState, vs: VillagerState): boolean =>
  (!!vs.wunde && (s.coins >= F.pflegeMuenzen || !!heiltrank(s))) || (bauOffen(s, vs) && s.coins >= F.bauMuenzen);

/** The topics in a talk that help them. */
export function hilfeThemen(s: RunState, vs: VillagerState): Thema[] {
  const t: Thema[] = [];
  const zuArm = (n: number) => `Dafür brauchst du ${n} Münzen.`;
  if (vs.wunde) {
    const p = heiltrank(s);
    if (p) t.push({ id: "hilfe:trank", label: `Mit einem heilenden Fläschchen versorgen (${p.name})`, offen: true });
    const ok = s.coins >= F.pflegeMuenzen;
    t.push({ id: "hilfe:pflege", label: `Verband und Suppe bringen (${F.pflegeMuenzen} Münzen)`, offen: ok, ...(ok ? {} : { warum: zuArm(F.pflegeMuenzen) }) });
  }
  if (vs.bau) {
    const heute = !bauOffen(s, vs), ok = !heute && s.coins >= F.bauMuenzen;
    t.push({ id: "hilfe:bau", label: `Am Haus mitbauen (${F.bauMuenzen} Münzen, ${vs.bau.stufe}/${F.bauStufen})`, offen: ok, ...(ok ? {} : { warum: heute ? "Für heute ist genug gebaut." : zuArm(F.bauMuenzen) }) });
  }
  return t;
}

/** The keeper helps (topics of hilfeThemen, already checked as open). */
export function helfen(s: RunState, v: Villager, vs: VillagerState, themaId: string): Antwort {
  const sagen = (k: Schluessel, plus: number, stufe = 0): Antwort => {
    vertrauen(vs, plus);
    const text = mit(satz(s, vs.id, k), v.name, stufe);
    log(s, `${text} (Vertrauen +${plus})`, "win");
    return { zeilen: [text], kind: "win" };
  };
  if (themaId === "hilfe:bau" && vs.bau) {
    s.coins -= F.bauMuenzen;
    vs.bau.stufe++;
    vs.bau.geholfen = day(s);
    const stufe = vs.bau.stufe;
    if (stufe < F.bauStufen) return sagen("gebaut", F.bauVertrauen, stufe);
    delete vs.bau;
    return sagen("fertig", F.fertigVertrauen);
  }
  const p = themaId === "hilfe:trank" ? heiltrank(s) : undefined;
  if (p) s.potions = s.potions.filter((x) => x !== p);
  else s.coins -= F.pflegeMuenzen;
  delete vs.wunde;
  return p ? sagen("geheilt", F.heilVertrauen) : sagen("gepflegt", F.pflegeVertrauen);
}

/** Lines for the book of people. */
export function notText(s: RunState, vs: VillagerState): string[] {
  const n = vs.wunde ? vs.wunde.bis - day(s) : 0;
  return [
    ...(vs.wunde ? [`Verletzt. Bringt keine Anliegen, noch ${n === 1 ? "eine Nacht" : `${n} Nächte`}. Ein Besuch mit Verband hilft sofort.`] : []),
    ...(vs.bau ? [`Ohne Dach. Zahlt nur einen Teil, bis das Haus wieder steht (${vs.bau.stufe} von ${F.bauStufen} Teilen). Im Gespräch kannst du mitbauen.`] : []),
  ];
}
