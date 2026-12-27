import { effekt } from "./statistik.ts";
import { regel, vermutung } from "./lesehilfe.ts";
import { seite } from "./seite.ts";
import { merkmale, spieler, type Bericht, type Effekt, type Gruppe, type Lauf, type Spieler } from "./typen.ts";

const namen: Record<Spieler, string> = {
  kenner: "Kenner", forscher: "Forscher", probierer: "Probierer", helfer: "Helfer", kaempfer: "Kämpfer",
};
const spalten = ["Siegquote", "Siegtag", "Leere Tage", "Höchster Nebel"];
const ringe = ["Lichtung", "Moorrand", "Versunkene Höfe", "Stilles Dorf", "Grenzpfad"];
const h = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const deutsch = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const zahl = (n: number | null) => n === null ? "–" : deutsch.format(n);
const wert = (n: number) => String(n).replace(".", ",");
const vorzeichen = (n: number) => (n > 0 ? "+" : "") + zahl(n);
const mittel = (werte: number[]) => werte.length ? werte.reduce((a, b) => a + b) / werte.length : null;
const welten = (g: Gruppe) => new Set(g.laeufe.map(l => l.seed)).size;
const code = (s: string) => "`" + s + "`";
type Zelle = string | { md: string; html: string };

// Ein unveränderter Sieg kann z. B. deutlich mehr Münzen gekostet haben.
// Schon eine Abweichung im Einzelverlauf schließt „alles gleich“ aus.
const nebenwerte: Partial<Record<keyof Lauf, string>> = {
  ergebnis: "Art des Endes", tag: "Endtag", ringe: "Ringwechsel", muenzen: "Münzverlauf",
  anliegen: "Anliegen", versuche: "Versuche", gesetze: "Gesetze", kaempfe: "Kämpfe",
  wege: "Wegzahl", offen: "Wegangebot", pfade: "gewählte Wege", verloren: "verlorene Leute",
  leer: "Lage der leeren Tage", durst: "Durststrecke",
};
function weitereAenderungen(basis: Gruppe, gruppen: Gruppe[]) {
  const geaendert = new Set<string>();
  for (const l of gruppen.flatMap(g => g.laeufe)) {
    const alt = basis.laeufe.find(x => x.spieler === l.spieler && x.seed === l.seed)!;
    for (const k of Object.keys(nebenwerte) as (keyof Lauf)[]) {
      if (JSON.stringify(alt[k]) !== JSON.stringify(l[k])) geaendert.add(nebenwerte[k]!);
    }
  }
  return [...geaendert].join(", ");
}

function tabelle(kopf: string[], zeilen: Zelle[][], klasse = "") {
  const reihe = (zellen: string[]) => "| " + zellen.map(s => s.replaceAll("|", "\\|")).join(" | ") + " |";
  const md = [reihe(kopf), reihe(kopf.map(() => "---")), ...zeilen.map(z => reihe(z.map(c => typeof c === "string" ? c : c.md)))].join("\n");
  const html = `<table class="${klasse}"><thead><tr>${kopf.map(k => `<th scope="col">${h(k)}</th>`).join("")}</tr></thead>
    <tbody>${zeilen.map(z => `<tr>${z.map((c, i) => {
      const inhalt = typeof c === "string" ? h(c) : c.html;
      return i ? `<td data-label="${h(kopf[i]!)}">${inhalt}</td>` : `<th scope="row">${inhalt}</th>`;
    }).join("")}</tr>`).join("")}</tbody></table>`;
  return { md, html };
}

function kennzahlen(l: Lauf[]) {
  const siege = l.filter(x => x.ergebnis === "Sieg");
  const quote = 100 * siege.length / l.length;
  const leer = l.flatMap(x => x.leer.map(tag => {
    let ort = 0;
    x.ringe.forEach((start, i) => { if (start != null && start <= tag) ort = i; });
    return ort;
  }));
  const haeufigkeit = ringe.map((_, i) => leer.filter(r => r === i).length);
  const max = Math.max(...haeufigkeit);
  const engpass = max ? haeufigkeit.flatMap((n, i) => n === max ? [ringe[i]] : []).join(", ") : "–";
  const durchschnitt = (f: (x: Lauf) => number) => zahl(mittel(l.map(f)));
  return {
    quote, siege: `${siege.length}/${l.length}`, siegeText: zahl(quote) + " %",
    kern: [zahl(mittel(siege.map(x => x.tag))), durchschnitt(x => x.leer.length), durchschnitt(x => x.nebel),
      String(Math.max(...l.map(x => x.durst))), engpass],
    details: [zahl(l[0]!.patzer), String(l.filter(x => x.ergebnis === "Verlust").length),
      String(l.filter(x => x.ergebnis === "Zeitlimit").length), durchschnitt(x => x.anliegen),
      durchschnitt(x => x.versuche), durchschnitt(x => x.gesetze), durchschnitt(x => x.wege),
      durchschnitt(x => x.kaempfe), durchschnitt(x => x.verloren.length), durchschnitt(x => x.muenzen.at(-1) ?? 0)],
    ringe: ringe.map((_, i) => {
      const tage = l.flatMap(x => x.ringe[i] ?? []);
      return tage.length ? `${tage.length}/${l.length} · ${zahl(mittel(tage))}` : `0/${l.length} · –`;
    }),
  };
}

function auffaelligkeiten(wer: Spieler, laeufe: Lauf[]) {
  const saetze: string[] = [];
  const ende = laeufe.filter(l => l.ergebnis !== "Sieg");
  if (ende.length) {
    const stopps = ringe.map((_, i) => ende.filter(l => l.ringe[i] != null && l.ringe[i + 1] == null));
    const i = stopps.findIndex(x => x.length === Math.max(...stopps.map(s => s.length)));
    const da = stopps[i]!;
    if (da.length) saetze.push(`Von ${laeufe.length} Läufen endeten ${da.length} ohne Sieg im Abschnitt „${ringe[i]}“ (etwa ${da[0]!.seed}).`);
  }
  const lang = laeufe.reduce((a, b) => b.durst > a.durst ? b : a);
  if (lang.durst > 1) saetze.push(`In ${lang.seed} gab es ${lang.durst} leere Tage am Stück.`);
  const angeboten = new Set(laeufe.flatMap(l => l.offen));
  const gewaehlt = new Set(laeufe.flatMap(l => l.pfade));
  const ausgelassen = [...angeboten].filter(weg => !gewaehlt.has(weg));
  if (ausgelassen.length) saetze.push("Angeboten und nie gewählt wurden " + ausgelassen.map(w => `„${w}“`).join(", ") + ".");
  if (!saetze.length) saetze.push("Kein Stillstand über mehrere Tage und kein durchgehend ausgelassener Weg.");
  return [namen[wer], saetze.join(" ")];
}

function messwert(e: Effekt, prozent: boolean, basis: boolean): Zelle {
  const absolut = zahl(e.wert) + (prozent && e.wert !== null ? " %" : "");
  if (basis) return { md: absolut, html: `<b>${absolut}</b><small>Heute · n=${e.paare}</small>` };
  const ohne = e.von === null || e.bis === null || e.delta === null;
  const neutral = ohne || (e.von! <= 0 && e.bis! >= 0);
  const hinweis = ohne ? "Zu wenige Paare" : neutral ? "kein messbarer Unterschied" : "Spanne ohne null";
  const spanne = ohne ? "–" : `${neutral ? "≈ " : ""}${vorzeichen(e.delta!)} [${vorzeichen(e.von!)} … ${vorzeichen(e.bis!)}]`;
  const paare = `n=${e.paare}`;
  return {
    md: `${absolut} · ${spanne} · ${paare}`,
    html: `<b>${absolut}</b><small class="${neutral ? "" : "abweichung"}" title="${hinweis}">${spanne} · ${paare}</small>`,
  };
}

function vergleich(basis: Gruppe, g: Gruppe, heute = false) {
  return spieler.filter(p => g.laeufe.some(l => l.spieler === p)).map(p => [
    namen[p], ...merkmale.map(m => messwert(effekt(basis, g, p, m), m === "sieg", heute)),
  ]);
}

const legende = [
  "Die erste Zahl zeigt den Mittelwert. Danach folgen die Änderung gegenüber heute und in Klammern ihre 95-%-Spanne. Bei Siegquoten sind Änderungen in Prozentpunkten angegeben.",
  "Für jeden Vergleich zählen nur gleiche Welten (n). Beim Siegtag zählen nur Paare, in denen beide Läufe gewonnen wurden. Die beiden Mittelwerte können deshalb andere Welten enthalten.",
  "≈ bedeutet „kein messbarer Unterschied“. Dann enthält die Spanne die Null. Ein Strich steht für fehlende Daten. Das Labor zieht für jede Spanne 2.000 neue Stichproben mit Zurücklegen aus den Weltpaaren (Bootstrap).",
];

export function bericht(b: Bericht) {
  const md: string[] = ["# Balance-Labor"];
  const html: string[] = [];
  const fundort = new Map(b.katalog.map(z => [z.pfad, z]));
  const quelle = (pfad: string) => {
    const z = fundort.get(pfad)!;
    return `${z.datei}, Zeile ${z.zeile}`;
  };
  const bild = spieler.map(wer => {
    const laeufe = b.basis.laeufe.filter(l => l.spieler === wer);
    return { wer, name: namen[wer], laeufe, ...kennzahlen(laeufe) };
  });
  const stand = `Gemessener Commit ${b.commit} · ${zahl(b.anzLaeufe)} Läufe · ${welten(b.basis)} Welten im Grundvergleich · Summe der Laufzeiten ${zahl(b.sekunden)} Sekunden. Parallele Läufe zählen einzeln.`;
  md.push(stand);
  const titel = (id: string, nr: string, text: string) => {
    md.push("## " + text);
    html.push(`<h2 id="${id}"><span>${nr}</span>${h(text)}</h2>`);
  };
  const absatz = (s: string) => { md.push(s); html.push(`<p>${h(s)}</p>`); };
  titel("heute", "01", "So spielt es sich heute");
  const kern = [...spalten.slice(1), "Längste Durststrecke", "Am häufigsten leer"];
  const profil = tabelle(["Spieler", "Siege", ...spalten, ...kern.slice(3)],
    bild.map(p => [p.name, p.siege, p.siegeText, ...p.kern]));
  md.push(profil.md);
  html.push(`<div class="profile">${bild.map(p => `<article>
    <h3>${p.name}</h3><div class="quote">${p.siegeText}</div><div>${p.siege} Siege</div>
    <div class="balken"><div style="width:${p.quote}%"></div></div>
    <dl>${kern.map((k, i) => `<div><dt>${k}</dt><dd>${p.kern[i]}</dd></div>`).join("")}</dl>
    </article>`).join("")}</div>`);
  absatz("Der Kenner kennt alle Gesetze und umgeht Kämpfe. Die anderen vier nutzen nur sichtbare Hinweise. Ein Tag bleibt leer, wenn weder neues Wissen an der Werkbank noch ein erledigtes Anliegen, ein Weg oder ein neuer Ring dazukommt. Die längste Durststrecke zählt solche Tage in Folge. Siegtag, leere Tage und höchste Nebelstufe sind Mittelwerte. Für den Siegtag zählen nur Siege.");
  const probierer: Gruppe = { werte: {}, laeufe: b.basis.laeufe.filter(x => x.spieler === "probierer")
    .map(x => ({ ...x, spieler: "forscher" })) };
  const abstand = effekt(probierer, b.basis, "forscher", "sieg");
  if (abstand.von !== null && abstand.bis !== null && abstand.delta !== null) {
    const befund = abstand.von <= 0 && abstand.bis >= 0 ? " Die Spanne enthält null. Das bedeutet „kein messbarer Unterschied“." : "";
    absatz(`Forscher gegenüber Probierer in ${abstand.paare} gemeinsamen Welten · ${vorzeichen(abstand.delta)} Prozentpunkte Siegquote (95-%-Spanne ${vorzeichen(abstand.von)} bis ${vorzeichen(abstand.bis)}).${befund}`);
  }
  absatz("Alle Quoten stammen aus Simulationen mit einem Zeitlimit von 40 Tagen. Wege, Gespräche und Reaktionszeiten sind angenähert.");
  const details = tabelle(["Spieler", "Patzer", "Verluste", "Zeitlimit", "Anliegen", "Versuche", "Gesetze", "Wege", "Kämpfe", "Leute verloren", "Münzen am Ende"],
    bild.map(p => [p.name, ...p.details]), "viele");
  const etappen = tabelle(["Spieler", ...ringe], bild.map(p => [p.name, ...p.ringe]));
  const zusatz = "Verluste und Zeitlimit zählen ganze Läufe. Ab den Anliegen stehen Mittelwerte je Lauf. Pro Ring folgen die erreichten Läufe und der mittlere Ankunftstag.";
  md.push(zusatz, details.md, etappen.md);
  html.push(`<details><summary>Alle Messgrößen und Tage je Ring</summary><p>${zusatz}</p>${details.html}${etappen.html}</details>`);

  titel("zahlen", "02", b.fein.length === 1 ? "Eine Zahl im Vergleich" : `Die ${b.fein.length} Zahlen mit der größten Wirkung`);
  if (b.fein.length) {
    const anzahl = welten(b.fein[0]!.gruppen[0]!);
    const auswahl = b.grob[0]?.gruppen[0];
    if (auswahl) absatz(`Die Vorauswahl beruht auf ${welten(auswahl)} Welten mit Forscher und Kämpfer. Sie kann seltene Effekte übersehen.`);
    absatz(`Für jede Einstellung der Feinsuche liefen dieselben ${anzahl} Welten mit allen fünf Spielern. Jede Reihe ändert nur eine Zahl.`);
    absatz("Für die Rangfolge zählt pro Welt und Spieler ein Siegwechsel zehn Punkte. Jeder Tag Unterschied bei zwei Siegen, jeder zusätzliche oder eingesparte leere Tag und jede Nebelstufe zählen je einen Punkt. Entscheidend ist der höchste Mittelwert einer Einstellung.");
    html.push(`<p>Die Regler rasten bei den gemessenen Werten ein. Tippe auf die Zahl unter dem Regler, um sie direkt auszuwählen.</p>
      <label class="sprung">Direkt zur Zahl <select id="auswahl"><option value="">Zahl auswählen</option>${b.fein.map((s, i) => `<option value="zahl-${i}">${i + 1}. ${h(s.pfad)}</option>`).join("")}</select></label>`);
  }
  for (const l of legende) absatz(l);
  for (const [i, s] of b.fein.entries()) {
    const pfad = s.pfad, z = fundort.get(pfad)!;
    const punkte = s.gruppen.map(g => ({ g, v: g.werte[pfad]! })).sort((a, b) => a.v - b.v);
    const start = Math.max(0, punkte.findIndex(x => x.v === z.wert));
    const beschreibung = [regel(pfad) ?? z.kommentar, z.hinweis].filter(Boolean).join(" ");
    const beschriftung = `Heute ${wert(z.wert)} · ${quelle(pfad)}`;
    md.push(`### ${i + 1}. ${code(pfad)}`, beschreibung, beschriftung);
    const zeilen = punkte.map(({ g, v }) => vergleich(b.basis, g, v === z.wert));
    md.push(tabelle(["Wert", "Spieler", ...spalten],
      zeilen.flatMap((zeile, j) => zeile.map(r => [wert(punkte[j]!.v), ...r]))).md);
    html.push(`<article class="regler" id="zahl-${i}">
      <header><h3><span>${i + 1}.</span> ${h(pfad)}</h3><output for="regler-${i}">${wert(punkte[start]!.v)}</output></header>
      <div class="leiste">
        <input id="regler-${i}" aria-label="${h(pfad)}" type="range" min="0" max="${punkte.length - 1}" step="1" value="${start}">
        <div class="punkte">${punkte.map(({ v }, j) => `<button type="button" data-index="${j}" aria-pressed="${j === start}">${wert(v)}</button>`).join("")}</div>
      </div>
      ${zeilen.map((zellen, j) => `<div class="messung"${j === start ? "" : " hidden"}>${tabelle(["Spieler", ...spalten], zellen).html}</div>`).join("")}
      <p>${h(beschreibung)}</p><footer>${h(beschriftung)} <a href="#zahlen">Zur Auswahl</a></footer>
    </article>`);
  }

  titel("offen", "03", "Zahlen ohne Ausschlag in den vier Messgrößen");
  if (b.grob.length) {
    const probe = b.grob[0]!.gruppen[0]!;
    const getestet = [...new Set(probe.laeufe.map(l => namen[l.spieler]))].join(", ");
    const ohne = b.grob.filter(s => !s.staerke);
    const neben = new Map(ohne.map(s => [s.pfad, weitereAenderungen(b.basis, s.gruppen)]));
    const nurNebenwerte = ohne.filter(s => neben.get(s.pfad));
    absatz(`Bei ${ohne.length} von ${b.grob.length} Zahlen blieben in der ersten Probe Sieg, Siegtag, Zahl leerer Tage und höchste Nebelstufe gleich. Bei ${nurNebenwerte.length} davon änderten sich andere Werte in mindestens einem Lauf. Pro Wert waren ${welten(probe)} Welten dabei (${getestet}). Seltene Folgen können hier fehlen.`);
    const liste = (studien: Bericht["grob"], label: string, inaktiv: boolean) => {
      if (!studien.length) return;
      const t = tabelle(["Zahl", "Heute", "Geprüft", "Fundstelle", inaktiv ? "Mögliche Ursache" : "Hinweis"], studien.map(s => {
        const z = fundort.get(s.pfad)!;
        const anders = neben.get(s.pfad);
        const begruendung = [regel(s.pfad) ?? z.kommentar, inaktiv ? vermutung(s.pfad, s.gruppen.flatMap(g => g.laeufe)) : z.hinweis,
          anders && "Abweichungen im Einzelverlauf bei " + anders + "."]
          .filter(Boolean).join(" ") || "Nur grob geprüft.";
        return [s.pfad, wert(z.wert), s.gruppen.map(g => wert(g.werte[s.pfad]!)).join(" · "), quelle(s.pfad), begruendung];
      }), "liste");
      md.push("### " + label, t.md);
      html.push(`<details><summary>${label} (${studien.length})</summary>${t.html}</details>`);
    };
    liste(ohne.filter(s => !neben.get(s.pfad)), "Alle erfassten Werte gleich", true);
    liste(nurNebenwerte, "Änderungen nur bei anderen Messwerten", true);
    liste(b.grob.filter(s => s.staerke && !b.fein.some(f => f.pfad === s.pfad)), "Weitere Zahlen mit Ausschlag, nur grob geprüft", false);
  } else absatz("Für diese Messung liegt keine Grobsuche vor.");
  const fest = b.katalog.filter(z => z.fest);
  if (fest.length) {
    const t = tabelle(["Zahl", "Heute", "Fundstelle", "Grund"], fest.map(z =>
      [z.pfad, wert(z.wert), quelle(z.pfad), z.hinweis ?? "Schreibgeschützt"]), "liste");
    md.push("### Nicht verstellbar", t.md);
    html.push(`<details><summary>Nicht verstellbar (${fest.length})</summary>${t.html}</details>`);
  }

  titel("funde", "04", "Auffälligkeiten");
  const funde = tabelle(["Spieler", "Wo stockt es?"], bild.map(p => auffaelligkeiten(p.wer, p.laeufe)), "funde");
  md.push(funde.md);
  html.push(funde.html);
  titel("ideen", "05", "Vorschläge im Spieltest");
  if (b.vorschlaege.length) absatz("Die Werte jedes Vorschlags wurden gemeinsam in einem Lauf pro Welt und Spieler getestet. Die Spannen zeigen die Änderung gegenüber heute. Diese Welten dienten auch zur Auswahl der Vorschläge. In neuen Welten können die Ergebnisse anders ausfallen.");
  else absatz("Für diese Messung liegen keine gemeinsam getesteten Vorschläge vor.");
  for (const g of b.vorschlaege) {
    const name = g.name.charAt(0).toUpperCase() + g.name.slice(1) + ` · ${welten(g)} Welten`;
    const werte = Object.entries(g.werte).map(([pfad, v]) => `${pfad} = ${wert(v)}`);
    const t = tabelle(["Spieler", ...spalten], vergleich(b.basis, g));
    md.push("### " + name, werte.map(code).join(" · "), t.md);
    html.push(`<article class="vorschlag"><h3>${h(name)}</h3><p>${werte.map(w => `<code>${h(w)}</code>`).join(" ")} </p>${t.html}</article>`);
  }
  return { md: md.join("\n\n") + "\n", html: seite(html.join("\n"), h(stand), h(b.commit.slice(0, 9)), b.anzLaeufe, welten(b.basis), b.grob.length) };
}
