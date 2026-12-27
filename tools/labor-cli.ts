import { mkdirSync, readFileSync } from "node:fs";
import { Labor, Zeitlimit, atomar, seeds } from "./labor/messen.ts";
import { festhalten, spielstand } from "./labor/stand.ts";
import { effekt } from "./labor/statistik.ts";
import { merkmale, spieler, systeme, type Bericht, type Fall, type Gruppe, type Spieler, type System } from "./labor/typen.ts";
import { felder } from "./labor/stellen.ts";
import { UMSTAENDE } from "../src/game/umstand.ts";

const anfang = Date.now();
const args = process.argv.slice(2);
const [modus, a, ...rest] = args.filter(x => !x.startsWith("--"));
const option = (name: string) => args.find(x => x.startsWith("--" + name + "="))?.split("=")[1];
const datei = "docs/bericht/balance";
const hilfe = `npm run labor -- lauf <seed> <spieler> [--patzer=0.1]
                 profil [welten=10]
                 zahl <pfad> <werte...>
                 suche [--warm] [--stunden=2] [--parallel=4]
                 vergleich <commit>
                 bericht
                 gesamt [welten=20]
Dazu für lauf, profil, zahl und vergleich:
                 --umstand=regenzeit,garten --stufe=0..6 --ohne=${systeme.join(",")} --zuzweit --ab=<erste Welt>`;

function zeige(g: Gruppe, basis?: Gruppe) {
  for (const wer of spieler) {
    const laeufe = g.laeufe.filter(x => x.spieler === wer);
    const werte = merkmale.map(m => {
      const e = effekt(basis ?? g, g, wer, m);
      const fmt = (n: number | null) => n == null ? "–" : String(+n.toFixed(2));
      const label = { sieg: "Siegquote", siegtag: "Siegtag", leer: "Leere Tage", nebel: "Nebelspitze" };
      const text = label[m] + " " + fmt(e.wert) + (m === "sieg" ? " %" : "");
      if (!basis) return text;
      if (e.von == null || e.bis == null) return text + " (zu wenige Paare)";
      const hinweis = e.von <= 0 && e.bis >= 0 ? ", kein messbarer Unterschied" : "";
      return text + ` (Δ ${fmt(e.delta)} [${fmt(e.von)}, ${fmt(e.bis)}], n=${e.paare}${hinweis})`;
    });
    console.log(wer + " · " + laeufe.length + " Welten · " + werte.join(" · "));
  }
}

async function schreiben(b: Bericht) {
  const { bericht } = await import("./labor/bericht.ts");
  const { md, html } = bericht(b);
  atomar(datei + ".md", md);
  atomar(datei + ".html", html);
  console.log("Bericht in " + datei + ".html und .md");
}

async function main() {
  if (modus === "bericht") return schreiben(JSON.parse(readFileSync(datei + ".json", "utf8")));
  if (!modus || !["lauf", "profil", "zahl", "suche", "vergleich", "gesamt"].includes(modus)) throw new Error(hilfe);
  const stunden = Number(option("stunden") ?? Infinity);
  const parallel = Number(option("parallel") ?? 0);
  const patzer = option("patzer") == null ? undefined : Number(option("patzer"));
  if (!(stunden >= 0) || !Number.isSafeInteger(parallel) || parallel < 0 ||
      (patzer != null && !(patzer >= 0 && patzer <= 1))) throw new Error("Ungültige Grenze oder Patzerquote.");
  const bis = anfang + 3600000 * stunden;
  const liste = (name: string) => option(name)?.split(",").filter(Boolean) ?? [];
  const fall: Fall = { umstaende: liste("umstand"), stufe: Number(option("stufe") ?? 0), ohne: liste("ohne") as System[], zuzweit: args.includes("--zuzweit") };
  if (fall.umstaende!.some(x => !UMSTAENDE.some(u => u.id === x)) || fall.ohne!.some(x => !systeme.includes(x)) || !(fall.stufe! >= 0 && fall.stufe! <= 6)) throw new Error(hilfe);
  const ab = Number(option("ab") ?? 0);
  const n = modus === "profil" ? Number(a ?? 10) : modus === "gesamt" ? Number(a ?? 20) : Number(option("welten") ?? 10);
  if (!Number.isSafeInteger(n) || n < 1) throw new Error("Positive Anzahl Welten nötig.");
  if (modus === "lauf" && (!a || !spieler.includes(rest[0] as Spieler))) throw new Error(hilfe);
  if (modus === "vergleich" && !a) throw new Error(hilfe);
  const werte = [...new Set(rest.map(Number))];
  if (modus === "zahl" && (!a || !felder().has(a) || !werte.length || !werte.every(Number.isFinite))) throw new Error(hilfe);
  if (modus === "zahl") {
    const f = felder().get(a!)!;
    if (!Object.getOwnPropertyDescriptor(f.objekt, f.key)?.configurable) throw new Error("Nicht verstellbar. " + a + " ist schreibgeschützt.");
  }

  if (Date.now() >= bis) throw new Zeitlimit();
  const stand = festhalten(spielstand());
  try {
    const labor = new Labor(stand.commit, { root: stand.root, bis, patzer, warm: args.includes("--warm"), parallel: parallel || undefined });
    // Je Zahl vier Paare grob, je Top-Zahl 4 × 50 Varianten abzüglich 8
    // identischer Grobproben. Dazu kommen die Basis und drei Pakete.
    const gesamt = modus === "suche" ? 4 * 50 + 20 * (4 * 50 - 8) + 8 * felder().size : modus === "lauf" ? 1 :
      n * 5 * (modus === "zahl" ? werte.length + 1 : modus === "vergleich" ? 2 : 1);
    console.error(`Spielstand ${labor.commit} · bis zu ${gesamt} Läufe · ${labor.parallel} Prozesse · vor Cachetreffern etwa ${Math.ceil(gesamt * 9 / Math.min(gesamt, labor.parallel))} s mit fertigen Welten.`);
    if (Date.now() >= bis) throw new Zeitlimit();
    if (modus === "lauf") {
      const { lauf: l, tagebuch } = await labor.lauf(a!, rest[0] as Spieler, {}, fall);
      console.log(`${l.seed} · ${l.spieler} · Patzer ${l.patzer}\n` + tagebuch.join("\n"));
      console.log(`${l.ergebnis} an Tag ${l.tag} · Ringe ${l.ringe.map(x => x ?? "–").join("/")} · Nebel bis ${l.nebel} · Münzen ${l.muenzen.join(" → ")}
${l.anliegen} Anliegen · ${l.versuche} Versuche · ${l.gesetze} Gesetze · ${l.kaempfe} Kämpfe · ${l.wege} Wege · ${l.verloren.length} Leute verloren · leere Tage ${l.leer.join(", ") || "keine"} · längste Durststrecke ${l.durst}`);
    } else if (modus === "suche") {
      const b = await (await import("./labor/suche.ts")).suche(labor);
      mkdirSync("docs/bericht", { recursive: true });
      atomar(datei + ".json", JSON.stringify(b) + "\n");
      await schreiben(b);
    } else if (modus === "gesamt") {
      const text = await (await import("./labor/gesamt.ts")).gesamt(labor, n, ab);
      const ziel = option("nach") ?? "docs/bericht/gesamt.md";
      atomar(ziel, text);
      console.log(text + "\nGeschrieben nach " + ziel);
    } else {
      const welten = seeds(n, ab), alle = spieler;
      const basis = (await labor.gruppen([{}], welten, alle, fall))[0]!;
      zeige(basis);
      if (modus === "zahl") {
        for (const g of await labor.gruppen(werte.map(v => ({ [a!]: v })), welten, alle, fall)) {
          console.log(a + " = " + g.werte[a!]);
          zeige(g, basis);
        }
      } else if (modus === "vergleich") {
        const alt = festhalten(a!);
        try {
          const laborAlt = new Labor(alt.commit, { root: alt.root, bis, patzer, warm: args.includes("--warm"), parallel: labor.parallel });
          const gruppe = (await laborAlt.gruppen([{}], welten, alle, fall))[0]!;
          console.log(alt.commit + " · Änderung gegenüber " + stand.commit);
          zeige(gruppe, basis);
        } finally { alt.entfernen(); }
      }
    }
  } finally { stand.entfernen(); }
}
main().catch(e => {
  console.error(e.message);
  if (!(e instanceof Zeitlimit)) process.exitCode = 1;
});
