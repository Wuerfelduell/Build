# Läufe: was die nächste Welt anders macht

Der erste Lauf eines Spielers ist das Spiel, wie es ist. Ab der zweiten Welt fragt eine Seite, was diesmal anders ist.
Zahlen und Texte in `src/game/umstand.ts`, Beginn und Nebenziele in `src/game/lauf.ts`, was über alle Läufe bleibt in
`src/game/chronik.ts`, die Seiten in `src/ui/neue-welt.ts`.

## Umstände

Zwölf besondere Umstände, jeder mit einer guten und einer schweren Seite und einem Nebenziel. Eine neue Welt bietet drei
an: die zwei mit den wenigsten Siegeln und einen beliebigen, nie die des letzten Laufs. Man nimmt einen mit oder keinen.
Ab `ZWEI_AB` Siegeln gehen zwei zugleich, außer wo sie sich ausschließen (`nichtMit`).

## Prüfungen

Sechs Stufen, jede mit einer neuen Regel und allen davor. Wer eine Welt gewinnt, öffnet die erste; wer auf der höchsten
offenen gewinnt, die nächste. Laternen hinter der Front zählen ab Prüfung 4 halb und nicht gar nicht: Ganz ohne sie
gewann ein Spieler, der nicht alles weiß, kaum noch.

## Siegel

Drei je Umstand (Nebenziel, gewonnen, gewonnen ab Prüfung `LAEUFE.hartAb`) und eins je Prüfung, zusammen 42. Sie öffnen
Farben für das Licht der eigenen Laternen und den zweiten Umstand. Siegel machen nicht stärker. Ein Nebenziel zählt
sofort, auch wenn der Lauf danach verloren geht. Die Chronik mit allen Siegeln steht im Lehrbuch. Sie liegt im Browser
unter `letzte-werkstatt:chronik`, getrennt vom Spielstand.

## Lösbarkeit

- Kein Umstand und keine Prüfung ändert die Welt: Gesetze, Zutaten und Fronten sind die geprüften.
- Alle Zahlen sind Zuschläge auf `balance.ts` und `nebel-werte.ts`. Ohne Umstand und Prüfung ist jeder Zuschlag 0.
- `GRENZEN` nennt, worunter keine Mischung fällt (eine Laterne brennt zum Beispiel immer mindestens 2 Nächte).
- **Nachschub:** In besonderen Läufen verkauft der Krämer auch Zutaten, die nicht wachsen (`NACHSCHUB`). Ohne ihn
  scheiterten Welten, deren Brennstoff an einer knappen Zutat hängt, wenn mehr Laternen verlangt werden.
- `npm run laeufe -- [Welten] [einzeln|paare|stufen|alles] [Prüfung] [erste Welt]` spielt alle Umstände, Paare und
  Prüfungen mit einem Spieler, der die Gesetze kennt, und endet mit Fehler, wenn einer nicht gewinnt. Nach jeder
  Änderung an den Zahlen laufen lassen.
