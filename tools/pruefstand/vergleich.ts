import type { Messung } from "./pruefen.ts";

export type Stand = {
  generatorVersion: number; datum: string; commit: string;
  welten: Messung[]; uebernommen: number;
};

export const quote = (a: { won: boolean }[]) => 100 * a.filter(x => x.won).length / Math.max(1, a.length);
export const zahl = (n: number) => Number(n.toFixed(1)).toLocaleString("de-DE");

function schlechter(alt: Messung, neu: Messung) {
  const diff: string[] = [];
  function pruefe(name: string, a: number, b: number, grenze = 1) {
    // Negative Schwelle: ein kleinerer Wert ist schlechter.
    if ((b - a) * Math.sign(grenze) >= Math.abs(grenze) - 1e-8) {
      diff.push(`${name} ${zahl(a)} → ${zahl(b)}`);
    }
  }
  function tag(name: string, a: number | null, b: number | null) {
    if (a !== null && b === null) diff.push(`${name} ${a} → nicht erreicht`);
    else if (a !== null && b !== null) pruefe(name, a, b);
  }
  const a = alt.run, b = neu.run;
  tag("Sieg an Tag", a.victoryDay, b.victoryDay);
  a.opened.forEach((v, i) => tag(`R${i} an Tag`, v, b.opened[i] ?? null));
  pruefe("Nebelspitze", a.peakFog, b.peakFog);
  pruefe("Leute verloren", a.lostPeople.length, b.lostPeople.length);
  pruefe("Häuser verloren", a.housesLost, b.housesLost);
  pruefe("Ohne Brennstoff", a.noFuel, b.noFuel);
  pruefe("Münzminimum", a.minCoins, b.minCoins, -1);
  pruefe("Münzen am Ende", a.coins, b.coins, -5);
  pruefe("Tage ohne Münzen", a.emptyDays.length, b.emptyDays.length);
  pruefe("Gefäßengpässe", a.vesselIssues.length, b.vesselIssues.length);
  pruefe("Rückschläge", a.backfires, b.backfires);
  pruefe("Vergebliche Suche", a.failedFind, b.failedFind);
  pruefe("Lieferungen", a.delivered, b.delivered, -1);
  pruefe("Abgelaufen", a.expired, b.expired);
  pruefe("Fehlgeschlagen", a.failed, b.failed);
  pruefe("Geschichte ungelöst", alt.history.total - alt.history.solved, neu.history.total - neu.history.solved);
  pruefe("Geschichte angepasst", alt.history.adapted, neu.history.adapted);
  pruefe("Geschichte ohne Anpassung", alt.history.original, neu.history.original, -1);
  const x = alt.start, y = neu.start;
  tag("Erstes Zeichen bei Versuch", x.firstSign < 0 ? null : x.firstSign, y.firstSign < 0 ? null : y.firstSign);
  tag("Erste Laterne bei Versuch", x.firstLamp < 0 ? null : x.firstLamp, y.firstLamp < 0 ? null : y.firstLamp);
  if (x.ingredients && !y.ingredients) diff.push("Zettel fehlt");
  if (x.stock && !y.stock) diff.push("Startvorrat reicht nicht mehr");
  pruefe("Zetteltreffer (%)", 100 * x.holds / (x.combinations || 1), 100 * y.holds / (y.combinations || 1), -5);
  for (const r of [...neu.rings, neu.border]) {
    const old = r.ring === 4 ? alt.border : alt.rings[r.ring]!;
    const p = `R${r.ring} `;
    for (const reason of r.reasons) if (!old.reasons.includes(reason)) diff.push(p + reason);
    pruefe(p + "Rohsiege (%)", quote(old.combat.raw), quote(r.combat.raw), -5);
    pruefe(p + "Boss roh (%)", quote(old.combat.rawBoss), quote(r.combat.rawBoss), -5);
    if ("requests" in r && "requests" in old) {
      const o = old.requests, n = r.requests;
      pruefe(p + "Anliegen", o.solved.length, n.solved.length, -1);
      pruefe(p + "Lösbar (%)", 100 * o.solved.length / (o.total || 1), 100 * n.solved.length / (n.total || 1), -5);
      if (o.enough && !n.enough) diff.push(p + "Auswahl zu klein");
      pruefe(p + "Laternenrezepte", old.fuels, r.fuels, -1);
      pruefe(p + "Gefäßpreis", old.cheapest ?? 0, r.cheapest ?? 0);
      pruefe(p + "Münzbudget", old.budget, r.budget, -1);
      pruefe(p + "Würfe", old.attempts, r.attempts, 3);
      pruefe(p + "Versuche Lehrling", old.report.apprentice, r.report.apprentice, 3);
      pruefe(p + "Versuche Gelehrter", old.report.scholar, r.report.scholar, 3);
    }
  }
  return diff;
}

export function vergleich(stand: Stand, vorher?: Stand) {
  const meldungen: string[] = [];
  if (!vorher) return { hinweis: "Erster Lauf, noch kein Vergleich.", meldungen };
  if (vorher.generatorVersion !== stand.generatorVersion) {
    return { hinweis: `Generator v${vorher.generatorVersion} → v${stand.generatorVersion}. Kein Vergleich.`, meldungen };
  }
  const alt = new Map(vorher.welten.map(w => [w.seed, w]));
  let anzahl = 0;
  for (const w of stand.welten) {
    const basis = alt.get(w.seed);
    if (!basis) continue;
    anzahl++;
    const diff = schlechter(basis, w);
    if (diff.length) meldungen.push(`**${w.seed}** · ${diff.join(" · ")}`);
  }
  const hinweis = `${anzahl} ${anzahl === 1 ? "gemeinsamer Seed" : "gemeinsame Seeds"} mit ${vorher.commit.slice(0, 8)} vom ${vorher.datum}.` +
    (anzahl && !meldungen.length ? " Keine spürbare Verschlechterung." : "");
  return { hinweis, meldungen };
}
