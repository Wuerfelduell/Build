import { loadContent } from "./load.ts";
import { pickBlock, prng, render, type Facts, type Query } from "./voice.ts";
import type { Feeling, Occasion } from "./vocab.ts";

// Usage: node src/dorf/probe-cli.ts [bewohner-slug] [anliegen-id] [seed]
// Plays one request through every occasion with placeholder facts, to read how the bank sounds.

const [vSlug = "gerlinde-haas", rId = "brunnen-eisen", seedArg = "1"] = process.argv.slice(2);
const c = loadContent();
const v = c.villagers.find((x) => x.id === `bewohner:${vSlug}`);
const r = c.requests.find((x) => x.id === rId);
if (v === undefined || r === undefined) {
  console.error(`Unbekannt: ${v === undefined ? vSlug : rId}`);
  process.exit(1);
}
const rng = prng(Number(seedArg));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
const other = c.villagers.find((x) => x.id !== v.id);
const facts: Facts = {
  Symptom: pick(r.symptoms),
  Detail: pick(r.details),
  Ding: "das graue Pulver",
  Nebenwirkung: "Das Wasser leuchtet jetzt nachts, ganz schwach, wie ein Auge.",
  Preis: "drei Münzen",
  Frist: "Bis morgen früh",
  Person: other?.name.split(" ")[v.voiceRules.nameStyle === "surname" ? 1 : 0] ?? "der Müller",
  Geruecht: "Man sagt, die zählt nachts ihr Geld im Dunkeln, damit es keiner sieht.",
  Hinweis: "Eisen macht alles leiser, was man reintut.",
  Siedlung: c.settlement?.name ?? "Letzthof",
  ...(r.journey !== undefined ? { Ziel: r.journey.name, ZumZiel: r.journey.nameTo, AmZiel: r.journey.nameAt } : {}),
};
const lies = v.problemHonesty === "often" ? "lying" : v.problemHonesty === "sometimes" ? "hiding" : "honest";
const secret = v.secrets[0]?.id;
const steps: [Occasion, Feeling, string][] = [
  ["greeting", "distrust", "*"],
  ["bring_problem", "fear", lies],
  ["describe_symptom", "fear", lies],
  ...(r.journey !== undefined ? ([["directions", "fear", "*"], ["journey_back", "distrust", "*"]] as [Occasion, Feeling, string][]) : []),
  ["try_item", "distrust", "*"],
  ["side_effect", "anger", "*"],
  ["pay", "greed", "*"],
  ["gossip", "distrust", "*"],
  ["hint", "indifference", "unsure"],
  ["fog_fear", "fear", "*"],
  ["farewell", "indifference", "*"],
];
const used = new Set<string>();
console.log(`${v.name} (${v.trade}) bringt „${r.id}“, Seed ${seedArg}\n`);
for (const [occasion, feeling, stance] of steps) {
  const q: Query = { occasion, feeling, stance, domain: r.domain, ...(secret !== undefined ? { secret } : {}) };
  const b = pickBlock(c.blocks, q, v, facts, used, rng);
  console.log(`[${occasion}] ${b === null ? "(kein Baustein)" : render(b, v, facts, rng)}${b !== null ? `   ‹${b.id}›` : ""}`);
}
