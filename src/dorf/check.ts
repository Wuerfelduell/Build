import type { Content } from "./load.ts";
import type { Block } from "./schema.ts";
import { DOMAINS, HIDDEN_TAGS, FEELINGS, FORBIDDEN_PHRASES, OCCASIONS, PLACEHOLDERS, REQUIRED_PLACEHOLDERS, stancesFor, type Occasion } from "./vocab.ts";

// Rules beyond structure: references resolve, nothing 0815, the bank speaks "du", requests stay
// solvable in every world (only effect ids, clues for every constraint). Mirrors Forge's
// check:dorf / check:stimmen, so Codex can work in the same write-check-fix loop.

export type Finding = { severity: "error" | "warning"; code: string; where: string; text: string };
export type CoverageCell = { occasion: Occasion; feeling: string; stance: string; count: number };

/** Blocks per cell before text starts to repeat across runs. */
export const COVERAGE_TARGET = 40;
export const NEAR_DUPLICATE_LIMIT = 3;
/** Share of content words two lines of one occasion may have in common before they count as the same line. */
export const SIMILAR_LIMIT = 0.6;

/** Words that carry nothing; ignored when comparing lines. */
const STOPWORDS = new Set(
  "der die das den dem des ein eine einer einen einem eines und oder aber doch nur noch schon auch so ja nein nicht nichts kein keine ich du er sie es wir ihr mir mich dir dich ihm ihn uns euch mein dein sein ist bin bist sind war hat hab habe hast haben wird kann muss soll will mal da hier dann wenn wie was wer wo zu im in an am auf aus bei mit von vom zum zur für um x".split(" "),
);
const contentWords = (t: string): Set<string> => new Set(norm(t).split(" ").filter((w) => w.length > 2 && !STOPWORDS.has(w)));

/** Pairs of lines in the same occasion that say the same with swapped words (Jaccard over content words). */
export function similarPairs(blocks: readonly Block[], limit = SIMILAR_LIMIT): [Block, Block, number][] {
  const out: [Block, Block, number][] = [];
  const byOcc = new Map<string, Block[]>();
  for (const b of blocks) {
    if (b.villager !== undefined) continue;
    const l = byOcc.get(b.occasion);
    if (l === undefined) byOcc.set(b.occasion, [b]);
    else l.push(b);
  }
  for (const list of byOcc.values()) {
    const all = list.map((b) => contentWords(b.text));
    // Words in many lines of this occasion (Nebel, Brunnen) say little about sameness and make the index slow.
    const df = new Map<string, number>();
    for (const ws of all) for (const w of ws) df.set(w, (df.get(w) ?? 0) + 1);
    const common = Math.max(40, list.length * 0.02);
    const words = all.map((ws) => new Set([...ws].filter((w) => df.get(w)! <= common)));
    const index = new Map<string, number[]>();
    words.forEach((ws, i) => {
      const shared = new Map<number, number>();
      for (const w of ws) for (const j of index.get(w) ?? []) shared.set(j, (shared.get(j) ?? 0) + 1);
      for (const [j, n] of shared) {
        if (n < 3) continue;
        const jac = n / (ws.size + words[j]!.size - n);
        if (jac >= limit) out.push([list[j]!, list[i]!, jac]);
      }
      for (const w of ws) {
        const l = index.get(w);
        if (l === undefined) index.set(w, [i]);
        else l.push(i);
      }
    });
  }
  return out;
}
export const VILLAGE_TARGET = { people: 60, anchors: 4, settlers: 20, maxPerTrade: 3 } as const;
export const REQUESTS_PER_DOMAIN = 12;

export const norm = (t: string): string =>
  t.toLowerCase().replace(/\{[a-z]+\}/gi, "x").replace(/[„“”"'’.,!?;:()…–-]/g, " ").replace(/\s+/g, " ").trim();

const PLACEHOLDER_RE = /\{([^{}\s]+)\}/g;
export const placeholdersOf = (t: string): string[] => [...t.matchAll(PLACEHOLDER_RE)].map((m) => m[1]!);

/** The keeper says "du" to everyone and the bank answers in kind (copied from Forge's voice.ts). */
export function formalAddress(text: string): boolean {
  return /[^.!?…:„"\s]\s+(Sie|Ihnen|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihres)\b/.test(text);
}


export function checkContent(c: Content, opts: { target?: number } = {}) {
  const findings: Finding[] = [];
  const add = (severity: Finding["severity"], code: string, where: string, text: string) => findings.push({ severity, code, where, text });
  for (const i of c.issues) add("error", "FORMAT", i.path, i.text);

  const forbidden = (where: string, t: string) => {
    const n = norm(t);
    for (const f of FORBIDDEN_PHRASES) if (n.includes(norm(f))) add("error", "FORBIDDEN_PHRASE", where, `Verbotene Floskel „${f}“.`);
    if (/TODO|XXX|lorem/i.test(t)) add("error", "PLACEHOLDER_TEXT", where, "Platzhaltertext.");
  };

  // ---- Bewohner ----
  const ids = new Set(c.villagers.map((v) => v.id));
  const secretsOf = new Map(c.villagers.map((v) => [v.id, new Set(v.secrets.map((s) => s.id))]));
  const names = new Map<string, string>();
  const trades = new Map<string, number>();
  for (const v of c.villagers) {
    const w = v.id;
    const twin = names.get(v.name);
    if (twin !== undefined) add("error", "DUPLICATE_NAME", w, `Gleicher Name wie ${twin}.`);
    names.set(v.name, w);
    trades.set(v.trade, (trades.get(v.trade) ?? 0) + 1);
    const sids = new Set<string>();
    for (const s of v.secrets) {
      if (sids.has(s.id)) add("error", "DUPLICATE_SECRET", w, `Geheimnis „${s.id}“ doppelt.`);
      sids.add(s.id);
      for (const k of s.knownBy) if (!ids.has(k)) add("warning", "UNKNOWN_PERSON", w, `Geheimnis „${s.id}“: ${k} gibt es (noch) nicht.`);
      if (s.knownBy.includes(w)) add("error", "SELF_REFERENCE", w, `Geheimnis „${s.id}“: knownBy enthält die Person selbst.`);
    }
    for (const [t, st] of Object.entries(v.routine ?? {})) if (st?.reveals !== undefined && !sids.has(st.reveals)) add("error", "UNKNOWN_SECRET", w, `routine.${t}.reveals „${st.reveals}“ ist kein eigenes Geheimnis.`);
    if (!sids.has(v.standingLie.protects)) add("error", "LIE_PROTECTS_NOTHING", w, `standingLie.protects „${v.standingLie.protects}“ ist kein eigenes Geheimnis.`);
    for (const b of v.bonds) {
      if (!ids.has(b.to)) add("warning", "UNKNOWN_PERSON", w, `Bindung zu ${b.to}, die es (noch) nicht gibt.`);
      if (b.to === w) add("error", "SELF_REFERENCE", w, "Bindung zu sich selbst.");
      if (v.age < 18 && b.kind === "love") add("error", "MINOR_LOVE", w, "Unter 18: keine Liebesbindung.");
    }
    if (v.bonds.length < 2) add("warning", "FEW_BONDS", w, `Nur ${v.bonds.length} Bindung(en), vorgesehen sind mindestens 2.`);
    if (v.tier === "settler" && v.ring === 0) add("error", "SETTLER_RING", w, "settler kommen aus dem Nebel: ring muss mindestens 1 sein.");
    if (v.tier !== "settler" && v.ring !== 0) add("error", "CORE_RING", w, "anchor und core wohnen in der Siedlung: ring 0.");
    if (v.price.takes.some((p) => v.price.insultedBy.includes(p))) add("error", "PRICE_CONFLICT", w, "Nimmt eine Zahlungsart, die sie zugleich beleidigt.");
    if (v.lore.topics.length === 0) add("warning", "NO_LORE", w, "Weiß nichts über Magie (lore.topics leer).");
    for (const l of [...v.voice.sampleLines, v.standingLie.claim]) {
      forbidden(w, l);
      if (formalAddress(l)) add("error", "FORMAL_ADDRESS", w, `Siezt den Meister: „${l}“`);
    }
  }
  for (const [t, n] of trades) if (n > VILLAGE_TARGET.maxPerTrade) add("warning", "TRADE_CROWDED", "bewohner", `${n}× „${t}“, höchstens ${VILLAGE_TARGET.maxPerTrade}.`);

  // ---- Anliegen ----
  const rids = new Set<string>();
  for (const r of c.requests) {
    const w = `anliegen:${r.id}`;
    if (rids.has(r.id)) add("error", "DUPLICATE_ID", w, "id doppelt.");
    rids.add(r.id);
    for (const t of [...r.symptoms, ...r.details, r.ifIgnored.text, ...Object.values(r.outcomes)]) {
      forbidden(w, t!);
      if (/[{}]/.test(t!)) add("error", "PLACEHOLDER_IN_REQUEST", w, `Anliegen-Texte haben keine Platzhalter: „${t}“`);
    }
    for (const e of r.needs.anyOf) if (r.outcomes[e] === undefined) add("warning", "OUTCOME_MISSING", w, `Kein Ausgang für Wirkung „${e}“.`);
    for (const e of Object.keys(r.outcomes)) if (!r.needs.anyOf.includes(e as never)) add("error", "OUTCOME_UNNEEDED", w, `Ausgang für „${e}“, das nicht in needs.anyOf steht.`);
    const req = r.constraints.filter((k) => k.kind === "requireTag").map((k) => (k as { tag: string }).tag);
    const forb = r.constraints.filter((k) => k.kind === "forbidTag").map((k) => (k as { tag: string }).tag);
    if (req.some((t) => forb.includes(t))) add("error", "CONSTRAINT_CONFLICT", w, "Ein Tag ist zugleich verlangt und verboten.");
    if (r.constraints.filter((k) => k.kind === "useAt").length > 1) add("error", "CONSTRAINT_CONFLICT", w, "Höchstens eine Tageszeit (useAt).");
    if (r.ring === 0 && r.needs.minPotency > 2) add("error", "POTENCY_RING0", w, "Ring 0: minPotency höchstens 2.");
    if (r.ring === 0 && r.constraints.some((k) => (k.kind === "forbidTag" || k.kind === "requireTag") && HIDDEN_TAGS.includes(k.tag))) add("warning", "HIDDEN_TAG_RING0", w, "Ring 0 mit verborgenem Tag: sehr schwer.");
    if (r.constraints.length > 3) add("warning", "TOO_STRICT", w, "Mehr als 3 Bedingungen: kaum lösbar.");
    for (const k of ["gone", "hurt", "house"] as const) for (const v of r.ifIgnored[k] ?? []) if (!ids.has(v)) add("error", "UNKNOWN_PERSON", w, `ifIgnored.${k}: ${v} gibt es nicht.`);
    for (const v of r.askers.villagers ?? []) if (!ids.has(v)) add("warning", "UNKNOWN_PERSON", w, `askers: ${v} gibt es (noch) nicht.`);
    if (r.journey !== undefined && r.journey.ring < r.ring) add("error", "JOURNEY_RING", w, "Das Ziel liegt in einem inneren Ring als das Anliegen selbst.");
    if (r.deadlineDays === null && r.ifIgnored.consequence !== "none" && r.ifIgnored.consequence !== "trust_loss") add("warning", "NO_DEADLINE", w, "Schwere Folge ohne Frist.");
    const words = norm(r.symptoms.join(" "));
    for (const e of ["reinigen", "binden", "abwehren", "bannen", "rezept", "trank gegen"]) if (words.includes(e)) add("warning", "NAMES_THE_CURE", w, `Symptom nennt die Lösung („${e}“): Symptome beschreiben das Problem, nicht das Mittel.`);
  }

  // Story chains: predecessors exist, lie in the same or an earlier ring, no loops; reveals name real secrets
  const byId = new Map(c.requests.map((r) => [r.id, r]));
  for (const r of c.requests) {
    const w = `anliegen:${r.id}`;
    for (const a of r.after ?? []) {
      const p = byId.get(a);
      if (!p) add("error", "UNKNOWN_REQUEST", w, `after: Anliegen „${a}“ gibt es nicht.`);
      else if (p.ring > r.ring) add("error", "CHAIN_RING", w, `after: „${a}“ kommt erst in Ring ${p.ring}, dieses schon in Ring ${r.ring}.`);
    }
    const seen = new Set<string>();
    const walk = (id: string): boolean => {
      if (id === r.id && seen.size) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return (byId.get(id)?.after ?? []).some(walk);
    };
    if ((r.after ?? []).some((a) => { seen.clear(); seen.add(r.id); return walk(a); })) add("error", "CHAIN_LOOP", w, "after bildet einen Kreis.");
    if (r.reveals?.length && !r.outcomeOther) add("error", "STORY_NO_FALLBACK", w, "reveals braucht outcomeOther: den Ausgang, falls die Welt eine andere Wirkung verlangt.");
    if (r.outcomeOther) forbidden(w, r.outcomeOther);
    for (const rv of r.reveals ?? []) {
      if (!ids.has(rv.villager)) add("error", "UNKNOWN_PERSON", w, `reveals: ${rv.villager} gibt es nicht.`);
      else if (!(secretsOf.get(rv.villager)?.has(rv.secret) ?? false)) add("error", "UNKNOWN_SECRET", w, `reveals: ${rv.villager} hat kein Geheimnis „${rv.secret}“.`);
    }
  }

  // ---- Stimmen ----
  const bids = new Set<string>();
  const texts = new Map<string, string>();
  const known = new Set(Object.keys(PLACEHOLDERS));
  for (const b of c.blocks) {
    const w = `stimme:${b.id}`;
    if (bids.has(b.id)) add("error", "DUPLICATE_ID", w, "id doppelt.");
    bids.add(b.id);
    const n = norm(b.text);
    const twin = texts.get(n);
    if (twin !== undefined) add("error", "DUPLICATE_TEXT", w, `Gleicher Text wie ${twin}.`);
    else texts.set(n, b.id);
    const ph = placeholdersOf(b.text);
    for (const p of ph) if (!known.has(p)) add("error", "UNKNOWN_PLACEHOLDER", w, `Unbekannter Platzhalter {${p}}.`);
    if (/[{}]/.test(b.text.replace(/\{[A-Za-z]+\}/g, ""))) add("error", "BROKEN_BRACES", w, "Klammer ohne gültigen Platzhalter.");
    const need = REQUIRED_PLACEHOLDERS[b.occasion];
    if (need !== undefined && !ph.includes(need)) add("error", "PLACEHOLDER_MISSING", w, `${b.occasion} braucht {${need}}.`);
    if (b.occasion === "gossip" && !ph.includes("Person")) add("error", "PLACEHOLDER_MISSING", w, "gossip braucht {Person}.");
    if (b.occasion === "journey_back" && !ph.some((p) => p.endsWith("Ziel"))) add("warning", "PLACEHOLDER_MISSING", w, "journey_back meist mit {Ziel}, {ZumZiel} oder {AmZiel}.");
    if (ph.some((p) => p.endsWith("Ziel")) && b.occasion !== "directions" && b.occasion !== "journey_back" && b.occasion !== "bring_problem" && b.occasion !== "urge") add("error", "ZIEL_OCCASION", w, "Ziel-Platzhalter nur bei directions, journey_back, bring_problem, urge.");
    if (/\b(zum|zur|beim|vom|am|im)\s+\{Ziel\}/i.test(b.text)) add("error", "ZIEL_CASE", w, "{Ziel} ist Nominativ mit Artikel; nach Präposition {ZumZiel} oder {AmZiel} nehmen.");
    const allowed = new Set(["*", ...stancesFor(b.occasion)]);
    if (!allowed.has(b.stance)) add("error", "STANCE_FOR_OCCASION", w, `Haltung „${b.stance}“ passt nicht zu „${b.occasion}“ (erlaubt: ${[...allowed].join(", ")}).`);
    if (b.villager !== undefined && !ids.has(b.villager)) add("error", "UNKNOWN_VILLAGER", w, `Signatursatz für unbekannte Person ${b.villager}.`);
    if (b.secret !== undefined) {
      if (b.villager === undefined) add("error", "SECRET_WITHOUT_VILLAGER", w, "secret nur bei Signatursätzen.");
      else if (!(secretsOf.get(b.villager)?.has(b.secret) ?? false)) add("error", "UNKNOWN_SECRET", w, `${b.villager} hat kein Geheimnis „${b.secret}“.`);
    }
    if (formalAddress(b.text)) add("error", "FORMAL_ADDRESS", w, "Siezt den Meister; alle duzen ihn.");
    forbidden(w, b.text);
  }
  const openings = new Map<string, Block[]>();
  for (const b of c.blocks) {
    if (b.villager !== undefined) continue;
    const start = norm(b.text).split(" ").slice(0, 5);
    if (start.length < 5) continue;
    const key = `${b.occasion}|${b.feeling}|${b.stance}|${start.join(" ")}`;
    openings.set(key, [...(openings.get(key) ?? []), b]);
  }
  for (const [key, list] of openings)
    if (list.length > NEAR_DUPLICATE_LIMIT) add("warning", "NEAR_DUPLICATE", key.split("|").slice(0, 3).join(" · "), `${list.length} Bausteine beginnen gleich („${key.split("|")[3]} …“): ${list.slice(0, 5).map((b) => b.id).join(", ")}`);

  for (const [a, b, j] of similarPairs(c.blocks))
    add("warning", "SIMILAR_TEXT", `stimme:${b.id}`, `Sagt fast dasselbe wie ${a.id} (${Math.round(j * 100)} % gleiche Wörter): „${a.text}“ / „${b.text}“`);

  // Anliegen: jede Nachfrage soll etwas Neues bringen. Details, die sich gleichen, sind eine Nachfrage zu viel.
  for (const r of c.requests) {
    const pool = [...r.details, ...r.constraints.flatMap((k) => k.clues)];
    const ws = pool.map(contentWords);
    for (let i = 0; i < pool.length; i++)
      for (let j = 0; j < i; j++) {
        const n = [...ws[i]!].filter((w) => ws[j]!.has(w)).length;
        if (n >= 3 && n / (ws[i]!.size + ws[j]!.size - n) >= SIMILAR_LIMIT) add("warning", "SIMILAR_DETAIL", `anliegen:${r.id}`, `Zwei Details sagen fast dasselbe: „${pool[j]}“ / „${pool[i]}“`);
      }
  }

  const shared = c.blocks.filter((b) => b.villager === undefined);
  const target = opts.target ?? COVERAGE_TARGET;
  const coverage: CoverageCell[] = [];
  for (const occasion of OCCASIONS) {
    const pool = shared.filter((b) => b.occasion === occasion);
    for (const feeling of FEELINGS)
      for (const stance of stancesFor(occasion))
        coverage.push({ occasion, feeling, stance, count: pool.filter((b) => (b.feeling === "*" || b.feeling === feeling) && (b.stance === "*" || b.stance === stance)).length });
  }
  const perDomain = Object.fromEntries(DOMAINS.map((d) => [d, c.requests.filter((r) => r.domain === d).length]));
  const errors = findings.filter((f) => f.severity === "error").length;
  return {
    ok: errors === 0,
    findings,
    coverage,
    thin: coverage.filter((x) => x.count < target).length,
    empty: coverage.filter((x) => x.count === 0).length,
    target,
    counts: {
      villagers: c.villagers.length,
      anchors: c.villagers.filter((v) => v.tier === "anchor").length,
      settlers: c.villagers.filter((v) => v.tier === "settler").length,
      requests: c.requests.length,
      journeys: c.requests.filter((r) => r.journey !== undefined).length,
      perDomain,
      blocks: c.blocks.length,
      signatureLines: c.blocks.length - shared.length,
    },
  };
}
