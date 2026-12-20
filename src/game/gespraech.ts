// Talking to the people of Letzthof (Gespräch): what you can ask someone, what they tell you, and what trust buys.
// Pure rules on the run state, no DOM. The UI (src/ui/gespraech.ts) shows the topics and the answers.
//
// The loop: talk a little every day (trust grows slowly), help them (trust grows fast, run.ts deliver), watch what
// they do at which hour (routine `reveals`: a trace), and once they trust you enough they tell you what they hide.
// Every secret stays reachable in every world: none of this depends on the magic, only on talking and time.
// Nothing here gates a request, so solvability (npm run loesbar / anliegen) is untouched.
import TEXTE from "../../content/dorf/gespraeche.json" with { type: "json" };
import { stream } from "../magic/index.ts";
import type { TimeOfDay } from "../dorf/vocab.ts";
import { whereAt } from "../dorf/routine.ts";
import { BALANCE } from "./balance.ts";
import type { GameContent, Villager } from "./content.ts";
import { day, log, matName, phase, speak, type RunState, type VillagerState } from "./run.ts";

type Texte = { thema: string; beichte: string; abwehr: string; erzaehlt: Record<string, string> };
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
  /** Sample lines said (index), so "Wie geht's" does not repeat. */
  saetze?: number;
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
  return speak(s, c, v, "greeting", {}, "*", false, grussGefuehl(s, v, vs.trust));
}

export type Thema = { readonly id: string; readonly label: string; readonly offen: boolean; readonly warum?: string };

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
  t.push({ id: "befinden", label: "Wie geht's dir?", offen: !used("befinden"), ...(used("befinden") ? { warum: "Heute schon gefragt." } : {}) });
  t.push({ id: "tratsch", label: "Was erzählt man sich?", offen: !used("tratsch"), ...(used("tratsch") ? { warum: "Für heute ist alles erzählt." } : {}) });
  for (const sec of st.spuren ?? []) {
    if (known(s, v.id, sec)) continue;
    const id = `gesehen:${sec}`;
    const ok = vs.trust >= G.gesehenAb;
    t.push({ id, label: "Fragen, was du gesehen hast", offen: ok && !used(id), ...(!ok ? { warum: `Das erzählt ${first(v.name)} dir erst ${braucht(G.gesehenAb)}.` } : used(id) ? { warum: "Heute nicht mehr." } : {}) });
  }
  const tx = texteOf(v.id);
  const lie = v.standingLie;
  if (tx && lie && !st.beichte) {
    if (!st.luege) t.push({ id: "nachbohren", label: tx.thema, offen: true });
    else if (known(s, v.id, lie.protects)) {
      t.push({ id: "vorhalten", label: "Die Lüge vorhalten", offen: !used("vorhalten"), ...(used("vorhalten") ? { warum: "Nicht noch mal heute." } : {}) });
    }
  }
  return t;
}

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

  if (themaId === "befinden") {
    const z: string[] = [];
    const nacht = phase(s) === "night";
    const lost = s.villagers.find((x) => x.lost);
    if (nacht) z.push(`„${speak(s, c, v, "fog_fear", {}) ?? "Nicht so laut. Er hört zu."}“`);
    else if (lost && rng.chance(0.35)) z.push(`„Hat da drüben nicht mal wer gewohnt? Im Haus am Rand. Ich weiß nicht mehr, wer.“ ${name} sieht an dir vorbei.`);
    else {
      const lines = v.voice.sampleLines;
      const i = (st.saetze ?? 0);
      if (i < lines.length) { z.push(`„${lines[i]}“`); st.saetze = i + 1; }
      else z.push(`„${gruss(s, c, v.id) ?? "Geht schon."}“`);
    }
    // Something you notice about them, once: their quirk
    const q = v.quirks[(st.saetze ?? 0) % Math.max(1, v.quirks.length)];
    if (q && !(st.gehoert ?? []).includes(`quirk:${q.text}`)) { (st.gehoert ??= []).push(`quirk:${q.text}`); z.push(`(Dir fällt auf: ${q.text})`); }
    addTrust(vs, G.redenPlus, G.redenBis);
    return { zeilen: z, kind: "voice" };
  }

  if (themaId === "tratsch") {
    const z: string[] = [];
    const heard = (st.gehoert ??= []);
    // Someone else's secret they know: told once they trust you, hinted at before
    for (const { owner, secret } of weissVon(s, c, v)) {
      const key = `ahnung:${owner.id}#${secret.id}`;
      if (vs.trust >= G.wissenAb) {
        z.push(`${name} senkt die Stimme: „Über ${first(owner.name)}. Aber von mir hast du das nicht.“`);
        const text = lerneGeheimnis(s, c, owner.id, secret.id);
        if (text) z.push(text);
        addTrust(vs, 2);
        return { zeilen: z, kind: "win" };
      }
      if (!heard.includes(key)) {
        heard.push(key);
        z.push(`${name} sieht zu ${first(owner.name)}s Haus hinüber und schweigt zu lange. Da ist etwas, das ${name} weiß. (Erzählt ${braucht(G.wissenAb)}.)`);
        log(s, `${v.name} weiß etwas über ${owner.name}. Noch sagt ${name} es dir nicht.`, "voice");
        break;
      }
    }
    const next = bande(s, c, v).find((b) => !heard.includes(`bond:${b.to}`));
    if (next && vs.trust >= bandAb(next.strength)) {
      heard.push(`bond:${next.to}`);
      const o = c.villagers.find((x) => x.id === next.to)!;
      z.push(`Über ${o.name}: ${next.note}`);
      addTrust(vs, 1, G.redenBis);
    } else if (next) {
      z.push(`„Über ${first(c.villagers.find((x) => x.id === next.to)!.name)}? Nicht mit dir. Noch nicht.“ (Erzählt ${braucht(bandAb(next.strength))}.)`);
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
      return { zeilen: [`„${tx.beichte}“`, `(${name} sieht erleichtert aus. Und älter.)`], kind: "win" };
    }
    addTrust(vs, G.abwehrMinus);
    return { zeilen: [`„${tx.abwehr}“`, `(${name} glaubt dir nicht genug, um es zuzugeben. ${braucht(G.beichteAb)}.)`], kind: "danger" };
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
  const out: Antwort[] = [];
  // Seen up close, or (for what happens indoors) through the door you knock on
  const sp = nah || whereAt(v, PHASE_TO_TIME[phase(s)]!).at === "haus" ? verdaechtig(s, v) : null;
  if (sp) {
    (stand(s, v.id).spuren ??= []).push(sp.secret);
    log(s, `Dir fällt etwas auf an ${v.name}: ${sp.does}`, "fog");
    out.push({ zeilen: [`Dir fällt etwas auf: ${sp.does}`, vs.trust >= G.gesehenAb ? "(Du könntest fragen.)" : `(Merk es dir. Fragen kannst du ${braucht(G.gesehenAb)}.)`], kind: "info" });
  }
  out.push(...gaben(s, c, v, vs));
  return out;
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
      const text = `${name} drückt dir etwas in die Hand${m ? `: ${G.gabeZutaten}× ${matName(s, m.id)}` : ""}. „Für die Werkstatt. Sag keinem, dass es von mir ist.“`;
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

// ---------- Chronik: the keeper's notes on the people ----------

export type ChronikEintrag = {
  readonly id: string;
  readonly name: string;
  readonly trade: string;
  readonly lost: boolean;
  readonly trust: number;
  readonly wort: string;
  readonly geheimnisse: readonly { readonly text: string; readonly known: boolean }[];
  readonly spuren: readonly string[];
  readonly ahnungen: readonly string[];
  readonly behauptung: { readonly text: string; readonly gelogen: boolean; readonly gestanden: boolean } | null;
  readonly gehoert: readonly string[];
  readonly gabe: boolean;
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
      return b && o ? `Über ${o.name}: ${b.note}` : "";
    }).filter(Boolean);
    const ahnungen = (st.gehoert ?? []).filter((h) => h.startsWith("ahnung:")).flatMap((h) => {
      const [owner, sec] = h.slice(7).split("#");
      if (known(s, owner!, sec!)) return [];
      const o = c.villagers.find((x) => x.id === owner);
      return o ? [`Weiß etwas über ${o.name}. Erzählt ${braucht(G.wissenAb)}.`] : [];
    });
    const spuren = (st.spuren ?? []).filter((sec) => !known(s, v.id, sec)).map((sec) => Object.values(v.routine ?? {}).find((r) => r?.reveals === sec)?.does ?? "").filter(Boolean);
    return [{
      id: v.id, name: vs.lost ? verblasst(v.name, s.seed) : v.name, trade: v.trade, lost: vs.lost, trust: vs.trust, wort: vertrauenWort(vs.trust),
      geheimnisse: v.secrets.map((x) => ({ text: x.text, known: known(s, v.id, x.id) })),
      spuren, ahnungen,
      behauptung: lie && st.luege ? { text: lie.claim, gelogen: known(s, v.id, lie.protects), gestanden: !!st.beichte } : null,
      gehoert, gabe: gabeWartet(s, v.id),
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
  if (s.villagers.some((x) => x.lost) && rnd() < 0.2) return pick(ZURUFE.vergessen);
  if (rnd() < 0.3) return pick(v.voice.sampleLines);
  return pick(vs.trust < 0 ? ZURUFE.kalt : vs.trust < G.stufen[1]! ? ZURUFE.lau : ZURUFE.warm);
}
