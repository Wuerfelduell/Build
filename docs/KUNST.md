# Die hohe Kunst: Handwerk nach den ersten Gesetzen

Ab Ring 2 kommt zum Brauen etwas hinzu, das mit jedem Ring mehr zusammenhängt: **Töne verstehen → reifen lassen → vereinen → Meisterstücke.** Regeln in `src/game/kunst.ts`, Seiten in `src/ui/kunst.ts`, Texte in `content/kunst/kunst.json`, Zahlen in `BALANCE.kunst`.

Alles hier hilft nur. Kein Ring, kein Anliegen und keine Laterne braucht es, und in Ring 0 ist nichts davon zu sehen außer zwei verhängten Plätzen in der Werkstatt.

## Grundton und Neigung (das versteckte Gesetz)

- Der **Grundton** eines Fläschchens ist der Sinn, der am lautesten aus ihm spricht. Er steht dabei.
- Jede Welt legt fest, welchen Ton ein Ton neben sich **mag** und welchen er **meidet**. Das steht nirgends. Man sieht es am Reiferegal.
- Das Tonbuch am Regal schreibt nur auf, was aus den eigenen Beobachtungen zwingend folgt (`moeglich`, `wissen`). Es kennt die Wahrheit nicht.
- Ein Gesetz eines neuen Rings kann einen Ton verstummen lassen (etwa in einer von zehn Welten). Wer ihn mochte, sucht sich dann einen anderen. Der Morgenbericht sagt es, und alte Beobachtungen zu diesem Ton gelten nicht mehr.

## Reiferegal (ab Ring 2)

Fünf Plätze nebeneinander. Über Nacht: +1 für jeden Nachbarn, den der Ton mag, −1 für jeden, den er meidet. Ab 2 Punkten ist ein Fläschchen **gereift**, ab 6 **edel**. Jede Stufe gibt eine Stärke mehr (höchstens 5) und mehr Münzen beim Krämer. Gereifter Brennstoff brennt länger. Fläschchen ohne Zeichen sind gute Nachbarn, also ist auch ein misslungenes Gebräu etwas wert.

<<<<<<< Updated upstream
Was zum Regal führt und wohin es geht:

- **Garten:** Je Nebelblüte, die eine Pflanze gegeben hat, startet jedes Fläschchen aus ihr mit einem Punkt mehr (`blueteReife`, höchstens `blueteReifeMax`). Nach der zweiten Blüte ist es also schon beim Abfüllen gereift.
- **Anliegen:** Wer ein gereiftes Fläschchen bekommt, legt die gleichen Münzen dazu wie der Krämer (`reifMuenzen`) und vertraut dir mehr (`reifVertrauen`).

## Mischkelch (Meisterstücke ab Ring 1, Vereinen ab Ring 2)
=======
## Mischkelch (ab Ring 2)
>>>>>>> Stashed changes

Das zweite Fläschchen kommt in das erste. Mag der Ton des ersten den des zweiten, entsteht ein **Zweiklang** mit beiden Wirkungen. Ist er ihm egal, passiert nichts. Meidet er ihn, verdirbt das zweite und das erste ist wieder jung. Ein Zweiklang hilft bei Anliegen, Nebelzungen, Bannzeichen, Begegnungen, Entscheidungen und Gerüchten im Dorf mit beiden Wirkungen. Im Kampf und in der Laterne zählt nur die erste.

## Meisterstücke

Zwei je Ring, ohne Frist. Fertige hängen über der Werkbank.

| Meisterstück | Ring | verlangt | hinterlässt |
|---|---|---|---|
| Drei Stimmen | 1 | drei gereifte Fläschchen mit verschiedenem Grundton | zwei Plätze mehr im Regal |
| Das Zwillingsglas | 1 | zwei Wirkungen, eine in fester Form, eine gereift | eine Probe am Tag ohne Zutaten |
| Die Handschuhe des Meisters | 2 | einen Zweiklang | schwere Fehlschläge fressen keinen Vorrat |
| Die stille Glocke | 2 | ein edles und ein gereiftes Fläschchen | Nebelzungen lassen früher los |
| Der lange Docht | 3 | zwei Zweiklänge, einer gereift | neue Laternen brennen länger |
| Das letzte Glas | 3 | einen edlen Zweiklang und zwei edle Fläschchen | der Nebel weicht weit zurück |

## Geübte Rezepte

Jedes Fläschchen nach einem Rezept aus dem Buch zählt als Übung: ab 4 geht es schneller, ab 10 gibt der Kessel eines dazu, ab 20 kommt es schon ein wenig gereift aus dem Glas. Gezählt wird immer, geholfen und angezeigt erst ab Ring 1.

## Lösbarkeit

- Was ein Meisterstück verlangt, wird aus Gebräuen abgelesen, die es in diesem Ring wirklich gibt (`fordere`). Nimmt ein neuer Ring eines weg, ändert sich der offene Platz.
- Jeder Ton mag nur einen Ton, den man in diesem Ring abfüllen kann.
- `src/game/kunst-pruefung.ts` prüft beides, `npm run loesbar` ruft es für jeden Ring auf. `tests/hohe-kunst.test.ts` spielt einen Lehrling, der nur sieht, was das Regal zeigt, und damit jedes Meisterstück fertigstellt.
