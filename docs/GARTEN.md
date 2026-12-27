# Garten, Ausbau und Handgriffe

Alles hier hilft nur. Kein Teil davon ist nötig, um zu gewinnen, und nichts davon ändert die Welt oder ihre Gesetze. Zahlen: `BALANCE.garten`, `BALANCE.ausbau`, `BALANCE.handgriffe`. Texte: `content/garten/garten.json`.

## Garten (`src/game/garten.ts`)

- **Gießen:** zweimal, während etwas wächst, bringt eine Zutat mehr. Regen zählt mit, wer nicht gießt, verliert nichts.
- **Erde:** jede Ernte lockert ein Beet, Kompost geht schneller: Je drei Dinge werden über Nacht ein Eimer, und der geht von selbst in das Beet, dem am wenigsten zur nächsten Stufe fehlt. Drei Stufen, jede bringt eine Zutat mehr und färbt das Beet dunkler.
- **Nebelblüten:** drei je Pflanze. Die erste öffnet sich zur Stunde der Pflanze, die zweite braucht dazu ihren Mond, die dritte ihr Wetter. Eine reife Pflanze bleibt stehen, man darf warten. Nach 1, 2 und 3 Ernten steht am Trockengestell, was sie will. Eine offene Blüte leuchtet nachts. Je drei Blüten weicht der Nebel um eine Stufe. Ab Ring 1 reifen Fläschchen aus einer Pflanze, die geblüht hat, schneller (`docs/KUNST.md`), und jede Blüte macht dem Dorf Mut zu den Beeten (`docs/GEREDE.md`).
- **Bestellungen:** ab Tag 3 will der Krämer etwas, das nachwächst. Wer nicht liefert, verliert nichts.

## Ausbau (`src/game/ausbau.ts`)

Am Lehrlingspult hilft jeden Morgen reihum jemand Bestimmtes aus dem Dorf, der Bericht nennt den Namen, und das Vertrauen wächst um `lehrlingVertrauen`.

19 Stücke am Krämerstand, jedes sieht man danach in der Werkstatt oder im Dorf. Mit 3, 7, 12 und 17 Stücken steigt der Rang der Werkstatt, und der Nebel weicht je eine Stufe. Was alle sehen können, macht dem Dorf Mut (`AUSBAU_THEMA`, `docs/GEREDE.md`); am Stand steht dabei, worüber gerade geredet wird. Neue Stücke bekommen einen eigenen freien Platz in `karte.ts`; nichts, was schon steht, rückt.

## Handgriffe (`src/game/handgriffe.ts`)

Zwölf bleibende Fertigkeiten im Lehrbuch, gezählt über alle Läufe und in jeder Welt gleich (Seb: nur Allgemeinwissen bleibt). Gespeichert unter `letzte-werkstatt:lebenswerk`; ein neu geladener Spielstand zählt nie doppelt. Manche helfen sofort, die übrigen ab der nächsten Welt.

## Messen

`GARTEN=1 npm run lauf -- SAAT` lässt den Prüfläufer gießen, kompostieren, auf Blüten warten, liefern und bauen.
