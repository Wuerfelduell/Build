# Wege in den Nebel

Was auf einem Auftragsweg passiert. Regeln: `src/game/wege.ts`. Zahlen: `src/game/wege-werte.ts` (Seb balanciert). Texte: `content/wege/`. Karte: `makePfad` in `src/world/karte.ts`. Das Lebendige: `src/world/pfad-leben.ts`. Seite: `src/ui/begegnung.ts`.

Unverändert: Hinaus geht es nur mit einem Anliegen (oder an die Grenze), der Pfad ist schmal, ein Schritt in den Nebel ist ein Kampf.

## Stimmung

Jeder Weg hat eine Stimmung (`WEGE.lagen`, Gewicht je Ring). Der erste Weg eines Laufs ist immer still. Der Auftakt sagt, was gilt.

| Stimmung | Was passiert | Was du tust |
|---|---|---|
| still | nur Begegnungen und Funde | |
| horchen | alle paar Schritte horcht etwas: es wird dunkel, Augen gehen auf | stehen bleiben, bis es weiterzieht |
| schwaden | Nebel zieht über kurze Stücke des Pfads | warten, bis er ausatmet |
| lichter | über den Lichtungen abseits brennt es gelb oder blau, Kreide am Start sagt, welche Farbe lügt | dem ehrlichen Licht folgen |
| folgt | auf dem Rückweg gehen hinter dir die Steine aus | laufen; jede Begegnung und jeder Kampf wirft es zurück |

Wer erwischt wird, kämpft. Ein gewonnener Kampf auf einem Schwaden vertreibt ihn für diesen Weg.

## Begegnungen

`content/wege/begegnungen.json`. Sie sprechen dich an, sobald du neben ihnen stehst: `weg` am Pfad selbst, `nische` in einer Lichtung abseits, `licht` und `luege` nur bei der Stimmung lichter. Neue kommen vor bekannten. Eine Folge gibt `zutat`, `selten` (äußerster offener Ring), `saat`, `muenzen`, `leben`, `sammlung` (nächster Kampf), `fundstueck`, `kunde` (wer am Ziel wartet) oder `kampf` (alles andere ist dann der Lohn). `braucht` ist der Preis: `muenzen`, `zutat`, `trank` oder `wirkung` (ein Fläschchen, dessen Wirkung du kennst). `{Name}` ist, wer dich geschickt hat.

**Regel:** Die letzte Wahl kostet nichts, tut nicht weh und beginnt keinen Kampf (Esc wählt sie). Eine Wahl senkt das Leben nie unter `WEGE.lebenMin`. Der Ausgang steht je Weg, Ort und Wahl fest, neu laden ändert nichts.

## Neu laden

Leben und Mut für den nächsten Kampf stehen in `unterwegs`, ein begonnener Kampf in `kampf` (RunState). Nach dem Neuladen beginnt derselbe Kampf von vorn, mit demselben Wesen und demselben Zug, an derselben Stelle. Weglaufen durch Neuladen geht also nicht, und es heilt nicht.

## Fundstücke

16 Dinge, die du bis zum Ende des Laufs behältst (Inventar). Jedes gibt eine Kleinigkeit: Leben, Sammlung, Stock, sichere Flucht, Beute, mehr Zeit beim Horchen, bessere Funde. Obergrenzen in `WEGE.gaben`. Der Kampf-Bot rechnet ohne sie, sie machen also nie etwas erst lösbar.

## Prüfen

`npx vitest run tests/wege.test.ts`: alles erreichbar, Lichtungen nie nötig, Schwaden querbar, jede Wahl jeder Begegnung.
