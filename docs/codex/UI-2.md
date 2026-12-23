# Auftrag UI-2: die ganze Oberfläche in Phaser, im Nebelakten-Stil, grün-schwarz

**Zum Einfügen in Codex:**

> Lies `AGENTS.md`, `docs/codex/UI.md` (den ersten UI-Auftrag, dort stehen Abläufe und Schnittstelle), `docs/ICONS.md`, `docs/STATIONEN.md` und dann `docs/codex/UI-2.md` und arbeite den Auftrag ab. Du arbeitest unter `src/ui/`, `src/world/` (nur die Teile, die hier genannt sind), `index.html` und `public/ui/`. Spielregeln unter `src/game/`, `src/magic/`, `src/combat/` fasst du nicht an. Arbeite in Schleifen, bis alle Abnahmepunkte grün sind, und frag nicht zwischendurch nach.

---

## Worum es geht

Die Oberfläche aus dem ersten Auftrag ist HTML über der Phaser-Welt. Seb hat entschieden: **alles wird Phaser**. Jedes Menü, jede Leiste, der Kampf, das Notizbuch und das Lehrbuch werden in Phaser gezeichnet, im Stil von Nebelakten (Pixelrahmen, Pixelschrift), aber **grün-schwarz** statt Messing und Papier. Am Ende gibt es kein HTML mehr außer dem Phaser-Canvas (eine Ausnahme: Texteingabe, siehe unten).

Spielregeln und Abläufe bleiben genau, wie sie sind. Alles, was der Spieler heute in der HTML-UI tun kann, muss er danach in der Phaser-UI genauso tun können (Liste in `UI.md`).

Stimmung: nachts in der Werkstatt, nur eine grüne Glasflamme brennt. Moos, Nebel, Flaschenglas, Phosphor. Dunkel, aber gut lesbar. Kein Neon, kein Hacker-Terminal.

## Was schon da ist (nicht neu machen)

- **Pixelschrift**: `public/fonts/pixelify-sans/` (Pixelify Sans, SIL Open Font License 1.1, Lizenz in `OFL.txt`, die Datei bleibt dabei liegen). Aus Nebelakten übernommen. Lade sie über `pixelify-sans.css` in `index.html` und warte vor dem ersten Text auf `document.fonts.load('16px "Pixelify Sans"')`, sonst zeichnet Phaser mit der Ersatzschrift.
- **Rahmen und UI-Bögen aus Nebelakten**: Originale in `public/ui/nebelakten/`, schon grün-schwarz umgefärbt in `public/ui/letzthof/` (gleiche Namen). Benutze nur `public/ui/letzthof/`. Umgefärbt wurde mit `tools/art/umfaerben.py` (Farbrollen: Füllung wird dunkel, Messing wird Moosgrün, Nachtblau wird grünlich-schwarz). Eine Vorschau mit Schrift zeigt `docs/codex/ui-2-vorschau.png`. Wenn dir eine Farbe nicht passt, ändere dort die Rampe und lass das Skript neu laufen, statt Bilder von Hand zu bearbeiten.
- **Icons**: `art(key, …)` und `icon(name)` in `src/ui/icons.ts` liefern heute DOM-Elemente. Baue daneben eine Phaser-Fassung (z. B. `pixelKey(key): string | null` für die Textur und ein Ersatz-Icon als Phaser-Grafik), mit derselben Liste `src/ui/icon-map.ts`. Pixel-Icons nie umfärben (die liegen in `public/icons/nebelakten/` und bleiben farbig).
- **Vorbild-CSS**: `docs/codex/nebelakten-style.css` ist Nebelaktens `src/style.css`. Dort siehst du, welcher Rahmen wofür gedacht ist und wie groß die Ränder sind (in Nebelakten ist 1em = 8 Spielpixel). Übertrage die Maße, nicht das CSS.

### Rahmen (9-Slice mit `this.add.nineslice`)

| Bild in `public/ui/letzthof/` | Ausschnitt (x, y, b, h) | Rand | Wofür |
|---|---|---|---|
| `07_01_dialogue_frame.png` | 0, 0, 48, 48 | 9 | Gespräche, Meldungen, Toasts |
| `14_05_quest_log_frame.png` | 0, 0, 48, 48 | 12 | gewähltes Anliegen, gewählte Karte |
| `battle_menu.png` | 0, 0, 48, 48 | 16 | Kampfmenü, Auswahlmenüs; Zeiger bei 80, 0, 8, 8 |
| `A_10_shop.png` | 0, 0, 48, 48 | 16 | Krämer; Fächer 0,64 / gewählt 24,64 / gesperrt 96,64 (je 20×20) |
| `G_03_loot_ui.png` | 96, 0, 48, 48 | 16 | Ergebnis-Fenster (Gebräu fertig, Kampf gewonnen) |
| `AE_zeitung.png` | 0, 0, 48, 48 | 16 | Buchseite: Notizbuch, Lehrbuch, Protokoll |
| `spielstand_rahmen.png` | 0, 0, 48, 48 | 8 | HUD-Kästen, Pausemenü, Seitenleisten |
| `AE_regler.png` | Schiene 0,0,48,16 / Füllung 48,0,48,16 / Knopf 96,0,16,16 | 8 | Nebelleiste, Lebensleisten, Fortschritt |
| `laden_rahmen.png` | 0, 0, 48, 48 | 8 | Ladebildschirm und Verloren-Bildschirm |
| `BP_korruption_rahmen.png` | 0, 0, 48, 48 | 16 | widerlegte oder gefährliche Dinge |
| `battle_hud.png`, `battle_result.png`, `damage_font.png` | wie in Nebelakten (`src/world/assets.js`, `UI_SHEETS`) | | Kampfleiste, Kampfergebnis, Schadenszahlen |

Schneide die Ausschnitte beim Laden in eigene Texturen (Phaser: `textures.addSpriteSheet` oder einen Frame per `texture.add`) und benutze sie für `nineslice`. Skaliere immer ganzzahlig.

## Aufbau

- **Eine UI-Szene** `UiSzene` liegt über `WeltSzene` (eigene Phaser-Szene, `scene.launch`, nimmt die Kamera nicht mit). Die Welt bleibt, wie sie ist.
- **Pixelmaßstab**: Die UI rechnet in Spielpixeln mit einem ganzzahligen Faktor `k` (2 auf dem Laptop, 1 bis 3 je nach Fenstergröße; kleinster Wert, bei dem 480×270 Spielpixel ins Fenster passen, mindestens 1). Alle Positionen und Größen sind Vielfache von `k`, damit die Rahmen scharf bleiben. Text: Pixelify Sans in 8, 12 oder 16 Spielpixeln mal `k`, `resolution` passend, kein Weichzeichnen.
- **Kleine Bausteine** in `src/ui/phaser/` statt einer großen Datei: `Rahmen` (nineslice + Inhalt), `Knopf` (Rahmen, Text, Icon, Fokus, gesperrt), `Liste` (scrollbar mit Mausrad, Ziehen und Steuerkreuz, mit Maske), `Karte`, `Leiste` (Regler-Bilder), `Reiter`, `Textfeld`, `Toast`. Jeder Baustein kann Maus, Touch, Tastatur und Gamepad (Fokus wandert mit Pfeiltasten oder Steuerkreuz, E/Enter wählt, Esc/Q zurück, so wie `MenuFocus.js` in Nebelakten).
- **Texteingabe**: Phaser hat kein Eingabefeld. Baue ein eigenes `Textfeld`, das Tastendrücke liest (Buchstaben, Umlaute, Leertaste, Rücktaste, Pfeile, Enter). Nur auf Touch-Geräten darfst du für die Bildschirmtastatur ein unsichtbares `<input>` kurz fokussieren und seinen Wert ins Phaser-Feld spiegeln. Das ist die einzige erlaubte HTML-Ausnahme.
- **Schnittstelle**: `src/main.ts` und `src/world/index.ts` sprechen heute mit `App` (`open(tab)`, `close()`, `isOpen()`, `render()`, `renderHud()`, `toast` über `Game.toast`, `lostScreen`). Die neue UI erfüllt dieselbe Schnittstelle, plus `openStation(station)` aus `docs/STATIONEN.md`. `Game.toast(text, kind)`, `move`, `use`, `debugAdvance` bleiben, wie sie sind (Playwright-Tests nutzen sie). Passe `src/world/index.ts` nur so weit an, dass `onSpot` die neuen Aufrufe benutzt.
- **Zum Schluss** löschst du die HTML-UI (`app.ts` DOM-Teile, `buecher.ts`, `dom.ts`, `kampf.ts`, `notizbuch.ts`, `views.ts`, `weltbedienung.ts`, `werkbank.ts`, `style.css` bis auf das, was Canvas und Schrift brauchen). Was an reiner Logik darin steckt (z. B. Filter im Notizbuch, Auswahl der Fläschchen), ziehst du vorher in kleine Funktionen ohne DOM um, damit die Phaser-Fassung sie nutzt.

## Orte statt Menüs (wichtig, Seb: „nicht alles im Notebook, sondern tatsächliche Orte in der Welt“)

Gebraut, gepflanzt und gekauft wird an **Stationen in der Welt**, zu denen man hinläuft. Die Liste und welche Station welchen Bildschirm öffnet, steht in `docs/STATIONEN.md`. Für dich heißt das:

- **Stationsbildschirme sind an ihren Ort gebunden** (Seb: „die UI von der Werkbank soll vom Beet aus natürlich nicht erreichbar sein“). Am Beet gibt es nur dieses eine Beet, ohne Reiter und ohne Weg zur Werkbank oder zu einem anderen Bildschirm. Die Engine macht das schon so: `App.openStation(id, ort)` öffnet den Bildschirm der Station, `App.open(tab)` öffnet nur Bücher und weigert sich bei Stationsbildschirmen, `App.leftStation(feld)` schließt den Bildschirm, sobald die Figur mehr als 2,5 Felder weg ist. Behalte genau dieses Verhalten bei.
- Welche Station welchen Bildschirm hat, steht in `STATION_SCREEN` in `src/ui/app.ts` (Werkbank: brauen; Feuerstelle: Flamme; Regal: Inventar; Messtisch: Instrumente; Beet: nur dieses Beet; Brunnen: sammeln; Krämerstand: kaufen; Laternenpfahl: Laternen; Pult in der Kapelle: Lehrbuch; Haus: Anliegen).
- Stationsbildschirme sind **schmal und neben der Station**: ein Rahmen, der einen Teil des Bilds bedeckt (rechts oder unten, je nach Platz), die Welt bleibt sichtbar und die Figur steht davor.
- Was man **mit sich trägt**, sind die vier Bücher, überall zu öffnen, auch unterwegs: **Notizbuch** (N: Befunde, Vergleich, Theorien), **Anliegen** (Q: Liste mit Nachfragen und Übergeben), **Inventar** (I oder V: Zutaten, Fläschchen, Saatgut, Gefäße, Instrumente, Münzen; nur ansehen) und **Protokoll** (P). Öffnen mit den Tasten und über einen kleinen Buch-Knopf im HUD. Die alten Tasten B, L und K für Werkbank, Laternen und Lehrbuch gibt es nicht mehr.
- Im Kampf gibt es keine Bücher.

## Palette

Dieselben Farben wie bisher, jetzt als Konstanten in `src/ui/phaser/farben.ts` (Zahlen für Phaser und Strings für Text). Keine Farbwerte verstreut im Code.

| Name | Wert | Wofür |
|---|---|---|
| `bg` | `#060907` | Hintergrund hinter allem |
| `paper` | `#0c120e` | Buchseite, Kampfkasten |
| `surface` | `#121b15` | Karten, Felder |
| `surface2` | `#18241c` | Hover, gewählte Karte |
| `line` | `#24352a` | Linien |
| `ink` | `#d6e3d4` | Text |
| `dim` | `#8ea595` | Nebentext |
| `accent` | `#79c785` | aktive Reiter, Hauptknöpfe, Überschriften |
| `accentStrong` | `#a7e3a0` | Fokus, Hover auf Akzent |
| `fog` | `#8aa89b` | Nebel, Nebelleiste, Nebelmeldungen |
| `danger` | `#e0705f` | Gefahr, widerlegt, Frist läuft ab |
| `proven` | `#d9c56a` | nur **bewiesen**, Kodex, Lehrbuch (das einzige Gold) |
| `success` | `#a9d68f` | gestützt, gelungen |

Lebensleiste im Kampf: Kreatur `danger`, du `accent`. Nebelleiste von `fog` nach `danger` (ab Stufe 7 pulsierend; wenn das System weniger Bewegung wünscht, nicht pulsieren). Toasts nach `kind`: info `ink`, danger `danger`, win `proven`, fog `fog`, voice kursiv `ink` (Pixelify hat keine Kursive: stattdessen `dim`-Anführungszeichen und eingerückt).

## Icons

- Pixel-Icons (`public/icons/nebelakten/`) nie umfärben, nur ganzzahlig skalieren (16, 24, 32, 48, 64 Bildschirmpixel bei `k` = 2 heißt 8, 12, 16, 24, 32 Spielpixel).
- Hinter jedem Pixel-Icon in Karten liegt ein dunkles Feld (`bg`, 1 Spielpixel `line`).
- Wo kein Pixel-Icon in `icon-map.ts` steht, zeichnest du ein einfaches Ersatzzeichen in `accent` (in Nebel-Zusammenhängen `fog`), gleich groß.
- Wo Icons hinkommen: wie im ersten UI-2-Entwurf (Werkbank: jede Zutatenkarte `mat:<id>`, jeder Schritt, Gefäßwahl als Kartenreihe `ves:<id>`; Vorrat-Chips; Beete mit der gepflanzten Zutat, leer `ui:sprout`; Krämer `ins:<Kanal>`, `ves:<id>`; Anliegen `ui:hand`, `req:done`, `req:failed`; Laterne `ui:lantern`, nicht brennend mit 35 % Deckkraft; Notizbuch: Zutaten als kleine Icons vor dem Namen; Kampf: Fläschchen-Knöpfe mit Fläschchen und Gefäß).
- Erfinde keine Pixel-Icons und zeichne keine nach.

## Was sonst

- Lesbarkeit zuerst: Text nie direkt auf `accent`-Flächen außer bei Hauptknöpfen (dort Text in `bg`), Fließtext nie in `accent`.
- HUD: oben eine schmale Leiste im `spielstand_rahmen` (Tag, Uhrzeit, Wetter, Mond, Nebel, Ring, Münzen, Ort), unten das Steuerkreuz auf Touch-Geräten (heute `weltbedienung.ts`, jetzt in Phaser, ruft weiter `Game.move` und `Game.use`).
- Hinweis an Stationen: Steht die Figur vor einer Station, erscheint über ihr ein kleiner Rahmen mit dem Namen und der Taste (heute `#prompt` in HTML).
- Kampf: Nebelaktens Kampfaufbau (Menü links unten im `battle_menu`-Rahmen, Leisten aus `battle_hud`, Schadenszahlen aus `damage_font`, Ergebnis im `battle_result`-Fenster), Abläufe wie heute in `src/ui/kampf.ts` (Zeitfenster, Parieren, Fläschchen werfen, fliehen). `runFightUi(f, potions, done)` behält seine Signatur. Zusätzlich zeigt der Kampf die Ankündigung (`intentOf(f)`, bei `schwer` in `danger`), die Zustände (`statusList(f)`: Wesen und du, inkl. Gestalt x/y und Echos) und die Merkmale über `fightTells(f)` (nicht `tells`), siehe `docs/KAMPF.md`. Bosse (`creature.boss`) bekommen einen Namen in `proven`.
- Verloren-Bildschirm: schwarz, langsam eingeblendet, `laden_rahmen`, Titel in `fog`, nicht rot.
- Pause: Esc öffnet ein Pausemenü (Weiter, Neue Welt, Steuerung), wie in Nebelakten.

## Abnahme (Schleife, bis alles grün ist)

```
npx tsc --noEmit
npx vitest run
npx vite build
```

Dann ein Rundgang mit Playwright (`npx vite`, `/?seed=PROBE-1&neu`, gesteuert über `window.spiel.move/use/debugAdvance` und Tastatur), Screenshots bei 1280×800 und 390×844 von jeder Station, jedem Buch, dem Kampf und dem Verloren-Bildschirm:

1. Keine Konsolenfehler, keine 404.
2. Im DOM gibt es außer dem Canvas (und auf Touch-Geräten dem kurz genutzten Eingabefeld) keine sichtbaren Elemente: `document.querySelectorAll('body *:not(canvas):not(script)')` sichtbar = 0, abgesehen von den Phaser-Containern.
3. Alle Rahmen sind scharf: Positionen und Größen sind Vielfache von `k`, kein Rahmen ist gestaucht oder unscharf (Pixelvergleich eines Rahmenausschnitts mit der Vorlage).
4. Text ist Pixelify Sans (Prüfung: `document.fonts.check('16px "Pixelify Sans"')` ist wahr, bevor der erste Text gezeichnet wird) und hat überall mindestens 4.5:1 Kontrast zum Untergrund.
5. Der ganze Ablauf aus `UI.md` funktioniert unverändert, jetzt über Stationen: in die Werkstatt gehen und an der Werkbank brauen (Flamme ab Ring 1 an der Feuerstelle), im Notizbuch vergleichen und eine Theorie anpinnen (mit eigenem Notiztext über das Phaser-Textfeld), Anliegen beim Bewohner nachfragen und übergeben, am Beet pflanzen und mit `debugAdvance(1200)` ernten, Laterne anzünden, Expedition mit Kampf, Fläschchen im Kampf werfen.
6. Alles ist mit Tastatur allein und mit Touch allein bedienbar (Rundgang je einmal nur mit Tasten, einmal nur mit Klicks bzw. Tippen).
7. Die HTML-UI-Dateien sind gelöscht, nichts importiert sie mehr.
8. An jeder Station ist nur ihr eigener Bildschirm erreichbar (am Beet keine Werkbank, kein Laden, keine Reiter), und Weggehen schließt ihn. Das Inventar geht überall auf.

Zweig `codex/ui-2` vom PR-1-Zweig `claude/project-thread-hf0vqz`. Commit nach jedem grünen Stapel, kurze deutsche Nachricht. Am Ende: Screenshots in `docs/codex/ui-2/` und eine Abschlussnotiz (was fehlt, welche Engine-Wünsche du hast) in `docs/codex/UI-2-wuensche.md`.
