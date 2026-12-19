# Auftrag UI-2: grün-schwarz und die Nebelakten-Icons

**Zum Einfügen in Codex:**

> Lies `AGENTS.md`, `docs/codex/UI.md` (den ersten UI-Auftrag), `docs/ICONS.md` und dann `docs/codex/UI-2.md` und arbeite den Auftrag ab. Du arbeitest nur unter `src/ui/` und `index.html`. Arbeite in Schleifen, bis alle Abnahmepunkte grün sind, und frag nicht zwischendurch nach.

---

## Worum es geht

Die Oberfläche aus dem ersten Auftrag steht und funktioniert. Jetzt bekommt sie ihr endgültiges Gesicht: **grün und schwarz** (Seb: „grün schwarz passt ganz gut“) statt Papierbraun und Gold, und sie zeigt überall die Pixel-Icons aus Nebelakten, wo es welche gibt. Spielregeln, Abläufe und die Schnittstelle zu `src/main.ts` und `src/world/` bleiben genau gleich (siehe „Schnittstelle, die bleiben muss“ in `UI.md`, inklusive `toast(text, kind)`, `move`, `use`, `debugAdvance`).

Stimmung: nachts in der Werkstatt, nur eine grüne Glasflamme brennt. Moos, Nebel, Flaschenglas, Phosphor. Dunkel, aber gut lesbar. Kein Neon, kein Hacker-Terminal, keine Matrix-Ästhetik.

## Palette

Lege alle Farben als Variablen in `:root` an und benutze nur sie (keine Hex-Werte verstreut im CSS):

| Variable | Wert (Vorschlag) | Wofür |
|---|---|---|
| `--bg` | `#060907` | Hintergrund hinter allem |
| `--paper` | `#0c120e` | Buch-Panel, Kampfkasten |
| `--surface` | `#121b15` | Karten, Felder |
| `--surface-2` | `#18241c` | Hover, gewählte Karte |
| `--line` | `#24352a` | Linien, Rahmen |
| `--ink` | `#d6e3d4` | Text |
| `--dim` | `#8ea595` | Nebentext (Kontrast auf `--surface` mindestens 4.5:1 prüfen) |
| `--accent` | `#79c785` | Hauptakzent: aktive Reiter, Hauptknöpfe, Überschriften |
| `--accent-strong` | `#a7e3a0` | Fokusrahmen, Hover auf Akzent |
| `--fog` | `#8aa89b` | Nebel, Nebelleiste, Nebelmeldungen |
| `--danger` | `#e0705f` | Gefahr, Rückschlag, widerlegt, Frist läuft ab |
| `--proven` | `#d9c56a` | nur für **bewiesen**, Kodex und Lehrbuch-Seiten (das einzige Gold, damit Bewiesenes heraussticht) |
| `--success` | `#a9d68f` | gestützt, gelungen |

Die Lebensleiste im Kampf: Kreatur `--danger`, du `--accent`. Die Nebelleiste geht von `--fog` nach `--danger` (ab Stufe 7, pulsierend wie bisher, `prefers-reduced-motion` beachten).

Hauptknöpfe (`button.primary`): Hintergrund `--accent`, Text `--bg`. Normale Knöpfe: `--surface` mit `--line`-Rahmen, Hover `--surface-2` und `--accent`-Rahmen. Linierte Notizbuchseiten: Linien in `--line` auf `--paper`, Randlinie links in `--accent` mit geringer Deckkraft.

## Icons

- Benutze **immer** `art(key, fallback, label?)` oder `icon(name)` aus `src/ui/icons.ts`, nie ein eigenes `<img>`. Welche Schlüssel es gibt, steht in `src/ui/icon-map.ts`; was fehlt, steht in `docs/ICONS.md`.
- Pixel-Icons (`.icon.pix`) werden nie umgefärbt, nie weichgezeichnet (`image-rendering: pixelated`) und nur in ganzzahligen Größen gezeigt: 16, 24 (nur Reiter), 32, 48 oder 64 px.
- Hinter jedem Pixel-Icon in Karten liegt ein kleines dunkles Feld (`--bg`, 1 px `--line`, 2 px Innenabstand), damit die Bilder auf allen Flächen gleich wirken.
- SVG-Ersatzzeichen sind einfarbig in `--accent` (in Nebel-Zusammenhängen `--fog`) und gleich groß wie das Pixel-Icon, das sie vertreten.
- **Wo Icons hinkommen** (Schlüssel in Klammern):
  - Werkbank: jede Zutatenkarte (`mat:<id>`, 32 px), jeder Schritt im Gefäß (16 px), Gefäßwahl als Kartenreihe statt Auswahlliste mit `ves:<id>` (32 px), Fläschchen-Leiste (`ui:flask`).
  - Vorrat & Garten: Vorrat-Chips (`mat:`, 16 px), Wegrand und Brunnen (`mat:`, 32 px), Beete mit der gepflanzten Zutat (`mat:`, 48 px, bei leerem Beet `ui:sprout`), Krämer (`ins:<Kanal>`, `ves:<id>`, 32 px).
  - Anliegen: offene Anliegen `ui:hand`, im Archiv erledigt `req:done`, gescheitert und verfallen `req:failed`.
  - Laternen: Füllung mit `ui:flask`, Rahmen mit `ves:<frame>`, Fortschritt mit `ui:lantern` (48 px; nicht brennend: Bild mit 35 % Deckkraft, nicht umfärben).
  - Notizbuch: in jedem Befund die Zutaten als 16-px-Icons vor dem Namen.
  - Kampf: Fläschchen-Knöpfe mit dem Fläschchen-Icon; das Gefäß, in dem es gebraut wurde (`ves:` aus `potion.exp.vessel`), klein daneben.
- Erfinde keine neuen Pixel-Icons und zeichne keine nach. Wo eins fehlt, bleibt das SVG.

## Was sonst

- Lesbarkeit zuerst: Text nie direkt auf Grün, Fließtext nie in `--accent`.
- Die Weltkarte (Phaser) fasst du nicht an. Das HUD liegt darüber: `--bg` mit 85 % Deckkraft, untere Linie `--line`.
- Der Verloren-Bildschirm: Schwarz, langsam einblendend, Titel in `--fog`, nicht rot.
- Die Toasts färben sich nach `data-kind` (info `--ink`, danger `--danger`, win `--proven`, fog `--fog`, voice kursiv `--ink`).

## Abnahme (Schleife, bis alles grün ist)

```
npx tsc --noEmit
npx vitest run
npx vite build
```

Dann ein Rundgang mit Playwright (`npx vite`, `/?seed=PROBE-1&neu`), Screenshots bei 1280×800 und 390×844 von jedem Reiter und vom Kampf:

1. Keine Konsolenfehler, keine 404 für Icons.
2. Automatischer Kontrasttest aller Texte gegen ihren Hintergrund: mindestens 4.5:1 (große Überschriften 3:1).
3. Jede Zutat im Vorrat und auf der Werkbank zeigt ihr Pixel-Icon oder, wenn keins in `icon-map.ts` steht, das SVG. Kein Icon ist verzerrt oder unscharf.
4. Der ganze Ablauf aus `UI.md` (brauen, vergleichen, Theorie, Anliegen, Garten mit `window.spiel.debugAdvance(1200)`, Laterne, Expedition mit Kampf) funktioniert unverändert.
5. Im CSS kommen außerhalb von `:root` keine Hex-Farben mehr vor (`grep -n "#[0-9a-fA-F]\{3,6\}" src/ui/style.css` zeigt nur `:root`).

Zweig `codex/ui-2` von `origin/main` (oder vom PR-1-Zweig, solange PR 1 nicht gemergt ist). Commit nach jedem grünen Stapel, kurze deutsche Nachricht. Am Ende: Screenshots in `docs/codex/ui-2/` und eine Abschlussnotiz, was fehlt.
