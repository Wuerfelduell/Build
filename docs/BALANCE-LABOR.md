# Balance-Labor

## Stand

- Ausgangspunkt für die Messung ist der Spielstand `22264df5b39105a5a1fe2313ebb7487688eff49e`. Die zehn geprüften Welten PRUEF-0 bis PRUEF-9 liegen im lokalen Prüfstand-Cache.
- Der Prüfstand-Bot benötigt für PRUEF-0 mit fertiger Welt 2,70 Sekunden einschließlich Prozessstart. Bei sechs parallelen Aufträgen dauerten die zehn Einzelmessungen zwischen 2,64 und 6,32 Sekunden. Auf diesem Stand gewinnt er die zehn Welten an den Tagen 13, 12, 11, 11, 12, 16, 11, 12, 12 und 22.
- Als Nächstes folgen die Profile, die Stellwerte, die zweistufige Messung und der Bericht.
- Der Kenner nutzt das unveränderte Werkzeug `tools/lauf-cli.ts` über einen Importadapter. Der echte Prüfstand am obigen Commit bestätigte auf denselben zehn Welten alle zehn Siegtage (Median 12). Für PRUEF-2, -3 und -5 lag der abschließende CLI-Tag einen Tag nach dem Sieg. Das Labor erfasst den Sieg schon beim Öffnen der Grenze.
- Alle vier weiteren Profile wurden auf zehn Welten durchgespielt und nach Sichtung der Verläufe überarbeitet. Unter anderem nehmen sie jetzt die Begegnungen am Weg, den Wächter vor dem Ziel und Ausgaben für Saatgut mit.
- Die drei Zahlenmodule liefern 288 Stellwerte. Die Prozessproben für Tageslänge, Sammeldauer, Laternen und das Paradefenster sind bestanden.
