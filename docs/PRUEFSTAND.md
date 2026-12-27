# Prüfstand

Mit aktuellem Node 22 (ab 22.15 für `registerHooks`), `npm ci` und
`python3 -m pip install Pillow` im Projektverzeichnis beginnen.

| Wann | Befehl | Was er prüft |
|---|---|---|
| Vor jedem PR | `npx tsc --noEmit` | Typen von Spiel, Werkzeugen und Tests |
| Vor jedem PR | `npx vitest run` | Regeln, drei Welt-Hashes, Zufallsquellen, Brauen, Speicherstände v3–5, Verweise und Kampfbilder |
| Nach Textänderungen | `node src/dorf/check-cli.ts` | Bewohner, Anliegen und Stimmen |
| Nach Grafikänderungen | `python3 tools/art/pruefen.py kampf` | Quellen, Formate, Palette und Konturen des gewählten Bereichs |
| Im PR | `npm run pruefstand -- 3` | Kurzer Durchlauf für PRUEF-0 bis PRUEF-2 |
| Nach Änderungen an Balance oder Generator | `npm run pruefstand -- 20` | 20 Welten mit allen Ringen, Grenzpfad und Sieg bis Tag 40 |

Die CI prüft beide Zielzweige und lässt sich manuell starten. Sie prüft alle
Bereiche aus `tools/art/bereiche.json` und die Geschichte, sobald
`tools/geschichte-check.ts` existiert. Das Artefakt `pruefstand-kurz` enthält
auch bei roter Ampel die Berichte. Beide Jobs laufen parallel mit jeweils 14 Minuten Limit.

## Laufzeiten

Auf GitHub brauchte der Kurzlauf ohne Weltcache 2 min 13 s, mit Weltcache
6,2 s. Die 157 Tests liefen in 2 min 2 s durch, davon entfielen 4,5 s auf
die drei neuen Testdateien. In der CI laufen die Testdateien nacheinander,
damit die langen Ring-Simulationen genug CPU-Zeit bekommen. TypeScript
brauchte 3,7 s, die elf Kunstbereiche zusammen 1,3 s. Dorf und Geschichte
brauchten jeweils weniger als eine Sekunde.

Die lokalen Messungen mit Node 22.22 auf einem stark ausgelasteten Rechner
dienen zur Orientierung. TypeScript brauchte 76 s, die Dorfprüfung 4,6 s und
die elf Kunstbereiche zusammen 75 s. Der Vitest-Ausgangslauf dauerte 15 min
27 s mit Zeitüberschreitungen. Die drei CI-Welten brauchten mit Weltcache
2 min 30 s. Für 20 Welten dauerte der fortgesetzte Lauf mit zwei Workern
15 min 2 s (15 Messungen neu, fünf übernommen). Der Vergleich mit komplettem
Messcache brauchte 5,1 s. Die erstmalige Welterzeugung kommt jeweils hinzu.

## Befunde nachstellen

`npm run lauf -- PRUEF-7` zeigt die letzten Entscheidungen des informierten Bots.
`npm run pruefstand -- 1 7 --parallel=1` prüft genau diese Welt. Die Argumente
sind Anzahl, Startnummer und optional die Zahl paralleler Worker. Standard sind
20 Welten ab 0 und ein Worker weniger als verfügbare Kerne, mindestens einer.
`tools/.cache/pruefstand/` hält die vier geprüften Weltstände je Seed.
Generatorversion, Stoffpoolgröße und Quelltext von `src/magic/` bestimmen den
Schlüssel. Zum Erzwingen einer neuen Welt den passenden Cacheeintrag entfernen
und mit `PRUEFSTAND_NEU=1 npm run pruefstand -- 20` messen.

Lokal wird jede abgeschlossene Messung in `tools/.cache/messungen/` gesichert.
So setzt derselbe Befehl auch einen abgebrochenen Lauf fort. Grundlage ist
ein Hash über Code, Werkzeuge, Inhalte, Paketdateien und Laufzeitumgebung.
Die Berichte nennen die Zahl der übernommenen Messungen. Für einen unabhängigen
Vergleich `PRUEFSTAND_NEU=1` setzen. Die CI übernimmt nur die geprüften Welten
und führt die Spiel- und Kampfproben immer neu aus.

Jeder Lauf ersetzt `docs/bericht/pruefstand.json` und `pruefstand.md`. Nur gemeinsame
Seeds mit derselben Generatorversion werden mit dem vorherigen JSON verglichen.
Die schwierigsten Welten stehen zuerst nach fehlender Lösbarkeit, dann nach
ausbleibendem oder spätem Sieg, Verlusten, Nebel und Brennstoffmangel.

- **Rot** (Exit 1) gilt bei einer unlösbaren Welt oder mehr als 20 % Läufen ohne Sieg.
  Auch ein nach Anpassung nicht lösbarer Geschichtsschritt zählt als Fehler.
- **Gelb** warnt bei einzelnen Bot-Niederlagen, zu kleiner Anliegenauswahl,
  fehlendem Startvorrat, unbrauchbarem Zettel oder Verschlechterungen.
- **Grün** bedeutet, dass keine dieser Bedingungen zutrifft. Die ungeschwächten
  Kampfquoten zeigen die Balance vor der automatischen Abschwächung. Für die
  Lösbarkeit zählen die tatsächlich erzeugten Gegner.

Die Auswahl soll zwei Anliegen mehr umfassen als Startplätze bzw. offene Plätze.
Die Nebelspitze umfasst den Moment vor der Entlastung beim Ringwechsel. Gefäßengpässe
sind Meldungen über zu teure oder unsichere Gefäße aus den letzten 40 Bot-Zeilen.
Münzminimum und Tage mit Abfall auf null stehen im JSON. Die Vergleichsschwellen
liegen bei einem Tag oder Ereignis, fünf Prozentpunkten für Quoten, fünf Münzen
für den Endbestand und drei Versuchen für Generator und Forscher.

## Welt-Hashes erneuern

Bei beabsichtigter Generatoränderung zuerst `GENERATOR_VERSION` in
`src/magic/grammar/invariants.ts` erhöhen. Danach lokal mit der **neuen**
Versionsnummer ausführen, zum Beispiel `WELT_HASH_NEU=10 npx vitest run tests/determinismus.test.ts`.
Den Diff von `tests/fixtures/welt-hashes.json` prüfen und gemeinsam mit der
Versionsänderung einchecken. Vorhandene Versionen werden nie überschrieben.
Die Datei enthält SHA-256 über das unveränderte JSON von `generateWorld`
für PRUEF-0, PRUEF-7 und PRUEF-19.
