# Funde am Prüfstand

Stand des Spiels `8c8048e`, Generator v9 mit 78 Stoffen. Die Vergleichsmessung
auf dem neueren Zielzweig ist gesondert ausgewiesen. Die Kunstprüfungen sind seedunabhängig.

## PRUEF-9 verliert an der Grenze

Mit `npm run lauf -- PRUEF-9` erreicht der Bot an Tag 8 den Kompass. Von 312
Kandidaten hält zu diesem Zeitpunkt einer die Grenzfront mit Stärke 4. In 16
Meldungen von Tag 8 bis 24 fehlt Brennstoff für Ring 4, jeweils bei 0 von 3
haltenden Laternen. Insgesamt meldet der Bot 19 Engpässe. An Tag 25 steht der
Nebel auf 10. Vier Bewohner gehen verloren, 32 Münzen bleiben übrig.

Die Grenzprüfung findet ein haltbares Rezept. Erwartet wäre, dass der Bot die
drei Grenzlaternen aus seinen Vorräten und mit seinen Gefäßen auch rechtzeitig
betreiben kann. Dieser Lauf belegt einen Engpass für die Bot-Strategie. Ob ein
anderer Einkaufs- oder Anbauplan zum Sieg führt, bleibt offen.

## PRUEF-4 wartet auf ein Gefäß

`npm run lauf -- PRUEF-4` meldet an den Tagen 3 bis 6 in Ring 2 viermal
0 von 3 haltenden Laternen. Das Gefäß `stone` kostet 26 Münzen, dem Bot bleiben
21, 25, 22 und 22. Die Prüfung erwartet mindestens ein bezahlbares Rezept im
Ringbudget. Der aktuelle Münzstand nach Einkäufen kann trotzdem zu niedrig sein.
Der Bot holt den Rückstand auf und gewinnt an Tag 12.

## PRUEF-1 im Vergleich mit dem erweiterten Zielzweig

Bei `npm run pruefstand -- 3` meldet die CI auf dem gemeinsamen Stand mit
`8fe2a4a` für PRUEF-1 den Grenzpfad an Tag 9 statt an Tag 8 und 27 statt
44 Münzen am Ende. Gegenüber dem 20er-Bericht bleibt der erwartete Sieg an
Tag 12 gleich. Die beiden Abweichungen sind Balancehinweise nach der
Inhaltserweiterung. Mit `npm run lauf -- PRUEF-1` lassen sich die Entscheidungen
auf beiden Spielständen nachvollziehen.

## Trefferbilder aller 15 Wesen

`python3 tools/art/pruefen.py kampf` meldet bei jedem `kre_*_getroffen.png`
einen Umrissfehler, etwa bei der Ertrunkenen an (16, 2) und beim Nebelkern an (23, 2).
Alle vier von Vitest verlangten Posen sind vorhanden. Der Kunstprüfer erwartet an
transparenten Nachbarpixeln eine Kontur in der vorgegebenen Umrissfarbe.

## Lichtmasken und transparente Kacheln

`python3 tools/art/pruefen.py effekte` meldet zwölf Fehler.

- Für die acht `licht_*`-Masken erwartet der Prüfer jeweils eine Textquelle.
  Tatsächlich entstehen die Masken mit `tools/art/licht.py`. Alle acht PNGs
  sind pixelgleich mit `maske(name, size)`. Zu erwarten wäre hier ein Abgleich
  mit der generierten Maske, wie es die Ausnahme in `tools/art/pixel.py` nahelegt.
- `nebel-a.png`, `nebel-b.png`, `wetter_reif_01.png` und `wetter_reif_02.png`
  haben transparente Pixel. Die Liste markiert sie als nahtlos. Der Prüfer
  erwartet dafür volle Deckkraft. Für transparente Überlagerungen muss geklärt
  werden, ob die Nahtprüfung Transparenz erlauben soll.

Die neun übrigen Kunstbereiche bestehen die Prüfung. Beide Fehlergruppen bleiben
im Workflow sichtbar und lassen den Kunstschritt fehlschlagen.
