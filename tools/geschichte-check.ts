// node --experimental-transform-types --no-warnings tools/geschichte-check.ts
import { readFileSync, readdirSync } from "node:fs";
import { BESTIARY } from "../src/combat/wesen.ts";
import { formalAddress, norm, similarPairs } from "../src/dorf/check.ts";
import type { Block } from "../src/dorf/schema.ts";
import { DESTINATIONS } from "../src/dorf/vocab.ts";

type Row = Record<string, unknown>;
const root = new URL("../", import.meta.url);
const people = new Set(readdirSync(new URL("content/dorf/bewohner/", root))
  .filter(f => f.endsWith(".json")).map(f => "bewohner:" + f.slice(0, -5)));
const creatures = new Set(BESTIARY.map(w => "wesen:" + w.id));
const goals = new Set(DESTINATIONS.map(d => "ziel:" + d));
const kinds = ["werkstatt", "laterne", "ziel", "bewohner", "kampf", "grenze"];
const reasons = ["nebel", "leer", "meister"];
const numbers = ["verlorenMin", "verlorenMax", "geheimnisseMin", "seitenMin", "tageMax"];
const isRow = (x: unknown): x is Row => typeof x === "object" && x !== null && !Array.isArray(x);
const integer = (x: unknown, max = Number.MAX_SAFE_INTEGER): x is number =>
  typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= max;
const ids = new Set<string>();
const pages = new Map<string, { ring: number; after: string[] }>();
const texts: Block[] = [];
let errors = 0;
function error(where: string, msg: string) {
  console.error("FEHLER", where, msg);
  errors++;
}
function read(file: string): unknown {
  try {
    return JSON.parse(readFileSync(new URL("content/geschichte/" + file + ".json", root), "utf8"));
  } catch (e) {
    error(file, String(e));
    return null;
  }
}
function fields(row: Row, where: string, allowed: string[]) {
  for (const k of Object.keys(row)) if (!allowed.includes(k)) error(where, "Unbekanntes Feld " + k);
}
function prose(value: unknown, where: string, min: number, max: number, allowed: RegExp): string {
  if (typeof value !== "string" || value.trim() !== value || [...value].length < min || [...value].length > max)
    error(where, "Erwartet " + min + "–" + max + " Zeichen ohne äußere Leerzeichen");
  const s = typeof value === "string" ? value : "";
  if (/[{}]/.test(s.replace(allowed, ""))) error(where, "Ungültiger Platzhalter oder einzelne Klammer");
  if (formalAddress(s)) error(where, "Siezen im Satz");
  return s;
}
function rows(value: unknown, name: string, target: number, check: (r: Row, id: string) => void) {
  if (!Array.isArray(value)) return error(name, "Liste erwartet");
  console.log("HINWEIS", name, value.length + "/" + target);
  if (value.length !== target) error(name, "Sollzahl " + target + " noch nicht erreicht oder überschritten");
  value.forEach((r: unknown, i: number) => {
    const index = name + "[" + i + "]";
    if (!isRow(r)) return error(index, "Objekt erwartet");
    const id = typeof r.id === "string" ? r.id : index;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id)) error(index, "Fehlende, ungültige oder doppelte id " + id);
    ids.add(id);
    if ((name === "Seiten" || name === "Träume") && !integer(r.ring, 4)) error(id, "Ring muss 0–4 sein");
    check(r, id);
    if (typeof r.text === "string")
      texts.push({ id, text: r.text, occasion: "greeting", feeling: "*", stance: "*", weight: 1, tags: [] });
  });
}

const rings = [0, 0, 0, 0, 0];
const finds: string[] = [];
let laws = 0;
rows(read("seiten"), "Seiten", 60, (r, id) => {
  fields(r, id, ["id", "ring", "fund", "titel", "text", "after", "gesetz"]);
  if (!id.startsWith("r" + r.ring + "-")) error(id, "Ringpräfix fehlt oder stimmt nicht");
  const ring = integer(r.ring, 4) ? r.ring : 0;
  rings[ring]!++;
  const f = typeof r.fund === "string" ? r.fund : "";
  if (!people.has(f) && !goals.has(f) && !["werkstatt", "laterne", "kampf", "grenze"].includes(f))
    error(id, "Unbekannter Fund " + f);
  if (f === "grenze" && ring !== 4) error(id, "Grenzfund vor Ring 4");
  finds.push(f);
  const title = prose(r.titel, id + ".titel", 1, Infinity, /$^/).split(/\s+/);
  if (title.length < 2 || title.length > 5) error(id, "Titel braucht 2–5 Wörter");
  const text = prose(r.text, id, 120, 600, /\{Gesetz\}/g);
  if (!/^„[^„“]+“$/u.test(text)) error(id, "Deutsche Anführungszeichen außen erwartet");
  if (r.gesetz === true) laws++;
  if (typeof r.gesetz !== "boolean" || (text.match(/\{Gesetz\}/g) ?? []).length !== (r.gesetz ? 1 : 0))
    error(id, "gesetz und Anzahl von {Gesetz} passen nicht zusammen");
  const after = r.after;
  if (!Array.isArray(after) || after.some(x => typeof x !== "string") || new Set(after).size !== after.length)
    error(id, "after muss eine Liste eindeutiger Seiten-IDs sein");
  else pages.set(id, { ring, after });
});
if (laws > 10) error("Seiten", "Mehr als zehn Gesetzesblätter");
const seen = new Set<string>(), active = new Set<string>();
function visit(id: string) {
  if (active.has(id)) return error(id, "Schleife in after");
  if (seen.has(id)) return;
  active.add(id);
  const page = pages.get(id)!;
  for (const key of page.after) {
    const before = pages.get(key);
    if (!before) error(id, "Unbekannter Vorgänger " + key);
    else {
      if (before.ring > page.ring) error(id, "Vorgänger aus späterem Ring " + key);
      visit(key);
    }
  }
  active.delete(id);
  seen.add(id);
}
for (const id of pages.keys()) visit(id);
console.log("HINWEIS Ringe", rings.map((n, i) => i + " → " + n + "/" + [14, 14, 14, 12, 6][i]).join(", "));
console.log("HINWEIS Funde (je ≥4)", kinds.map(k => k + " " + finds.filter(f => f.split(":")[0] === k).length).join(", "));
console.log("HINWEIS Zielarten (je ≥1)", [...goals].map(g => g.slice(5) + " " + finds.filter(f => f === g).length).join(", "));
for (const p of people) if (finds.filter(f => f === p).length > 2) error(p, "Mehr als zwei Seiten");

let references = 0;
rows(read("traeume"), "Träume", 40, (r, id) => {
  fields(r, id, ["id", "ring", "nebelAb", "text", "bezug"]);
  if (!integer(r.nebelAb, 9)) error(id, "nebelAb muss 0–9 sein");
  prose(r.text, id, 80, 320, /$^/);
  const b = r.bezug;
  if (b === undefined) return;
  if (typeof b !== "string" || !(people.has(b) || creatures.has(b) || (b.startsWith("seite:") && pages.has(b.slice(6)))))
    error(id, "Unbekannter Bezug " + String(b));
  else references++;
});
console.log("HINWEIS Gesetzesblätter", laws + "/≤10, Träume mit Bezug", references + "/≥15");
if (references < 15) error("Träume", "Zu wenige gültige Bezüge");

const endings = read("enden");
if (!isRow(endings)) error("Enden", "Objekt mit sieg und niederlage erwartet");
else {
  fields(endings, "Enden", ["sieg", "niederlage"]);
  let fallback = 0;
  for (const group of ["sieg", "niederlage"]) rows(endings[group], group, 10, (r, id) => {
    fields(r, id, ["id", "titel", "text", "wenn"]);
    prose(r.titel, id + ".titel", 1, 40, /\{(?:Tage|Verloren|Seiten|Siedlung)\}/g);
    prose(r.text, id, 300, 900, /\{(?:Tage|Verloren|Seiten|Siedlung)\}/g);
    const w = r.wenn;
    if (group === "sieg" && w === undefined) { fallback++; return; }
    if (!isRow(w) || !Object.keys(w).length) return error(id, "Bedingungen fehlen oder sind leer");
    fields(w, id + ".wenn", [...numbers, "fadenUrteil", ...(group === "niederlage" ? ["grund"] : [])]);
    if (group === "niederlage" && (typeof w.grund !== "string" || !reasons.includes(w.grund)))
      error(id, "Ungültiger Niederlagegrund");
    if ("fadenUrteil" in w && w.fadenUrteil !== true) error(id, "fadenUrteil muss true sein");
    for (const k of numbers) if (k in w && !integer(w[k])) error(id, "Ungültige Zahl " + k);
    if (integer(w.verlorenMin) && integer(w.verlorenMax) && w.verlorenMin > w.verlorenMax)
      error(id, "Widersprüchliche Verlustgrenzen");
  });
  if (fallback !== 1) error("sieg", "Genau ein Rückfall ohne wenn erforderlich");
}

// Eine gemeinsame Gruppe, damit auch Paare aus verschiedenen Dateien auffallen.
const exact = new Map<string, string>();
for (const b of texts) {
  const key = norm(b.text);
  if (exact.has(key)) error(b.id, "Text identisch mit " + exact.get(key));
  exact.set(key, b.id);
}
for (const [a, b, j] of similarPairs(texts)) {
  if (j > 0.6 && norm(a.text) !== norm(b.text)) error(a.id, "SIMILAR_TEXT mit " + b.id + " (" + (j * 100).toFixed(1) + " %)");
}
console.log(errors + " FEHLER");
if (errors) process.exitCode = 1;
