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
| Pult in der Kapelle | Lehrbuch | Kapelle | 0 |
| Haus | Bewohner: Anliegen, Nachfragen, Übergeben | Dorf | 0 |

## Schnittstelle

- Die Welt legt für jede Station einen `Spot` an (`src/world/karte.ts`). E oder `Game.use()` vor dem Spot ruft `onSpot`, das ruft `app.openStation(id)`.
- Die UI zeigt für jede Station ihren eigenen schmalen Bildschirm neben der Station. Weggehen schließt ihn.
- Die heutige HTML-UI bildet `openStation` noch auf ihre Reiter ab. UI-2 (`docs/codex/UI-2.md`) baut die eigenen Bildschirme in Phaser.

## Stufen

1. **Jetzt:** Stationen als Daten, Krämerstand als eigener Ort im Dorf, `openStation` an allen Orten. Die Werkstatt-Stationen liegen noch zusammen an der Werkstatttür.
2. **Danach (Engine):** die Werkstatt bekommt einen eigenen Innenraum (eigene Karte wie der Nebelpfad, Tür hinein und hinaus) mit Werkbank, Feuerstelle, Regal und Messtisch als einzelnen Orten. Beim Brauen trägt man die gewählten Zutaten von Station zu Station nicht herum: die Werkbank merkt sich den Ansatz, die Feuerstelle stellt die Flamme dafür ein.
3. **Später:** mehr Stationen, die mit den Ringen kommen (z. B. Destille, Mörser, Trockengestell als eigene Orte für die Verarbeitungsschritte), jede mit eigenem Platz in der Werkstatt. Im Koop arbeitet ein Spieler an den Stationen, der andere draußen.

Jede neue Station braucht, wie alles, eine Lösbarkeitsprüfung: was nur an ihr geht, muss im Ring, in dem es gebraucht wird, erreichbar und bezahlbar sein.
