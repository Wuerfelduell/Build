import { stream } from "../../src/magic/rng.ts";
import { merkmale, type Effekt, type Gruppe, type Lauf, type Merkmal, type Spieler } from "./typen.ts";

function messwert(l: Lauf, m: Merkmal): number | null {
  switch (m) {
    case "sieg": return l.ergebnis === "Sieg" ? 100 : 0;
    case "siegtag": return l.ergebnis === "Sieg" ? l.tag : null;
    case "leer": return l.leer.length;
    case "nebel": return l.nebel;
  }
}
const mittel = (werte: number[]) => werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : null;

// Erst innerhalb eines Seeds subtrahieren. Insbesondere ziehen wir niemals
// den Sieg auf einer leichten Welt von der Niederlage auf einer schweren ab.
export function effekt(basis: Gruppe, gruppe: Gruppe, wer: Spieler, m: Merkmal): Effekt {
  const alt = new Map(basis.laeufe.filter(x => x.spieler === wer).map(l => [l.seed, messwert(l, m)]));
  const jetzt: number[] = [], unterschiede: number[] = [];
  for (const l of gruppe.laeufe) {
    if (l.spieler !== wer) continue;
    const a = alt.get(l.seed), b = messwert(l, m);
    if (b == null) continue;
    jetzt.push(b);
    if (a != null) unterschiede.push(b - a);
  }
  return { wert: mittel(jetzt), ...spanne(unterschiede, wer + "/" + m) };
}

/** Mittel der Unterschiede und seine 95-%-Spanne (2.000-mal neu gezogen). */
export function spanne(unterschiede: number[], name: string): Omit<Effekt, "wert"> {
  const paare = unterschiede.length, delta = mittel(unterschiede);
  if (paare < 2) return { delta, paare, von: null, bis: null };
  const rng = stream("labor/bootstrap", name + "/" + paare);
  const mittelwerte = [];
  for (let i = 0; i < 2000; i++) {
    let summe = 0;
    for (let j = 0; j < paare; j++) summe += rng.pick(unterschiede);
    mittelwerte.push(summe / paare);
  }
  mittelwerte.sort((a, b) => a - b);
  return { delta, paare, von: mittelwerte[49]!, bis: mittelwerte[1950]! };
}

// Für die Auswahl auch gegenläufige Wirkungen mitzählen. Ein voller
// Siegwechsel wiegt so viel wie zehn Tage oder zehn Nebelstufen.
export function staerke(basis: Gruppe, gruppen: Gruppe[]) {
  const paare = new Map(basis.laeufe.map(l => [l.spieler + l.seed, l]));
  return Math.max(...gruppen.map(g => {
    let punkte = 0;
    for (const l of g.laeufe) {
      const alt = paare.get(l.spieler + l.seed)!;
      for (const m of merkmale) {
        const a = messwert(alt, m), b = messwert(l, m);
        if (a != null && b != null) punkte += Math.abs(a - b) / (m === "sieg" ? 10 : 1);
      }
    }
    return punkte / g.laeufe.length;
  }));
}
