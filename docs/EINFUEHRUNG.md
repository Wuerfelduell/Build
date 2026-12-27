# Einführung: die ersten Tage des ersten Laufs

Wer das Spiel zum ersten Mal öffnet, bekommt eins nach dem anderen gezeigt. Verborgen heißt nur „noch nicht darauf hingewiesen“: Jede Taste und jede Regel gilt ab der ersten Minute.

- **Wer ist neu?** `RunState.neuling`, gesetzt beim allerersten Lauf eines Browsers (`ersterLauf()` in `src/ui/leitfaden.ts`). Endet nach `BALANCE.einstieg.neulingTage` Tagen, nach einem geöffneten Ring nach `neulingRing`. Wer schon gespielt hat, sieht alles wie bisher.
- **Was wann erscheint:** `src/game/einfuehrung.ts` (Bücher, Notizbuchseiten, Nebensachen, Nachtvorschau, Extras der Werkbank). Neue Funktionen, die am ersten Tag stören, gehören hier hinein.
- **Leitfaden:** `src/game/leitfaden.ts` nennt einen Schritt mit kurzer Überschrift und Ort. `src/world/wegweiser.ts` zeigt mit einem Pfeil darauf, solange jemand neu ist.
- **Erster Erfolg:** Das Licht vom Zettel hilft auch der ersten Person. `newRun` wählt die erste Bitte passend zum Rezept des Meisters. In manchen Welten bannt das Licht nur zu bestimmten Stunden, dann wartet der Leitfaden darauf.
- **Erster Kampf:** ein einfaches Wesen ohne Spielart mit weniger Leben (`KAMPF.ersterKampf`).
- **Test:** `tests/einfuehrung.test.ts` tut nur, was der Leitfaden sagt.
- **Ausprobieren:** in einem privaten Fenster öffnen, oder `?neuling&neu` an die Adresse hängen (`neu` ersetzt den Spielstand).
