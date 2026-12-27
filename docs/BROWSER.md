# Das Spiel in Chromium prüfen

Der Prüfstand bedient den fertigen Vite-Build. Jeder Test startet mit einem eigenen Browserkontext. Die Spielregeln, die Inhalte und die Speicherung stammen aus dem Spiel. Es gibt keine Testschalter im Spielcode.

## Einrichten und starten

Verwende eine aktuelle Node-Version ab 22.15 mit Unterstützung für `module.registerHooks`. In GitHub Actions läuft Node 22.

```sh
npm ci
npx playwright install --with-deps chromium --only-shell
npm run browser -- --list
npm run browser
```

Wer Chromium schon installiert hat, kann den Installationsschritt auslassen und zum Beispiel `BROWSER_PFAD=/usr/bin/chromium npm run browser` aufrufen. Für vergleichbare Layoutmessungen empfiehlt sich die zum Lockfile passende Playwright-Version mit ihrem Chromium. Der Port 4173 auf 127.0.0.1 muss frei sein. Der Prüfstand startet selbst die Vorbereitung, `vite build` und `vite preview` und beendet den Server nach dem Lauf.

| Zweck | Aufruf |
| --- | --- |
| Umfang eines PRs lokal | `BROWSER_KURZ=1 npm run browser -- --grep-invert @tempo` |
| Start und Migration | `npm run browser -- start.pw.ts` |
| Kontaktbogen mit allen vier Größen | `npm run browser -- bildschirme` |
| Hochformat | `npm run browser -- --grep 'B · 390×844'` |
| Zu zweit (geteiltes Bild) | `npm run browser -- koop` |
| Dorf und Nebel mit Neuladen | `npm run browser -- dorf nebel` |
| Bildrate und Speicher | `npm run browser -- tempo` |
| Beide langen Zufallsläufe | `npm run browser -- affe` |
| Typen des Prüfstands | `npx tsc -p tests-browser/tsconfig.json` |
| Letzten Bericht öffnen | `npx playwright show-report` |

Lokal läuft ein Worker, auf GitHub laufen zwei je Job. Die Endung `.pw.ts` trennt diese Fälle von Vitest. Playwright wiederholt fehlgeschlagene Fälle nicht.

## Spielstände und Eingaben

`tests-browser/vorbereiten.ts` nutzt den Weltenspeicher aus `tools/pruefstand`. Der Generator prüft die Welten PROBE-1 und PRUEF-2 einschließlich der äußeren Ringe. Aus `newRun`, `advance`, echten Brauvorgängen und dem Lauf-Bot entstehen die Ausgangsstände. Ein Adapter im Kindprozess gibt dem Bot die bereits geprüfte Welt und merkt sich die Zustände vor und nach Ringöffnung und Sieg. Alle Stände gehen durch `saveRun`. Die Migration beginnt mit der vorhandenen Datei `tests/fixtures/spielstand-v3.json`.

Die Vorbereitung prüft den Inhalt von `src/`, `content/`, dem Bot und den Erzeugern. Der Zwischenspeicher liegt in `tools/.cache/pruefstand/` und `tests-browser/.cache/`. Zum erneuten Erzeugen der Stände genügt es, `tests-browser/.cache/staende.json` zu löschen. Ein Startskript legt den gewählten Stand genau einmal vor dem Laden in den lokalen Speicher. Beim Neuladen zählt nur, was das Spiel gespeichert hat.

Sämtliche Bedienelemente und die Navigation sind in `tests-browser/hilfe/spiel.ts` zusammengefasst. Das Spiel übergibt der Oberfläche pro Bild die Fußkachel. Der Prüfstand liest diesen Wert mit und lenkt die Figur auf den begehbaren Kacheln der echten Karte. Zum Abbiegen liest er bei der Berechnung der Fußkachel die beiden Koordinaten vor dem Abrunden mit. Die Rundung gibt stets den ursprünglichen Wert zurück. Nach dem Laufen werden die Beobachter für die Nachkommastellen wieder entfernt. Für den Kampf steuert Playwright die Browseruhr. Die Leertaste trifft die am Balken angezeigte Mitte. Abwehr, Flucht und Belohnungen entscheidet das Spiel.

## Was ein Lauf meldet

- **A** erzeugt eine neue Welt und lädt zwei vorhandene Spielstände.
- **B** öffnet alle Bücher und die Einträge von `STATIONEN`. Das Haus führt ins Gespräch. Hinzu kommen Titel, Begrüßung, Fundblatt, Morgenbericht, Kampf und beide Enden. Auf den beiden kleinen Bildschirmen sind Berührung und mobile Darstellung aktiv. Nach dem Schließen muss die Figur wieder laufen.
- **C und D** prüfen denselben Spielzug vor und nach einem echten Neuladen. Je nach Handlung vergleichen sie etwa die Vorräte, den Auftrag, den Zähler, den Lohn, das Blatt oder das Lehrbuch und spielen weiter.
- **E** misst ab Navigationsbeginn bis zum ersten Wechsel der Fußkachel, die Bildrate und den größten Bildabstand im Dorf. Nach 1, 10, 20, 30 und 40 Öffnungen pro Buch und Station sowie vor und nach drei Reisen misst Chromium nach einer Speicherbereinigung Heap, DOM-Knoten und Ereignisempfänger. Rot wird ein Bildabstand über einer Sekunde oder ein durchgehend wachsender Heap mit mehr als 8 MiB Zunahme in einer Messreihe. Die übrigen Messwerte stehen im Bericht.
- **F** spielt mit den Saaten 25 und 26. Pro Größe müssen mindestens 300 Spielsekunden und 300 Aktionen erreicht sein, beim PR jeweils 30. Der Zufallsspieler prüft unter anderem die Karte, gesperrte Oberflächen, doppelte Fenster, unzulässige Bestände und Textplatzhalter. Dann lädt er neu und bewegt die Figur. Die letzten 50 Eingaben stehen als Anhang und bei einem Fehler im Protokoll. Die Saat legt die Zufallsfolge fest. Welche Eingabe tatsächlich erfolgt, hängt auch von der sichtbaren Oberfläche ab.

## Kontaktbogen und Fehlersuche

Unter **Actions → Browser-Prüfstand** stehen nach jedem PR in `main` oder `claude/project-thread-hf0vqz` die Artefakte. **Run workflow** startet zusätzlich die Zeit- und Speichermessung und die langen Zufallsläufe. Beide Jobs benötigen nur Leserechte.

1. `Kontaktbogen` entpacken und `index.html` öffnen. Lokal liegt die Seite in `browser-bericht/`. Die vier Größen stehen nebeneinander. Rot markierte Bilder lassen sich anklicken und ihre Funde ausklappen. Jeder neue Lauf ersetzt den lokalen Bogen.
2. Im passenden `Browserbericht` stehen die Schritte und bei Fehlern das Bildschirmfoto, die Eingabespur und die Konsole. Die Spur zeichnet Aktionen auf. Fortlaufende Bildschirmkopien würden die Speichermessung beeinflussen. Eine einzelne Spur öffnet `npx playwright show-trace pfad/zur/trace.zip`.
3. Ein Lauf mit dem Namen des betroffenen Falls als `--grep` grenzt den Fehler ein. Spielprobleme mit Ausgangsstand und Eingaben in [browser-funde.md](bericht/browser-funde.md) beschreiben.

Die Prüfung misst die einzelnen Textzeilen im DOM und prüft die Grenzen ihrer Vorfahren. Bei scrollbaren Flächen zählt der erreichbare Inhalt. Für Knöpfe prüft sie Größe, Lage und das Element an der Mitte nach dem Scrollen. Die Bilder dienen der Sichtprüfung. Es gibt keinen Vergleich mit früheren Bildern.

## Bekannte Fehler pflegen

`tests-browser/bekannt.json` enthält pro Fall Kennung, Datum, Grund und die genauen erwarteten Funde. Ein zusätzlicher Fund macht den Lauf rot. Ein weggefallener Fund meldet den zu löschenden Eintrag. Geänderte Funde immer am Bild und im Spiel prüfen. Die Datei wird niemals automatisch aus dem aktuellen Ergebnis aktualisiert.

Einige Chromium-Pakete enthalten kein deutsches Trennwörterbuch. Eine eigene, vom Spielstil unabhängige Messprobe prüft die Silbentrennung. Für betroffene Fenster enthält `ohneSilbentrennung` die gesondert erwartete vollständige Liste. Die Regeln für Geometrie, Berührung und Verdeckung bleiben gleich. Konsolenfehler und fehlgeschlagene Ladevorgänge führen immer zu einem Fehler.
