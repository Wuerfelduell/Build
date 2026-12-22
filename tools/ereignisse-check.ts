// node --experimental-transform-types --no-warnings tools/ereignisse-check.ts
import { readFileSync } from "node:fs";
import GESPRAECHE from "../content/dorf/gespraeche.json" with { type: "json" };
import { formalAddress, norm } from "../src/dorf/check.ts";
import { loadContent } from "../src/dorf/load.ts";
import { EFFECTS, FORBIDDEN_PHRASES, MATERIAL_TAGS, PLACES, TIMES } from "../src/dorf/vocab.ts";
import { BALANCE } from "../src/game/balance.ts";
import { ARTEN, EREIGNIS_WERTE as W } from "../src/game/ereignisse-werte.ts";
import type { Ereignis, Folge, Wahl } from "../src/game/ereignisse.ts";
import { WEATHERS } from "../src/magic/index.ts";

const c = loadContent();
const leute = new Map(c.villagers.map(v => [v.id.slice("bewohner:".length), v]));
const geheimnisse = c.villagers.flatMap(v => v.secrets.map(g => v.id.slice("bewohner:".length) + "#" + g.id));
const faeden = Object.entries(GESPRAECHE._faeden).filter(([, f]) => typeof f === "object").map(([k]) => k);
const fehler: string[] = [];
const pruefe = (ok: unknown, ort: string) => { if (!ok) fehler.push(ort); };
const erlaubt = (wert: string, liste: readonly string[], pfad: string) =>
  pruefe(liste.includes(wert), `${pfad} – unbekannt: ${wert}`);
const zahl = (n: number, min: number, max: number, pfad: string) =>
  pruefe(Number.isSafeInteger(n) && n >= min && n <= max, `${pfad} – ${n} außerhalb ${min}…${max}`);
const slug = (id: string, pfad: string) => pruefe(typeof id === "string" && /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id), pfad + " – ungültige ID");
function felder(o: object, liste: string, pfad: string) {
  if (!o || typeof o !== "object" || Array.isArray(o)) throw Error(pfad + " – Objekt erwartet");
  for (const k of Object.keys(o)) pruefe(liste.split(" ").includes(k), pfad + "." + k + " – unbekanntes Feld");
}
function liste<T>(x: readonly T[], pfad: string, min = 0, max = Infinity) {
  if (!Array.isArray(x)) throw Error(pfad + " – Liste erwartet");
  zahl(x.length, min, max, pfad + ".length");
}
function prosa(t: string, min: number, max: number, p: string) {
  if (typeof t !== "string") throw Error(p + " – Text erwartet");
  zahl([...t].length, min, max, p + ".Länge");
  pruefe(t === t.trim() && !/[{}\r\n]/.test(t), p + " – Leerraum oder Platzhalter");
  pruefe(!formalAddress(t) && !/\bIhnen\b|\bSie (?:sind|haben|werden|können|müssen) (?:wohl )?der Meister\b/.test(t), p + " – Sie-Anrede");
  pruefe(!FORBIDDEN_PHRASES.some(f => norm(t).includes(norm(f))), p + " – Floskel");
  pruefe(!/["«»“„”‟‘‹›]/.test(t.replace(/„[^„“"«»”‟‘‹›]+“/g, "")), p + " – Anführungszeichen");
}
function folgen(fs: readonly Folge[], p: string) {
  liste(fs, p);
  fs.forEach((f, i) => {
    const k = p + "[" + i + "]";
    if ("muenzen" in f) {
      felder(f, "muenzen", k);
      zahl(f.muenzen, ...W.muenzen, k);
    } else if ("vertrauen" in f) {
      felder(f, "vertrauen um", k);
      const alle = f.vertrauen === "alle";
      pruefe(alle || leute.has(f.vertrauen), k + " – unbekannte Person " + f.vertrauen);
      const [min, max] = alle ? W.alle : W.einzeln;
      zahl(f.um, min, max, k);
    } else if ("nebel" in f) {
      felder(f, "nebel", k);
      pruefe(f.nebel === W.nebelSchritt || f.nebel === -W.nebelSchritt, k + " – Nebelschritt");
    } else if ("zutat" in f) {
      felder(f, "zutat menge", k);
      erlaubt(f.zutat, MATERIAL_TAGS, k);
      zahl(f.menge, ...W.gabe, k);
    } else if ("saat" in f) {
      felder(f, "saat", k);
      zahl(f.saat, ...W.gabe, k);
    } else if ("spur" in f) {
      felder(f, "spur", k);
      erlaubt(f.spur, geheimnisse, k);
    } else fehler.push(k + " – ungültige Folge");
  });
}

const alles = (w: Wahl) => [...w.wirkt, ...w.spaeter?.wirkt ?? []];
const steigt = (w: Wahl) => alles(w).some(f => "nebel" in f && f.nebel > 0);
const frei = (w: Wahl) => !Object.keys(w.braucht ?? {}).length && !steigt(w)
  && alles(w).every(f => !("muenzen" in f && f.muenzen < 0) && !("vertrauen" in f && f.um < 0));

function pruefeWahl(w: Wahl, p: string) {
  felder(w, "id text braucht ergebnis wirkt spaeter", p);
  slug(w.id, p);
  prosa(w.text, 1, 70, p + ".text");
  pruefe(/^(?:Dich|[A-ZÄÖÜ][a-zäöüß]*(?:en|eln|ern|tun|sein))(?=[\s,.!?]|$)/u.test(w.text), p + " – Anfang der Wahl prüfen");
  prosa(w.ergebnis, 100, 380, p + ".ergebnis");
  const b = w.braucht;
  if (b !== undefined) {
    felder(b, "muenzen vertrauen geheimnis wirkung", p + ".braucht");
    if (b.muenzen !== undefined) zahl(b.muenzen, 1, Infinity, p + ".muenzen");
    if (b.wirkung !== undefined) erlaubt(b.wirkung, EFFECTS, p + ".wirkung");
    if (b.geheimnis !== undefined) erlaubt(b.geheimnis, geheimnisse, p + ".geheimnis");
    if (b.vertrauen !== undefined) {
      felder(b.vertrauen, "wer min", p + ".vertrauen");
      pruefe(leute.has(b.vertrauen.wer), p + " – Vertrauen bei unbekannter Person");
      zahl(b.vertrauen.min, ...W.vertrauen, p + ".min");
    }
  }
  folgen(w.wirkt, p + ".wirkt");
  if (w.spaeter !== undefined) {
    felder(w.spaeter, "tage text wirkt", p + ".spaeter");
    zahl(w.spaeter.tage, ...W.spaeter, p + ".tage");
    prosa(w.spaeter.text, 80, 260, p + ".spaeter");
    pruefe(/^[^.!?]+[.!?]$/u.test(w.spaeter.text), p + " – genau ein Satz im Morgenbericht");
    folgen(w.spaeter.wirkt, p + ".spaeter.wirkt");
  }
  pruefe(alles(w).filter(f => "nebel" in f && f.nebel > 0).length <= 1, p + " – mehrfacher Nebelanstieg");
}

function pruefeE(e: Ereignis, p: string) {
  felder(e, "id titel art ring zeit ort leute wenn nach text wahl", p);
  slug(e.id, p);
  pruefe(!c.requests.some(r => r.id === e.id), p + " – ID schon als Anliegen vergeben");
  prosa(e.titel, 1, Infinity, p + ".titel");
  erlaubt(e.art, ARTEN, p + ".art");
  erlaubt(e.zeit, TIMES, p + ".zeit");
  erlaubt(e.ort, PLACES.filter(x => x !== "unterwegs"), p + ".ort");
  zahl(e.ring, 0, 3, p + ".ring");
  liste(e.leute, p + ".leute", 1, 4);
  pruefe(new Set(e.leute).size === e.leute.length, p + " – Person doppelt");
  for (const id of e.leute) pruefe((leute.get(id)?.ring ?? Infinity) <= e.ring, p + " – fehlt oder kommt später: " + id);
  const a = e.wenn;
  if (a !== undefined) {
    felder(a, "tagMin tagMax nebelMin nebelMax wetter verlorenMin geheimnis faden muenzenMin", p + ".wenn");
    if (a.tagMin !== undefined) zahl(a.tagMin, 1, Infinity, p + ".tagMin");
    if (a.tagMax !== undefined) zahl(a.tagMax, Math.max(W.abTag, a.tagMin ?? 1), Infinity, p + ".tagMax");
    if (a.nebelMin !== undefined) zahl(a.nebelMin, 0, BALANCE.fogLossLevel - 1, p + ".nebelMin");
    if (a.nebelMax !== undefined) zahl(a.nebelMax, a.nebelMin ?? 0, BALANCE.fogLossLevel - 1, p + ".nebelMax");
    if (a.verlorenMin !== undefined) zahl(a.verlorenMin, 0, leute.size - e.leute.length, p + ".verlorenMin");
    if (a.muenzenMin !== undefined) zahl(a.muenzenMin, 0, Infinity, p + ".muenzenMin");
    if (a.geheimnis !== undefined) erlaubt(a.geheimnis, geheimnisse, p + ".geheimnis");
    if (a.faden !== undefined) erlaubt(a.faden, faeden, p + ".faden");
    if (a.wetter !== undefined) {
      liste(a.wetter, p + ".wetter", 1);
      for (const wetter of a.wetter) erlaubt(wetter, WEATHERS, p + ".wetter");
    }
  }
  if (e.nach != null) {
    felder(e.nach, "ereignis wahl", p + ".nach");
    slug(e.nach.ereignis, p + ".nach.ereignis");
    slug(e.nach.wahl, p + ".nach.wahl");
  }
  prosa(e.text, 180, 520, p + ".text");
  pruefe(/\b(du|dir|dein\w*|dich)\b/i.test(e.text), p + " – fehlende Ansprache");
  for (const [id, v] of leute) {
    const name = v.name.split(" ")[0]!;
    if (new RegExp("\\b" + name + "(s|n)?\\b").test(JSON.stringify(e)))
      pruefe(e.leute.includes(id), p + " – " + name + " fehlt unter leute");
  }
  liste(e.wahl, p + ".wahl", 2, 3);
  e.wahl.forEach((w, i) => pruefeWahl(w, p + ".wahl[" + i + "]"));
  pruefe(new Set(e.wahl.map(w => w.id)).size === e.wahl.length, p + " – Wahl-ID doppelt");
  pruefe(e.wahl.some(frei), p + " – keine freie Wahl ohne Nachteil");
  pruefe(e.wahl.filter(steigt).length <= 1, p + " – mehr als eine Wahl hebt den Nebel");
}

const daten: unknown = JSON.parse(readFileSync(new URL("../content/dorf/ereignisse.json", import.meta.url), "utf8"));
if (!Array.isArray(daten)) throw Error("Liste von Dorfereignissen erwartet");
const es: Ereignis[] = [];
for (const [i, e] of daten.entries()) {
  try {
    pruefeE(e, `[${i}] ${e?.id ?? "?"}`);
    es.push(e);
  } catch (err) { fehler.push(`[${i}] ${err}`); }
}
const byId = new Map(es.map(e => [e.id, e]));
pruefe(byId.size === es.length, "Doppelte Ereignis-ID");
pruefe(new Set(es.map(e => e.titel)).size === es.length, "Doppelter Titel");
const ketten = new Map<string, Set<string>>();
for (const e of es) {
  if (e.nach) {
    const { ereignis, wahl } = e.nach;
    const a = ketten.get(ereignis) ?? new Set<string>();
    a.add(wahl);
    ketten.set(ereignis, a);
  }
  // Auch die frühesten Tage aller Vorfahren müssen in jedes Zeitfenster passen.
  const pfad = new Set([e.id]);
  let k = e, bis = k.wenn?.tagMax ?? Infinity;
  while (k.nach) {
    const vor = byId.get(k.nach.ereignis);
    if (!vor || !vor.wahl.some(w => w.id === k.nach!.wahl)) { fehler.push(k.id + " – Vorgänger oder Wahl fehlt"); break; }
    if (pfad.has(vor.id)) { fehler.push(e.id + " – Kreis in nach"); break; }
    pfad.add(vor.id);
    pruefe(vor.ring <= k.ring, k.id + " – Vorgänger liegt in späterem Ring");
    bis = Math.min(bis - W.abstandTage[0], vor.wenn?.tagMax ?? Infinity);
    pruefe(bis >= Math.max(W.abTag, vor.wenn?.tagMin ?? 1), e.id + " – Kette zeitlich unmöglich");
    k = vor;
  }
}
const wahlen = es.flatMap(e => e.wahl);
const tabelle = (name: string, n: number, soll: number, op: "=" | "≥" | "≤" = "≥") => {
  const ok = op === "=" ? n === soll : op === "≥" ? n >= soll : n <= soll;
  console.log(`| ${name} | ${n} | ${op} ${soll} |`);
  pruefe(ok, `${name} – ${n} statt ${op} ${soll}`);
};
console.log("| Prüfung | ist | soll |\n|---|---:|---:|");
tabelle("Ereignisse", es.length, 60, "=");
[24, 14, 12, 10].forEach((n, r) => tabelle("Ring " + r, es.filter(e => e.ring === r).length, n, "="));
for (const art of ARTEN) tabelle(art, es.filter(e => e.art === art).length, 5);
for (const [slug, v] of leute) tabelle(v.name, es.filter(e => e.leute.includes(slug)).length, 4);
// Redaktionelle Zuordnung nach der Leseprobe. Gezählt werden nur vorhandene, verschiedene Texte.
const ton = (name: string, ids: string[], min: number) =>
  tabelle(name, new Set(ids.filter(id => byId.has(id))).size, min);
ton("Komisch", ["der-krumme-nagel", "die-sonnenmiete", "drei-witwen", "zwei-faeustlinge", "die-finderin",
  "dem-hahn-seine-stunde", "ein-fluch-fuer-alle", "auf-einem-brett", "das-krapfenschnappen", "die-ziege-verlangt-zugabe",
  "der-bader", "das-loch-im-lohn", "die-trockene-ueberfahrt", "ein-scheffel-fuer-die-gaense", "die-pforte-im-klee"], 10);
ton("Unheimlich", ["der-stuhl-zu-viel", "die-fracht-im-schnee", "das-sprachrohr", "der-wischlappen", "die-atempausen",
  "nach-dem-applaus", "der-geruch-der-gaeste", "unter-der-grasnarbe", "der-hueter-draussen", "das-klopfen-der-wache",
  "die-schwalbentuer", "die-gesichter-im-obst", "der-rasen-loest-sich", "das-grosse-ohr"], 10);
ton("Schön", ["der-fruehreigen", "der-fang-im-gras", "beim-ersten-gruss", "schwimmen-im-staub",
  "der-kranz-fuer-die-letzte", "die-nacht-der-geburtstage", "die-kleine-abloesung", "die-kissenwaesche"], 5);
tabelle("Antworten", wahlen.length, 120);
tabelle("Vorfälle mit freier Antwort", es.filter(e => e.wahl.some(frei)).length, 60, "=");
tabelle("Ketten", ketten.size, 10, "=");
tabelle("Verzweigungen", [...ketten.values()].filter(a => a.size >= 2).length, 4);
tabelle("Morgenfolgen", wahlen.filter(w => w.spaeter).length, 25);
tabelle("Fläschchen", wahlen.filter(w => w.braucht?.wirkung).length, 12);
tabelle("Verschiedene Wirkungen", new Set(wahlen.map(w => w.braucht?.wirkung).filter(Boolean)).size, 8);
tabelle("Geheimnis nötig", wahlen.filter(w => w.braucht?.geheimnis).length, 12);
tabelle("Vorfälle mit Nebelanstieg", es.filter(e => e.wahl.some(steigt)).length, 12, "≤");
if (fehler.length) {
  console.error(fehler.join("\n"));
  process.exitCode = 1;
}
