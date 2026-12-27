// Rumours about the magic (docs: MAGIC.md "rumour distortions", content field `lore`): what the people of Letzthof
// picked up from the old master, each bent her own way. A hint names a real law of this world, but the villager may
// tell it true, only half, with the wrong hour or vessel (shifted), the wrong way round (inverted), or tell a
// superstition instead. The keeper never learns which from the words, only by checking at the bench. Once a law is
// in the codex, the Leute book shows whether that person had told it right: you learn whom to believe.
// Hints are optional help: nothing here is needed to solve anything.
import {
  MOON_LABEL, PHASE_LABEL, PROCESS_LABEL, TAG_LABEL, VESSELS, WEATHER_LABEL, describeLaw, stream,
  type Law, type World,
} from "../magic/index.ts";
import { imGefaess } from "../magic/grammar/vessels.ts";
import TEXTE from "../../content/dorf/gespraeche.json" with { type: "json" };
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
  "Jedes Gebräu braucht einen Namen. Ohne Namen wird es böse.",
  "Bei offenem Fenster brauen, damit das Schlechte rauskann.",
];

/** How they lead into it: in their own words, after where they have it from (content/dorf/gespraeche.json `hinweis`). */
const FRAMES = ["Ich sag dir, was ich gehört hab:", "Schreib's dir auf, wenn du willst:"];
const rahmen = (id: string): readonly string[] => (TEXTE as unknown as Record<string, { hinweis?: string[] }>)[id]?.hinweis ?? [];
/** What they say, in their voice: the saying itself in inner quotes, then what they add. */
const spruch = (frame: string, line: string, dazu = "") => `„${frame} ‚${line}‘${dazu && ` ${dazu}`}“`;

function shift(text: string, law: Law, world: World, rnd: () => number): string | null {
  const t = trigger(law);
  if (!t || !text.includes(t.label)) return null;
  const others = Object.entries(LABELS[t.kind]).filter(([k]) => k !== t.value && (t.kind !== "vessel" || world.vessels.includes(k)));
  if (!others.length) return null;
  const [, label] = others[Math.floor(rnd() * others.length)]!;
  // A vessel takes its article along: "Im Eisentopf" becomes "In der Steinschale"
  const satz = t.kind === "vessel" ? text.split(imGefaess(t.label)).join(imGefaess(label)) : text;
  return satz.split(t.label).join(label);
}

const LOESCHEN = "löschen einander: das Schwächere verschwindet, das Stärkere verliert genauso viel";
const SCHAUKELN = "schaukeln einander auf: zeigen beide in dieselbe Richtung, wächst jedes um eins";

function invert(text: string, law: Law, world: World): string | null {
  const axis = law.params.axis;
  if (typeof axis === "number") {
    const [neg, pos] = world.axes[axis]?.poles ?? [];
    if (neg && pos && text.includes(neg) !== text.includes(pos)) return text.includes(pos) ? text.split(pos).join(neg) : text.split(neg).join(pos);
  }
  const swaps: [string, string][] = [[LOESCHEN, SCHAUKELN], [SCHAUKELN, LOESCHEN], ["verdoppelt sich", "schweigt"], ["verstummt", "verdoppelt sich"], ["doppelt", "halb"], ["niemals zusammen", "immer zusammen"]];
  for (const [a, b] of swaps) if (text.includes(a)) return text.replace(a, b);
  return null;
}

function partial(text: string, law: Law): [string, string] {
  const t = trigger(law);
  if (t) return [`${t.kind === "vessel" ? imGefaess(t.label) : t.kind === "process" ? `Wenn's ${t.label} ist,` : `Bei ${t.label}`} wird was anders.`, "Was genau, hat mir keiner gesagt."];
  const cut = text.split(/[:.]/)[0]!;
  return [`${cut} …`, "Weiter hab ich nicht zugehört."];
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
  const frames = [...rahmen(v.id), ...rahmen(v.id), ...FRAMES];
  const frame = frames[Math.floor(rnd() * frames.length)]!;
  if (d === "superstition") {
    const left = SUPERSTITIONS.filter((x) => !told.some((h) => h.text.includes(x)));
    const line = left.length ? left[Math.floor(rnd() * left.length)]! : null;
    return line ? { law: null, d, text: spruch(frame, line) } : null;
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
  let eff = d, bent: string | null = null, dazu = "";
  if (d === "inverted") { bent = invert(truth, law, s.world); if (!bent) eff = "shifted"; }
  if (eff === "shifted") { bent = shift(truth, law, s.world, rnd); if (!bent) eff = "partial"; }
  if (eff === "partial") [bent, dazu] = partial(truth, law);
  if (eff === "true" || bent === null) { eff = "true"; bent = truth; }
  return { law: law.id, d: eff, text: spruch(frame, bent, dazu) };
}

/** After the law is proven (codex): did she tell it right? "wahr", "halb" (true but incomplete), "falsch". */
export function stimmte(s: RunState, h: Hinweis): "wahr" | "halb" | "falsch" | null {
  if (h.d === "superstition") return null;
  if (!h.law || !s.codex.includes(h.law)) return null;
  return h.d === "true" ? "wahr" : h.d === "partial" ? "halb" : "falsch";
}
