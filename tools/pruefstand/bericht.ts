import { vergleich, zahl, type Stand } from "./vergleich.ts";
import type { Messung } from "./pruefen.ts";

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
function verteilung(values: (number | null)[]) {
  const ns = values.filter(v => v !== null).sort((a, b) => a - b);
  function quantil(p: number) {
    if (!ns.length) return null;
    const i = (ns.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return ns[lo]! + (ns[hi]! - ns[lo]!) * (i - lo);
  }
  return { n: ns.length, p10: quantil(.1), median: quantil(.5), p90: quantil(.9) };
}

const anzeige = (x: number | null) => x === null ? "–" : zahl(x);
function siege(k: { won: boolean }[]) {
  const wins = k.filter(x => x.won).length;
  return `${wins}/${k.length} (${k.length ? zahl(100 * wins / k.length) : "–"} %)`;
}

function rang(a: Messung, b: Messung) {
  return Number(a.ok) - Number(b.ok) || Number(a.run.won) - Number(b.run.won)
    || (b.run.victoryDay ?? 0) - (a.run.victoryDay ?? 0)
    || b.run.lostPeople.length - a.run.lostPeople.length || b.run.peakFog - a.run.peakFog
    || b.run.noFuel - a.run.noFuel;
}

export function bericht(stand: Stand, vorher?: Stand) {
  const ws = stand.welten, n = ws.length;
  const diff = vergleich(stand, vorher);
  const runs = ws.map(w => w.run);
  const wins = verteilung(runs.map(r => r.victoryDay));
  const opening = [0, 1, 2, 3, 4].map(i => verteilung(runs.map(r => r.opened[i] ?? null)));
  const ok = ws.filter(w => w.ok).length;
  const short = ws.flatMap(w => w.rings.filter(r => !r.requests.enough).map(r => `${w.seed} R${r.ring}`));
  const story = sum(ws.map(w => w.history.solved)), total = sum(ws.map(w => w.history.total));
  const stock = ws.filter(w => w.start.stock).length;
  const red = ok < n || (n - wins.n) * 5 > n;
  const yellow = wins.n < n || short.length || stock < n || diff.meldungen.length || ws.some(w => !w.start.holds);
  const ampel = red ? "🔴 Rot" : yellow ? "🟡 Gelb" : "🟢 Grün";
  const lines = [
    `# Prüfstand · ${ampel}`, "",
    `- **${ok}/${n} Welten lösbar** einschließlich Nebelgrenze.`,
    `- **${wins.n}/${n} Bot-Siege** bis Tag 40. Median des Siegtags ${anzeige(wins.median)}.`,
    `- **${story}/${total} Geschichtsschritte lösbar**. ${short.length} von ${n * 4} Ringprüfungen mit zu kleiner Auswahl.`, "",
    `${stand.datum} · Generator v${stand.generatorVersion} · Commit \`${stand.commit}\` · ${ws[0]!.seed}${n === 1 ? "" : " bis " + ws.at(-1)!.seed}`, "",
    `${n - stand.uebernommen} neu gemessen · ${stand.uebernommen} aus identischen Eingaben übernommen`, "",
    "## Spieltage", "", "| Ziel | Erreicht | 10 % | Median | 90 % |", "|---|---:|---:|---:|---:|",
  ];
  for (const [i, v] of [...opening, wins].entries()) {
    const label = i === 5 ? "Sieg" : i === 4 ? "R4 · Grenzpfad" : `R${i}`;
    lines.push(`| ${label} | ${v.n}/${n} | ${anzeige(v.p10)} | ${anzeige(v.median)} | ${anzeige(v.p90)} |`);
  }
  lines.push("", "Nur erreichte Ziele gehen in die Quantile ein.", "", "## Lösbarkeit und Kampf", "",
    "| Ring | Lösbar | Anliegen min–max / alle | Auswahl reicht | Kämpfe | Bosse | Ungeschwächt | Boss ungeschwächt |",
    "|---|---:|---:|---:|---:|---:|---:|---:|");
  for (const i of opening.keys()) {
    const rings = ws.map(w => w.rings[i] ?? w.border);
    const c = rings.map(r => r.combat);
    const a = ws.flatMap(w => w.rings[i]?.requests ?? []);
    const counts = a.map(x => x.solved.length);
    const range = a.length ? `${Math.min(...counts)}–${Math.max(...counts)} / ${a[0]!.total}` : "–";
    const enough = a.length ? `${a.filter(x => x.enough).length}/${n}` : "–";
    lines.push("| " + [`R${i}`, `${rings.filter(r => r.ok).length}/${n}`, range, enough,
      `${sum(c.map(k => k.wins))}/${sum(c.map(k => k.fights))}`, `${sum(c.map(k => k.bosses))}/${sum(c.map(k => k.bossFights))}`,
      siege(c.flatMap(k => k.raw)), siege(c.flatMap(k => k.rawBoss))].join(" | ") + " |");
  }
  lines.push("", `Ohne Anpassung sind ${sum(ws.map(w => w.history.original))}/${total} Geschichtsschritte in mindestens einem Ring lösbar. ${sum(ws.map(w => w.history.adapted))} Schritte wurden am eigenen Ring angepasst.`, "");
  if (short.length) lines.push("Zu wenig Auswahl in " + short.join(", ") + ".", "");
  for (const w of ws) for (const r of [...w.rings, w.border]) {
    if (!r.ok) lines.push(`- **${w.seed} R${r.ring}** · ${r.reasons.join(" · ")}`);
  }
  const sign = verteilung(ws.map(w => w.start.firstSign < 0 ? null : w.start.firstSign));
  if (lines.at(-1)) lines.push("");
  lines.push("## Einstieg und Engpässe", "",
    `In ${ws.filter(w => w.start.ingredients).length}/${n} Welten liegt ein Zettel vor. Der Vorrat reicht in ${stock}/${n} für drei Laternen. Beim Zufallsbrauen erscheint das erste Zeichen im Median bei Versuch ${anzeige(sign.median)}. In ${ws.filter(w => w.start.firstLamp < 0).length}/${n} Welten gelingt so keine Laterne.`, "",
    "| Seed | Sieg / Ende | Nebel max. | Leute verloren | Kein Brennstoff | Münzen min. | Gefäßengpässe | Rückschläge | Zettel hält |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|");
  for (const { seed, run: r, start: s } of ws) {
    lines.push(`| ${seed} | ${r.won ? "Sieg " + r.victoryDay : r.result + " " + r.endDay} | ${r.peakFog} | ${r.lostPeople.length} | ${r.noFuel} | ${r.minCoins} | ${r.logLimit ? "≥ " : ""}${r.vesselIssues.length} | ${r.backfires} | ${s.holds}/${s.combinations} |`);
  }
  if (runs.some(r => r.logLimit)) lines.push("", "≥ kennzeichnet eine Untergrenze aus den letzten 40 Bot-Meldungen.");
  lines.push("", n >= 5 ? "## Die fünf schwierigsten Welten" : "## Schwierigste Welten", "",
    "| Seed | Ergebnis | Nebel max. | Brennstoff fehlt | Nachstellen |", "|---|---|---:|---:|---|");
  for (const { seed, run: r, ok } of [...ws].sort(rang).slice(0, 5)) {
    const result = r.won ? `Sieg an Tag ${r.victoryDay}` : r.result;
    lines.push(`| ${seed} | ${ok ? result : "unlösbar · " + result} | ${r.peakFog} | ${r.noFuel} | \`npm run lauf -- ${seed}\` |`);
  }
  lines.push("", "## Schlechter geworden", "", diff.hinweis, "", ...diff.meldungen.map(m => "- " + m));
  const json = { ...stand, ampel, loesbar: ok, siegtage: wins, oeffnung: opening, vergleich: diff };
  return { json, markdown: lines.join("\n").trimEnd() + "\n", red };
}
