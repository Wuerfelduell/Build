// Alles, was es im Spiel gibt, auf vielen Welten: was jedes Teil bringt, was Umstände, Prüfungen und die zweite Person
// am Boss ändern, und ob jede Art von Lauf noch zu gewinnen ist. Schreibt docs/bericht/gesamt.md.
import { PRUEFUNGEN, UMSTAENDE } from "../../src/game/umstand.ts";
import { STUECKE } from "../../src/game/kunst.ts";
import { STATT_IDS, stattName } from "../../src/game/staetten.ts";
import { seeds, type Labor } from "./messen.ts";
import { spanne } from "./statistik.ts";
import { spieler, systeme, type Fall, type Gruppe, type Lauf, type System } from "./typen.ts";

const KUNST: System[] = ["regal", "stuecke", "kelch", "kessel", "uebung"];
export const SYSTEM_NAME: Record<System, string> = {
  regal: "Reiferegal", stuecke: "Meisterstücke", kelch: "Mischkelch", kessel: "Braukessel", uebung: "geübte Rezepte", gerede: "Reden über Gerüchte", orte: "Orte im Nebel", pruefen: "Prüfversuche",
};
export type Zeile = { name: string; fall: Fall };
export const ZEILEN: { titel: string; text: string; zeilen: Zeile[] }[] = [
  { titel: "Was jedes Teil bringt", text: "Derselbe Lauf, nur ohne dieses eine Teil. Ein Minus bei den Siegen heißt: Es hat geholfen.", zeilen: [
    ...systeme.map((x): Zeile => ({ name: "ohne " + SYSTEM_NAME[x], fall: { ohne: [x] } })),
    { name: "ohne das ganze späte Handwerk", fall: { ohne: KUNST } }, { name: "ohne alles davon", fall: { ohne: [...systeme] } },
  ] },
  { titel: "Boss zu zweit", text: "Am Boss steht eine zweite Person, die genauso kämpft. Sonst ist alles gleich.", zeilen: [{ name: "zu zweit am Boss", fall: { zuzweit: true } }] },
  { titel: "Prüfungen", text: "Jede Stufe enthält alle davor.", zeilen: PRUEFUNGEN.map((p, i) => ({ name: `${i + 1} ${p.name}`, fall: { stufe: i + 1 } })) },
  { titel: "Umstände", text: "Jeder für sich, ohne Prüfung.", zeilen: UMSTAENDE.map(u => ({ name: u.name, fall: { umstaende: [u.id] } })) },
  { titel: "Umstände auf Prüfung 3", text: "Ab hier gibt ein Sieg das dritte Siegel. Verglichen wird mit dem gewöhnlichen Spiel.", zeilen: UMSTAENDE.map(u => ({ name: u.name, fall: { umstaende: [u.id], stufe: 3 } })) },
];
const GAESTE = spieler.filter(x => x !== "kenner");
const zahl = (n: number, stellen = 1) => n.toFixed(stellen).replace(".", ",").replace(/,0+$/, "");
const plus = (n: number, stellen = 1) => (n > 0 ? "+" : n < 0 ? "−" : "±") + zahl(Math.abs(n), stellen);
const mittel = (x: number[]) => x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0;
const siege = (l: Lauf[]) => l.filter(x => x.ergebnis === "Sieg").length;

/** Unterschied über alle Gäste, erst je Welt gemittelt: Welten sind unabhängig, die vier Spieler einer Welt nicht. */
export function unterschied(basis: Gruppe, g: Gruppe, mass: (l: Lauf) => number, typen: readonly string[] = GAESTE) {
  const alt = new Map(basis.laeufe.map(l => [l.seed + l.spieler, l])), je = new Map<string, number[]>();
  for (const l of g.laeufe) if (typen.includes(l.spieler)) {
    const a = alt.get(l.seed + l.spieler);
    if (a) je.set(l.seed, [...je.get(l.seed) ?? [], mass(l) - mass(a)]);
  }
  return spanne([...je.values()].map(mittel), "gesamt");
}
const mass = { sieg: (l: Lauf) => l.ergebnis === "Sieg" ? 100 : 0, nebel: (l: Lauf) => l.mehr.nebelMittel ?? 0, haeuser: (l: Lauf) => l.mehr.haeuser ?? 0 };
const delta = (d: ReturnType<typeof spanne>, stellen = 0) => d.von === null || d.bis === null ? "–"
  : `${plus(d.delta!, stellen)} (${plus(d.von, stellen)} bis ${plus(d.bis, stellen)})${d.von <= 0 && d.bis >= 0 ? " ≈" : ""}`;

export async function gesamt(labor: Labor, n: number, ab: number): Promise<string> {
  const welten = seeds(n, ab), alle = ZEILEN.flatMap(x => x.zeilen);
  const [basis, ...rest] = await labor.gruppen([{}, ...alle.map(() => ({}))], welten, spieler, [{}, ...alle.map(x => x.fall)]);
  return bericht(labor.commit, basis!, rest, n, ab);
}

export function bericht(commit: string, basis: Gruppe, rest: Gruppe[], n: number, ab: number): string {
  const out: string[] = ["# Balance mit allem, was es gibt", "",
    `Gemessen auf \`${commit.slice(0, 7)}\` mit \`npm run labor -- gesamt ${n}${ab ? " --ab=" + ab : ""}\`: ${n} Welten, fünf Spieler, ${(rest.length + 1) * n * 5} Läufe von höchstens 40 Tagen.`, "",
    "Der Kenner weiß alles, die vier Gäste nur, was auf dem Bildschirm steht (docs/BALANCE-LABOR.md). „Gäste“ mittelt über die vier. In Klammern steht die 95-%-Spanne über die Welten, ≈ heißt kein messbarer Unterschied.", "", "## So spielt es sich", "",
    "| Spieler | Siege | Siegtag | Nebel im Mittel | Häuser verloren | Gereift | Zweiklänge | Meisterstücke | Orte gelöst | Bräuche | Gesetze | Münzen am Ende |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|"];
  for (const wer of spieler) {
    const l = basis.laeufe.filter(x => x.spieler === wer), m = (k: string) => zahl(mittel(l.map(x => x.mehr[k] ?? 0)));
    out.push(`| ${wer} | ${siege(l)}/${l.length} | ${zahl(mittel(l.filter(x => x.ergebnis === "Sieg").map(x => x.tag)))} | ${m("nebelMittel")} | ${m("haeuser")} | ${m("gereift")} | ${m("zweiklaenge")} | ${m("stuecke")} | ${m("orteGeloest")} | ${m("braeuche")} | ${zahl(mittel(l.map(x => x.gesetze)))} | ${zahl(mittel(l.map(x => x.muenzen.at(-1) ?? 0)), 0)} |`);
  }
  const anteil = (l: Lauf[], k: string) => `${Math.round(100 * mittel(l.map(x => x.mehr[k] ?? 0)))} %`;
  out.push("", "In wie vielen Läufen etwas fertig wurde:", "", `| | ${spieler.join(" | ")} |`, `|---|${spieler.map(() => "---:|").join("")}`);
  for (const [k, name] of [...STUECKE.map(x => ["stueck." + x.id, "Meisterstück " + x.id]), ...STATT_IDS.map(x => ["ort." + x, stattName(x)])])
    out.push(`| ${name} | ${spieler.map(w => anteil(basis.laeufe.filter(x => x.spieler === w), k!)).join(" | ")} |`);
  let i = 0;
  for (const t of ZEILEN) {
    const ziele = t.titel.startsWith("Umstände");
    out.push("", `## ${t.titel}`, "", t.text, "", `| | ${spieler.map(w => "Siege " + w).join(" | ")} | Siege Gäste, Punkte | Nebel im Mittel | Häuser |${ziele ? " Nebenziel Gäste | Kenner |" : ""}`, `|---|${spieler.map(() => "---:|").join("")}---:|---:|---:|${ziele ? "---:|---:|" : ""}`);
    out.push(`| *heute* | ${spieler.map(w => siege(basis.laeufe.filter(x => x.spieler === w))).join(" | ")} | | | |${ziele ? " | |" : ""}`);
    for (const z of t.zeilen) {
      const g = rest[i++]!, l = (w: string) => g.laeufe.filter(x => x.spieler === w);
      out.push(`| ${z.name} | ${spieler.map(w => siege(l(w))).join(" | ")} | ${delta(unterschied(basis, g, mass.sieg))} | ${delta(unterschied(basis, g, mass.nebel), 2)} | ${delta(unterschied(basis, g, mass.haeuser), 2)} |${ziele ? ` ${anteil(g.laeufe.filter(x => x.spieler !== "kenner"), "ziel")} | ${anteil(l("kenner"), "ziel")} |` : ""}`);
    }
  }
  const verloren = [basis, ...rest].flatMap((g, j) => g.laeufe.filter(l => l.spieler === "kenner" && l.ergebnis !== "Sieg").map(l => `${l.seed}: ${j ? ZEILEN.flatMap(x => x.zeilen)[j - 1]!.name + (g.fall?.umstaende && g.fall.stufe ? " auf Prüfung " + g.fall.stufe : "") : "heute"} (${l.ergebnis}, Tag ${l.tag})`));
  out.push("", "## Lösbarkeit", "", verloren.length ? "Der Kenner hat nicht gewonnen in:" : "Der Kenner gewinnt jeden dieser Läufe.", ...verloren.map(x => "- " + x), "");
  return out.join("\n");
}
