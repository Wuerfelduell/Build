# Browserfunde in Letzthof

Stand 22. Dezember 2026. Die Fälle wurden in Chromium gegen den Produktionsbuild beobachtet. Die folgenden Tests prüfen sie bei jedem PR weiter. [Anleitung und Kontaktbogen](../BROWSER.md) erklären die Bedienung. In `tests-browser/bekannt.json` stehen die einzelnen Texte und Bildschirmgrößen.

**Nachtrag, 22. Dezember 2026:** Die Funde 1 bis 4 und fast alles unter 5 sind im Spiel behoben (PR 171). In `bekannt.json` steht nur noch das Notizbuch bei 844 × 390: Drei Versuche sind höher als der Bildschirm und lassen sich nur durch Scrollen ganz lesen. Der Bericht bleibt als Beleg stehen.

## 1. Neuladen nach dem Sieg verschluckt die Verletzung und das Blatt

**Auswirkung** — Der Kampf zählt als gewonnen. Die Beute bleibt, die verlorenen Lebenspunkte sind wieder da und das Blatt des alten Meisters fehlt.

1. In PRUEF-2 am zweiten Tag den ersten Weg annehmen. Auf der Startkachel nach links in den Nebel gehen.
2. Beim ersten Gegenangriff einen Treffer einstecken. Danach ausweichen und den Hohlen besiegen.
3. Sobald die Beute erscheint, vor „Weiter“ neu laden. Leben und Buch der Blätter mit dem Ablauf über „Weiter“ vergleichen.

Der Prüfstand vergleicht auch die Zahl der Siege und den Vorrat. Auf dem Ergebnisbildschirm hat das Spiel den Sieg schon verbucht. Erst „Weiter“ überträgt das Restleben und legt das Blatt ein. Der Fall heißt `D/Kampfergebnis`.

## 2. Beim Eintritt per Berührung verschwindet das Fundblatt

**Auswirkung** — Wer über das Steuerkreuz in die Werkstatt geht, verpasst den Lesedialog. Das Buch enthält das Blatt trotzdem.

1. PROBE-1 in 390 × 844 oder 844 × 390 mit Berührung starten. Vor der ersten Werkstatttür stehen bleiben.
2. Einmal auf „E“ in der Mitte der Weltsteuerung tippen. Das Blatt ist bereits abgelegt, ohne dass man „Einlegen“ bestätigen konnte.
3. Zum Vergleich den Stand erneut starten und die Tür mit der normalen Benutzen-Aktion betreten. Die Seite bleibt bis zur Bestätigung offen.

`Blatt per Touch` prüft den einzelnen Tipp. `Blatt und Morgenbericht` öffnet dieselbe Tür separat, damit der Kontaktbogen beide Dialoge auch mit diesem Fehler zeigt.

## 3. Zutaten sind in schmalen Feldern schwer auseinanderzuhalten

**Auswirkung** — Lange Namen reichen in Nachbarfelder. Im Inventar steht teils die Menge im nächsten Feld.

- Den Prüfstand mit dem Stand `ring3` in PRUEF-2 starten. Inventar und Regal öffnen und die Felder um „Gerichtstinte“ und „Salzkraut“ ansehen. Auch die Werkbank zeigt in allen vier Größen Wortüberläufe.
- Bei 1920 × 1080 reicht „Gerichtstinte“ an den Verarbeitungsstationen und beim Brunnen über das Namensfeld hinaus. Im Mörser mit „Glockenbronze“ vergleichen.
- Bei 1366 × 768 zusätzlich ein Chromium ohne deutsche Silbentrennung verwenden. Im Mörser, an Feuerschale, Einweichbottich, Destille, Eiskiste, Grabkiste und Mondfenster laufen unter anderem „Galgenstrick“ und „Glockenbronze“ über. Weitere Beispiele sind „Bienenwachs“ am Brunnen und „Bernsteinphiole“ beim Krämer. Ohne Wörterbuch trifft es bei 1920 × 1080 bis zu 23 Namen am Krämerstand. Bei 844 × 390 ist es dort „Quecksilberthermometer“.

Die Listen im Kontaktbogen nennen pro Fenster alle betroffenen Texte. Auf Systemen mit deutschem Trennwörterbuch trennt der Browser viele dieser Wörter korrekt.

## 4. Zwei Flaschen heißen „Pulver Nr. 7“

**Auswirkung** — Bei der Auswahl lassen sich zwei verschiedene Flaschen am Namen nicht unterscheiden. Die IDs sind verschieden, die Vorräte und die Anzahl der Flaschen stimmen auch nach dem Laden.

1. In PRUEF-2 nach Öffnung des ersten Rings den Stand `handwerk` verwenden. Ein Glockenseil in der Tonschale brauen und das Rezept speichern.
2. Am Braukessel zwei Portionen auswählen und dreimal „Ansetzen“ drücken.
3. Das Inventar öffnen und die sieben Flaschen vergleichen. Die doppelte Bezeichnung bleibt nach dem Neuladen erhalten. Der Fall heißt `Kessel/Flaschennamen`.

## 5. Weitere Befunde auf schmalen Bildschirmen

| Größe | Weg zum Nachstellen | Beobachtung |
| --- | --- | --- |
| 844 × 390 | Mit `ring3` im Notizbuch durch die Befunde scrollen | Die Knöpfe der Versuche 6, 12 und 13 passen selbst nach dem Scrollen nicht vollständig ins Fenster. „Tageszeit“ ragt seitlich über das Feld. |
| 390 × 844 | Mit `ring3` das Notizbuch öffnen | „Übersicht“ ist breiter als der zugehörige Knopf. |
| 390 × 844 | Mit `pfad` in den Nebel gehen, einmal fliehen und die zweite Runde ansehen | „Der Hohle“ ragt in beiden Runden über die obere Begrenzung des Kopfbereichs. |
| 390 × 844 | Mit `sieg` die Abschlussstatistik aufrufen | „Gebräue richtig vorhergesehen“ reicht über den Rand seiner Spalte. |

Die Prüfungen melden geometrische Überläufe auch dann, wenn der Text im Nachbarbereich noch lesbar ist.
