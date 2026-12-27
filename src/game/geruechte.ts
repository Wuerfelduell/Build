// Rumours about the magic (docs: MAGIC.md "rumour distortions", content field `lore`): what the people of Letzthof
// picked up from the old master, each bent her own way. A hint names a real law of this world, but the villager may
// tell it true, only half, with the wrong hour or vessel (shifted), the wrong way round (inverted), or tell a
// superstition instead. The keeper never learns which from the words, only by checking at the bench. Once a law is
// in the codex, the Leute book shows whether that person had told it right: you learn whom to believe.
// Hints are optional help: nothing here is needed to solve anything.
import {
  MOON_LABEL, PHASE_LABEL, PHASE_WANN, PROCESS_LABEL, TAG_LABEL, TAG_MIT, TAG_WORT, VESSELS, WEATHER_LABEL, describeLaw, sinnWort, stream,
  type Law, type World,
} from "../magic/index.ts";
import { imGefaess } from "../magic/grammar/vessels.ts";
import type { Villager } from "./content.ts";
import { stufe } from "./gerede-werte.ts";
import type { RunState } from "./run.ts";

export type Hinweis = { readonly law: string | null; readonly d: string; readonly text: string };

type Kind = "phase" | "weather" | "moon" | "vessel" | "process" | "tag";
const LABELS: Record<Kind, Record<string, string>> = {
  phase: PHASE_LABEL, weather: WEATHER_LABEL, moon: MOON_LABEL,
  vessel: Object.fromEntries(VESSELS.map((v) => [v.id, v.name])),
  process: Object.fromEntries(Object.entries(PROCESS_LABEL).filter(([k]) => k !== "none")),
  tag: TAG_LABEL,
};
const ORDER: Kind[] = ["phase", "weather", "moon", "vessel", "process", "tag"];

/** What a law hangs on (the hour, the weather, the vessel ...), if anything. */
function trigger(law: Law): { kind: Kind; value: string; label: string } | null {
  for (const kind of ORDER) {
    const v = law.params[kind];
    if (typeof v === "string" && LABELS[kind][v]) return { kind, value: v, label: LABELS[kind][v]! };
  }
  return null;
}

/** Which laws a lore topic is about (content vocab HINT_TOPICS). */
function fitsTopic(law: Law, topic: string): boolean {
  const t = trigger(law);
  if (topic === "time") return t?.kind === "phase";
  if (topic === "weather" || topic === "moon" || topic === "vessel" || topic === "process") return t?.kind === topic;
  if (topic.startsWith("tag:")) return law.params.tag === topic.slice(4) || law.params.a === topic.slice(4) || law.params.b === topic.slice(4);
  if (topic === "order" || topic === "dose") return law.stage === "mix";
  if (topic === "fog") return /Nebel/.test(law.template) || law.template.includes("fog");
  return false;
}

const SUPERSTITIONS = [
  "Nie mit der linken Hand umrühren. Dann gerinnt es dir im Topf.",
  "Wer beim Brauen pfeift, ruft was, das zuhört.",
  "Ein Löffel mehr für den, der zuschaut. Sonst holt er sich's selber.",
  "Was du am Freitag braust, das wirkt erst am Sonntag. Oder nie.",
  "Rotes Garn um den Topf, dann platzt er nicht.",
  "Salz über die Schulter, bevor du anfängst. Über die linke. Die rechte ist für die Toten.",
  "Ein Haar von dem, für den es ist. Ohne das wirkt gar nichts.",
  "Nicht in den Kessel schauen, wenn er brodelt. Er schaut zurück.",
  "Der alte Meister hat jedem Gebräu einen Namen gegeben. Ohne Namen wird es böse.",
  "Bei offenem Fenster brauen, damit das Schlechte rauskann.",
];

const FRAMES = [
  "Der alte Meister hat mal gesagt:",
  "Hab ich dem Meister über die Schulter geguckt. Er hat dabei gemurmelt:",
  "Das weiß hier jeder. Oder wusste es:",
  "Ich sag dir, was ich gehört hab:",
  "Schreib's dir auf, wenn du willst:",
];

const gross = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** Every way a trigger can stand in a law's sentence ("in der Nacht", "Flüssigem"), in the same order for every value. */
function wortlaute(kind: Kind, value: string): string[] {
  if (kind === "phase") { const w = PHASE_WANN[value as keyof typeof PHASE_WANN]; return [w, gross(w)]; }
  if (kind === "vessel") return [imGefaess(LABELS.vessel[value]!), LABELS.vessel[value]!];
  if (kind === "tag") { const t = value as keyof typeof TAG_WORT; return [TAG_MIT[t], TAG_WORT[t], TAG_LABEL[t]]; }
  return [LABELS[kind][value]!, gross(LABELS[kind][value]!)];
}

function shift(text: string, law: Law, world: World, rnd: () => number): string | null {
  const t = trigger(law);
  if (!t) return null;
  const alt = wortlaute(t.kind, t.value), i = alt.findIndex((w) => text.includes(w));
  if (i < 0) return null;
  const others = Object.keys(LABELS[t.kind]).filter((k) => k !== t.value && (t.kind !== "vessel" || world.vessels.includes(k)));
  if (!others.length) return null;
  return text.split(alt[i]!).join(wortlaute(t.kind, others[Math.floor(rnd() * others.length)]!)[i]!);
}

const LOESCHEN = "löschen einander: das Schwächere verschwindet, das Stärkere verliert genauso viel.";
const SCHAUKELN = "schaukeln einander auf: Wo beide sind, wird jedes stärker.";

function invert(text: string, law: Law, world: World): string | null {
  const ch = typeof law.params.axis === "number" ? world.axes[law.params.axis]?.channel : null;
  if (ch) for (const fall of ["wer", "wen", "wem"] as const) {
    const neg = sinnWort(ch, -1, fall), pos = sinnWort(ch, 1, fall);
    if (text.includes(neg) !== text.includes(pos)) return text.includes(pos) ? text.split(pos).join(neg) : text.split(neg).join(pos);
  }
  if (text.includes("löschen einander:")) return text.replace(/löschen einander:.*$/, SCHAUKELN);
  if (text.includes("schaukeln einander auf:")) return text.replace(/schaukeln einander auf:.*$/, LOESCHEN);
  const swaps: [string, string][] = [["verdoppelt sich", "schweigt"], ["verstummt", "verdoppelt sich"], ["doppelt", "halb"], ["niemals zusammen", "immer zusammen"]];
  for (const [a, b] of swaps) if (text.includes(a)) return text.replace(a, b);
  return null;
}

function partial(text: string, law: Law): string {
  const t = trigger(law);
  if (t) return `${t.kind === "vessel" ? imGefaess(t.label) : t.kind === "phase" ? gross(PHASE_WANN[t.value as keyof typeof PHASE_WANN]) : t.kind === "process" ? `Wenn's ${t.label} ist` : t.kind === "tag" ? `Mit ${TAG_MIT[t.value as keyof typeof TAG_MIT]}` : `Bei ${t.label}`}, da ist was anders. Was genau, hat er nie gesagt.`;
  const cut = text.split(/[:.]/)[0]!;
  return `${cut} … Weiter hab ich nicht zugehört.`;
}

/**
 * One hint from this person about a law of the rings opened so far that is not in the codex and that she has not
 * told yet, preferring her lore topics; bent by one of her distortions. Superstition gives no law.
 */
export function geruecht(s: RunState, v: Villager, told: readonly Hinweis[], key: string): Hinweis | null {
  const rng = stream(s.seed, `geruecht-${v.id}-${key}`);
  const rnd = () => rng.next();
  const dist = v.lore.distortions;
  const gewuerfelt = dist[Math.floor(rnd() * dist.length)] ?? "true";
  // What the village thinks of the old master bends it too (gerede.ts): fear leaves superstition, courage the truth
  const rede = stufe(s, "meister");
  const d = rede < 0 ? "superstition" : rede === 2 ? "true" : rede === 1 && gewuerfelt !== "true" ? "partial" : gewuerfelt;
  const frame = FRAMES[Math.floor(rnd() * FRAMES.length)]!;
  if (d === "superstition") {
    const left = SUPERSTITIONS.filter((x) => !told.some((h) => h.text.includes(x)));
    const line = left.length ? left[Math.floor(rnd() * left.length)]! : null;
    return line ? { law: null, d, text: `${frame} „${line}“` } : null;
  }
  const said = new Set(told.map((h) => h.law));
  // Laws whose wording names other laws ("Das Gesetz „L2“ …") are workshop language, not village talk
  const open = s.world.laws.filter((l) => l.ring <= s.ring && !s.codex.includes(l.id) && !said.has(l.id) && !describeLaw(l, s.world).includes("Gesetz „"));
  if (!open.length) return null;
  const fit = open.filter((l) => v.lore.topics.some((t) => fitsTopic(l, t)));
  const pool = fit.length ? fit : open;
  const law = pool[Math.floor(rnd() * pool.length)]!;
  const truth = describeLaw(law, s.world);
  // The distortion that actually applied (a law without an hour cannot get the wrong hour: then it comes out half)
  let eff = d, bent: string | null = null;
  if (d === "inverted") { bent = invert(truth, law, s.world); if (!bent) eff = "shifted"; }
  if (eff === "shifted") { bent = shift(truth, law, s.world, rnd); if (!bent) eff = "partial"; }
  if (eff === "partial") bent = partial(truth, law);
  if (eff === "true" || bent === null) { eff = "true"; bent = truth; }
  return { law: law.id, d: eff, text: `${frame} „${bent}“` };
}

/** After the law is proven (codex): did she tell it right? "wahr", "halb" (true but incomplete), "falsch". */
export function stimmte(s: RunState, h: Hinweis): "wahr" | "halb" | "falsch" | null {
  if (h.d === "superstition") return null;
  if (!h.law || !s.codex.includes(h.law)) return null;
  return h.d === "true" ? "wahr" : h.d === "partial" ? "halb" : "falsch";
}
