// Talking to the people of Letzthof (Gespräch): what you can ask someone, what they tell you, and what trust buys.
// Pure rules on the run state, no DOM. The UI (src/ui/gespraech.ts) shows the topics and the answers.
//
// The loop: talk a little every day (trust grows slowly), help them (trust grows fast, run.ts deliver), watch what
// they do at which hour (routine `reveals`: a trace), and once they trust you enough they tell you what they hide.
// Every secret stays reachable in every world: none of this depends on the magic, only on talking and time.
// Nothing here gates a request, so solvability (npm run loesbar / anliegen) is untouched.
import { nebensachen } from "./einfuehrung.ts";
import { helfen, hilfeThemen, notText } from "./folgen.ts";
import TEXTE from "../../content/dorf/gespraeche.json" with { type: "json" };
import { describeLaw, stream, type Phase } from "../magic/index.ts";
import type { TimeOfDay } from "../dorf/vocab.ts";
import { whereAt } from "../dorf/routine.ts";
import { geruecht, stimmte, type Hinweis } from "./geruechte.ts";
import { geredeZuruf } from "./gerede.ts";
import { mitGerede, redet, stufe } from "./gerede-werte.ts";
import { zaehle } from "./statistik.ts";
import { talkTrustExtra } from "./ausbau.ts";
import { BALANCE } from "./balance.ts";
import { blattGeben, blattVon, lesbar, seiteText } from "./geschichte.ts";
import type { GameContent, Villager } from "./content.ts";
import { day, log, matName, phase, speak, type RunState, type VillagerState } from "./run.ts";

type Texte = { thema: string; beichte: string; abwehr: string; erzaehlt: Record<string, string>; abschluss?: string; blatt?: string; gabe?: string };
const texteOf = (id: string): Texte | undefined => (TEXTE as unknown as Record<string, Texte>)[id];

/** What the keeper knows about one person (s.leute[villagerId]). */
export type LeuteStand = {
  /** Day of the last talk, and which topics were used that day. */
  tag?: number;
  heute?: string[];
  /** Gossip heard: "bond:<to>" and teasers "ahnung:<villager>#<secret>". */
  gehoert?: string[];
  /** Their standing lie was heard, and it was confessed. */
  luege?: boolean;
  beichte?: boolean;
  /** Traces seen at the right hour: secret ids of this person. */
  spuren?: string[];
  /** Trust gifts already given (thresholds). */
  gaben?: number[];
  /** Their whole story is told (all secrets known, the lie confessed): the closing scene was shown. */
  ganz?: boolean;
  /** Hints about the magic this person gave (geruechte.ts). */
  hinweise?: Hinweis[];
  /** Sample lines said (indices), so "Wie geht's" does not repeat; `saetze`: how many from the first on (older saves). */
  gesagt?: number[];
  saetze?: number;
  /** Day the keeper woke them at the fog edge. */
  geweckt?: number;
};

export const G = BALANCE.leute;

export const stand = (s: RunState, id: string): LeuteStand => ((s.leute ??= {})[id] ??= {});
const known = (s: RunState, villager: string, secret: string) => (s.secretsKnown ?? []).includes(`${villager}#${secret}`);
const first = (name: string) => name.split(" ")[0]!;
const vsOf = (s: RunState, id: string) => s.villagers.find((x) => x.id === id);
const PHASE_TO_TIME: Record<string, TimeOfDay> = { dawn: "dawn", day: "day", dusk: "dusk", night: "night" };

export function vertrauenWort(trust: number): string {
  if (trust < -30) return "feindselig";
  if (trust < 0) return "misstrauisch";
  if (trust < G.stufen[0]!) return "zurückhaltend";
  if (trust < G.stufen[1]!) return "freundlich";
  if (trust < G.stufen[2]!) return "vertraut dir";
  return "würde für dich lügen";
}

/** The word for the trust a step needs ("ab „vertraut dir“"). */
export const braucht = (trust: number) => `ab „${vertrauenWort(trust)}“`;

function addTrust(vs: VillagerState, n: number, cap = 100) {
  if (n > 0) vs.trust = Math.max(vs.trust, Math.min(cap, vs.trust + n));
  else vs.trust = Math.max(-100, vs.trust + n);
}

/** A secret the keeper learns in a talk (same store and log line as story requests). */
export function lerneGeheimnis(s: RunState, c: GameContent, villager: string, secret: string): string | null {
  const key = `${villager}#${secret}`;
  if ((s.secretsKnown ??= []).includes(key)) return null;
  const v = c.villagers.find((x) => x.id === villager);
  const sec = v?.secrets.find((x) => x.id === secret);
  if (!v || !sec) return null;
  s.secretsKnown.push(key);
  log(s, `Jetzt weißt du es, über ${v.name}: ${sec.text}`, "voice");
  s.achievements.push("geheimnis");
  pruefeFaeden(s, c);
  return `Jetzt weißt du es, über ${v.name}: ${sec.text}`;
}

/** Secrets of others this person knows (content `knownBy`), of people living here, not yet known to the keeper. */
function weissVon(s: RunState, c: GameContent, v: Villager) {
  const here = new Set(s.villagers.map((x) => x.id));
  return c.villagers.filter((o) => here.has(o.id)).flatMap((o) => o.secrets.filter((x) => x.knownBy.includes(v.id) && !known(s, o.id, x.id)).map((x) => ({ owner: o, secret: x })));
}

/** Bonds to people who live here (the forgotten are left out: nobody remembers them). */
function bande(s: RunState, c: GameContent, v: Villager) {
  return [...v.bonds].filter((b) => { const o = vsOf(s, b.to); return o && !o.lost && c.villagers.some((x) => x.id === b.to); }).sort((a, b) => a.strength - b.strength);
}
/** What they say about someone (content `bonds[].note`, in their own words). */
const ueber = (name: string, note: string) => `Über ${name}: „${note.replaceAll("„", "‚").replaceAll("“", "‘")}“`;
const bandAb = (strength: number) => G.tratschAb[Math.max(0, Math.min(G.tratschAb.length - 1, strength - 1))]!;

/** A routine step that gives something away right now (and the keeper has not seen it yet / not learned it). */
export function verdaechtig(s: RunState, v: Villager): { secret: string; does: string } | null {
  const st = whereAt(v, PHASE_TO_TIME[phase(s)]!);
  if (!st.reveals || known(s, v.id, st.reveals) || (stand(s, v.id).spuren ?? []).includes(st.reveals)) return null;
  return { secret: st.reveals, does: st.does };
}

/** The greeting's feeling follows trust (and the night): the text bank's greeting cells by feeling. */
export function grussGefuehl(s: RunState, v: Villager, trust: number): import("../dorf/vocab.ts").Feeling {
  if (phase(s) === "night") return v.fog === "drawn" || v.temperament === "mad" ? "madness" : "fear";
  if (trust < -30) return "anger";
  if (trust < 0) return v.temperament === "cold" ? "indifference" : "distrust";
  if (trust < G.stufen[0]!) return v.temperament === "cold" || v.temperament === "hard" ? "indifference" : "distrust";
  if (trust < G.stufen[1]!) return "hope";
  return "gratitude";
}

/** What someone says when the keeper comes to them. */
export function gruss(s: RunState, c: GameContent, villagerId: string): string | null {
  const v = c.villagers.find((x) => x.id === villagerId);
  const vs = vsOf(s, villagerId);
  if (!v || !vs) return null;
  if (gerufen(s, villagerId)) return null;
  return speak(s, c, v, "greeting", {}, "*", false, grussGefuehl(s, v, vs.trust));
}

const ORT: Record<string, string> = {
  haus: "irgendwo im Haus", werkstatt: "vor deiner Werkstatt", brunnen: "am Brunnen", kapelle: "bei der Kapelle", kraemer: "bei der Krämerin",
  schaenke: "in der Schänke", beet: "bei den Beeten", tor: "am Tor", rand: "draußen am Nebelrand", schmiede: "in der Schmiede",
  backstube: "in der Backstube", friedhof: "auf dem Friedhof", unterwegs: "irgendwo unterwegs",
};

/** Knocking at the door of someone who is out: where their routine has them now. */
export function nichtDaheim(s: RunState, v: Villager): string {
  if (gerufen(s, v.id)) return `Die Tür steht offen, das Bett ist kalt. ${first(v.name)} ist draußen am Nebelrand, bei den Laternen.`;
  const st = whereAt(v, PHASE_TO_TIME[phase(s)]!);
  return `Niemand macht auf. ${first(v.name)} ist um diese Zeit ${ORT[st.at] ?? "unterwegs"}.${st.reveals ? " Was dort geschieht, musst du selbst sehen." : st.does ? ` Man sagt: ${st.does}` : ""}`;
}

export type Thema = { readonly id: string; readonly label: string; readonly offen: boolean; readonly warum?: string };

const TUT: Record<string, string> = {
  "Die Lüge vorhalten": "Du hältst die Lüge vor.",
  "Ein Fläschchen ohne Zeichen schenken": "Du schenkst ein Fläschchen ohne Zeichen.",
  "Ambros bei seinem Taufnamen nennen": "Du nennst Ambros bei seinem Taufnamen.",
  "Um das Siegel bitten": "Du bittest um das Siegel.",
  "Im Schankbuch lesen": "Du liest im Schankbuch.",
};
/** A chosen topic as it stands in the talk: a question as said, anything else as what the keeper does. */
export function duSagst(label: string): string {
  if (label.endsWith("?")) return `Du: ${label}`;
  const nach = /^Nach (.+) fragen$/.exec(label), frage = /^Fragen, (.+)$/.exec(label), weck = /^(.+) wecken$/.exec(label);
  if (nach) return `Du fragst nach ${nach[1]}.`;
  if (frage) return `Du fragst, ${frage[1]}.`;
  if (weck) return `Du weckst ${weck[1]}.`;
  return TUT[label] ?? `(${label})`;
}

function neuerTag(s: RunState, st: LeuteStand) {
  if (st.tag !== day(s)) { st.tag = day(s); st.heute = []; }
}

/** What the keeper can say to this person now. Closed topics carry the reason (shown greyed out). */
export function themen(s: RunState, c: GameContent, villagerId: string): Thema[] {
  const v = c.villagers.find((x) => x.id === villagerId);
  const vs = vsOf(s, villagerId);
  if (!v || !vs || vs.lost) return [];
  const st = stand(s, villagerId);
  neuerTag(s, st);
  const used = (id: string) => (st.heute ?? []).includes(id);
  const t: Thema[] = [];
  // Called by the fog tonight: first wake them, nothing else matters
  if (gerufen(s, villagerId)) return [{ id: "wecken", label: `${first(v.name)} wecken`, offen: true }];
  t.push(...hilfeThemen(s, vs));
  t.push({ id: "befinden", label: "Wie geht's dir?", offen: !used("befinden"), ...(used("befinden") ? { warum: "Heute schon gefragt." } : {}) });
  t.push({ id: "tratsch", label: "Was erzählt man sich?", offen: !used("tratsch"), ...(used("tratsch") ? { warum: "Für heute ist alles erzählt." } : {}) });
  {
    // Full fear: nobody speaks of the old master (gerede.ts)
    const ok = vs.trust >= G.meisterAb, angst = stufe(s, "meister") === -2;
    t.push({ id: "meister", label: "Nach dem alten Meister fragen", offen: ok && !angst && !used("meister"), ...(angst ? { warum: "Über den redet hier gerade keiner. Man hat Angst." } : !ok ? { warum: `Erzählt ${braucht(G.meisterAb)}.` } : used("meister") ? { warum: "Heute nicht mehr." } : {}) });
  }
  // A page of the old master this person kept (content/geschichte/seiten.json, fund bewohner:<slug>)
  if (blattVon(s, v.id)) {
    const ok = vs.trust >= BALANCE.geschichte.blattAb;
    t.push({ id: "blatt", label: "Nach Blättern des alten Meisters fragen", offen: ok, ...(ok ? {} : { warum: `Das gibt ${first(v.name)} dir erst ${braucht(BALANCE.geschichte.blattAb)}.` }) });
  }
  {
    const junk = s.potions.some((p) => !p.effect);
    t.push({ id: "schenken", label: "Ein Fläschchen ohne Zeichen schenken", offen: junk && !used("schenken"), ...(!junk ? { warum: "Du hast kein Fläschchen ohne Zeichen dabei." } : used("schenken") ? { warum: "Heute schon etwas geschenkt." } : {}) });
  }
  for (const sec of st.spuren ?? []) {
    if (known(s, v.id, sec)) continue;
    const id = `gesehen:${sec}`;
    const ok = vs.trust >= G.gesehenAb;
    t.push({ id, label: "Fragen, was du gesehen hast", offen: ok && !used(id), ...(!ok ? { warum: `Das erzählt ${first(v.name)} dir erst ${braucht(G.gesehenAb)}.` } : used(id) ? { warum: "Heute nicht mehr." } : {}) });
  }
  for (const f of FOLGEN) {
    if (f.villager !== v.id || !known(s, v.id, f.secret) || (st.gehoert ?? []).includes(`folge:${f.secret}`)) continue;
    const ok = vs.trust >= G.folgeAb;
    t.push({ id: `folge:${f.secret}`, label: f.label, offen: ok, ...(ok ? {} : { warum: `Darüber redet ${first(v.name)} erst ${braucht(G.folgeAb)}.` }) });
  }
  // After the great reveal (Fäden: urteil): you can call Ambros by the name on the court's copy, once
  if (v.id === AMBROS && (s.faeden ?? []).includes("urteil") && !(st.gehoert ?? []).includes("taufname")) {
    t.push({ id: "taufname", label: "Ambros bei seinem Taufnamen nennen", offen: true });
  }
  const tx = texteOf(v.id);
  const lie = v.standingLie;
  if (tx && lie && !st.beichte) {
    if (!st.luege) t.push({ id: "nachbohren", label: tx.thema, offen: true });
    else if (known(s, v.id, lie.protects)) {
      // Denied once: asking again only helps once they trust the keeper
      const zuFrueh = vs.trust < G.beichteAb && (st.gehoert ?? []).includes("abwehr");
      t.push({ id: "vorhalten", label: "Die Lüge vorhalten", offen: !used("vorhalten") && !zuFrueh, ...(zuFrueh ? { warum: `Das gibt ${first(v.name)} erst zu ${braucht(G.beichteAb)}.` } : used("vorhalten") ? { warum: "Nicht noch mal heute." } : {}) });
    }
  }
  return t;
}

type Lage = "wunde" | "bau" | "heim" | "geweckt" | "geholfen" | "misslungen" | "gewartet" | "ring";
const LAGE = (TEXTE as unknown as { _befinden: Record<Lage, string[]> })._befinden;

const kannteVerlorene = (s: RunState, vs: VillagerState) => s.villagers.some((x) => x.lost && vs.house < x.house);
const VERGESSEN = (TEXTE as unknown as { _vergessen: { andere: string[]; nah: string[]; befinden: string[] } })._vergessen;

/** How often something was already said in the village (marks in `gehoert`), whoever said it. */
const gesagtVon = (s: RunState, mark: string) => Object.values(s.leute ?? {}).reduce((n, x) => n + (x.gehoert ?? []).filter((g) => g.startsWith(mark)).length, 0);
/** The next line of a list the whole village shares: no two people say the same until all are used. */
const reihum = (s: RunState, name: string, n: number, lines: readonly string[]) => lines[(stream(s.seed, `reihum-${name}`).int(0, lines.length - 1) + n) % lines.length]!;

/** Spoken text in quotes; what is in brackets is only seen. */
const rede = (t: string) => (t.startsWith("(") ? t : `„${t}“`);

/** What has just happened to this person, as their answer to "Wie geht's dir?": each once, a wound as long as it lasts. */
function lage(s: RunState, v: Villager, vs: VillagerState): string | null {
  const st = stand(s, v.id), d = day(s), gerade = (tag: number | undefined) => tag !== undefined && d - tag <= 1;
  const letzte = s.requests.filter((r) => r.villager === v.id).sort((a, b) => (b.ende ?? b.daneben ?? 0) - (a.ende ?? a.daneben ?? 0))[0];
  const alle: [Lage, string | null][] = [
    ["wunde", vs.wunde ? `${d}` : null],
    ["heim", gerade(vs.heim) ? `${vs.heim}` : null],
    ["bau", vs.bau ? `${vs.bau.stufe}` : null],
    ["geweckt", gerade(st.geweckt) ? `${st.geweckt}` : null],
    ["geholfen", letzte?.status === "done" && gerade(letzte.ende) ? `${letzte.id}` : null],
    ["gewartet", letzte?.status === "expired" && gerade(letzte.ende) ? `${letzte.id}` : null],
    ["misslungen", letzte?.status === "open" && gerade(letzte.daneben) ? `${letzte.id}` : null],
  ];
  const x = alle.find(([k, was]) => was !== null && !(st.gehoert ?? []).includes(`lage:${k}:${was}`));
  if (!x) return null;
  const n = gesagtVon(s, `lage:${x[0]}:`);
  (st.gehoert ??= []).push(`lage:${x[0]}:${x[1]}`);
  return reihum(s, `lage-${x[0]}`, n, LAGE[x[0]]);
}

/** Can they say this line now: nobody in it who is gone or not here yet, rain only when it rains, no noon before noon. */
function passtJetzt(s: RunState, c: GameContent, v: Villager, line: string): boolean {
  const woerter = new Set(line.split(/[^\p{L}]+/u));
  if (c.villagers.some((o) => o.id !== v.id && o.name.split(" ").some((n) => woerter.has(n) || woerter.has(`${n}s`)) && (vsOf(s, o.id)?.lost ?? true)
    // Families share a name: someone else of that name is here
    && !c.villagers.some((p) => p.id !== o.id && !(vsOf(s, p.id)?.lost ?? true) && !woerter.has(first(o.name)) && p.name.split(" ").at(-1) === o.name.split(" ").at(-1)))) return false;
  const nass = s.weather === "rain" || s.weather === "storm";
  if (!nass && /^Regen\b|^Der Regen kommt|länger regnet|Vom Dach tropft/.test(line)) return false;
  if (phase(s) === "dawn" && /bis Mittag|\bAbend war's/.test(line)) return false;
  return phase(s) === "dusk" || phase(s) === "night" || !/\bAbend war's|ruhige Nacht/.test(line);
}

const nah = (kind: string) => kind === "family" || kind === "love";

/** They know something about {Wer} and do not say it yet. */
const AHNUNG = [
  "{Name} sieht zum Haus von {Wer} hinüber und schweigt zu lange.",
  "Bei {Wer} stockt {Name} mitten im Satz und fängt einen anderen an.",
  "„{Wer}? Nichts. Was soll sein.“ {Name} schaut dabei auf die eigenen Hände.",
  "Als der Name {Wer} fällt, sieht {Name} sich um, ob wer zuhört.",
  "{Name} holt Luft, sagt „{Wer}“ und dann doch etwas über das Wetter.",
];
const NOCH_NICHT = [
  "Über {Wer}? Nicht mit dir. Noch nicht.",
  "Was ich von {Wer} weiß, bleibt vorerst bei mir.",
  "Frag {Wer} doch selber. Mich fragst du ein andermal.",
  "{Wer}? Dafür kennen wir zwei uns zu kurz.",
];

const SCHENKEN = [
  "Wirkt nicht, sagst du? Dann stell ich's ans Fenster. Da sieht's nach was aus.",
  "Für mich? Einfach so? Das hat hier lang keiner gemacht.",
  "Riecht komisch. Danke trotzdem.",
  "Ich heb's auf. Man weiß nie.",
  "Hm. Na gut. Ich hab's nicht gesehen, dass du's mir gegeben hast.",
  "Das stell ich zu den anderen Sachen, die keiner braucht. Da ist es gut aufgehoben.",
];

export type Antwort = { readonly zeilen: readonly string[]; readonly kind: "voice" | "win" | "danger" | "info" };

/** Says one topic. Changes trust and knowledge, logs what matters. */
export function reden(s: RunState, c: GameContent, villagerId: string, themaId: string): Antwort {
  const v = c.villagers.find((x) => x.id === villagerId);
  const vs = vsOf(s, villagerId);
  const thema = themen(s, c, villagerId).find((x) => x.id === themaId);
  if (!v || !vs || !thema || !thema.offen) return { zeilen: [thema?.warum ?? "Das geht gerade nicht."], kind: "info" };
  const st = stand(s, villagerId);
  (st.heute ??= []).push(themaId);
  const name = first(v.name);
  const rng = stream(s.seed, `gespraech-${villagerId}-${day(s)}-${themaId}`);
  if (themaId === "wecken") return wecken(s, v, vs);
  if (themaId.startsWith("hilfe:")) return helfen(s, v, vs, themaId);

  if (themaId === "befinden") {
    const z: string[] = [];
    const nacht = phase(s) === "night";
    // Somebody who lived here with them is gone (the outermost house goes first, so whoever came later never met them)
    const lost = kannteVerlorene(s, vs), fehlt = gesagtVon(s, "fehlt:"), jetzt = lage(s, v, vs);
    // Someone they were bound to was taken by the fog: they no longer remember who (fog = das Vergessene)
    // Not from people who came later and never met them, and outside the family only two have to be asked
    const weg = v.bonds.find((b) => {
      const o = vsOf(s, b.to);
      return o?.lost && vs.house < o.house && !(st.gehoert ?? []).includes(`vergessen:${b.to}`) && (nah(b.kind) || gesagtVon(s, `vergessen:${b.to}`) < 2);
    });
    // The village notices that the fog drew back: two people per ring say so
    const ringNeu = s.ring > 0 && v.ring === 0 && !(st.gehoert ?? []).includes(`ring:${s.ring}`) && gesagtVon(s, `ring:${s.ring}`) < 2;
    if (weg) {
      const n = gesagtVon(s, "vergessen:"), art = nah(weg.kind) ? "nah" : "andere";
      (st.gehoert ??= []).push(`vergessen:${weg.to}`);
      const o = c.villagers.find((x) => x.id === weg.to);
      z.push(reihum(s, `vergessen-${art}`, n, VERGESSEN[art]).replaceAll("{Wer}", o?.name ?? "jemand").replaceAll("{Name}", name));
    } else if (jetzt) z.push(rede(jetzt));
    else if (ringNeu && !nacht) {
      const n = gesagtVon(s, "ring:");
      (st.gehoert ??= []).push(`ring:${s.ring}`);
      z.push(rede(reihum(s, "ring", n, LAGE.ring)));
    } else if (nacht) z.push(`„${speak(s, c, v, "fog_fear", {}) ?? "Nicht so laut. Er hört zu."}“`);
    else if (lost && fehlt < VERGESSEN.befinden.length && rng.chance(0.35)) {
      (st.gehoert ??= []).push(`fehlt:${day(s)}`);
      z.push(rede(reihum(s, "fehlt", fehlt, VERGESSEN.befinden)));
    }
    else {
      const lines = v.voice.sampleLines;
      const neu = lines.findIndex((l, i) => i >= (st.saetze ?? 0) && !(st.gesagt ?? []).includes(i) && passtJetzt(s, c, v, l));
      const alt = lines.filter((l) => passtJetzt(s, c, v, l));
      // Their own lines first; once all are said, the text bank's greeting by trust, and every third day an old line again
      if (neu >= 0) { z.push(`„${lines[neu]}“`); (st.gesagt ??= []).push(neu); }
      else { const g = day(s) % 3 ? gruss(s, c, v.id) : null; z.push(`„${g ?? alt[day(s) % Math.max(1, alt.length)] ?? "Geht schon."}“`); }
    }
    // Something you notice about them, once: their quirk
    const q = v.quirks[((st.saetze ?? 0) + (st.gesagt?.length ?? 0)) % Math.max(1, v.quirks.length)];
    if (q && !(st.gehoert ?? []).includes(`quirk:${q.text}`)) { (st.gehoert ??= []).push(`quirk:${q.text}`); z.push(`(Dir fällt auf: ${q.text})`); }
    addTrust(vs, mitGerede(s, G.redenPlus + talkTrustExtra(s), "zuviel", "vertrauen"), G.redenBis);
    return { zeilen: z, kind: "voice" };
  }

  if (themaId === "tratsch") {
    const z: string[] = [];
    const heard = (st.gehoert ??= []);
    // Someone else's secret they know: told once they trust you, hinted at before
    for (const { owner, secret } of weissVon(s, c, v)) {
      const key = `ahnung:${owner.id}#${secret.id}`;
      if (vs.trust >= G.wissenAb) {
        z.push(vsOf(s, owner.id)?.lost
          ? `${name} senkt die Stimme: „Da hat einmal wer gewohnt. Den Namen krieg ich nicht mehr zusammen. Aber das hier weiß ich noch.“`
          : `${name} senkt die Stimme: „Über ${first(owner.name)}. Aber von mir hast du das nicht.“`);
        const text = lerneGeheimnis(s, c, owner.id, secret.id);
        if (text) z.push(text);
        addTrust(vs, 2);
        return { zeilen: z, kind: "win" };
      }
      if (!heard.includes(key)) {
        heard.push(key);
        const o = vsOf(s, owner.id);
        z.push(`${o?.lost ? `${name} sieht zu der Lücke hinüber, wo ein Haus stand, und schweigt zu lange.` : reihum(s, `ahnung-${v.id}`, heard.filter((x) => x.startsWith("ahnung:")).length, AHNUNG).replaceAll("{Name}", name).replaceAll("{Wer}", first(owner.name))} (Da ist etwas, das ${name} weiß. Erzählt ${braucht(G.wissenAb)}.)`);
        log(s, `${v.name} weiß etwas über ${owner.name}. Noch sagt ${name} es dir nicht.`, "voice");
        break;
      }
    }
    const next = bande(s, c, v).find((b) => !heard.includes(`bond:${b.to}`));
    if (next && vs.trust >= bandAb(next.strength)) {
      heard.push(`bond:${next.to}`);
      const o = c.villagers.find((x) => x.id === next.to)!;
      z.push(ueber(o.name, next.note));
      addTrust(vs, 1, G.redenBis);
    } else if (next) {
      z.push(`„${NOCH_NICHT[day(s) % NOCH_NICHT.length]!.replace("{Wer}", first(c.villagers.find((x) => x.id === next.to)!.name))}“ (Erzählt ${braucht(bandAb(next.strength))}.)`);
    } else if (!z.length) {
      z.push(`„${speak(s, c, v, "not_today", {}) ?? "Nichts, was du nicht schon weißt."}“`);
    }
    return { zeilen: z, kind: "voice" };
  }

  if (themaId.startsWith("gesehen:")) {
    const secret = themaId.slice("gesehen:".length);
    const tx = texteOf(v.id);
    const z = [`„${tx?.erzaehlt[secret] ?? "Du hast es gesehen. Dann hör zu."}“`];
    const text = lerneGeheimnis(s, c, v.id, secret);
    if (text) z.push(text);
    addTrust(vs, 3);
    return { zeilen: z, kind: "win" };
  }

  if (themaId === "schenken") {
    const p = s.potions.find((x) => !x.effect)!;
    s.potions = s.potions.filter((x) => x !== p);
    addTrust(vs, G.schenkenPlus, G.schenkenBis);
    const want = v.price.favourite;
    const z = [`${name} nimmt ${p.name} und hält es gegen das Licht. „${SCHENKEN[Math.floor(rng.next() * SCHENKEN.length)]}“`];
    if (!(st.gehoert ??= []).includes("wunsch")) { st.gehoert.push("wunsch"); z.push(`(Was ${name} sich eigentlich wünscht: ${want}.)`); }
    return { zeilen: z, kind: "voice" };
  }

  if (themaId === "taufname") {
    (st.gehoert ??= []).push("taufname");
    addTrust(vs, G.taufnamePlus);
    const z = [
      "Du sagst den Namen, der auf der zweiten Abschrift steht. Ambros hört auf zu zählen. Zum ersten Mal ist es ganz still in der Kapelle.",
      "„So hat mich meine Mutter gerufen. Und der Richter. Sonst keiner.“ Er setzt sich auf die Stufe vor dem Altar. „Ich hab nur gesagt, was ich gesehen hab. Lichter im Moor. Leute, die nachts Namen sagen. Ich dachte, das ist Ordnung.“",
      "„Wenn es ein Urteil ist, kann man es aufheben. Das hat der alte Meister gesagt. Ich hab's nicht geglaubt, weil ich es nicht lesen konnte.“ Er sieht dich an. „Lies du es. Und dann tu, was drinsteht.“",
    ];
    log(s, z[0]!, "win");
    s.achievements.push("taufname");
    return { zeilen: z, kind: "win" };
  }

  if (themaId === "meister") {
    const told = (st.hinweise ??= []);
    const h = geruecht(s, v, told, `${day(s)}-${told.length}`);
    if (!h) return { zeilen: [`(Was man über ${name} sagt: ${v.lore.source})`, `(${name} weiß nichts mehr, was du nicht schon selbst herausgefunden hast.)`], kind: "voice" };
    told.push(h);
    log(s, `${v.name} über die Magie: ${h.text}`, "voice");
    return { zeilen: [h.text, "(Ob das stimmt, zeigt nur die Werkbank.)"], kind: "voice" };
  }

  if (themaId === "blatt") {
    const p = blattGeben(s, v.id);
    if (!p) return { zeilen: [`„Nein. Da ist nichts mehr.“`], kind: "voice" };
    return { zeilen: [texteOf(v.id)?.blatt ?? `${name} holt ein gefaltetes Blatt hervor, die Schrift eng und nach links geneigt. „Das lag bei mir herum. Ich wollt's nicht wegwerfen.“`, `Blatt des Meisters: „${p.titel}“`, seiteText(s, p), "(Es liegt jetzt in deinen Blättern, M.)"], kind: "win" };
  }

  if (themaId.startsWith("folge:")) {
    const f = FOLGEN.find((x) => `folge:${x.secret}` === themaId)!;
    (st.gehoert ??= []).push(themaId);
    const z = [`„${f.sagt}“`, ...f.tun(s, c)];
    for (const line of z.slice(1)) if (!line.startsWith("Jetzt weißt du")) log(s, line, "win");
    return { zeilen: z, kind: "win" };
  }

  if (themaId === "nachbohren") {
    st.luege = true;
    const lie = v.standingLie!;
    const z = [`„${lie.claim}“`];
    z.push(known(s, v.id, lie.protects) ? "(Du weißt, dass das nicht stimmt.)" : "(Es klingt eingeübt.)");
    log(s, `${v.name} behauptet: „${lie.claim}“`, "voice");
    return { zeilen: z, kind: "voice" };
  }

  if (themaId === "vorhalten") {
    const tx = texteOf(v.id)!;
    if (vs.trust >= G.beichteAb) {
      st.beichte = true;
      addTrust(vs, G.beichtePlus);
      log(s, `${v.name} gibt es zu: „${tx.beichte}“`, "voice");
      s.achievements.push("beichte");
      const ende = abschluss(s, c, v, vs);
      return { zeilen: [`„${tx.beichte}“`, `(${name} sieht erleichtert aus. Und älter.)`, ...(ende?.zeilen ?? [])], kind: "win" };
    }
    addTrust(vs, G.abwehrMinus);
    (st.gehoert ??= []).push("abwehr");
    return { zeilen: [`„${tx.abwehr}“`, `(${name} vertraut dir noch nicht genug, um es zuzugeben. Das kommt ${braucht(G.beichteAb)}.)`], kind: "danger" };
  }
  return { zeilen: ["…"], kind: "info" };
}

/**
 * Opening a talk: a trace seen at this hour is noted, and trust gifts that are due are handed over.
 * `nah`: the keeper stands next to the person (not only at the door), so they can see what she does.
 */
export function begegnung(s: RunState, c: GameContent, villagerId: string, nah: boolean): Antwort[] {
  const v = c.villagers.find((x) => x.id === villagerId);
  const vs = vsOf(s, villagerId);
  if (!v || !vs || vs.lost) return [];
  if (gerufen(s, villagerId)) return [{ zeilen: [`${first(v.name)} steht mit offenen Augen im Reif und sieht durch dich hindurch, in den Nebel.`], kind: "danger" }];
  const out: Antwort[] = [];
  // First steps of the first run: a talk is only a talk, secrets and gifts wait until somebody was helped
  if (!nebensachen(s)) return out;
  // The very first talk of a run: one line on how talking works
  if (!Object.values(s.leute ?? {}).some((x) => x.tag !== undefined || (x.gehoert ?? []).includes("tipp"))) {
    (stand(s, v.id).gehoert ??= []).push("tipp");
    out.push({ zeilen: ["(Rede jeden Tag ein wenig mit den Leuten. Wer dir vertraut, erzählt mehr. Und sieh hin, was sie zu welcher Stunde tun: Im Buch Leute (L) steht, was du weißt.)"], kind: "info" });
  }
  // Seen up close, or (for what happens indoors) through the door you knock on
  const sp = nah || whereAt(v, PHASE_TO_TIME[phase(s)]!).at === "haus" ? verdaechtig(s, v) : null;
  if (sp) {
    (stand(s, v.id).spuren ??= []).push(sp.secret);
    log(s, `Dir fällt etwas auf an ${v.name}: ${sp.does}`, "fog");
    out.push({ zeilen: [`Dir fällt etwas auf: ${sp.does}`, vs.trust >= G.gesehenAb ? "(Du könntest fragen.)" : `(Merk es dir. Fragen kannst du ${braucht(G.gesehenAb)}.)`], kind: "info" });
  }
  out.push(...gaben(s, c, v, vs));
  const ende = abschluss(s, c, v, vs);
  if (ende) out.push(ende);
  return out;
}

/** Everything about this person is known and she confessed: a closing scene, once, and she trusts you for good. */
function abschluss(s: RunState, c: GameContent, v: Villager, vs: VillagerState): Antwort | null {
  const st = stand(s, v.id);
  if (st.ganz || !ganzErzaehlt(s, v)) return null;
  st.ganz = true;
  addTrust(vs, G.ganzPlus);
  s.achievements.push("geschichte");
  const text = texteOf(v.id)?.abschluss ?? `${first(v.name)} sieht dich lange an. Es ist alles gesagt.`;
  log(s, `Die Geschichte von ${v.name} ist erzählt. ${text}`, "win");
  return { zeilen: [text, `(Die Geschichte von ${v.name} ist ganz erzählt.)`], kind: "win" };
}

/** All secrets of this person known, and her standing lie confessed (if she has one). */
export function ganzErzaehlt(s: RunState, v: Villager): boolean {
  return v.secrets.every((x) => known(s, v.id, x.id)) && (!v.standingLie || !!s.leute?.[v.id]?.beichte);
}

/** Trust gifts: at each threshold once. Ingredients, then coins and what they know of the old master, then a night watch. */
function gaben(s: RunState, c: GameContent, v: Villager, vs: VillagerState): Antwort[] {
  const st = stand(s, v.id);
  const out: Antwort[] = [];
  const name = first(v.name);
  G.stufen.forEach((ab, i) => {
    if (vs.trust < ab || (st.gaben ??= []).includes(ab)) return;
    st.gaben.push(ab);
    const rng = stream(s.seed, `gabe-${v.id}-${ab}`);
    if (i === 0) {
      const mats = s.world.materials.filter((m) => m.ring <= s.ring);
      const m = mats.length ? rng.pick(mats) : null;
      if (m) s.stock[m.id] = (s.stock[m.id] ?? 0) + G.gabeZutaten;
      const text = `${name} drückt dir etwas in die Hand${m ? `: ${G.gabeZutaten}× ${matName(s, m.id)}` : ""}. „${texteOf(v.id)?.gabe ?? "Für die Werkstatt. Sag keinem, dass es von mir ist."}“`;
      log(s, text, "win");
      out.push({ zeilen: [text], kind: "win" });
    } else if (i === 1) {
      s.coins += G.gabeMuenzen;
      const text = `${name} legt dir ${G.gabeMuenzen} Münzen hin, eingewickelt in ein Tuch. Und erzählt vom alten Meister: ${v.lore.source}`;
      log(s, text, "win");
      out.push({ zeilen: [text], kind: "win" });
    } else {
      const before = s.fog;
      s.fog = Math.max(0, s.fog - G.wacheNebel);
      const text = `${name} geht heute Nacht mit einer Fackel die Grenze ab und sagt dabei die Namen aller, die noch da sind. Der Nebel weicht ein Stück${before > s.fog ? ` (Nebel −${before - s.fog})` : ""}.`;
      log(s, text, "win");
      s.achievements.push("vertrauen");
      out.push({ zeilen: [text], kind: "win" });
    }
  });
  return out;
}

/** Someone has a gift waiting (trust crossed a threshold since the last talk): shown as a hint in the village. */
export function gabeWartet(s: RunState, villagerId: string): boolean {
  const vs = vsOf(s, villagerId);
  if (!vs || vs.lost) return false;
  const g = s.leute?.[villagerId]?.gaben ?? [];
  return G.stufen.some((ab) => vs.trust >= ab && !g.includes(ab));
}

// ---------- Folgen: what a known secret is good for ----------

/**
 * Some secrets hide a thing: once you know it and they trust you a little, you can ask for it. Each once per run.
 * Only gifts (a law in the old master's hand, coins, goods, fog pushed back, another secret): nothing is needed to win.
 */
type Folge = { villager: string; secret: string; label: string; sagt: string; tun: (s: RunState, c: GameContent) => string[] };
export const FOLGEN: readonly Folge[] = [
  {
    villager: "bewohner:ambros-zehnder", secret: "die-seiten", label: "Nach den Seiten unter dem Altarstein fragen",
    sagt: "Nimm sie. Nimm sie mit. Ich will nicht mehr darauf knien.",
    tun: (s) => {
      const laws = s.world.laws.filter((l) => l.ring <= s.ring && !s.codex.includes(l.id) && lesbar(l, s.world));
      const law = laws.length ? laws[Math.floor(stream(s.seed, "folge-seiten").next() * laws.length)]! : null;
      if (law) (s.gesagt ??= []).push({ law: law.id, von: "Auf der Seite unter dem Altarstein" });
      return [law
        ? `Auf der Seite steht, in der engen Schrift des alten Meisters: „${describeLaw(law, s.world)}“ Beweisen musst du es selbst, aber jetzt weißt du, wonach du suchst.`
        : "Die Seiten sind leer bis auf Flecken. Was draufstand, hast du schon selbst herausgefunden."];
    },
  },
  {
    villager: "bewohner:hieronymus-strobl", secret: "das-urteil", label: "Um das Siegel bitten",
    sagt: "Zu Protokoll: Das Siegel wird dem Meister zur Verwahrung übergeben. Ungebrochen. Brich es nicht.",
    tun: (s) => { const b = s.fog; s.fog = Math.max(0, s.fog - G.siegelNebel); return [`Du legst das versiegelte Urteil auf die Werkstattschwelle. Der Nebel weicht vor dem Wachs zurück${b > s.fog ? ` (Nebel −${b - s.fog})` : ""}.`]; },
  },
  {
    villager: "bewohner:wendelin-faehr", secret: "die-muenzen", label: "Nach den Augenmünzen fragen",
    sagt: "Fährgeld. Für die Lebenden. Nimm.",
    tun: (s) => { s.coins += G.muenzenKrug; return [`Wendelin hebt ein Bodenbrett und gibt dir eine Handvoll kalter Münzen: ${G.muenzenKrug} Münzen.`]; },
  },
  {
    villager: "bewohner:ottilie-brandauer", secret: "die-ware", label: "Nach dem Hauptbuch fragen",
    sagt: "Steht alles drin. Wem es gehört hat. Was es wiegt. Nimm, was du brauchst. Die Besitzer fragen nicht mehr.",
    tun: (s) => {
      const rng = stream(s.seed, "folge-ware");
      const mats = rng.shuffle(s.world.materials.filter((m) => m.ring <= s.ring)).slice(0, 3);
      for (const m of mats) s.stock[m.id] = (s.stock[m.id] ?? 0) + 2;
      return [mats.length ? `Aus den Häusern am Rand: ${mats.map((m) => `2× ${matName(s, m.id)}`).join(", ")}.` : "Das Regal ist leer."];
    },
  },
  {
    villager: "bewohner:gerlinde-haas", secret: "das-schankbuch", label: "Im Schankbuch lesen",
    sagt: "Eine Seite, Schätzchen. Eine. Und du hast sie nie gesehen.",
    tun: (s, c) => {
      const here = new Set(s.villagers.filter((x) => !x.lost).map((x) => x.id));
      const open = c.villagers.filter((v) => here.has(v.id)).flatMap((v) => v.secrets.filter((x) => !known(s, v.id, x.id)).map((x) => [v.id, x.id] as const));
      if (!open.length) return ["Auf der Seite steht nichts, was du nicht schon weißt."];
      const [vid, sid] = open[Math.floor(stream(s.seed, `folge-schankbuch-${day(s)}`).next() * open.length)]!;
      const text = lerneGeheimnis(s, c, vid, sid);
      return [`Mit Datum, in Gerlindes runder Schrift, was jemand im Suff erzählt hat.`, ...(text ? [text] : [])];
    },
  },
];

// ---------- Chronik: the keeper's notes on the people ----------

export type ChronikEintrag = {
  readonly id: string;
  readonly name: string;
  readonly trade: string;
  readonly lost: boolean;
  /** Vanished after a missed request (fort.ts), not taken with the house. */
  readonly fort: boolean;
  /** Injured or without a roof (folgen.ts): one line on it, and how to help. */
  readonly not: readonly string[];
  readonly trust: number;
  readonly wort: string;
  readonly geheimnisse: readonly { readonly text: string; readonly known: boolean }[];
  readonly spuren: readonly string[];
  readonly ahnungen: readonly string[];
  readonly behauptung: { readonly text: string; readonly gelogen: boolean; readonly gestanden: boolean } | null;
  readonly gehoert: readonly string[];
  readonly gabe: boolean;
  /** Hints about the magic, and once proven whether they were right. */
  readonly hinweise: readonly { readonly text: string; readonly urteil: string | null }[];
  readonly ganz: boolean;
  /** Known secrets that hide a thing not yet asked for (FOLGEN). */
  readonly folgen: readonly string[];
};

/** A forgotten name: letters fade, as the fog takes them. */
export function verblasst(name: string, seed: string): string {
  const rng = stream(seed, `verblasst-${name}`);
  return [...name].map((ch, i) => (i > 0 && ch !== " " && rng.chance(0.55) ? "▒" : ch)).join("");
}

export function chronik(s: RunState, c: GameContent): ChronikEintrag[] {
  return s.villagers.flatMap((vs) => {
    const v = c.villagers.find((x) => x.id === vs.id);
    if (!v) return [];
    const st = s.leute?.[v.id] ?? {};
    const lie = v.standingLie;
    const gehoert = (st.gehoert ?? []).filter((h) => h.startsWith("bond:")).map((h) => {
      const to = h.slice(5), b = v.bonds.find((x) => x.to === to), o = c.villagers.find((x) => x.id === to);
      return b && o ? ueber(o.name, b.note) : "";
    }).filter(Boolean);
    const ahnungen = (st.gehoert ?? []).filter((h) => h.startsWith("ahnung:")).flatMap((h) => {
      const [owner, sec] = h.slice(7).split("#");
      if (known(s, owner!, sec!)) return [];
      const o = c.villagers.find((x) => x.id === owner);
      return o ? [`Weiß etwas über ${o.name}. Erzählt ${braucht(G.wissenAb)}.`] : [];
    });
    const spuren = (st.spuren ?? []).filter((sec) => !known(s, v.id, sec)).map((sec) => Object.values(v.routine ?? {}).find((r) => r?.reveals === sec)?.does ?? "").filter(Boolean);
    return [{
      id: v.id, name: vs.lost ? verblasst(v.name, s.seed) : v.name, trade: v.trade, lost: vs.lost, fort: !!vs.fort, not: notText(s, vs), trust: vs.trust, wort: vertrauenWort(vs.trust),
      geheimnisse: v.secrets.map((x) => ({ text: x.text, known: known(s, v.id, x.id) })),
      spuren, ahnungen,
      behauptung: lie && st.luege ? { text: lie.claim, gelogen: known(s, v.id, lie.protects), gestanden: !!st.beichte } : null,
      gehoert, gabe: gabeWartet(s, v.id),
      ganz: !!st.ganz,
      hinweise: (st.hinweise ?? []).map((x) => ({ text: x.text, urteil: stimmte(s, x) })),
      folgen: FOLGEN.filter((f) => f.villager === v.id && known(s, v.id, f.secret) && !(st.gehoert ?? []).includes(`folge:${f.secret}`)).map((f) => f.label),
    }];
  });
}

/** How many secrets of the people living here are known (the Chronik's headline). */
export function geheimnisStand(s: RunState, c: GameContent): { known: number; total: number } {
  const here = s.villagers.map((vs) => c.villagers.find((x) => x.id === vs.id)).filter((v): v is Villager => !!v);
  const total = here.reduce((n, v) => n + v.secrets.length, 0);
  const k = here.reduce((n, v) => n + v.secrets.filter((x) => known(s, v.id, x.id)).length, 0);
  return { known: k, total };
}

/**
 * Content check (tests): every secret of every villager can be learned in a talk or a story request, in every
 * world: by a routine step that reveals it, by someone who knows it (knownBy), or by a story request.
 */
export function geheimnisWege(c: GameContent): { villager: string; secret: string; wege: string[] }[] {
  return c.villagers.flatMap((v) => v.secrets.map((sec) => {
    const wege: string[] = [];
    if (Object.values(v.routine ?? {}).some((r) => r?.reveals === sec.id)) wege.push("beobachten");
    for (const k of sec.knownBy) if (c.villagers.some((x) => x.id === k)) wege.push(`tratsch:${k}`);
    for (const r of c.requests) if (r.reveals?.some((x) => x.villager === v.id && x.secret === sec.id)) wege.push(`anliegen:${r.id}`);
    return { villager: v.id, secret: sec.id, wege };
  }));
}

// ---------- Zurufe: what people say in passing (speech bubbles in the village) ----------

/** What people say in passing once the great reveal is known (the fog is a sentence, and sentences can be lifted). */
const NACH_URTEIL = [
  "Ein Urteil, sagen sie. Dann hat's auch einer unterschrieben.",
  "Wenn man's aufheben kann, warum hat's keiner getan?",
  "Ich hab heut Nacht von einem Gericht geträumt. Ich saß auf der Anklagebank. Du auch.",
  "Man sagt, du kannst lesen, was der Meister wollte. Stimmt das?",
  "(sieht zur Kapelle hinüber und spuckt nicht aus, wie sonst)",
];

const AMBROS = "bewohner:ambros-zehnder";

type Zurufe = { kalt: string[]; lau: string[]; warm: string[]; nacht: string[]; vergessen: string[] };
const ZURUFE = (TEXTE as unknown as { _zurufe: Zurufe })._zurufe;

/**
 * A short line someone says when the keeper walks past: by trust and hour, sometimes one of their own sample lines,
 * after a house was lost sometimes the hole it leaves. For looks: changes nothing in the run.
 */
export function zuruf(s: RunState, c: GameContent, villagerId: string, rnd: () => number): string | null {
  const v = c.villagers.find((x) => x.id === villagerId);
  const vs = vsOf(s, villagerId);
  if (!v || !vs || vs.lost) return null;
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)] ?? null;
  if (phase(s) === "night") return pick(ZURUFE.nacht);
  // Their request runs out tonight or tomorrow: they urge (voice bank `urge`, {Frist})
  const r = s.requests.find((x) => x.villager === villagerId && x.status === "open" && x.deadline !== null && x.deadline - day(s) <= 1);
  if (r && rnd() < 0.5) { const l = speak(s, c, v, "urge", { Frist: r.deadline! <= day(s) ? "bis heute Nacht" : "bis morgen früh" }); if (l) return l; }
  // Who distrusts the keeper grumbles about the workshop (voice bank `complain`)
  if (vs.trust < 0 && rnd() < 0.4) { const l = speak(s, c, v, "complain", {}); if (l) return l; }
  // What goes round in the village, as this person believes it
  if (rnd() < 0.55) { const l = geredeZuruf(s, villagerId, rnd); if (l) return l; }
  if ((s.faeden ?? []).includes("urteil") && rnd() < 0.25) return pick(NACH_URTEIL.filter((x) => villagerId !== AMBROS || !x.startsWith("(")));
  // Ambros has told everything (his closing scene): from then on he calls no hours
  if (villagerId !== AMBROS && s.leute?.[AMBROS]?.ganz && !vsOf(s, AMBROS)?.lost && rnd() < 0.1) return "Der Mesner ruft keine Stunden mehr. Es ist so still ohne ihn.";
  if (kannteVerlorene(s, vs) && rnd() < 0.2) return pick(ZURUFE.vergessen);
  if (rnd() < 0.3) return pick(v.voice.sampleLines.filter((l) => passtJetzt(s, c, v, l)));
  return pick(vs.trust < 0 ? ZURUFE.kalt : vs.trust < G.stufen[1]! ? ZURUFE.lau : ZURUFE.warm);
}

/** A goodbye when the keeper walks away from a talk (voice bank `farewell`), or null at random so it does not nag. */
export function abschied(s: RunState, c: GameContent, villagerId: string): string | null {
  const v = c.villagers.find((x) => x.id === villagerId);
  const vs = vsOf(s, villagerId);
  if (!v || !vs || vs.lost || gerufen(s, villagerId)) return null;
  if (!stream(s.seed, `abschied-${s.nextId}`).chance(0.6)) return null;
  const l = speak(s, c, v, "farewell", {}, "*", false, grussGefuehl(s, v, vs.trust));
  return l ? `${first(v.name)}: „${l}“` : null;
}

/**
 * The morning after a house was swallowed: one of those left behind says something about the lost (voice bank
 * `fog_loss`, {Person}), once per night. Logged as "voice". Call every tick.
 */
export function verlustStimme(s: RunState, c: GameContent): string | null {
  const n = s.nacht;
  if (!n || !n.lost.length || s.verlustTag === n.day || s.lost) return null;
  s.verlustTag = n.day;
  const here = s.villagers.filter((x) => !x.lost);
  if (!here.length) return null;
  const rng = stream(s.seed, `verlust-${n.day}`);
  const vs = rng.pick(here);
  const v = c.villagers.find((x) => x.id === vs.id);
  if (!v) return null;
  const l = speak(s, c, v, "fog_loss", { Person: first(rng.pick(n.lost)) });
  if (!l) return null;
  const text = `${first(v.name)}: „${l}“`;
  log(s, text, "voice");
  return text;
}

// ---------- Besuch: someone knocks at the workshop in the evening ----------

/**
 * Once a day at dusk, with some chance, a person who likes the keeper comes by on her own: with a warning when the
 * fog is high, a rumour about the magic, or gossip. Logged as "voice" (the browser shows it). Call it every tick.
 */
export function besuch(s: RunState, c: GameContent): string | null {
  if (phase(s) !== "dusk" || s.besuchTag === day(s) || s.lost) return null;
  s.besuchTag = day(s);
  const rng = stream(s.seed, `besuch-${day(s)}`);
  if (!rng.chance(G.besuchChance)) return null;
  const friends = s.villagers.filter((x) => !x.lost && x.trust >= G.besuchAb);
  if (!friends.length) return null;
  const vs = rng.pick(friends);
  const v = c.villagers.find((x) => x.id === vs.id);
  if (!v) return null;
  const st = stand(s, v.id);
  const name = first(v.name);
  let text: string;
  if (s.fog >= G.besuchNebel) {
    text = `Es klopft. ${name} steht vor der Werkstatt, die Laterne tief: „Heut Nacht kommt er nah. Ich hab's an den Hühnern gesehen. Mach die Lampen ordentlich.“`;
  } else {
    const told = (st.hinweise ??= []);
    const h = rng.chance(0.6) ? geruecht(s, v, told, `besuch-${day(s)}`) : null;
    if (h) { told.push(h); text = `Es klopft. ${name} steht vor der Werkstatt und will nicht reinkommen. ${h.text}`; }
    else {
      const heard = (st.gehoert ??= []);
      const b = bande(s, c, v).find((x) => !heard.includes(`bond:${x.to}`) && vs.trust >= bandAb(x.strength));
      const o = b && c.villagers.find((x) => x.id === b.to);
      if (b && o) { heard.push(`bond:${b.to}`); text = `Es klopft. ${name} schaut kurz herein, nur um zu reden. ${ueber(o.name, b.note)}`; }
      else text = `Es klopft. ${name} stellt dir etwas Warmes zu essen vor die Tür und geht, bevor du aufmachst.`;
    }
  }
  log(s, text, "voice");
  return text;
}

// ---------- Fäden: secrets of several people that belong together ----------

type FadenDef = { name: string; teile: string[]; erkenntnis: string; gross?: boolean };
const FAEDEN: [string, FadenDef][] = Object.entries((TEXTE as unknown as { _faeden: Record<string, FadenDef | string> })._faeden).filter((e): e is [string, FadenDef] => typeof e[1] === "object");

export type Faden = { readonly id: string; readonly name: string; readonly known: number; readonly total: number; readonly ganz: boolean; readonly gross: boolean; readonly wer: readonly string[]; readonly erkenntnis: string | null; readonly naechst: string | null };

/** Does an unfinished thread still need a secret of this person? */
export const fadenBraucht = (s: RunState, id: string): boolean =>
  FAEDEN.some(([f, d]) => !(s.faeden ?? []).includes(f) && d.teile.some((x) => x.startsWith(`${id}#`) && !(s.secretsKnown ?? []).includes(x)));

/** All story threads with progress. Who is involved shows only for parts already known. */
export function faeden(s: RunState, c: GameContent): Faden[] {
  const done = s.faeden ?? [];
  return FAEDEN.map(([id, f]) => {
    const k = f.teile.filter((x) => (s.secretsKnown ?? []).includes(x));
    const wer = [...new Set(k.map((x) => c.villagers.find((v) => v.id === x.split("#")[0])?.name.split(" ")[0] ?? ""))].filter(Boolean);
    // Once one part is known, the thread points at someone who holds a missing part (living people first)
    const offen = f.teile.filter((x) => !(s.secretsKnown ?? []).includes(x)).map((x) => x.split("#")[0]!);
    const nid = k.length ? (offen.find((x) => s.villagers.some((v) => v.id === x && !v.lost)) ?? null) : null;
    const naechst = nid ? c.villagers.find((v) => v.id === nid)?.name.split(" ")[0] ?? null : null;
    return { id, name: f.name, known: k.length, total: f.teile.length, ganz: done.includes(id), gross: !!f.gross, wer, erkenntnis: done.includes(id) ? f.erkenntnis : null, naechst };
  });
}

/** A thread whose secrets are now all known: the keeper's conclusion, once, and the fog draws back a little. */
export function pruefeFaeden(s: RunState, c: GameContent): string[] {
  const out: string[] = [];
  for (const [id, f] of FAEDEN) {
    if ((s.faeden ?? []).includes(id) || !f.teile.every((x) => (s.secretsKnown ?? []).includes(x))) continue;
    (s.faeden ??= []).push(id);
    const before = s.fog;
    s.fog = Math.max(0, s.fog - (f.gross ? G.fadenGrossNebel : G.fadenNebel));
    s.achievements.push("faden");
    const text = `${f.gross ? "Die ganze Wahrheit" : "Ein Faden fügt sich"}: ${f.name}. ${f.erkenntnis}${before > s.fog ? ` (Nebel −${before - s.fog})` : ""}`;
    log(s, text, "win");
    out.push(text);
  }
  void c;
  return out;
}

// ---------- Nachtzeichen: the village at night points at what is still hidden ----------

/**
 * Once a day, a sign in the village that points at a secret still hidden from the keeper (content
 * `_nachtzeichen` per secret): where to look, at which hour, shown at that hour. Logged as "fog" (the browser shows it). Call every tick.
 */
export function nachtZeichen(s: RunState, c: GameContent): string | null {
  if (s.lost) return null;
  if (s.zeichenTag !== day(s)) { s.zeichenTag = day(s); s.zeichen = planeZeichen(s); }
  // The sentence names its hour ("Im Morgengrauen …", "Mittags …"), so it comes at that hour
  const plan = s.zeichen;
  if (!plan || plan.phase !== phase(s)) return null;
  delete s.zeichen;
  log(s, plan.text, "fog");
  void c;
  return plan.text;
}

/** The hour a night sign speaks of; most name it, the rest belong to the night. */
export function zeichenStunde(text: string): Phase {
  if (/morgengrau|ersten? (licht|grau|hahnenschrei)|tagesanbruch|sonnenaufgang|frühstück|\bfrüh\b|\bmorgens\b|am morgen\b|morgenlicht|morgendunst|sobald es hell|vor dem (ersten eimer|anheizen)|\bim tau\b|der tau\b/i.test(text)) return "dawn";
  if (/mittag|tagsüber|hellen tag|\bam tag\b/i.test(text)) return "day";
  if (/dämmerung|abend|letzte[ns] licht|ladenschluss|eindunkeln|einnachten|sonnenuntergang|bevor es dunkel/i.test(text)) return "dusk";
  return "night";
}

/** Today's sign: a secret of someone living here that is still hidden, and the hour its sentence belongs to. */
function planeZeichen(s: RunState): { text: string; phase: Phase } | undefined {
  // One sentence per secret, or a list of variants (one is picked)
  const Z = (TEXTE as unknown as { _nachtzeichen?: Record<string, string | string[]> })._nachtzeichen ?? {};
  const here = s.villagers.filter((x) => !x.lost).map((x) => x.id);
  const open = Object.keys(Z).filter((k) => k !== "_info" && here.includes(k.split("#")[0]!) && !(s.secretsKnown ?? []).includes(k));
  if (!open.length) return undefined;
  const rng = stream(s.seed, `nachtzeichen-${day(s)}`);
  if (!rng.chance(G.zeichenChance)) return undefined;
  const z = Z[rng.pick(open)]!;
  const text = Array.isArray(z) ? rng.pick(z) : z;
  return { text, phase: zeichenStunde(text) };
}

// ---------- Der Ruf: the forgotten calls a sleeper to the fog edge ----------

type RufTexte = { beginn: string[]; wecken: string[]; vergessen: string[]; fremd: string[] };
const RUF = (TEXTE as unknown as { _ruf: RufTexte })._ruf;
/** Lines of one person (gespraeche.json <villager>.ruf) when there are some, else the shared ones. */
const rufVon = (id: string, k: "wecken" | "vergessen"): string[] => {
  const own = (texteOf(id) as { ruf?: Partial<RufTexte> } | undefined)?.ruf?.[k];
  return own?.length ? own : RUF[k];
};
const mitName = (t: string, name: string) => t.replaceAll("{name}", name);

/** The person the fog calls tonight, while nobody has woken them yet. */
export function gerufen(s: RunState, villagerId: string): boolean {
  return s.ruf?.villager === villagerId && !vsOf(s, villagerId)?.lost;
}

/**
 * Once a night, from day rufAbTag and when the fog stands high, the forgotten may call one sleeper: they walk to the
 * fog edge (the world sends them to a lamp post). Wake them by talking to them before dawn (+rufPlus trust);
 * if nobody comes, at dawn they have forgotten part of what the keeper did for them (−rufMinus trust).
 * Trust gates no request, so solvability is untouched. Logs as "fog"/"danger". Call every tick.
 */
export function nachtRuf(s: RunState, c: GameContent): string | null {
  if (s.lost) return null;
  const ph = phase(s);
  if (s.ruf && ph !== "night" && day(s) > s.ruf.tag) {
    const r = s.ruf;
    delete s.ruf;
    const vs = vsOf(s, r.villager), v = c.villagers.find((x) => x.id === r.villager);
    if (!vs || !v || vs.lost) return null;
    // Whoever hardly trusted the keeper has no shared habits to forget
    const saetze = vs.trust < G.stufen[0]! ? RUF.fremd : rufVon(v.id, "vergessen");
    vs.trust = Math.max(-100, vs.trust - G.rufMinus);
    const text = mitName(stream(s.seed, `ruf-vergessen-${r.tag}`).pick(saetze), first(v.name)) + ` (Vertrauen −${G.rufMinus})`;
    log(s, text, "danger");
    return text;
  }
  if (ph !== "night" || s.ruf || s.rufTag === day(s) || day(s) < G.rufAbTag) return null;
  s.rufTag = day(s);
  const nah = s.fog >= G.rufNebel;
  if (!nah && s.ring < 1) return null;
  const rng = stream(s.seed, `ruf-${day(s)}`);
  if (!rng.chance((nah ? G.rufChance : G.rufChanceRuhig) * redet(s, "glocke", "ruf"))) return null;
  const here = s.villagers.filter((x) => !x.lost && c.villagers.some((v) => v.id === x.id));
  if (!here.length) return null;
  const vs = rng.pick(here);
  const v = c.villagers.find((x) => x.id === vs.id)!;
  s.ruf = { villager: vs.id, tag: day(s) };
  const text = mitName(rng.pick(RUF.beginn), first(v.name));
  log(s, text, "fog");
  return text;
}

/** Waking the called sleeper (topic "wecken"). */
function wecken(s: RunState, v: Villager, vs: VillagerState): Antwort {
  delete s.ruf;
  stand(s, v.id).geweckt = day(s);
  addTrust(vs, G.rufPlus);
  s.achievements.push("geweckt");
  zaehle(s, "geweckt");
  const text = mitName(stream(s.seed, `ruf-wecken-${day(s)}`).pick(rufVon(v.id, "wecken")), first(v.name));
  log(s, `Du hast ${first(v.name)} vom Nebelrand zurückgeholt. (Vertrauen +${G.rufPlus})`, "win");
  return { zeilen: [text], kind: "win" };
}
