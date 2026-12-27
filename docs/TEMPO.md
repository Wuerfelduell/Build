# Weltgenerator und Lösbarkeitsprüfung

Im direkten Vergleich über zehn Seeds sank der Median von `generateSolvableWorld` von **79,241 s auf 9,014 s**. Damit läuft der Generator **8,79-mal so schnell**. Für alle 30 Referenzseeds stimmen die SHA-256-Werte der vollständigen Welten und Prüfberichte überein. `GENERATOR_VERSION` bleibt 9.

## Direkter Vergleich mit dem ursprünglichen Generator

Für `TEMPO-1` bis `TEMPO-10` liefen der unveränderte Generator aus `fc4ab3d` und der aktuelle Stand unmittelbar nacheinander. Pro Seed startete ein frischer Node-Prozess, mit bis zu vier Prozessen gleichzeitig. Bei ungeraden Seeds begann der alte Stand, bei geraden der neue. Beide Ausgaben mussten zum Referenzhash passen. Zusätzlich wurden die beiden JSON-Zeichenketten direkt verglichen. Alle zehn Paare waren bytegleich.

| Messreihe | Median vorher | Median nachher | Min vorher | Min nachher | Max vorher | Max nachher | Faktor |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gesamt | 79,241 s | 9,014 s | 56,012 s | 4,747 s | 144,576 s | 19,771 s | 8,79 |
| Ring 0 | 6,330 s | 2,200 s | 2,648 s | 0,844 s | 14,744 s | 3,470 s | 2,88 |
| Ring 1 | 14,003 s | 1,157 s | 6,808 s | 0,776 s | 37,965 s | 5,467 s | 12,10 |
| Ring 2 | 21,429 s | 1,946 s | 14,485 s | 1,052 s | 41,286 s | 3,834 s | 11,01 |
| Ring 3 | 35,943 s | 2,689 s | 28,748 s | 1,161 s | 106,734 s | 11,866 s | 13,37 |
| CPU-Zeit | 79,007 s | 11,788 s | 51,780 s | 6,475 s | 149,669 s | 23,013 s | 6,70 |

Jede Ringzeit enthält alle Fehlversuche, Ring 0 auch die erste Rohwelt. Pro Zeile werden Median, Minimum und Maximum separat ermittelt. Die Summe der Ringmediane kann deshalb vom Gesamtmedian abweichen. Der Faktor ist der Quotient der beiden Mediane.

## Vergleich mit den gespeicherten Zeiten

Während der ursprünglichen Messung war der geteilte Rechner wesentlich stärker ausgelastet. Der Faktor aus `npm run tempo -- 30` enthält daher auch den Unterschied in der Wartezeit auf die CPU. Für die tatsächliche Beschleunigung ist der direkte Vergleich oben aussagekräftiger.

| Messreihe | Median vorher | Median nachher | Min vorher | Min nachher | Max vorher | Max nachher | Faktor |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Erste 10 Seeds | 652,050 s | 16,000 s | 458,746 s | 9,922 s | 1.204,220 s | 30,821 s | 40,75 |
| Alle 30 Seeds | 565,343 s | 16,502 s | 380,504 s | 9,579 s | 1.204,220 s | 30,821 s | 34,26 |
| Ring 0 | 27,190 s | 2,785 s | 15,406 s | 1,582 s | 81,981 s | 6,506 s | 9,76 |
| Ring 1 | 63,214 s | 3,035 s | 37,387 s | 1,670 s | 475,305 s | 16,093 s | 20,83 |
| Ring 2 | 153,681 s | 3,772 s | 88,363 s | 2,046 s | 372,055 s | 13,610 s | 40,75 |
| Ring 3 | 247,458 s | 4,213 s | 188,104 s | 2,275 s | 1.017,862 s | 16,755 s | 58,74 |

Für 26 Referenzseeds (5 bis 30) wurde auch die CPU-Zeit mit `process.cpuUsage()` erfasst. Ihr Median sank von **86,619 s auf 10,898 s** (Faktor **7,95**). Bei den ersten vier Referenzen war diese Messung noch nicht aktiv.

### Beitrag des letzten Schritts

Für den Vergleich mit dem bereits optimierten Zwischenstand `259aac8` liefen beide Versionen abwechselnd im selben Prozess über die ersten zehn Seeds. Der Median der Laufzeit sank von 8,101 s auf 7,591 s, der CPU-Median von 8,008 s auf 7,087 s. Neun von zehn Seeds brauchten weniger CPU-Zeit. Beim parallelen Vergleich über 30 Seeds sank die Laufzeit im Median von 17,147 s auf 16,502 s. Der CPU-Median der 26 Paare schwankte dort in die andere Richtung (10,674 s auf 10,898 s).

### Nachmessen

- `npm run tempo` prüft die ersten zehn Seeds. `npm run tempo -- 30` prüft alle Referenzen. Jeder abweichende Hash führt zu `FEHLER` und Exit-Code 1.
- Der einmalige Aufruf `npm run tempo -- 30 --festhalten` erzeugte die Referenz auf Basis von `8c8048e`. Nur der optionale Messpunkt am Ringende kam zur Messung hinzu. Die Datei wird nie überschrieben. Die Zeit läuft innerhalb des Prozesses vom Aufruf bis zur Rückkehr des Generators. Serialisierung und Hashbildung liegen außerhalb.
- Der Lauf über 30 Seeds erfolgte unter Node 24.24.0 mit `TEMPO_JOBS=3` und `NODE_OPTIONS="--max-old-space-size=96 --max-semi-space-size=4"`. Pro Seed lief ein frischer Node-Prozess. Bei der Referenz wurden die Seeds 23 bis 30 wegen der hohen Last in einer zweiten Gruppe mit drei Prozessen parallel erfasst. Die Auswertung teilt keine Zeit durch die Prozesszahl. Ohne `TEMPO_JOBS` läuft das Werkzeug seriell.
- `JSON.stringify` serialisiert die vollständige Rückgabe einschließlich Welt, Metadaten, aller Ringberichte, letztem Bericht, Versuchen und Gesamtstatus in der festgelegten Reihenfolge der Eigenschaften. Auch eine andere Feldreihenfolge fällt damit auf. Vitest prüft `TEMPO-1`, `TEMPO-3` und `TEMPO-6` in separaten Node-Prozessen, damit die Testkommunikation während langer Berechnungen weiterläuft.

## CPU-Profil

Ein Durchlauf von `TEMPO-1` pro Stand, jeweils ohne Mess-Callback. Die Tabelle zeigt die zehn höchsten **Eigenanteile** der V8-Stichproben je Profil. Unteraufrufe zählen zu ihrer jeweiligen Funktion. Gleiche Funktionen an derselben Stelle wurden über die Aufrufpfade zusammengefasst.

| Rang | Vorher, 68.142 Stichproben | Anteil | Nachher, 5.980 Stichproben | Anteil |
| ---: | --- | ---: | --- | ---: |
| 1 | `brew` | 29,56 % | `evaluate` im Braukern | 30,07 % |
| 2 | Speicherbereinigung | 14,06 % | Speicherbereinigung | 19,93 % |
| 3 | `snapshot` | 8,60 % | `runBot` | 5,80 % |
| 4 | Vektorsumme in `snapshot` | 8,33 % | `identifyRing` | 5,20 % |
| 5 | `activeLaws` | 6,31 % | `canApply` | 2,98 % |
| 6 | `look` | 4,33 % | Aufruf aus `prepareBrewer` | 2,64 % |
| 7 | `observe` | 4,29 % | `look` | 2,54 % |
| 8 | `identifyRing` | 2,55 % | `experimentSpace` | 2,44 % |
| 9 | `dominance.apply` | 2,02 % | Erstellen der Zutatenvektoren | 1,29 % |
| 10 | `obsKey` | 1,86 % | `checkRing` | 1,09 % |

Einschließlich Unteraufrufen belegte `brew` vorher 65,79 % des Profils. Allein `snapshot` kam auf 18,31 %. Im neuen Profil belegt der gemeinsame Kern `evaluate` einschließlich Unteraufrufen 42,39 %. Der relative Anteil der Speicherbereinigung stieg, ihre Stichprobenzahl sank. Der Abruf der Beobachtung in der echten Welt (`t`) fiel vom dritten Platz im Zwischenstand `259aac8` mit 4,75 % auf 0,92 %.

Das Profil lässt sich aus dem Projektverzeichnis des jeweiligen Stands erzeugen.

```sh
node --max-old-space-size=96 --max-semi-space-size=4 \
  --experimental-transform-types --no-warnings --cpu-prof --cpu-prof-interval=2000 \
  --cpu-prof-dir=. --input-type=module \
  -e 'import {generateSolvableWorld} from "./src/magic/solver/identify.ts"; console.log(JSON.stringify(generateSolvableWorld("TEMPO-1")))'
```

## Was Zeit spart und warum das Ergebnis gleich bleibt

- **Braukern.** Für eine feste Welt und einen Ring bereitet `prepareBrewer` die Zutaten, wachen Achsen und nach Vorrang geordneten Signaturen vor. Die Gesetze werden nach Tagesphase und Stufe gruppiert. Die Prüfung braucht keine Verlaufsbilder. Das öffentliche `brew` erzeugt sie weiterhin. Beide Wege führen dieselben Vorlagen in gleicher Reihenfolge aus. Bei Gleichstand bleibt die ursprüngliche Reihenfolge erhalten.
- **Vergleich der Varianten.** Fehlt etwa die veränderte Zutat im Versuch, kann diese Änderung nichts bewirken. Bei einem Gesetzestausch müssen sowohl die alte als auch die neue Variante ausgeschlossen sein. Zeitgatter werden vollständig ausgewertet. Stimmen alle für Beobachtung und Spiel relevanten Eingaben überein, werden die bereits gebildeten Schlüssel verwendet. Sonst laufen die bisherigen Vergleiche. Der Gelehrte verarbeitet die Gruppen weiter in derselben Reihenfolge.
- **Schwellen.** Für eine hinten angefügte Schwellenregel mit letzter Priorität ist der Vektor am Ende von `interact` genau ihr Eingang. Der Solver prüft ihn mit derselben Schwellenfunktion wie die Vorlage. Unterschreitet er die Schwelle, entfällt ein kompletter Brauversuch. Ersetzte und früher ausgeführte Schwellen durchlaufen den regulären Weg.
- **Laternen und neue Würfe.** Bei der Existenzprüfung genügt der erste Brennstoff, der alle nötigen Nächte besteht. Klarer Himmel und Neumond gehören immer dazu. Wo die Anzahl zählt, werden alle Brennstoffe geprüft. Ein lokaler Cache merkt sich das Ergebnis einer Gesetzesprüfung für dieselben Weltdaten und Ringgrenzen. Nur `meta` ist ausgenommen, weil die Regeln daraus nichts lesen. Jeder neue Solver-Aufruf startet mit leerem Cache. Die Erzeugung des Versuchsraums zieht auch bei Treffern weiterhin dieselben Zufallszahlen. Schlug schon die Wirkungssuche fehl, wird wie bisher nur der erste Versuchsraum erzeugt.
- **Gemeinsame Versuche.** Alle Varianten gehen dieselbe gemischte Versuchsliste vom Anfang durch. Der Solver merkt sich die Beobachtung einer Position, sobald die erste Variante sie erreicht. Die Laternen- und Wirkungsprüfungen lesen das Ergebnis nur für dasselbe Versuchsobjekt aus dem lokalen Speicher. Bei anderen Bedingungen, etwa einem Brauversuch am Tag, wird neu gerechnet.
- **Gelehrter.** Die häufigen Treffer für die Beobachtung der echten Welt zählt der Bot direkt. Die zugehörige Gruppe steht weiter an erster Stelle. Alle anderen Gruppen entstehen in derselben Reihenfolge wie bisher. Damit bleibt auch die Reihenfolge der Gleitkomma-Additionen bei der Versuchswahl gleich.

## Zusätzliche Kontrollen

- Die Ausgabe von `npm run loesbar -- 3` für `LOESBAR-0` bis `LOESBAR-2` stimmt nach Entfernen der drei Zeitangaben bytegleich mit der Referenz überein. Alle Ringe, Laternen, Kämpfe, Stationen, Wetterprüfungen und Grenzen bestehen.
- `tests/tempo-equivalence.test.ts` prüft für `TEMPO-3` mit zwei Ringen und fünf Achsen alle 93 gestarteten Zufallsströme und 153.988 Ziehungen. Der Referenzhash aus `fc4ab3d` umfasst die Identität und Startreihenfolge der Ströme sowie jeden Wert in Ziehungsreihenfolge.
- Derselbe Testlauf prüft bei jedem 17. Versuch in vier Ringen die öffentliche Brauspur gegen die Referenz und das Ergebnis ohne Spur gegen den schnellen Prüfweg. Das sind 1.503 Versuche. Der frühere Einzelvergleich mit dem ursprünglichen Braukern umfasste außerdem 33.020 Versuche und alle 25 Gesetzesvorlagen.
- Mit installiertem Playwright prüft `node tools/tempo-browser.mjs TEMPO-1` über einen lokalen Vite-Server den vollständigen Browser-Hash gegen die Referenz und die Welt des echten Workers gegen die Browser-Welt. Bei Bedarf setzt `CHROMIUM` den Pfad zur ausführbaren Datei. Chromium 153.0.8010.12 lieferte denselben Hash wie Node und dieselbe Worker-Welt.
- In einer separaten Kopie meldete ein absichtlich falscher Hash für `TEMPO-1` den erwarteten `FEHLER` mit Exit-Code 1. Der Versuch, diese Kopie erneut mit `--festhalten` zu überschreiben, scheiterte wie vorgesehen.
- `npx vitest run` bestand alle 136 Tests in 15 Dateien. Mit den zusätzlichen Tests des Zielzweigs auf Stand `6e00675` bestanden alle 205 Tests in 20 Dateien. `npx tsc --noEmit` und `npx vite build` waren erfolgreich. Vite warnte vor der Größe des Hauptbundles.
