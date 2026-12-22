# Dorfszenen

## Einbau

1. Wenn der Spieler in Hörweite ist, liefert `moeglicheSzenen(s, c, ort)` passende Gespräche. Mindestens eine Person hat hier gerade ihren festen Platz. Die Welt kann die anderen dazuholen.
2. `naechsteSzene(s, c, ort, anwesend)` berücksichtigt nur vollständige Gruppen in der Nähe. Slugs und IDs mit `bewohner:` sind zulässig. Beide Abfragen lesen nur. Die Welt hält die gewählte Szene während der Wiedergabe fest.
3. `zeilen` nacheinander anzeigen. Bei Abbruch nichts buchen. Erst nach der letzten Zeile `szeneGehoert(s, c, id)` aufrufen. Es prüft die Spielbedingungen erneut. Bei einem Phasenwechsel eine inzwischen ungültige Szene abbrechen oder die Spieluhr während des Gesprächs anhalten.
4. Eine Spur liefert den Regiesatz oder einen neutralen Hinweis, sonst kommt `null`. Für das Buch „Leute“ stehen die Beobachtungen in `szenenStand(s)?.spuren ?? []`. Pro Eintrag ist `id` die Szene, `spur` der interne Schlüssel und `text` die sichtbare Notiz. Nur den Text anzeigen. Die Schlüssel enthalten Hinweise auf die Auflösung.

`s.szenen` entsteht erst beim ersten verbuchten Gespräch. Es enthält `gehoert` in Hörreihenfolge, `tag`, `heute`, `zuletzt` in Spielsekunden und `spuren`. Geheimnisse, Fäden, Vertrauen und Vorräte bleiben unverändert.

## Regeln und Format

In `content/dorf/szenen.json` hat jede Szene eine eindeutige ASCII-`id`, zwei bis drei Bewohner-Slugs in `wer`, einen öffentlichen `ort`, mindestens eine Tagesphase in `zeit` und den frühesten offenen `ring`. Nachts bleibt zu Hause, wer laut Routine im Haus ist. Nur aktive Bewohner im Lauf können sprechen. Verlorene, Verletzte und Gerufene fallen aus.

Die drei bis sieben `zeilen` enthalten jeweils `wer` und `text` (bis 110 Zeichen) oder einmalig `regie` (bis 90 Zeichen). Alle Beteiligten kommen zu Wort. `nach` ist leer oder nennt die zuvor gehörten Szenen. `spur` und `wenn.geheimnis` verwenden `slug#geheimnis` ohne Präfix.

Alle Angaben in `wenn` gelten gemeinsam. Grenzen für Nebel und Tag sind einschließlich. Ein Wetter aus `wetter` genügt. `verlorenMin` zählt aktuell Vermisste. `vertrauen` nennt `wer` und `min`. Ein Geheimnis muss bekannt, ein `faden` gelöst und der `boss` seines Rings besiegt sein. `gewonnen` verlangt den Sieg an der Grenze.

Fortsetzungen haben Vorrang, dann Szenen mit passenden Bedingungen, dann bisher selten gehörte Paare. Bei drei Personen zählt der Durchschnitt der drei Paare. Bei Gleichstand entscheidet ein eigener Zufallsstrom. `SZENEN_WERTE` in `src/game/szenen.ts` schaltet die Szenen ein und begrenzt sie auf eine Wiedergabe je ID und Lauf, drei Gespräche pro Tag und mindestens 60 Spielminuten Abstand, auch über den Tageswechsel.

## Prüfen

```sh
node --experimental-transform-types --no-warnings tools/szenen-check.ts
npx vitest run tests/szenen.test.ts
```
