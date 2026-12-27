# Dorfereignisse

Die 60 Vorfälle in `content/dorf/ereignisse.json` betreffen das ganze Dorf. Jeder hat zwei oder drei Antworten. Zehn Entscheidungen können eine zweite Geschichte auslösen. Bei vier davon führt jede der beiden Ausgangswahlen zu einer eigenen Fortsetzung.

## Einbau ins Spiel

Das Regelmodul `src/game/ereignisse.ts` verändert ausschließlich den übergebenen Lauf. Fenster und Aufrufe im Spieltakt sind noch offen.

1. Nach `resolveNight` die Zeilen von `ereignisMorgen(s, c)` zum Morgenbericht hinzufügen. Der Aufruf wendet fällige Folgen an und schreibt sie samt Beträgen ins Protokoll. Ein zweiter Aufruf liefert keine Wiederholung. Auch an einem Ringmorgen werden bestehende Folgen fällig.
2. Wenn kein anderes Fenster ansteht, im Spieltakt `offenesEreignis(s) ?? pruefeEreignis(s, c)` abfragen. Das deckt auch das Laden mitten in einer Entscheidung ab. Beim Öffnen die Uhr anhalten. Titel, Ort und Eingangstext anzeigen.
3. Alle Einträge aus `antworten(s, c, e)` in Dateireihenfolge zeigen. Gesperrte Antworten bleiben mit `warum` sichtbar. Die Wahl kostet den in `braucht.muenzen` genannten Betrag oder ein passendes Fläschchen. Die Kosten vor der Bestätigung zeigen. Ergebnisse und spätere Folgen bleiben bis zur Entscheidung verborgen.
4. Bei einer Fläschchenwahl die ID der ausgewählten Flasche aus `s.potions` mitgeben. Ohne ID wird die erste passende Flasche genommen. Die Auswahl im Fenster sollte bei unbekannten Zeichen keine Wirkungsnamen verraten. Auf `entscheide(s, c, wahl.id, potionId)` hin bei `ok` den Ergebnistext und die tatsächlichen Änderungen aus `zeilen` anzeigen, speichern und die Uhr wieder freigeben. Bei Fehler bleibt der Vorfall offen. Die Regeln ziehen Kosten und Fläschchen selbst ab.

## Auswahl und Spielstand

- Der Schalter und die Zahlen stehen in `src/game/ereignisse-werte.ts`. Ab Tag 2 wählt ein eigener Zufallsstrom einen passenden Vorfall unter den noch bevorstehenden Tageszeiten einschließlich der aktuellen. Die Vormerkung bleibt beim Speichern erhalten. Zur Anzeige prüft das Modul die Bedingungen erneut. Sind keine Kandidaten mehr übrig, wartet es.
- Der nächste Termin liegt zwei oder drei Kalendertage nach der Entscheidung. Offene Fortsetzungen haben Vorrang. Ein Weg im Nebel, der Morgen einer Ringöffnung und ein verlorener Lauf sperren das Fenster. Nach dem Sieg werden alle Vorfälle mit sofortiger oder späterer Nebeländerung ausgeschlossen. Bereits zugesagte Morgenfolgen verändern den Nebel dann ebenfalls nicht mehr.
- `s.ereignisse` entsteht erst bei Bedarf. Gespeichert werden der früheste nächste Tag, die Vormerkung, die offene ID, die entschiedenen Wahl-IDs und Fälligkeiten. Frühere Spielstände brauchen keine Migration. IDs bei Textkorrekturen beibehalten, damit offene Entscheidungen und fällige Folgen wiedergefunden werden.
- `leute` enthält die Dateinamen ohne Endung. Personen müssen schon angesiedelt und anwesend sein. `wenn.verlorenMin` zählt derzeit vermisste Menschen. Grenzen unter `wenn` sind einschließlich. `nach` verlangt genau die genannte Entscheidung, auch nach einem Neuladen.
- `spur` öffnet im Gespräch die Nachfrage zu einem Geheimnis. Sie zählt noch nicht als Wissen. Erst `s.secretsKnown` erfüllt eine Geheimnisbedingung. Die Inhaltsdatei verwendet `person#geheimnis`, der Spielstand zusätzlich das Präfix `bewohner:`.

## Grenzen

Eine Antwort je Vorfall steht auch ohne Münzen, Vertrauen, Geheimnisse oder Flaschen offen und hat weder sofort noch später einen Nachteil. Bei bestehendem Krämerschuldsaldo bleiben kostenlose Wahlen verfügbar. Geldgaben tilgen Schulden in der tatsächlichen Höhe. Vertrauen bei „alle“ betrifft nur Anwesende. Saat ist im Spiel eine Einheit einer Gartenpflanze. Zutaten werden nur aus offenen Ringen mit genau dem gewünschten Merkmal gezogen. Ist dort kein Treffer vorhanden, entfällt diese Gabe.

Ein Anstieg um eine Stufe ist nur unter Stufe 7 zulässig. Die Hausgrenze wird vor jedem Anstieg geprüft. Zusätzlich berechnet das Modul die folgende Nacht mit dem aktuellen Stand auf einer Kopie. Auch eine Entlastung, die durch einen Wechsel der Nebeldichte die Laternen beeinflussen könnte, wird geprüft. Würde dadurch ein weiteres Haus oder der Lauf verloren gehen, entfällt die Änderung. Diese Vorschau gilt für den Entscheidungszeitpunkt. Spätere Handlungen wie ein weiterer missglückter Brauversuch verändern die Nacht weiterhin. Für Morgenfolgen zählt der Stand am Fälligkeitstag.

## Prüfen

```sh
node --experimental-transform-types --no-warnings tools/ereignisse-check.ts
node --experimental-transform-types --no-warnings tools/ereignisse-probe.ts LETZTHOF 20 --serie
npx vitest run tests/ereignisse.test.ts
```

Der Prüfer liest die Bewohner, Anliegen, Fäden und Wortlisten aus dem Projekt. Die Tonangaben sind eine redaktionelle Zuordnung nach der Leseprobe. Der Prüfer zählt die dazu hinterlegten unterschiedlichen IDs, soweit sie vorhanden sind.

Die Probe druckt einen Verlauf. Mit `--serie` folgen zusätzlich 200 Läufe mit eigenen Seeds und gleichverteilter Auswahl unter den jeweils offenen Antworten. Die Welt bleibt TEST-1. An Tag 3, 6 und 9 ziehen alle Leute des neuen Rings ein. Damit Fläschchen und Geheimnisse in der Auswahl vorkommen, gibt es je Wirkung eine Testflasche und das Wissen über die anwesenden Personen. Nur Ereignisse ändern die Bilanz. Es gibt keinen normalen Nachtzuwachs, keine Aufträge und keine Ringgeschenke. Der Vertrauenswert summiert die Änderungen bei allen Personen ohne deren Anfangsvertrauen. Die Serie zählt nur die bis zum letzten Morgen fälligen Nachwirkungen.

Die Tests verwenden dieselbe Welt und vergleichen für Nebeländerungen zwei Durchläufe der echten Nacht. Sie prüfen außerdem jede Wahl, Speichern, gesperrte Antworten, die Fortsetzungen und das Weiterspielen nach dem Sieg.
