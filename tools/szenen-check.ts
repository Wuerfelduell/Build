// node --experimental-transform-types --no-warnings tools/szenen-check.ts
// Read the JSON independently of the game so malformed drafts also get a diagnostic.
import { readFileSync, readdirSync } from "node:fs";
import { bossOfRing } from "../src/combat/wesen.ts";
import { formalAddress, norm, similarPairs } from "../src/dorf/check.ts";
import { whereAt } from "../src/dorf/routine.ts";
import { parseVillager, type Block, type Villager } from "../src/dorf/schema.ts";
import { FORBIDDEN_PHRASES, PLACES, TIMES, type TimeOfDay } from "../src/dorf/vocab.ts";
import { BALANCE } from "../src/game/balance.ts";

type Row = Record<string, unknown>;
const row = (x: unknown): x is Row => typeof x === "object" && x !== null && !Array.isArray(x);
const integer = (x: unknown, min: number, max = Number.MAX_SAFE_INTEGER): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max;
const dir = new URL("../content/dorf/", import.meta.url);
let errors = 0;
function error(id: string, text: string) {
  console.error("FEHLER", id, text);
  errors++;
}
function read(file: string): unknown {
  try {
    return JSON.parse(readFileSync(new URL(file, dir), "utf8"));
  } catch (e) {
    error(file, String(e));
    return null;
  }
}
function fields(id: string, obj: Row, keys: string[]) {
  for (const k of Object.keys(obj)) if (!keys.includes(k)) error(id, "Unbekanntes Feld " + k);
}
function list(id: string, x: unknown, min = 1, max = Infinity): string[] {
  if (!Array.isArray(x) || !x.every(v => typeof v === "string" && v.length) ||
      x.length < min || x.length > max || new Set(x).size !== x.length) {
    error(id, "Liste eindeutiger Schlüssel in zulässiger Länge erwartet");
    return [];
  }
  return x;
}

// Index both whole replies and the individual sentences inside them.
const old = new Map<string, string>();
const segmenter = new Intl.Segmenter("de", { granularity: "sentence" });
function sentences(text: string) {
  const parts = Array.from(segmenter.segment(text), p => norm(p.segment));
  return [norm(text), ...parts.filter(p => p.includes(" "))];
}
function collect(x: unknown, path: string) {
  if (typeof x === "string") for (const s of sentences(x)) old.set(s, path);
  else if (row(x) || Array.isArray(x))
    for (const [k, v] of Object.entries(x)) collect(v, path + "." + k);
}
const people = new Map<string, Villager>();
const secrets = new Set<string>();
for (const file of readdirSync(new URL("bewohner/", dir)).filter(f => f.endsWith(".json"))) {
  const id = file.slice(0, -5);
  const v = parseVillager(id, read("bewohner/" + file));
  if (!v) { error(file, "Ungültige Bewohnerdatei"); continue; }
  people.set(id, v);
  for (const s of v.secrets) secrets.add(id + "#" + s.id);
  collect(v.voice.sampleLines, id + ".sampleLines");
}
const talks = read("gespraeche.json");
collect(talks, "gespraeche.json");
const threads = row(talks) && row(talks._faeden) ? Object.keys(talks._faeden).filter(k => !k.startsWith("_")) : [];
if (!threads.length) error("gespraeche.json", "Keine Fäden gefunden");

const lines: Block[] = [];
const seen = new Map<string, string>();
function prose(id: string, x: unknown, max: number) {
  if (typeof x !== "string" || !norm(x) || x.trim() !== x || /[\r\n{}]/.test(x) || [...x].length > max)
    return error(id, "Fertige Zeile mit 1–" + max + " Zeichen erwartet");
  if (formalAddress(x) || /\bSie\s+(?:sind|tun|[a-zäöüß]+(?:en|ern|eln))\b/u.test(x))
    error(id, "Siezen");
  if (/["”«»‹›‟‚‘]/u.test(x) || /[„“]/u.test(x.replace(/„[^„“]+“/gu, "")))
    error(id, "Nur paarige deutsche Anführungszeichen „…“");
  const key = norm(x);
  for (const f of FORBIDDEN_PHRASES) if (key.includes(norm(f))) error(id, "Verbotene Floskel „" + f + "“");
  const copy = sentences(x).find(s => old.has(s));
  if (copy) error(id, "„" + copy + "“ steht schon in " + old.get(copy));
  if (seen.has(key)) error(id, "Doppelt mit " + seen.get(key));
  seen.set(key, id);
  // A shared occasion lets the village checker compare all lines, including stage directions.
  lines.push({ id, text: x, occasion: "greeting", feeling: "*", stance: "*", weight: 1, tags: [] });
}
function dialogue(id: string, x: unknown, who: string[]) {
  if (!Array.isArray(x) || x.length < 3 || x.length > 7) return error(id, "3 bis 7 Zeilen erwartet");
  const silent = new Set(who);
  let directions = 0;
  x.forEach((l: unknown, i) => {
    const pos = id + ".zeilen[" + i + "]";
    if (!row(l)) return error(pos, "Zeilenobjekt erwartet");
    if ("regie" in l) {
      fields(pos, l, ["regie"]);
      prose(pos, l.regie, 90);
      directions++;
    } else {
      fields(pos, l, ["wer", "text"]);
      if (typeof l.wer !== "string" || !who.includes(l.wer)) error(pos, "Unbeteiligte Stimme " + l.wer);
      else silent.delete(l.wer);
      prose(pos, l.text, 110);
    }
  });
  if (directions > 1) error(id, "Mehrere Regiezeilen");
  if (silent.size) error(id, "Ohne Wortmeldung: " + [...silent].join(", "));
}

const weather = ["clear", "rain", "storm", "frost", "mist"];
function conditions(id: string, w: Row, n: number) {
  fields(id, w, ["nebelMin", "nebelMax", "tagMin", "tagMax", "verlorenMin", "wetter", "geheimnis", "faden", "vertrauen", "boss", "gewonnen"]);
  for (const [min, max, lo, hi] of [["nebelMin", "nebelMax", 0, 9], ["tagMin", "tagMax", 1, Number.MAX_SAFE_INTEGER]] as const) {
    for (const k of [min, max]) if (k in w && !integer(w[k], lo, hi)) error(id, "Ungültige Grenze " + k);
    if (integer(w[min], lo, hi) && integer(w[max], lo, hi) && w[min] > w[max]) error(id, min + " > " + max);
  }
  if ("verlorenMin" in w && !integer(w.verlorenMin, 0, people.size - n)) error(id, "Unmögliche Verlustzahl");
  if ("wetter" in w) for (const a of list(id + ".wetter", w.wetter)) if (!weather.includes(a)) error(id, "Unbekanntes Wetter " + a);
  if ("geheimnis" in w && (typeof w.geheimnis !== "string" || !secrets.has(w.geheimnis))) error(id, "Unbekanntes Geheimnis " + w.geheimnis);
  if ("faden" in w && (typeof w.faden !== "string" || !threads.includes(w.faden))) error(id, "Unbekannter Faden " + w.faden);
  if ("boss" in w && (!integer(w.boss, 0) || !bossOfRing(w.boss))) error(id, "Kein Boss in Ring " + w.boss);
  if ("gewonnen" in w && w.gewonnen !== true) error(id, "gewonnen muss true sein");
  if ("vertrauen" in w) {
    const t = w.vertrauen;
    if (!row(t)) return error(id, "Objekt für vertrauen erwartet");
    fields(id + ".vertrauen", t, ["wer", "min"]);
    if (typeof t.wer !== "string" || !people.has(t.wer) || !integer(t.min, -100, 100)) error(id, "Ungültiges Vertrauen");
  }
}

const places = PLACES.filter(p => p !== "haus" && p !== "unterwegs");
type Entry = { id: string; who: string[]; ring: number; after: string[]; times: TimeOfDay[]; place: unknown; w: Row };
const entries = new Map<string, Entry>();
const pairs = new Set<string>();
const clues = new Map<string, number>();
function scene(x: unknown, index: number) {
  const pos = "szenen.json[" + index + "]";
  if (!row(x)) return error(pos, "Szenenobjekt erwartet");
  if (typeof x.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x.id) || entries.has(x.id))
    return error(pos, "Fehlende, ungültige oder doppelte id " + x.id);
  const id = x.id;
  fields(id, x, ["id", "wer", "ort", "zeit", "ring", "wenn", "nach", "spur", "zeilen"]);
  const who = list(id + ".wer", x.wer, 2, 3);
  const after = list(id + ".nach", x.nach, 0);
  const times = list(id + ".zeit", x.zeit).filter((t): t is TimeOfDay => {
    if (TIMES.some(a => a === t)) return true;
    error(id, "Unbekannte Tageszeit " + t);
    return false;
  });
  if (!places.some(p => p === x.ort)) error(id, "Ungültiger Ort " + x.ort);
  const ring = integer(x.ring, 0, 3) ? x.ring : -1;
  if (ring < 0) error(id, "Ring 0 bis 3 erwartet");
  const cast: Villager[] = [];
  who.forEach((slug, i) => {
    const v = people.get(slug);
    if (!v) return error(id, "Unbekannte Person " + slug);
    if (v.ring > ring) error(id, v.name + " kommt erst in Ring " + v.ring);
    cast.push(v);
    for (const other of who.slice(i + 1)) pairs.add([slug, other].sort().join("/"));
  });
  for (const time of times) {
    if (!cast.some(v => whereAt(v, time).at === x.ort)) error(id, time + ": laut Routine niemand am Ort");
    if (time === "night") for (const v of cast) if (whereAt(v, time).at === "haus") error(id, v.name + " schläft");
  }
  if ("spur" in x) {
    if (typeof x.spur !== "string" || !secrets.has(x.spur)) error(id, "Unbekannte Spur " + x.spur);
    else clues.set(x.spur, (clues.get(x.spur) ?? 0) + 1);
  }
  const w = row(x.wenn) ? x.wenn : {};
  if ("wenn" in x && !Object.keys(w).length) error(id, "wenn braucht mindestens eine Bedingung");
  conditions(id + ".wenn", w, who.length);
  dialogue(id, x.zeilen, who);
  entries.set(id, { id, who, ring, after, times, place: x.ort, w });
}
const raw = read("szenen.json");
if (Array.isArray(raw)) raw.forEach(scene);
else error("szenen.json", "Liste erwartet");
const reported = new Set<string>();
function near(a: Block, b: Block, score: number) {
  const pair = a.id + "/" + b.id;
  if (reported.has(pair) || norm(a.text) === norm(b.text)) return;
  reported.add(pair);
  error(b.id, "Fast gleich wie " + a.id + " (" + Math.round(100 * score) + " %)");
}
for (const [a, b, score] of similarPairs(lines)) near(a, b, score);

// The village check needs three shared content words. Compare character
// trigrams too, so a short reply with a changed ending is still caught.
function trigrams(text: string) {
  const s = norm(text);
  const grams = new Set<string>();
  for (let i = 0; i + 3 <= s.length; i++) grams.add(s.slice(i, i + 3));
  return grams;
}
const grams = lines.map(l => trigrams(l.text));
const threshold = 0.70;
grams.forEach((b, i) => {
  for (let j = 0; j < i; j++) {
    const a = grams[j]!;
    if (Math.min(a.size, b.size) < threshold * Math.max(a.size, b.size)) continue;
    let shared = 0;
    for (const g of a) if (b.has(g)) shared++;
    const score = shared / (a.size + b.size - shared);
    if (shared >= 3 && score >= threshold) near(lines[j]!, lines[i]!, score);
  }
});
for (const [key, count] of clues) if (count > 2) error(key, count + " Spuren, höchstens zwei erlaubt");

// Earliest possible listening slot along a chain. A new day resets the weather
// but still has to respect the sixty-minute pause across dawn.
type Slot = { day: number; minute: number; weather: string[]; today: number };
function earliest(s: Entry, previous?: Slot): Slot | null {
  const first = Math.max(integer(s.w.tagMin, 1) ? s.w.tagMin : 1, previous?.day ?? 1);
  const last = integer(s.w.tagMax, 1) ? s.w.tagMax : Infinity;
  const allowed = Array.isArray(s.w.wetter) ? s.w.wetter : weather;
  // The day after the earliest candidate always has a fresh quota.
  for (const day of [first, first + 1]) {
    if (day > last) break;
    const same = previous?.day === day ? previous : undefined;
    const possible = (same?.weather ?? weather).filter(w => allowed.includes(w));
    if (!possible.length || same?.today === 3) continue;
    const ready = previous ? previous.minute + 60 - (day - previous.day) * 1440 : 0;
    let start = 0;
    for (const [i, t] of TIMES.entries()) {
      const end = start + BALANCE.phaseShares[i]! * 1440;
      if (s.times.includes(t) && ready < end)
        return { day, minute: Math.max(start, ready), weather: possible, today: (same?.today ?? 0) + 1 };
      start = end;
    }
  }
  return null;
}
const active = new Set<string>();
const slots = new Map<string, Slot | null>();
function visit(s: Entry): Slot | null {
  if (active.has(s.id)) { error(s.id, "Kreis in nach"); return null; }
  if (slots.has(s.id)) return slots.get(s.id)!;
  active.add(s.id);
  let latest: Slot | undefined;
  let reachable = true;
  for (const id of s.after) {
    const p = entries.get(id);
    if (!p) { error(s.id, "Unbekannter Vorgänger " + id); reachable = false; continue; }
    if (p.ring > s.ring) error(s.id, "Vorgänger aus späterem Ring " + id);
    const slot = visit(p);
    if (!slot) reachable = false;
    else if (!latest || slot.day > latest.day || (slot.day === latest.day && slot.minute > latest.minute)) latest = slot;
  }
  const slot = reachable ? earliest(s, latest) : null;
  if (!slot) error(s.id, "Keine erreichbare Folge von Tagen, Tageszeiten und Wetter");
  slots.set(s.id, slot);
  active.delete(s.id);
  return slot;
}
const all = [...entries.values()];
for (const s of all) visit(s);
const next = (s: Entry) => all.filter(p => p.after.includes(s.id));
let arcs = 0;
for (const a of all.filter(s => !s.after.length)) {
  const children = next(a);
  if (!children.length) continue;
  const b = children[0]!;
  const ends = next(b);
  const c = ends[0];
  if (children.length !== 1 || ends.length !== 1 || !c || next(c).length || b.after.length !== 1 || c.after.length !== 1)
    error(a.id, "Dreiteiler mit je einem direkten Vorgänger erwartet");
  else if (a.who.filter(id => b.who.includes(id) && c.who.includes(id)).length < 2)
    error(a.id, "Kein durchgehendes Paar im Bogen");
  else if (slots.get(c.id)) arcs++;
}

const reactions = {
  "Hoher Nebel": (w: Row) => integer(w.nebelMin, 4, 9),
  "Sturm oder Frost": (w: Row) => Array.isArray(w.wetter) && w.wetter.some(a => a === "storm" || a === "frost"),
  Verluste: (w: Row) => integer(w.verlorenMin, 1),
  Fäden: (w: Row) => typeof w.faden === "string" && threads.includes(w.faden),
  Bosse: (w: Row) => integer(w.boss, 0) && !!bossOfRing(w.boss),
  Sieg: (w: Row) => w.gewonnen === true,
};
let missed = 0;
function target(label: string, value: number, goal: number, op: "=" | "≥" | "≤" = "≥") {
  const ok = op === "=" ? value === goal : op === "≥" ? value >= goal : value <= goal;
  if (!ok) missed++;
  console.log(`| ${label} | ${value}${ok ? "" : " ✗"} | ${op} ${goal} |`);
}
const count = (test: (e: Entry) => boolean) => all.filter(test).length;
console.log("| Dorfszenen | ist | soll |\n|---|---:|---:|");
target("Szenen", all.length, 150, "=");
[60, 35, 30, 25].forEach((n, i) => target("Ring " + i, count(s => s.ring === i), n, "="));
target("Paare", pairs.size, 60);
for (const [id, v] of people) target(v.name, count(s => s.who.includes(id)), v.ring === 3 ? 8 : 12);
TIMES.forEach((time, i) => target(time, count(s => s.times.includes(time)), [30, 45, 35, 15][i]!));
for (const p of places) target(p, count(s => s.place === p), 5);
target("Reaktionen", count(s => Object.values(reactions).some(f => f(s.w))), 40);
for (const [name, f] of Object.entries(reactions)) target(name, count(s => f(s.w)), name === "Sieg" ? 5 : 1);
for (const k of threads) target("Faden " + k, count(s => s.w.faden === k), 1);
target("Dreiteiler", arcs, 12, "=");
target("Spuren", [...clues.values()].reduce((a, b) => a + b, 0), 50, "=");
target("Verschiedene Geheimnisse", clues.size, 35);
target("Spuren je Geheimnis (Maximum)", Math.max(0, ...clues.values()), 2, "≤");
console.log(errors + " FEHLER, " + missed + " Zielwerte verfehlt");
if (errors || missed) process.exitCode = 1;
