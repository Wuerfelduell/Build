# Icons

Seb (2026-12-19): Icons aus Nebelakten übernehmen, wo sie passen; Gebiete, Kacheln und Umgebungen werden neu gemacht und sehen anders aus.

## Wie es gebaut ist

- Die Bilder liegen in `public/icons/nebelakten/` (32×32 Pixel, einige 16×16). Woher jedes Bild stammt, steht in `public/icons/nebelakten/HERKUNFT.md`.
- `src/ui/icon-map.ts` listet die vorhandenen Schlüssel. `art(key, fallback)` und `icon(name)` in `src/ui/icons.ts` nehmen das Pixelbild, wenn es eins gibt, sonst das SVG-Zeichen.
- Schlüssel: `mat:<Material-ID>`, `ves:<Gefäß-ID>`, `ins:<Kanal>`, `ui:<Zeichen>`, `req:<Zustand>`.
- Neues Icon: PNG nach `public/icons/nebelakten/<schlüssel mit _ statt :>.png`, Schlüssel in `icon-map.ts` eintragen, Herkunft in `HERKUNFT.md`.

## Stand

| Bereich | Vorhanden | Fehlt (SVG-Ersatz) |
|---|---|---|
| Zutaten | 37 von 60 | Aschenmoos, Reifbeere, Grabkreide, Talg, Bilsenkraut, Bienenwachs, Flussschlamm, Brennnessel, Hagebutte, Holunder, Spinnweb, Kreide, Kalk, Weidenrinde, Eichengalle, Tollkirsche, Zinnober, Rost, Lehm, Milchzahn, Taubenei, Glimmer, Bleikugel |
| Gefäße | Tonschale, Glaskolben, Kupferkessel, Silberschale | Eisentopf, Knochenbecher, Zinnkrug, Steinschale, Bernsteinphiole |
| Instrumente | Rauchglas, Stimmgabel, Riechsalz, Waage, Senklot, Schattenuhr | Instrument für Licht (GLOW), Quecksilberthermometer (HEAT) |
| Reiter und Knöpfe | Werkbank (Fläschchen), Notizbuch, Anliegen (Auftrag), Vorrat (Kelle), Laternen, Protokoll | Lehrbuch (Auge), Schloss, Schild |
| Anliegen | erledigt, gescheitert | offen mit Frist |
| Gar nicht vorhanden | | Schadensarten (ein Zeichen je Achsenpol, also pro Archetyp zwei), Wirkungen (17), Formen (Tinktur, Pulver, Salbe, Rauch, Bannding), Zustände im Kampf (gesalbt, Rauch, Bann, Trank wirkt), Nebelstufe, Wetter, Mond |

Bewusst nicht übernommen: Kreaturen aus dem Nebelakten-Bestiarium und alle Szenen- und Kachelbilder (Gebiete sollen neu aussehen). Einige Zuordnungen sind Näherungen (Brunnenwasser = Rostwasser-Flasche, Sole = Salzwasser, Wermut = Kräuterbündel); bessere Bilder ersetzen sie einfach.
