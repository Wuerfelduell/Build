import { appendFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

const dir = "browser-bericht";
type Bild = { name: string; kennung: string; width: number; height: number; bild: string; funde: string[] };
const html = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export default class Kontaktbogen implements Reporter {
  private fehler: string[] = [];
  private bestaetigt = new Set<string>();
  private anzahl = 0;
  onBegin() {
    if (process.argv.includes("--list")) return;
    rmSync(dir, {recursive:true, force:true});
    mkdirSync(dir);
    this.schreiben();
  }
  onTestEnd(test: TestCase, result: TestResult) {
    this.anzahl++;
    for (const a of result.annotations) {
      if (a.type === "bekannt" && a.description) this.bestaetigt.add(a.description);
    }
    if (result.status !== "passed") {
      const weg = test.titlePath().filter(Boolean).join(" / ");
      this.fehler.push(weg + " · " + (result.error?.message ?? result.status));
    }
    this.schreiben();
  }
  onEnd(result: FullResult) {
    if (process.argv.includes("--list")) return;
    const anzahlBilder = this.schreiben();
    if (process.env.GITHUB_STEP_SUMMARY) {
      const zeilen = [
        "### Chromium · " + Math.ceil(result.duration / 1000) + " s",
        this.anzahl + " Tests · " + this.fehler.length + " fehlgeschlagen · " + this.bestaetigt.size + " Fälle mit bekannten Funden",
      ];
      if (anzahlBilder) zeilen.push(anzahlBilder + " Bilder im Artefakt **Kontaktbogen**. ZIP entpacken und `index.html` öffnen.");
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, zeilen.join("\n\n") + "\n");
    }
  }

  private schreiben() {
    const bilder: Bild[] = readdirSync(dir).filter(f => f.endsWith(".jpg.json"))
      .map(f => JSON.parse(readFileSync(dir + "/" + f, "utf8")));
    const namen = [...new Set(bilder.map(b => b.name))].sort((a,b) => a.localeCompare(b,"de"));
    const groessen = [...new Set(bilder.map(b => b.width))].sort((a,b) => b-a);
    const funde = bilder.filter(b => b.funde.length);
    const weitere = [...this.bestaetigt].filter(f => !bilder.some(b => f.startsWith(b.kennung + " · ")));
    const zeilen = namen.map(name => {
      const zellen = groessen.map(w => {
        const b = bilder.find(b => b.width === w && b.name === name);
        if (!b) return '<div class="rot">Bild fehlt</div>';
        const liste = b.funde.map(f => "<li>" + html(f) + "</li>").join("");
        return `<article class="${liste ? "rot" : ""}"><a href="${html(b.bild)}"><img loading="lazy" src="${html(b.bild)}" alt="${html(b.kennung)}"></a>
          <strong>${w} × ${b.height}</strong>${liste ? '<details><summary>' + b.funde.length + ' Funde</summary><ul>'+liste+'</ul></details>' : ""}</article>`;
      });
      return "<section><h2>" + html(name) + '</h2><div class="reihe">' + zellen.join("") + "</div></section>";
    });
    writeFileSync(dir + "/index.html", `<!doctype html><html lang="de"><meta charset="utf-8">
<title>Letzthof · Kontaktbogen</title><style>
body{background:#122522;color:#fff4d8;font:16px/1.5 system-ui;margin:2em}
.reihe{display:grid;grid-template-columns:repeat(${groessen.length || 1},minmax(245px,1fr));gap:1em}
article{background:#203832;padding:.6em;border:2px solid #446459;border-radius:6px;overflow-wrap:anywhere}
img{width:100%;height:220px;object-fit:contain;background:#0b1413}
h2{font-size:1.2em;margin-bottom:.3em}h1{margin-bottom:0}
.rot{background:#591e20;border-color:#ff7976;padding:.6em}summary{cursor:pointer}pre{white-space:pre-wrap}
</style><h1>Letzthof · Kontaktbogen</h1>
<p>${bilder.length} Bilder · ${funde.length} Bilder mit Funden, einschließlich bekannter Fehler. Klick öffnet die Originalgröße.</p>
${weitere.map(f => '<p class="rot">'+html(f)+'</p>').join("")}
${this.fehler.map(f => '<pre class="rot">'+html(f)+'</pre>').join("")}
${zeilen.join("")}</html>`);
    return bilder.length;
  }
}
