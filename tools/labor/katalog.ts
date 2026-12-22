// Nur der Planer braucht den TypeScript-Parser, niemals der einzelne Lauf.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import type { Zahl } from "./typen.ts";
import { felder, quellen } from "./stellen.ts";

type Fundstelle = Pick<Zahl, "kommentar" | "zeile">;

// In balance.ts stehen einige Gruppenkommentare weiter oben zusammen
// mit dem nächsten Block. Ein eigener Kommentar geht immer vor.
const vorgezogen: Record<string, string> = {
  besuchChance: "ganzPlus", siegelNebel: "folgeAb", einstieg: "geschichte",
};

function fundstellen(datei: string, root: string) {
  const text = readFileSync(resolve(root, datei), "utf8");
  const src = ts.createSourceFile(datei, text, ts.ScriptTarget.Latest);
  const fund = new Map<string, Fundstelle>();

  function kommentar(node: ts.Node, kopf = false) {
    const alle = ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [];
    const bloecke = alle.filter(c => c.kind === ts.SyntaxKind.MultiLineCommentTrivia);
    const zeilen = alle.filter(c => c.kind === ts.SyntaxKind.SingleLineCommentTrivia);
    return (kopf || !bloecke.length ? zeilen : bloecke)
      .map(c => text.slice(c.pos, c.end).replace(/^\/\*+|\*\/$/g, "").replace(/^\s*(?:\*|\/\/)\s*/gm, " "))
      .join(" ").replace(/\s+/g, " ").trim();
  }
  const dateikopf = kommentar(src, true);

  function erfasse(expr: ts.Expression, pfad: string, info: string) {
    while (ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr) || ts.isParenthesizedExpression(expr))
      expr = expr.expression;
    const zeile = src.getLineAndCharacterOfPosition(expr.getStart(src)).line + 1;
    fund.set(pfad, { zeile, kommentar: info || dateikopf });
    if (ts.isArrayLiteralExpression(expr)) {
      expr.elements.forEach((v, i) => erfasse(v, pfad + "." + i, kommentar(v) || info));
    }
    if (ts.isObjectLiteralExpression(expr)) {
      // Ein Kommentar beschreibt häufig eine Gruppe benachbarter Werte.
      let gruppe = info;
      const kommentare = new Map<string, string>();
      for (const p of expr.properties) {
        if (!ts.isPropertyAssignment(p)) continue;
        const key = ts.isComputedPropertyName(p.name) ? p.name.expression.getText(src) : p.name.text;
        const vorher = kommentare.get(vorgezogen[key] ?? "");
        gruppe = kommentar(p) || vorher || (key === "startCoins" ? info : gruppe);
        kommentare.set(key, gruppe);
        erfasse(p.initializer, pfad + "." + key, gruppe);
      }
    }
  }

  for (const st of src.statements) {
    if (!ts.isVariableStatement(st)) continue;
    for (const decl of st.declarationList.declarations) {
      if (ts.isIdentifier(decl.name) && decl.initializer)
        erfasse(decl.initializer, decl.name.text.toLowerCase(), kommentar(st));
    }
  }
  return fund;
}

export function verzeichnis(root = fileURLToPath(new URL("../../", import.meta.url))): Zahl[] {
  const orte = new Map(Object.keys(quellen).map(datei => [datei, fundstellen(datei, root)]));
  return [...felder()].map(([pfad, { datei, wert, objekt, key }]) => {
    const stelle = orte.get(datei)?.get(pfad);
    if (!stelle) throw new Error("Keine Fundstelle für " + pfad + " in " + datei);
    if (!Object.getOwnPropertyDescriptor(objekt, key)?.configurable)
      return { pfad, wert, datei, ...stelle, fest: true, hinweis: "Nicht verstellbar. Dieser Wert ist schreibgeschützt." };
    const hinweis = hinweisZu(pfad, wert);
    return { pfad, wert, datei, ...stelle, ...(hinweis && { hinweis }) };
  });
}

function hinweisZu(pfad: string, wert: number): string | undefined {
  if (wert === 0) return "Der Ausgangswert ist null. Halbieren und Verdoppeln ergeben wieder null. Deshalb testen wir zusätzlich positive Werte.";
  if (pfad === "balance.lampsToOpenRing") return "Für die Ringöffnung liest das Spiel nebel.lampenFuerRing, dieser ältere Wert bleibt unbenutzt.";
  if (pfad === "balance.phaseShares.1") return "Verdoppelt man den Taganteil auf 0,9, bleibt keine Zeit für Dämmerung und Nacht.";
  if (pfad.startsWith("balance.phaseShares.")) return "Der Tag hat eine feste Länge. Die Nacht bekommt die restliche Zeit, unabhängig vom vierten Anteil.";
  if (pfad.startsWith("kampf.fogAxis")) return "Die äußeren Testwerte können die Untergrenze über die Obergrenze schieben. Dann ist der Zufallsbereich für die Nebelachse ungültig.";
  if (pfad.toLowerCase().includes("chance") && wert > 0.5) return "Ab 1 tritt das Ereignis bei jeder passenden Gelegenheit ein.";
  return undefined;
}

/** Die groben Messpunkte bleiben Teil der feineren Reihe. */
export function stufen({ pfad, wert }: Zahl, fein: boolean): number[] {
  const faktor = fein ? [0.5, 0.75, 1, 1.5, 2] : [0.5, 2];
  const schritt = pfad.includes("Chance") || pfad.includes("formMult") ? 0.1 : 1;
  const punkte = wert ? faktor.map(f => f === 1 ? wert : Number((wert * f).toPrecision(12)))
    : (fein ? [0, 1, 2, 3, 4] : [1, 2]).map(i => Number((i * schritt).toFixed(2)));
  return punkte.sort((a, b) => a - b);
}
