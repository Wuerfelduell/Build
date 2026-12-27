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

## Orte im Nebel

Auf jedem Weg steht abseits ein Wegweiser. Er führt zu einem von acht kleinen Orten, auf jedem Weg nur zu einem und nur, wer will. Regeln: `src/game/staetten.ts`. Zahlen: `STAETTEN` in `src/game/wege-werte.ts`. Texte: `content/wege/staetten.json`. Karten (von Hand gezeichnet): `src/world/staetten-karte.ts`. Bild: `src/world/staette-bild.ts`. Seiten: `src/ui/staette.ts`.

| Ort | ab Ring | Aufgabe | Lohn | Danach |
|---|---|---|---|---|
| Wachhaus | 0 | vier Lampen in der richtigen Reihenfolge anzünden | Nebel zurück | Bett: volles Leben |
| Bleiche | 1 | vier Hemden den vier Verschwundenen zuordnen | mehr Leben für den Lauf | in den Taschen steckt etwas |
| Glashaus | 1 | Zutat, Münzen oder Haar säen, nach einer Nacht auf einem anderen Weg ernten | je nach Saat | wer alle drei kennt, erntet doppelt |
| Beinhaus | 2 | fünf Kerzen, jede kippt ihre Nachbarn mit | ein wahres Gesetz | für ein Fläschchen noch eins |
| Näherin | 2 | über drei Wege helfen, dann wählen | Nebel zurück oder Flucht gelingt immer | sie flickt dich |
| Zollhaus | 3 | die leichte unter neun Münzen finden, zweimal wiegen je Weg | Münzen | seltene Ware kaufen |
| Läuthaus | 3 | drei Rufe nach den Regeln am Balken beantworten | Nebel zurück | Mut für den nächsten Kampf |
| Deine Werkstatt | nach drei gelösten Orten | eins von drei Dingen nehmen | Nebel, zwei Gesetze oder jemand kommt heim | |

**Regeln:** Jedes Rätsel hat genau eine Lösung, und alle Hinweise dafür stehen am Ort. Zwei Fehler schließen den Ort nur für diesen Weg. Die letzte Wahl jeder Seite kostet nichts. Kein Ort ist nötig, um zu gewinnen. Zeit vergeht wie auf dem Pfad, ein Schritt in den Nebel ist auch hier ein Kampf. Was offen ist, steht im Inventar und auf dem Wegweiser. Redet das Dorf gerade über etwas, das zu einem unbekannten Ort gehört (`STATT_THEMA`), führt das neue Brett zuerst dorthin und trägt seinen Namen. Gesetze, die dort jemand sagt, stehen im Notizbuch unter Theorien und lassen sich mit einem Tipp anpinnen (`src/game/gehoert.ts`, auch für Blätter des Meisters und die Seite unter dem Altarstein). Bewiesen sind sie damit nicht. Neu laden bringt dich an denselben Ort zurück. Zu zweit teilen sich beide denselben Ort und dasselbe Rätsel.

## Prüfen

`npx vitest run tests/staetten.test.ts`: jedes Rätsel eindeutig und lösbar, jeder Ort erreichbar, jede letzte Wahl umsonst.


`npx vitest run tests/wege.test.ts`: alles erreichbar, Lichtungen nie nötig, Schwaden querbar, jede Wahl jeder Begegnung.
