# Der Nebel (das Vergessene)

Wie der Nebel um Letzthof funktioniert. Regeln in `src/game/nebel.ts`, Zahlen in `src/game/nebel-werte.ts`
(Nebelstufe, nächtliches Vorrücken und Laternen-Entlastung weiter in `src/game/balance.ts`), Texte in
`content/nebel/nebel.json`. Magie-Grundlage: `docs/MAGIC.md` Abschnitte 16 und 17.

## Ringe

| Ring | Name | Laternen müssen … |
|---|---|---|
| 0 | Die Lichtung | die Front von Ring 0 halten |
| 1 | Der Moorrand | die Front von Ring 1 halten |
| 2 | Die versunkenen Höfe | die Front von Ring 2 halten |
| 3 | Das stille Dorf | die Front von Ring 3 halten, dann öffnet sich der Pfad zur Grenze |
| 4 | Die Nebelgrenze | die Front des Nebels selbst halten, inklusive der verborgenen Achse |

Jede Laterne wird gegen die Front des Rings geprüft, für den sie angezündet wurde. Alle haltenden Laternen
drücken den Nebel zurück, aber nur Laternen an der aktuellen Front zählen dafür, den nächsten Ring zu öffnen
(`NEBEL.lampenFuerRing`). Beim Öffnen eines Rings steht sein Text aus `nebel.json` im Protokoll.
Ab Ring 1 muss die Front mehrere Nächte in Folge halten (`NEBEL.naechteFuerRing`); reißt die Reihe, beginnt sie neu.
Der Morgenbericht sagt, was in der Nacht geschah: Zungen, Ankünfte, neue und verfallene Anliegen im Wortlaut. In
diesem Augenblick erscheinen darum keine Einblendungen (`main.ts`).

## Nebelzungen

Ab Nebelstufe `zungenAbStufe` kriecht nachts manchmal Nebel auf einen Ort in Letzthof: ein Beet, den Brunnen
oder den Krämerstand. Der Ort ist blockiert (nicht säen, ernten, sammeln, kaufen), und jede Nacht, die die Zunge
bleibt, steigt der Nebel. Vertreiben geht nur mit einem Fläschchen einer bestimmten Wirkung und Mindeststärke.
Der Text nennt einen Hinweis auf die Wirkung (`wirkungsHinweis`). Ein falsches Fläschchen wird nicht verbraucht.

**Lösbarkeit:** Die Wirkung wird nur aus dem gewählt, was jetzt in diesem Ring mit den Gefäßen des Hüters
braubar ist (`brewableNow`), bevorzugt Wirkungen, die der Hüter schon kennt. Liegt die Zunge auf dem Brunnen,
muss das Heilmittel aus dem Vorrat (oder Pflanzen) braubar sein. Es liegen nie mehr als `zungenMax` Zungen, und
nie gleichzeitig alle Beete und der Brunnen.

**Ruhige Nächte**: Auch unter `zungenAbStufe` kommt ab und zu eine Zunge (`zungenChanceRuhig` je Ring, an der Grenze
`zungenChanceGrenze`), höchstens eine, nie eine rufende und nie an Brunnen oder Laternen. Der Krämer bleibt bis Ring 3
frei und immer, solange an der Front keine Laterne brennt. Jede Zunge lässt nach `zungeNaechteMax` Nächten von selbst los.

**Arten** (`zungenArten`): *liegt* (Nebel +1 pro Nacht), *ruft* (Nebel +2), *zehrt* (kein Extra-Nebel, nimmt aber
jede Nacht etwas: Beet wächst einen Tag zurück, Quellen verlieren, der Krämer eine Münze, Laternen eine Nacht).
Orte: Beete, Brunnen, Krämer und die Laternenpfähle (dort lässt sich keine neue Laterne anzünden). Jede Art und
jeder Ort hat mehrere Texte.

## Anomalien und Nebelkompass

Die Gesetze lesen die verborgene Achse nie, der Nebel schon: Ein Gebräu mit Nebelanteil zeigt in einer Nacht mit
dichtem Nebel (oder mit Nebelanteil ab `anomalieStark`, bei jedem Wetter) ein Zeichen, das zu keinem Gesetz passt.
Welches Zeichen zu welcher Richtung gehört, legt jede Welt fest. Das Zeichen gehört nicht zur Beobachtung, mit der
das Notizbuch rechnet, und widerspricht deshalb nie einer Theorie. Nach dem Kompass zeigt das Notizbuch den Wert
(`anomalie`, `anomalien`, `kompassWert`, `kompassText`), und die Laternenseite zeigt die Grenzfront in
Kompassworten.

## Bannzeichen

Ein Fläschchen mit Bannen, Versiegeln oder Abwehren an einem freien Ort hält Zungen dort
`bannNaechteBasis + Stärke × bannNaechteProStaerke` Nächte fern. Ein bannendes Gebräu ist in jedem Ring braubar,
weil die Laternen eines brauchen (geprüft in `npm run loesbar`).

## Nebelpfade, Merkmale, Seiten des alten Meisters

Jeder Nebelpfad (nach einem Auftrag) hat etwa auf halbem Weg ein Merkmal seines Rings. Das erste Merkmal eines
Rings bringt eine Seite aus dem Notizbuch des alten Meisters. Die Seiten erzählen, was der Nebel ist, und die
letzte zeigt auf die Grenze. Sie sind Geschichte und Hinweis, keine Bedingung: Der Weg zur Grenze öffnet sich
auch ohne sie.

## Die Nebelgrenze (Spätspiel)

1. Halten genug Laternen die Front von Ring 3, erscheint ein Pfad zur Nebelgrenze. Er beginnt am Tor und braucht
   keinen Auftrag.
2. Am Ende liegt der **Nebelkompass**. Ab jetzt zeigt er bei jedem Gebräu den Wert der verborgenen Achse
   (`kompassWert`), und alte Anomalien bekommen ihren Wert (`anomalien`).
3. Neue Laternen stehen jetzt an der Front des Nebels selbst (`grenzFront`). Sie brauchen Stärke
   `grenzeMinStaerke` und müssen auch der verborgenen Achse widersprechen.
4. Halten genug Grenzlaternen `grenzeNaechte` Nächte in Folge, gibt der Nebel zurück, was er genommen hat:
   Der Lauf ist gewonnen (`erinnert`).

**Lösbarkeit:** `grenzFront` nimmt die Spätfront des Generators, wenn ein Brennstoff aus allen Ringen sie in
jeder Nacht hält, sonst die stärkste haltbare Front nur auf der Nebelachse. `npm run loesbar` meldet einen
Fehler, wenn gar keine Laterne der Nebelachse widersprechen kann.

## Offen

- Nach dem Sieg (Seb): Epilog mit Rückblick, dann neue Welt oder bleiben (Nebel bleibt ruhig). Erledigt.
- Nebelzungen an Häusern (braucht einen Ort-Bildschirm fürs Haus).
- Echte Nebelgesetze im Generator (die verborgene Achse in Gesetzen), Sache des Kern-Threads.
