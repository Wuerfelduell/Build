import type { Block, Villager } from "./schema.ts";
import { FEELINGS, type Feeling, type Occasion, type Placeholder } from "./vocab.ts";
import { placeholdersOf } from "./check.ts";

// Voice filter, ported in short from Forge's src/village/voice/voice.ts: pick a block that fits the
// moment and the speaker, fill it with facts, put the speaker's voice on it. Deterministic per rng.
// The game never invents text: it only picks, fills and voices.

export type Facts = Partial<Record<Placeholder, string>>;
export type Query = {
  occasion: Occasion;
  feeling: Feeling;
  /** honest/lying/hiding, sure/unsure, or "*" for occasions without a stance. */
  stance: string;
  domain?: string;
  secret?: string;
};

const NEIGHBOURS: Readonly<Record<Feeling, readonly Feeling[]>> = {
  fear: ["distrust", "grief"],
  hope: ["gratitude", "fear"],
  anger: ["distrust", "grief"],
  grief: ["fear", "indifference"],
  gratitude: ["hope", "indifference"],
  greed: ["distrust", "indifference"],
  distrust: ["anger", "indifference"],
  indifference: ["distrust", "greed"],
  madness: ["fear", "hope"],
};

/** How often a fitting signature line wins over the shared bank (Forge settled on 0.5). */
export const OWN_VOICE = 0.5;

function fits(b: Block, q: Query, v: Villager, facts: Facts, feeling: Feeling): boolean {
  if (b.occasion !== q.occasion) return false;
  if (b.feeling !== "*" && b.feeling !== feeling) return false;
  if (b.stance !== "*" && b.stance !== q.stance) return false;
  if (b.villager !== undefined && b.villager !== v.id) return false;
  if (b.secret !== undefined && b.secret !== q.secret) return false;
  if (b.temperament !== undefined && !b.temperament.includes(v.temperament)) return false;
  if (b.fog !== undefined && !b.fog.includes(v.fog)) return false;
  if (b.domain !== undefined && (q.domain === undefined || !b.domain.includes(q.domain as never))) return false;
  if (b.tags.some((t) => v.voiceRules.forbiddenTags.includes(t))) return false;
  if (b.tags.includes("child") && v.age >= 16) return false;
  if (b.tags.includes("old") && v.age <= 70) return false;
  if (b.tags.includes("flirt") && v.age < 18) return false;
  for (const p of placeholdersOf(b.text)) if (p !== "Anrede" && (facts[p as Placeholder] ?? "") === "") return false;
  return true;
}

function weighted(rng: () => number, items: readonly (readonly [Block, number])[]): Block {
  let r = rng() * items.reduce((s, [, w]) => s + w, 0);
  for (const [b, w] of items) if ((r -= w) < 0) return b;
  return items[items.length - 1]![0];
}

/** Signature lines first (OWN_VOICE), then the shared bank, unused before used, neighbours as fallback. */
export function pickBlock(blocks: readonly Block[], q: Query, v: Villager, facts: Facts, used: Set<string>, rng: () => number): Block | null {
  const order = [q.feeling, ...NEIGHBOURS[q.feeling], ...FEELINGS.filter((f) => f !== q.feeling && !NEIGHBOURS[q.feeling].includes(f))];
  const take = (list: Block[], feeling: Feeling) => {
    const b = weighted(rng, list.map((x) => [x, x.weight * (x.feeling === feeling ? 3 : 1) * (x.stance === q.stance ? 2 : 1)] as const));
    used.add(b.id);
    return b;
  };
  const own = blocks.filter((b) => b.villager === v.id);
  if (own.length > 0 && rng() < OWN_VOICE)
    for (const f of order.slice(0, 3)) {
      const pool = own.filter((b) => fits(b, q, v, facts, f) && !used.has(b.id));
      if (pool.length > 0) return take(pool, f);
    }
  for (const allowUsed of [false, true])
    for (const f of order) {
      const pool = blocks.filter((b) => b.villager === undefined && fits(b, q, v, facts, f) && (allowUsed || !used.has(b.id)));
      if (pool.length > 0) return take(pool, f);
    }
  return null;
}

/** Fill placeholders, apply the voice (address, word swaps, rare prefix or suffix), tidy up. */
export function render(b: Block, v: Villager, facts: Facts, rng: () => number): string {
  const r = v.voiceRules;
  let t = b.text;
  if (r.address === "") t = t.replace(/,?\s*\{Anrede\}\s*,?/g, " ");
  t = t.replace(/\{([A-Za-z]+)\}/g, (_, p: string) => (p === "Anrede" ? r.address : (facts[p as Placeholder] ?? "")));
  // Whole words only: whoever says "Wetter" for the fog still lives at the "Nebelrand"
  for (const x of r.replace) t = t.replace(new RegExp(`(?<!\\p{L})${x.from}(?=s?(?!\\p{L}))`, "gu"), x.to);
  if (b.villager === undefined && !/\?\s*$/.test(t) && rng() < r.affixChance) {
    const pre = r.prefixes.length > 0 && (r.suffixes.length === 0 || rng() < 0.5);
    const list = pre ? r.prefixes : r.suffixes;
    if (list.length > 0) {
      const a = list[Math.floor(rng() * list.length)]!;
      t = pre ? `${a} ${t}` : `${t} ${a}`;
    }
  }
  // Shown in quotes, so a quote inside gets the inner ones
  return tidy(t.replaceAll("„", "‚").replaceAll("“", "‘"));
}

export function tidy(t: string): string {
  let s = t.replace(/\s+/g, " ").replace(/\s+([.,!?;:…])/g, "$1").replace(/,([.!?])/g, "$1").replace(/^[\s,]+/, "").trim();
  s = s.replace(/^([„"]?)(\p{Ll})/u, (_, q: string, c: string) => q + c.toUpperCase());
  return s.replace(/([.!?]\s+[„"]?)(\p{Ll})/gu, (_, a: string, c: string) => a + c.toUpperCase());
}

/** mulberry32, the same seeded PRNG Forge uses. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
