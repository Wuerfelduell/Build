# Prüfstand · 🟡 Gelb

- **20/20 Welten lösbar** einschließlich Nebelgrenze.
- **19/20 Bot-Siege** bis Tag 40. Median des Siegtags 10.
- **400/400 Geschichtsschritte lösbar**. 0 von 80 Ringprüfungen mit zu kleiner Auswahl.

2026-12-21T19:22:03.318Z · Generator v9 · Commit `9bed434f2be0b5c212835d22fa37ea85fcf5709c` · PRUEF-0 bis PRUEF-19

0 neu gemessen · 20 aus identischen Eingaben übernommen

## Spieltage

| Ziel | Erreicht | 10 % | Median | 90 % |
|---|---:|---:|---:|---:|
| R0 | 20/20 | 1 | 1 | 1 |
| R1 | 20/20 | 2 | 2 | 2 |
| R2 | 20/20 | 3 | 3 | 5 |
| R3 | 20/20 | 4 | 5 | 7,1 |
| R4 · Grenzpfad | 20/20 | 5 | 7 | 9 |
| Sieg | 19/20 | 9 | 10 | 13,2 |

Nur erreichte Ziele gehen in die Quantile ein.

## Lösbarkeit und Kampf

| Ring | Lösbar | Anliegen min–max / alle | Auswahl reicht | Kämpfe | Bosse | Ungeschwächt | Boss ungeschwächt |
|---|---:|---:|---:|---:|---:|---:|---:|
| R0 | 20/20 | 8–12 / 14 | 20/20 | 400/400 | 100/100 | 200/200 (100 %) | 100/100 (100 %) |
| R1 | 20/20 | 14–21 / 22 | 20/20 | 400/400 | 100/100 | 200/200 (100 %) | 100/100 (100 %) |
| R2 | 20/20 | 20–27 / 28 | 20/20 | 400/400 | 100/100 | 200/200 (100 %) | 100/100 (100 %) |
| R3 | 20/20 | 21–31 / 33 | 20/20 | 400/400 | 100/100 | 173/200 (86,5 %) | 80/100 (80 %) |
| R4 | 20/20 | – | – | 200/200 | 20/20 | 129/200 (64,5 %) | 90/100 (90 %) |

Ohne Anpassung sind 348/400 Geschichtsschritte in mindestens einem Ring lösbar. 91 Schritte wurden am eigenen Ring angepasst.

## Einstieg und Engpässe

In 20/20 Welten liegt ein Zettel vor. Der Vorrat reicht in 20/20 für drei Laternen. Beim Zufallsbrauen erscheint das erste Zeichen im Median bei Versuch 1. In 11/20 Welten gelingt so keine Laterne.

| Seed | Sieg / Ende | Nebel max. | Leute verloren | Kein Brennstoff | Münzen min. | Gefäßengpässe | Rückschläge | Zettel hält |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| PRUEF-0 | Sieg 9 | 2 | 0 | 1 | 6 | 0 | 0 | 1/3 |
| PRUEF-1 | Sieg 12 | 2 | 0 | 3 | 2 | 0 | 0 | 9/9 |
| PRUEF-2 | Sieg 9 | 2 | 0 | 0 | 6 | 0 | 0 | 2/3 |
| PRUEF-3 | Sieg 9 | 2 | 0 | 1 | 4 | 0 | 0 | 4/9 |
| PRUEF-4 | Sieg 12 | 2 | 0 | 4 | 1 | 4 | 0 | 4/9 |
| PRUEF-5 | Sieg 14 | 2 | 0 | 3 | 6 | 0 | 0 | 18/27 |
| PRUEF-6 | Sieg 9 | 2 | 0 | 1 | 6 | 0 | 0 | 3/9 |
| PRUEF-7 | Sieg 9 | 2 | 0 | 0 | 6 | 0 | 0 | 1/3 |
| PRUEF-8 | Sieg 10 | 2 | 0 | 2 | 6 | 0 | 0 | 3/9 |
| PRUEF-9 | VERLOREN 25 | 10 | 4 | 19 | 6 | 1 | 0 | 2/3 |
| PRUEF-10 | Sieg 10 | 2 | 0 | 1 | 1 | 0 | 0 | 3/9 |
| PRUEF-11 | Sieg 10 | 2 | 0 | 2 | 6 | 0 | 0 | 22/27 |
| PRUEF-12 | Sieg 13 | 2 | 0 | 4 | 6 | 0 | 0 | 1/3 |
| PRUEF-13 | Sieg 9 | 2 | 0 | 0 | 3 | 0 | 0 | 2/3 |
| PRUEF-14 | Sieg 9 | 2 | 0 | 0 | 6 | 0 | 0 | 1/3 |
| PRUEF-15 | Sieg 9 | 2 | 0 | 1 | 6 | 0 | 0 | 3/9 |
| PRUEF-16 | Sieg 10 | 2 | 0 | 2 | 6 | 0 | 0 | 3/9 |
| PRUEF-17 | Sieg 12 | 2 | 0 | 3 | 6 | 0 | 0 | 4/9 |
| PRUEF-18 | Sieg 14 | 2 | 0 | 6 | 4 | 0 | 0 | 1/3 |
| PRUEF-19 | Sieg 12 | 2 | 0 | 3 | 6 | 0 | 0 | 13/27 |

## Die fünf schwierigsten Welten

| Seed | Ergebnis | Nebel max. | Brennstoff fehlt | Nachstellen |
|---|---|---:|---:|---|
| PRUEF-9 | VERLOREN | 10 | 19 | `npm run lauf -- PRUEF-9` |
| PRUEF-18 | Sieg an Tag 14 | 2 | 6 | `npm run lauf -- PRUEF-18` |
| PRUEF-5 | Sieg an Tag 14 | 2 | 3 | `npm run lauf -- PRUEF-5` |
| PRUEF-12 | Sieg an Tag 13 | 2 | 4 | `npm run lauf -- PRUEF-12` |
| PRUEF-4 | Sieg an Tag 12 | 2 | 4 | `npm run lauf -- PRUEF-4` |

## Schlechter geworden

20 gemeinsame Seeds mit 9bed434f vom 2026-12-21T19:21:52.854Z. Keine spürbare Verschlechterung.
