# Weltgenerator und Lösbarkeitsprüfung

`generateSolvableWorld` lief auf demselben Rechner bei den ersten zehn Seeds im Median **13,66-mal so schnell** wie zuvor. Über alle 30 Seeds lag der Faktor bei **17,37**. Alle 30 SHA-256-Werte der vollständigen Ergebnisse sind unverändert. `GENERATOR_VERSION` bleibt 9.

## Messung

| Messreihe | Median vorher | Median nachher | Min vorher | Min nachher | Max vorher | Max nachher | Faktor |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Erste 10 Seeds | 652,050 s | 47,748 s | 458,746 s | 29,226 s | 1.204,220 s | 91,951 s | 13,66 |
| **Alle 30 Seeds** | **565,343 s** | **32,545 s** | 380,504 s | 9,762 s | 1.204,220 s | 91,951 s | **17,37** |
| Ring 0 | 27,190 s | 6,506 s | 15,406 s | 1,707 s | 81,981 s | 13,624 s | 4,18 |
| Ring 1 | 63,214 s | 6,076 s | 37,387 s | 2,431 s | 475,305 s | 26,004 s | 10,40 |
| Ring 2 | 153,681 s | 8,486 s | 88,363 s | 1,994 s | 372,055 s | 33,312 s | 18,11 |
| Ring 3 | 247,458 s | 9,743 s | 188,104 s | 2,290 s | 1.017,862 s | 62,511 s | 25,40 |

Die Ringzeiten umfassen sämtliche Fehlversuche, Ring 0 auch die erste Rohwelt. Pro Spalte wurde die Statistik getrennt berechnet. Deshalb addieren sich die Ringmediane nicht zum Gesamtmedian.

Die geteilte Maschine war während der Referenzmessung stärker ausgelastet. Der Zeitvergleich oben enthält auch Wartezeit auf die CPU. Die zusätzliche Messung mit `process.cpuUsage()` berücksichtigt Benutzer- und Systemzeit des jeweiligen Node-Prozesses. Für die Seeds 5 bis 30 liegen beide CPU-Messungen vor. Ihr Median sank von **86,619 s auf 13,668 s** (Faktor **6,34**). Bei den ersten vier Referenzen war die CPU-Messung noch nicht aktiv. Die absoluten Zeiten sind keine Prognose für einen Spieler-PC.

| Stand | Median für 30 Seeds | Median der CPU-Zeit für 26 Seeds |
| --- | ---: | ---: |
| Referenz `fc4ab3d` | 565,343 s | 86,619 s |
| Vorbereitete Brauversuche und Vergleich der Varianten `c8926f3` | 62,598 s | 20,361 s |
| Zusätzlich Zwischenstände und wiederholte Prüfungen | 32,545 s | 13,668 s |

### Nachmessen

- `npm run tempo` prüft die ersten zehn Seeds. `npm run tempo -- 30` prüft alle Referenzen. Jeder abweichende Hash führt zu `FEHLER` und Exit-Code 1.
- Der einmalige Aufruf `npm run tempo -- 30 --festhalten` erzeugte die Referenz auf Basis von `8c8048e`. Nur der optionale Messpunkt am Ringende kam zur Messung hinzu. Die Datei wird nie überschrieben. Die Zeit läuft innerhalb des Prozesses vom Aufruf bis zur Rückkehr des Generators. Serialisierung und Hashbildung liegen außerhalb.
- Gemessen unter Node 24.24.0 mit `TEMPO_JOBS=3` und `NODE_OPTIONS="--max-old-space-size=96 --max-semi-space-size=4"`. Pro Seed lief ein frischer Node-Prozess. Bei der Referenz wurden die Seeds 23 bis 30 wegen der hohen Last in einer zweiten Gruppe mit drei Prozessen parallel erfasst. Die Auswertung teilt keine Zeit durch die Prozesszahl. Ohne `TEMPO_JOBS` läuft das Werkzeug seriell.
- `JSON.stringify` serialisiert die vollständige Rückgabe einschließlich Welt, Metadaten, aller Ringberichte, letztem Bericht, Versuchen und Gesamtstatus in der festgelegten Reihenfolge der Eigenschaften. Auch eine andere Feldreihenfolge fällt damit auf. Vitest prüft `TEMPO-1`, `TEMPO-3` und `TEMPO-6` in separaten Node-Prozessen, damit die Testkommunikation während langer Berechnungen weiterläuft.

## CPU-Profil

Ein Durchlauf von `TEMPO-1` pro Stand, jeweils ohne Mess-Callback. Die Tabelle zeigt die zehn höchsten **Eigenanteile** der V8-Stichproben je Profil. Unteraufrufe zählen zu ihrer jeweiligen Funktion. Gleiche Funktionen an derselben Stelle wurden über die Aufrufpfade zusammengefasst.

| Rang | Vorher, 68.142 Stichproben | Anteil | Nachher, 7.265 Stichproben | Anteil |
| ---: | --- | ---: | --- | ---: |
| 1 | `brew` | 29,56 % | `evaluate` im Braukern | 30,53 % |
| 2 | Speicherbereinigung | 14,06 % | Speicherbereinigung | 24,05 % |
| 3 | `snapshot` | 8,60 % | `t` für den Vergleich mit der echten Welt | 4,75 % |
| 4 | Vektorsumme in `snapshot` | 8,33 % | Aufruf aus `prepareBrewer` | 3,07 % |
| 5 | `activeLaws` | 6,31 % | `identifyRing` | 2,79 % |
| 6 | `look` | 4,33 % | `runBot` | 2,63 % |
| 7 | `observe` | 4,29 % | `look` | 2,38 % |
| 8 | `identifyRing` | 2,55 % | `canApply` | 2,28 % |
| 9 | `dominance.apply` | 2,02 % | `experimentSpace` | 2,09 % |
| 10 | `obsKey` | 1,86 % | Erstellen der Zutatenvektoren | 1,39 % |

Einschließlich Unteraufrufen belegte `brew` vorher 65,79 % des Profils. Allein `snapshot` kam auf 18,31 %. Im neuen Profil belegt der gemeinsame Kern `evaluate` einschließlich Unteraufrufen 40,88 %. Der relative Anteil der Speicherbereinigung stieg, ihre Stichprobenzahl sank. Die beiden vollständigen JSON-Ausgaben von `TEMPO-1` waren auch im direkten Bytevergleich gleich.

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

## Zusätzliche Kontrollen

- Die Ausgabe von `npm run loesbar -- 3` für `LOESBAR-0` bis `LOESBAR-2` stimmt nach Entfernen der drei Zeitangaben bytegleich mit der Referenz überein. Alle Ringe, Laternen, Kämpfe, Stationen, Wetterprüfungen und Grenzen bestehen.
- Bei einer gesonderten instrumentierten Kontrolle von `TEMPO-3` mit zwei Ringen und fünf Achsen stimmten die Reihenfolge der 93 gestarteten Ströme und aller 153.988 Ziehungen mit dem Original überein.
- Ein direkter Vergleich mit dem ursprünglichen Braukern umfasste 33.020 Versuche und alle 25 Gesetzesvorlagen. Das öffentliche Ergebnis samt Verlauf und der Prüfweg ohne Verlauf stimmten jeweils mit dem entsprechenden Teil der Referenz überein.
- Mit installiertem Playwright prüft `node tools/tempo-browser.mjs TEMPO-3` über einen lokalen Vite-Server den vollständigen Browser-Hash gegen die Referenz und die Welt des echten Workers gegen die Browser-Welt. Bei Bedarf setzt `CHROMIUM` den Pfad zur ausführbaren Datei. Chrome for Testing 151.0.7922.34 lieferte denselben Hash und dieselbe Worker-Welt.
- Eine separate Kopie mit einem absichtlich falschen Hash für `TEMPO-1` meldete `FEHLER` und Exit-Code 1. Der Versuch, diese Kopie erneut mit `--festhalten` zu überschreiben, scheiterte wie vorgesehen.
- Der abschließende Lauf von `npx vitest run` bestand alle 134 Tests in 14 Dateien mit zwei Testprozessen und unveränderten Projektzeitlimits. `npx tsc --noEmit` und `npx vite build` waren erfolgreich. Vite meldete die Größe des Hauptbundles als Warnung.
