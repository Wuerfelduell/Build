# Einführung: die ersten Tage des ersten Laufs

Wer das Spiel zum ersten Mal öffnet, bekommt eins nach dem anderen gezeigt. Verborgen heißt nur „noch nicht darauf hingewiesen“: Jede Taste und jede Regel gilt ab der ersten Minute.

- **Wer ist neu?** `RunState.neuling`, gesetzt beim allerersten Lauf eines Browsers (`ersterLauf()` in `src/ui/leitfaden.ts`). Endet nach `BALANCE.einstieg.neulingTage` Tagen, nach einem geöffneten Ring nach `neulingRing`. Wer schon gespielt hat, sieht alles wie bisher.
- **Was wann erscheint:** `src/game/einfuehrung.ts` (Bücher, Notizbuchseiten, Nebensachen, Nachtvorschau, Extras der Werkbank). Neue Funktionen, die am ersten Tag stören, gehören hier hinein.
- **Leitfaden:** `src/game/leitfaden.ts` nennt einen Schritt mit kurzer Überschrift und Ort. `src/world/wegweiser.ts` zeigt mit einem Pfeil darauf, solange jemand neu ist.
- **Erster Erfolg:** Das Licht vom Zettel hilft auch der ersten Person. `newRun` wählt die erste Bitte passend zum Rezept des Meisters. In manchen Welten bannt das Licht nur zu bestimmten Stunden, dann wartet der Leitfaden darauf.
- **Erster Kampf:** ein einfaches Wesen ohne Spielart mit weniger Leben (`KAMPF.ersterKampf`).
- **Test:** `tests/einfuehrung.test.ts` tut nur, was der Leitfaden sagt.
- **Ausprobieren:** in einem privaten Fenster öffnen, oder `?neuling&neu` an die Adresse hängen (`neu` ersetzt den Spielstand).

## Über den ganzen Lauf

- **Leitfaden:** Erst die Front, dann was heute fällig ist, ab der Dämmerung umgekehrt. Drückt nichts, gehört der Tag dem Dorf und dem Garten (`frei()` in `leitfaden.ts`) und der Abend dem Notizbuch. So steht derselbe Hinweis nicht tagelang da. Fristen von heute stehen immer in einer eigenen Zeile. Erste Schritte und Meisterschritte zeigen nur den nächsten, ein Klick zeigt alle.
- **Morgenbericht** (`src/ui/morgenbericht.ts`): Jeder Satz wird jeden Morgen gelesen. Oben steht nur, was heute zählt. Was nichts ändert, kommt unter „Einzelheiten der Nacht“. Neue Meldungen der Nacht zuerst dort einsortieren.
- **Stationen und Ausbauten:** Mit Ring 1 kommen Verarbeiten und Kessel, mit Ring 2 Reiferegal und Mischkelch. Der Krämer bietet einen Ausbau erst an, wenn es etwas gibt, das er verbessert (`wenn` in `ausbau.ts`), ab Ring 2 alles. Neue Ausbauten für den Anfang brauchen so eine Bedingung.
