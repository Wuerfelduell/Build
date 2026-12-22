# Zu zweit an einem Rechner

Titelbild → „Zu zweit spielen“ (Taste K), oder direkt `/?koop`. Der laufende Spielstand geht weiter, allein wie zu zweit: Es gibt nur einen. „Allein weiterspielen“ steht auf der Pausenseite (Umschalt+Leertaste).

## Wie es sich spielt

Der Bildschirm ist geteilt: links Grün, rechts Rot. Jede Hälfte hat eigene Kamera, eigene Fenster und eine eigene Werkbank-Auslage. Gemeinsam sind Vorrat, Münzen, Notizbuch, Leute, Laternen, Nebel und Zeit.

| | Grün | Rot | Gamepad |
| --- | --- | --- | --- |
| gehen, in Fenstern wählen | WASD | Pfeiltasten | Stick, Steuerkreuz |
| benutzen, drücken, zuschlagen, ausweichen | E (oder Leertaste) | Enter | A |
| parieren | F | - | X |
| Züge und Fläschchen im Kampf, Antworten | 1 bis 9 | 1 bis 9; wählen beide zugleich: Ziffernblock | auswählen, A |
| Fenster schließen | Esc | Rücktaste | B |
| Bücher | N Q L M I P | . und , | LB RB |
| Pause für beide | Umschalt+Leertaste | | Start |

Ein Gamepad gehört Rot, bei zwei Gamepads gehört das erste Grün. Die Maus wirkt in der Hälfte, in der sie klickt. T, Z, G und H liegen bei Grün. Listen und Textfelder öffnet „benutzen“, Pfeile wählen, noch einmal „benutzen“ übernimmt.

- **Zeit:** Sie steht, solange eine Person kämpft oder eine Seite offen ist (Morgenbericht, gefundenes Blatt). Die andere kann trotzdem gehen, brauen und reden.
- **Pfad:** Wer den Auftrag annimmt, geht los. Die andere Person bleibt daheim oder folgt durchs Tor. Funde und geräumter Nebel gelten für beide. Begegnungen am Weg, wehende Schwaden und der Verfolger auf dem Rückweg auch: Wer zuerst davorsteht, entscheidet. Solange eine Person liest oder kämpft, halten die Gefahren für beide still. Das Horchen gilt jeder Person für sich, und jede hat ihr eigenes Leben. Der Weg endet, wenn beide zurück sind, oder für beide, wenn eine Person verliert.
- **Kampf:** Jede Person kämpft allein. Was die andere währenddessen braut, ist ab dem nächsten Zug in der Tasche. Am Ziel kämpft nur eine Person gegen den Boss.

## Wie es gebaut ist (`src/koop`)

- `?koop` lädt nur einen Rahmen (`schale.ts`) mit zwei iframes derselben Seite (`?haelfte=1` und `2`). So gelten Breitenregeln, feste Positionen und Element-ids in jeder Hälfte für sich, und die Fenster des Spiels brauchen keine eigene Koop-Fassung.
- Hälfte 1 besitzt den Lauf: Zeit, Nächte, Speichern, Erfolge. Hälfte 2 arbeitet über `teilen.ts` auf demselben `RunState`-Objekt.
- `schale.ts` bekommt jede Taste zuerst, `tasten.ts` ordnet sie einer Person und einer Tat zu, `seite.ts` macht daraus Gehen, Auswahl oder Kampf.
- Die Auswahl ist eine eigene Markierung (`.koop-wahl`), nicht der Fokus des Browsers: Den kann nur eine der beiden Seiten haben.
- `partner.ts` ist die Naht zum Spiel. Allein ist `HAELFTE` 0 und `partner()` null.
- Wer länger im Dorf ist, bewegt die Leute und spielt ihre Gespräche; die andere Hälfte zeichnet beides nach (`szene.ts`, `folgeLeuten`; `dorfszenen.ts`, `folge`).
- Ein Ereignis im Dorf ruft die Person, die zuerst nichts anderes tut (`src/ui/ereignisse.ts`). Die andere bekommt eine Meldung, die Zeit steht.
- Auf dem Pfad hat jede Hälfte ihr eigenes `PfadLeben`. Hälfte 2 übernimmt Schwaden und Verfolger von Hälfte 1 (`gleiche`), Erledigtes und Zurückgedrängtes meldet jede der anderen (`mit`).
- Neue Fenster gehen von selbst, solange sie echte `button`, `select`, `input`, `textarea` oder `summary` benutzen. Seiten, die die Zeit anhalten, zählen `g.halte` hoch und wieder herunter.
- Rotes Hüterbild: `tools/art/zweite_figur.py` färbt die grünen Bilder um, danach `tools/art/atlas.py figuren`.
