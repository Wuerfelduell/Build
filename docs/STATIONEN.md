# Stationen: Arbeit an Orten in der Welt

Seb (2026-12-19): „für die Werkbank brauchen wir später Orte mit Feldern, nicht alles im Notebook, sondern tatsächliche Orte in der Welt.“

Gebraut, gepflanzt, gesammelt und gekauft wird an **Stationen**, zu denen man hinläuft. Bücher trägt man bei sich, Stationen nicht.

## Daten

`src/game/stationen.ts` (ohne Phaser, ohne DOM) listet die Stationen: `id`, `name`, `screen` (welchen Bildschirm die UI öffnet), `where` (Werkstatt oder Dorf), `fromRing` (ab welchem Ring nutzbar), `hint`.

| Station | Bildschirm | Ort | ab Ring |
|---|---|---|---|
| Werkbank | brauen: Zutaten, Gefäß, Schritte, brauen | Werkstatt | 0 |
| Feuerstelle | Flamme für das nächste Gebräu | Werkstatt | 1 |
| Regal | Vorrat und Fläschchen | Werkstatt | 0 |
| Messtisch | Instrumente, genaue Werte | Werkstatt | 0 |
| Beet | säen, ernten (ein Beet pro Station) | Garten | 0 |
| Brunnen und Wegrand | sammeln | Dorf | 0 |
| Krämerstand | Gefäße und Instrumente kaufen | Dorf, östlich vom Platz | 0 |
| Laternenpfahl | Laterne anzünden (einer pro Pfahl) | Nebelrand | 0 |
| Mörser, Feuerschale, Einweichbottich | mahlen, verbrennen, einweichen (verarbeiten.ts) | Werkstatt | 1 |
| Braukessel | ein Rezept aus dem Rezeptbuch in bis zu 4 Portionen auf einmal (rezepte.ts) | Werkstatt, Raummitte | 1 |
| Destille, Eiskiste | destillieren, gefrieren | Werkstatt | 2 |
| Grabkiste, Mondfenster | vergraben (fertig am nächsten Morgen), Mondlicht (nur nachts) | Werkstatt | 3 |
| Komposthaufen | Überschuss zu Erde machen (GARTEN.md) | Garten, nach dem Ausbau | 0 |
| Reiferegal | Fläschchen nebeneinander reifen lassen (KUNST.md) | Werkstatt | 1 |
| Mischkelch | Meisterstücke, ab Ring 2 zwei Fläschchen vereinen (KUNST.md) | Werkstatt | 1 |
| Trockengestell | Nebelblüten | Werkstatt, ab der ersten Ernte | 0 |
| Lehrlingspult | Aufgabe für den Morgen | Werkstatt, nach dem Ausbau | 0 |
| Pult in der Kapelle | Lehrbuch | Kapelle | 0 |
| Haus | Bewohner: Anliegen, Nachfragen, Übergeben | Dorf | 0 |

## Schnittstelle

- Die Welt legt für jede Station einen `Spot` an (`src/world/karte.ts`). E oder `Game.use()` vor dem Spot ruft `onSpot`, das ruft `app.openStation(id)`.
- Die UI zeigt für jede Station nur ihren eigenen Bildschirm, ohne Reiter zu anderen (`App.openStation`, `STATION_SCREEN`). `App.open` öffnet nur die vier Bücher (Notizbuch, Anliegen, Inventar, Protokoll). Mehr als 2,5 Felder weg schließt den Bildschirm (`App.leftStation`).
- Die heutige HTML-UI macht das schon so. UI-2 (`docs/codex/UI-2.md`) baut die eigenen Bildschirme in Phaser.

## Stufen

1. **Erledigt:** Stationen als Daten, Krämerstand als eigener Ort im Dorf, `openStation` an allen Orten.
2. **Erledigt (Innenraum):** die Werkstatt hat einen eigenen Innenraum (eigene Karte wie der Nebelpfad, Tür hinein und hinaus) mit Werkbank, Feuerstelle, Regal und Messtisch als einzelnen Orten. Beim Brauen trägt man die gewählten Zutaten von Station zu Station nicht herum: die Werkbank merkt sich den Ansatz, die Feuerstelle stellt die Flamme dafür ein.
3. **Erledigt (Verarbeitung):** jede Verarbeitung hat ihre Station; verarbeitete Zutaten liegen im Inventar und sind an der Werkbank eigene Schritte. Lösbarkeit: dieselben Ringe wie der Versuchsraum der Magie, Vergrabenes zählt für ein Anliegen nur, wenn die Frist mindestens einen Tag ist.
4. **Erledigt (Rezepte):** ein gelungenes Fläschchen lässt sich an der Werkbank ins Rezeptbuch schreiben („Ins Rezeptbuch“). Die Werkbank legt ein Rezept mit einem Klick wieder auf (Schritte, Gefäß, Flamme). Der Braukessel braut ein Rezept in mehreren Portionen; ein Rückschlag verdirbt den ganzen Ansatz. Das Buch merkt sich Tageszeit, Wetter und Mond vom ersten Mal und warnt, wenn es heute anders ist, denn dann kann es anders ausgehen. An jeder Verarbeitungsstation steht „Für Rezepte“: ein Knopf verarbeitet genau, was ein Rezept für die am Kessel eingestellten Portionen noch braucht; der Kessel sagt, an welcher Station etwas fehlt. Zahlen: `BALANCE.kettle`.
5. **Später:** mehr Stationen, die mit den Ringen kommen (z. B. Destille, Mörser, Trockengestell als eigene Orte für die Verarbeitungsschritte), jede mit eigenem Platz in der Werkstatt. Im Koop arbeitet ein Spieler an den Stationen, der andere draußen.

Prüfung (`src/game/handwerk-pruefung.ts`, `npm run loesbar`, `tests/handwerk.test.ts`): jede Verarbeitung, die der Versuchsraum eines Rings kennt, hat in diesem Ring ihre Station; jedes Anliegen ist in jedem Wetter lösbar (das Wetter wird jeden Morgen neu gewürfelt, ein Anliegen darf nicht an einer Regenwoche scheitern).

Jede neue Station braucht, wie alles, eine Lösbarkeitsprüfung: was nur an ihr geht, muss im Ring, in dem es gebraucht wird, erreichbar und bezahlbar sein.
