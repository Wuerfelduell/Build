# Balance-Labor

## Stand

- **Neu gemessen am 23. Dezember 2026** auf `28739db` (mit den neuen Kämpfen, Garten, Ausbau, Dorfereignissen und der Fehlerjagd aus PR 178, noch ohne den gemeinsamen Bosskampf und die Umstände und Prüfungen aus PR 179): 7.264 Läufe, die [Tabellen](bericht/balance.md) und der [Offline-Bericht](bericht/balance.html) zeigen diesen Stand. Siege von zehn: Kenner 9, Forscher 7, Probierer 1, Helfer 4, Kämpfer 3. Vorher waren es 10, 5, 3, 3 und 4; bei zehn Welten kann das Zufall sein. „Härter“ ist auf diesem Stand nicht messbar schwerer (der Probierer gewann damit sogar öfter). Die folgenden Punkte und Zahlen beschreiben die erste Messung vom 22. Dezember.
- Ausgangspunkt für die Messung ist der Spielstand `22264df5b39105a5a1fe2313ebb7487688eff49e`. Die zehn geprüften Welten PRUEF-0 bis PRUEF-9 liegen im lokalen Prüfstand-Cache.
- Der Prüfstand-Bot benötigt für PRUEF-0 mit fertiger Welt 2,70 Sekunden einschließlich Prozessstart. Bei sechs parallelen Aufträgen dauerten die zehn Einzelmessungen zwischen 2,64 und 6,32 Sekunden. Auf diesem Stand gewinnt er die zehn Welten an den Tagen 13, 12, 11, 11, 12, 16, 11, 12, 12 und 22.
- Der Kenner nutzt das unveränderte Werkzeug `tools/lauf-cli.ts` über einen Importadapter. Der echte Prüfstand am obigen Commit bestätigte auf denselben zehn Welten alle zehn Siegtage (Median 12). Für PRUEF-2, -3 und -5 lag der abschließende CLI-Tag einen Tag nach dem Sieg. Das Labor friert beim Sieg auch die Nebenwerte ein. Dadurch zählen die drei noch nach dem Sieg abgegebenen Anliegen nicht mit.
- Alle vier weiteren Profile wurden auf zehn Welten durchgespielt und nach Sichtung der Verläufe überarbeitet. Unter anderem nehmen sie jetzt die Begegnungen am Weg, den Wächter vor dem Ziel und Ausgaben für Saatgut mit.
- Die drei Zahlenmodule liefern auf dem Messstand 288 Stellwerte. Die Prozessproben für Tageslänge, Sammeldauer, Laternen und das Paradefenster sind bestanden.
- Alle sechs Befehle sind geprüft. Die 261 Tests in 28 Dateien einschließlich der neun Labortests und der Typcheck sind grün. Eine unterbrochene Suche wurde mit 50 Grundläufen und 344 Varianten fortgesetzt. Nach der Korrektur des Messendes und dem Schutz für schreibgeschützte Exporte wurde eine neue Reihe mit eigenem Fingerabdruck begonnen.
- Die Grobsuche umfasste 2.304 Varianten. Bei 92 Zahlen änderte sich eine der vier Hauptgrößen, bei 45 nur ein anderer Wert. Bei 151 Zahlen war das gesamte gemessene Protokoll gleich. Die Feinsuche umfasste 5.000 Messpunkte, davon 1.160 bereits gemessen. Mit den 50 Grundläufen und den 150 Läufen der drei Vorschläge ergeben sich 6.344 verschiedene Läufe.
- Die erste vollständige Suche mit acht parallelen Prozessen dauerte 40 Minuten und 16 Sekunden. Mit der Auswahl der Vorschläge waren es rund 45 Minuten. Die 6.344 Läufe der Endfassung summieren sich auf 18.947 Sekunden. Ein erneuter Aufruf mit vollständigem Cache dauerte gut drei Sekunden.
- Fertig sind der [Offline-Bericht](bericht/balance.html), die [Tabellen](bericht/balance.md) und die [Rohdaten](bericht/balance.json). Das HTML lässt sich nach dem Herunterladen direkt öffnen. Im Offline-Test funktionierten alle 100 Messpunkte bei Bildschirmbreiten von 320 bis 1.280 Pixeln. Der Neuaufbau aus JSON lieferte bytegleiche Tabellen und HTML.

## Alles inbegriffen

Seit dem 27. Dezember 2026 spielen die fünf Spieler auch, was nach den ersten Gesetzen kommt: Reiferegal, Mischkelch, Meisterstücke, Braukessel und geübte Rezepte (`docs/KUNST.md`), Gerede (`docs/GEREDE.md`), Orte im Nebel (`docs/WEGE.md`), Prüfversuche im Notizbuch, Umstände und Prüfungen (`docs/LAEUFE.md`) und den Boss zu zweit (`docs/KOOP.md`). Was sie damit anfangen, steht in `tools/labor/spieler-spaet.ts` (die vier Gäste, mit dem, was `sicht-spaet.ts` zeigt) und `tools/spaet-bot.ts` (der Kenner).

```sh
npm run labor -- gesamt 40 --warm              # alles auf einmal, schreibt docs/bericht/gesamt.md
npm run labor -- profil 20 --stufe=3 --umstand=regenzeit
npm run labor -- lauf PRUEF-3 helfer --zuzweit
npm run labor -- zahl balance.kunst.reifMuenzen.2 0 10 --welten=40
```

- `--ohne=regal,orte` lässt Teile aus. Der Vergleich mit dem vollen Lauf auf derselben Welt zeigt, was sie bringen.
- `--umstand`, `--stufe` und `--zuzweit` stellen den Lauf ein, `--ab=40` beginnt bei einer anderen Welt.
- Auch die Zahlen aus `gerede-werte.ts`, `umstand.ts` und `wege-werte.ts` sind jetzt Stellwerte. `suche` lässt Umstände und Prüfungen aus, weil sie im gewöhnlichen Lauf nichts ändern.
- Annahmen: Ein Ort im Nebel kostet 30 Minuten, ein Rätsel misslingt mit dem doppelten Patzerwert. Zu zweit kämpft die zweite Person genauso gut und kommt nur zum Boss. Was eine zweite Person im Dorf an Zeit spart, ist nicht gemessen.
- „≈“ in `gesamt.md` heißt kein messbarer Unterschied. Gemittelt wird erst je Welt, weil die vier Gäste einer Welt nicht unabhängig sind.

## Die drei Vorschläge

Für die Auswahl haben wir insgesamt 14 Kombinationen auf denselben zehn Welten ausprobiert. Die drei ausgewählten Kombinationen sind in `tools/labor/suche.ts` hinterlegt. Jede wurde als Ganzes mit allen Profilen gespielt. Die Spannen sind deshalb eine Orientierung für diese Welten. Eine unabhängige Bestätigung auf weiteren Welten steht aus.

- **Ruhiger** senkt den nächtlichen Nebelzuwachs auf 0,5 und die Mindeststärke an der Grenze auf 3. Ausweichen gelingt bis 210 Millisekunden vor oder nach dem Treffer. Für den Forscher sinkt die mittlere Nebelspitze von 6 auf 2,7 (Änderung −3,3, Spanne −5,7 bis −0,9).
- **Härter** setzt das Ausweichfenster auf ±90 Millisekunden, das Leben auf 20 und die nötigen Grenznächte auf 4. In den vier Welten mit zwei Forscher-Siegen dauerte der Weg im Mittel 10,75 Tage länger (Spanne +4 bis +17,5). Ein höherer Grundnebel half dem Helfer in mehreren Vorversuchen. Er reagiert dann früher mit Laternen.
- **Kürzer** verlangt in den Ringen 1 bis 3 je eine gehaltene Nacht und an der Grenze zwei. In den vier Welten mit zwei Kämpfer-Siegen fiel der Sieg 8,5 Tage früher (Spanne −12,25 bis −6,25). Der Kenner schaffte in dieser Variante neun der zehn Welten.

## Benutzung

Node ab 22.15, Git und tar sowie die Abhängigkeiten aus `npm ci` werden benötigt. Alle Befehle laufen vom Projektverzeichnis aus.

```sh
npm run labor -- lauf PRUEF-0 forscher
npm run labor -- lauf PRUEF-2 kaempfer --patzer=0.25
npm run labor -- profil 10
npm run labor -- zahl balance.fogBase 0.5 1 1.5 2
npm run labor -- suche --warm --stunden=2
npm run labor -- vergleich HEAD~1
npm run labor -- bericht
```

Der Einzellauf erzählt die Entscheidungen und fasst das Ergebnis zusammen. `profil` startet ab PRUEF-0. Bei `zahl` laufen alle fünf Spieler auf zehn Welten mit jeder angegebenen Einstellung. Dezimalstellen im Aufruf werden mit Punkt geschrieben. `vergleich` misst das heutige Grundprofil und das des angegebenen Spielstands mit denselben Seeds, Strategien und demselben Zeithorizont. Die Differenz ist der angegebene Stand minus heute. Beide Stände brauchen die genutzten Spiel- und Prüfstandsschnittstellen. Nur `suche` schreibt den vollständigen Rohbericht. `bericht` liest ausschließlich die JSON-Daten und erzeugt daraus Markdown und HTML neu.

### Ein fester Spielstand

Das Labor benutzt den jüngsten Commit der ersten Elternlinie, der Spiel, Inhalte, Lauf-CLI oder Weltprüfung geändert hat. Ein reiner Berichtskommit lässt den Cache gültig. Nicht eingecheckte Spieländerungen werden abgewiesen. Jeder Stand wird als Git-Archiv in einen eigenen temporären Ordner ausgepackt. Die Messung bleibt damit bei einem späteren Zweigwechsel auf ihrem Stand. Der Bericht enthält die vollständige Spielrevision und die Rohdatei zusätzlich einen Fingerabdruck der verwendeten Laufmodule und der Node-Umgebung.

Geprüfte Welten kommen unverändert aus `tools/.cache/pruefstand/`. Jeder Spielversuch startet in einem eigenen Node-Prozess. Der Schlüssel unter `tools/.cache/labor/` enthält den Fingerabdruck, den Seed, den Spieler, den Patzerwert und alle abweichenden Zahlen in fester Reihenfolge. Eine Einstellung auf den Ausgangswert teilt sich den Grundlauf. Fertige Läufe werden atomar umbenannt. Eine laufende Probe zählt erst nach ihrem Ende. `--stunden` setzt ein gemeinsames Zeitbudget, auch für die Weltprüfung. `--parallel=4` begrenzt die gleichzeitigen Prozesse. Die Laufzeitsumme im Bericht zählt auch übernommene Einzelläufe und enthält weder Welterzeugung noch Aufbau des Startabbilds.

Mit `--warm` erstellt das Labor je benutzter Welt ein lokales Node-Startabbild. Es enthält die von `vorwaermen` und `reachableWeapons` aufgebauten Tabellen der Spielregeln. Das Abbild enthält keine begonnene Partie. Es wird über das mit Vite installierte esbuild gebündelt. Die Werte werden vor dem ersten Zug im eigenen Prozess gesetzt. Ein Leseprotokoll beim Aufbau ermittelt auch künftig früh kopierte Zahlen. Ist eine davon betroffen, startet die Probe ohne Abbild. Das betrifft hier `balance.daySeconds` und `balance.gatherMinutes`. Der Kenner startet immer ohne Abbild. Acht Gegenproben auf PRUEF-0 und PRUEF-1 mit normalen und gemeinsam geänderten Werten lieferten einschließlich der Tagebücher bytegleiche Ergebnisse.

### Neue Zahlen

Der Katalog durchläuft alle Zahlen in den exportierten Objekten und Listen der drei Wertedateien. Der TypeScript-Parser ergänzt die Fundstelle und den Kommentar aus dem Archiv. Der Bericht kennzeichnet einzeln exportierte Konstanten als „Nicht verstellbar“. Eine gezielte Messung dieser Zahl wird mit Begründung abgelehnt. Neue Einträge ohne deutsche Erläuterung zeigen zunächst ihren Quellkommentar.

## Was die Spieler können

| Profil | Patzer | Vorgehen |
|---|---:|---|
| Kenner | 0 | Spielt die bestehende Lauf-CLI, kennt richtige Rezepte und geht ohne Kämpfe ans Ziel. |
| Forscher | 0,06 | Variiert jeweils eine Bedingung, prüft Vermutungen im Notizbuch und übernimmt ausschließlich bewiesene Gesetze. Geht für die Orte im Nebel öfter hinaus. |
| Probierer | 0,22 | Mischt frei, wiederholt gelungene Flaschen und schreibt selten etwas auf. |
| Helfer | 0,12 | Befragt das Dorf und kümmert sich zuerst um Anliegen. Er zündet bei steigendem oder bereits hohem Nebel Laternen an. |
| Kämpfer | 0,15 | Nimmt angebotene Wege und oft Abzweigungen, kämpft mit geschätztem Takt und hält die Vorräte klein. |

Die Werte sind Modellannahmen. Mit `--patzer` lässt sich für die gewählten Spieler ein gemeinsamer Wert zwischen 0 und 1 einstellen. Beim Kenner führt das zu ausgelassenen Sammelgängen. Die anderen verpassen etwa eine Ernte oder Braustunde, verwechseln eine Menge oder drücken im Kampf zu früh. Alle Zufallsentscheidungen laufen über benannte Ströme.

Die vier Gäste bekommen nur die `Sicht`. Die Bedienung nimmt die Hinweise aus den Anliegenkarten, dem Zettel, den Beobachtungen und der Vorschau am Laternenpfahl für bereits vorhandene Flaschen in eigenen Gestellen. Die Front auf der verborgenen Achse erscheint erst nach dem Kompass. Die Spielregeln verwalten Uhr, Vorräte, Preise, Zutaten, Gegner, Verbrauch und Ergebnisse. Der Weg ist modelliert mit 35 Minuten je Richtung, bei Horchen und Schwaden 45 Minuten, für einen Umweg weiteren 15 Minuten und für ein Gespräch 8 Minuten. Die Profile bilden keine gemessenen Spielerpopulationen ab.

## Die Messung lesen

Tag 1 ist der Start in Ring 0. Ring 4 bezeichnet den offenen Grenzpfad. Die Nebelspitze umfasst den Moment vor der Entlastung beim Ringwechsel. Die Münzliste enthält den letzten Bestand je Tag. Versuche umfassen Gebräue und Proben, Gesetze zählen die Einträge im Kodex. Anliegen zählen erst nach Erledigung. Wege zählen Aufbrüche, auch bei einer Niederlage. Den letzten Stand der verlorenen Leute liefert die Bewohnerliste.

Ein voller Tag ist leer, wenn keine bisher unbekannte Beobachtung, neu erkannte Wirkung, kein Kodexeintrag, erledigtes Anliegen, Aufbruch, Ring oder Kompass dazukommt. Gleiche Beobachtungen zählen nur einmal. Die Durststrecke ist die längste zusammenhängende Reihe solcher Tage. Die Morgendämmerung mit Sieg oder Verlust gilt nicht als voller Tag. Das Protokoll endet mit der ersten Entscheidung, auch wenn der Spielzug im Hintergrund weiterläuft. Ohne Entscheidung bis zum Ende von Tag 40 wird ein Zeitlimit separat ausgewiesen. Für die Siegquote zählt nur ein rechtzeitiger Sieg.

Die Grobsuche spielt PRUEF-0 und PRUEF-1 mit Forscher und Kämpfer und setzt jede Zahl einzeln auf die Hälfte und das Doppelte. Bei null ergeben beide Rechnungen den Ausgangswert. Hier kommen zwei positive Probewerte hinzu. In der Feinsuche laufen für die ersten 20 Zahlen alle fünf Spieler auf PRUEF-0 bis PRUEF-9. Die fünf Faktoren sind 0,5, 0,75, 1, 1,5 und 2. Nullwerte werden mit gleichmäßigen Schritten ab null geprüft. Der Regler zeigt die tatsächlich gesetzten Zahlen. Bei Anzahlen können verschiedene Bruchwerte im Spiel dieselbe ganzzahlige Schwelle ergeben. Sehr hohe Chancen und formal ungünstige Grenzen sind Belastungsproben.

Die Reihenfolge misst die mittlere absolute Veränderung je Welt und Spieler. Ein Siegwechsel zählt zehn Punkte, eine Nebelstufe oder ein leerer Tag einen Punkt. Ein veränderter Siegtag zählt je Tag einen Punkt und nur bei zwei Siegen. Der stärkste Messpunkt bestimmt den Rang. Nach der Feinsuche werden die ausgewählten Zahlen auf der breiteren Grundlage neu sortiert. Die Rangfolge ist eine Suchhilfe. Bleiben die vier Messgrößen gleich, prüft das Labor noch die übrigen Protokollfelder pro Spieler und Welt. So fallen zum Beispiel ein anderer Münzverlauf und ein zusätzliches Anliegen auf. Einzelne Treffer und Gesprächsinhalte können sich auch bei identischem Protokoll unterscheiden.

Für jedes Profil werden die Differenzen gleicher Seeds mit Zurücklegen 2.000-mal neu gemittelt. Die mittleren 95 Prozent bilden die Spanne. Enthält sie null, heißt das „kein messbarer Unterschied“. Unter zwei Paaren wird keine Spanne ausgewiesen. Die Siegquote steht in Prozent, ihre Änderung in Prozentpunkten. Ein Siegtag ist nur bei Siegen definiert. Der absolute Mittelwert nutzt alle Sieger, die Differenz nur gemeinsame Siege. Zehn Welten und besonders die kleine Vorauswahl übersehen seltene Effekte. Die Spannen sind für einzelne Vergleiche gedacht und nicht für alle Stellwerte zugleich korrigiert.

## Kontrollen

Nach einem Abbruch denselben Befehl im selben Checkout wiederholen. Erst die fertige Suche ersetzt die Berichtsdateien. Ein Vergleich mit derselben Spielrevision und die Probe `zahl balance.fogBase 1` ergeben in allen fünf Profilen null Abweichung. Das Zeitlimit lässt sich zum Beispiel mit `--stunden=0` prüfen. Bei einer Fortsetzung schätzt das Labor jede Stufe noch einmal anhand der Zahl tatsächlich fehlender Läufe. Es wartet vor dem Löschen des temporären Spielstands auf alle begonnenen Prozesse.

Im separaten Gegencheck auf `ac801eb` erfasste das Verzeichnis 322 Werte. Die neue Konstante `WIEDERHOLUNG` blieb sichtbar und wurde als schreibgeschützt gemeldet. Die Probe auf PRUEF-0 lief auch mit dem Startabbild durch. Der Befehl `vergleich ac801eb` wurde mit allen fünf Profilen und zehn Welten geprüft. Der Bericht bezieht sich durchgehend auf den oben genannten Ausgangspunkt.
