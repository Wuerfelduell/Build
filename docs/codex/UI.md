# Auftrag UI: die Oberfläche der letzten Werkstatt

**Zum Einfügen in Codex:**

> Lies `AGENTS.md`, `CONCEPT.md` und dann `docs/codex/UI.md` und arbeite den Auftrag ab. Für diesen Auftrag gilt die Ausnahme in Abschnitt „Was du anfassen darfst“: du schreibst Code unter `src/ui/`. Arbeite in Schleifen, bis alle Abnahmepunkte grün sind, und frag nicht zwischendurch nach.

---

## Worum es geht

Das Spiel läuft schon: Regeln, Magie, Karte, Kampf. Die Oberfläche ist aber nur ein Gerüst aus Template-Strings (`src/ui/app.ts`, `src/ui/kampf.ts`, `src/ui/style.css`). Du baust daraus die echte UI: lesbar, ruhig, unheimlich, mit Tastatur, Maus und Touch bedienbar. Du änderst **keine Spielregeln**. Alles, was die UI tut, läuft über die Funktionen, die unten unter „Datenanbindung“ stehen.

Ton: eine Werkstatt am Rand einer Siedlung im Nebel. Frühe Neuzeit, nass, kalt, Kerzenlicht. Das Notizbuch ist das Herz des Spiels: es soll sich anfühlen wie ein echtes, vollgeschriebenes Heft.

## Was du anfassen darfst

- **Ja:** alles unter `src/ui/`, `index.html`, neue Dateien unter `src/ui/` (Komponenten, CSS, Icons als Inline-SVG).
- **Nur lesen:** `src/game/`, `src/magic/`, `src/combat/`, `src/world/`, `src/dorf/`, `content/`. Wenn dir eine Funktion fehlt, schreib sie nicht dort hinein, sondern notiere sie in `docs/codex/UI-wuensche.md` (was, warum, welche Signatur) und bau eine Übergangslösung in `src/ui/`.
- **Nicht:** `package.json` (keine neuen Abhängigkeiten: kein React, kein Framework, kein CSS-Paket), `tests/`, `src/main.ts` (außer die Schnittstelle unten verlangt es ausdrücklich).
- Plain TypeScript und DOM. Kleine eigene Helfer (`h()`, ein winziger Renderer pro Tab) sind erwünscht.

## Schnittstelle, die bleiben muss

`src/main.ts` erzeugt `new App(g)` und ruft `app.open(tab)`, `app.close()`, `app.isOpen()`, `app.render()`, `app.renderHud()`. Die Welt-Szene (`src/world/`) ruft dieselben Methoden. `lostScreen(g)` wird bei Niederlage aufgerufen, `runFightUi(fight, potions, done)` beim Kampf. Diese Namen und Signaturen bleiben gleich, alles dahinter darfst du neu bauen.

```ts
type Game = {
  s: RunState;            // der ganze Lauf, plain JSON (src/game/run.ts)
  c: GameContent;         // Bewohner, Anliegen, Textbausteine
  known: string[];        // Lehrbuch-Einträge (über alle Läufe)
  where: "werkstatt" | "dorf" | "garten";  // wo der Hüter steht (setzt die Szene)
  save(): void; toast(text: string): void; onJourney(requestId: number): void;
  paused: boolean; newRun(): void;
};
type Tab = "werkbank" | "notizbuch" | "anliegen" | "vorrat" | "laternen" | "lehrbuch" | "protokoll";
```

Nach jeder Aktion, die den Zustand ändert: `g.save()` und neu zeichnen.

## Bildschirme

### 0. Rahmen

- **Kopfleiste (HUD)**, immer sichtbar, eine Zeile: Tag, Uhrzeit + Tageszeit (`clockText(s.time)`, `PHASE_LABEL[phase(s)]`), Wetter, Mond (`moonOf(day(s))`), **Nebelstufe als Leiste 0–10** (ab 7 rot pulsierend), Ring, Münzen, Ort (`g.where`), Pause-Hinweis. Rechts ein Knopf „Bücher“.
- **Buch-Panel** rechts, auf breiten Schirmen 40 % Breite, auf schmalen Schirmen (unter 800 px) als Vollbild-Blatt von unten. Reiter oben mit Tastenkürzel: Werkbank **B**, Notizbuch **N**, Anliegen **Q**, Vorrat & Garten **V**, Laternen **L**, Lehrbuch **K**, Protokoll **P**. **Esc** schließt. **Umschalt+Leertaste** pausiert. WASD, Pfeiltasten, E und Enter gehören der Welt (Bewegung, Benutzen); belege sie nicht.
- **Toasts** unten mittig, höchstens 3 gleichzeitig, 4,5 s, Art nach `LogEntry.kind` gefärbt (danger rot, win gold, fog graugrün, voice kursiv).
- **Hinweis „E: …“** über dem Toast-Bereich: setzt die Szene (`#prompt`), nur gestalten.

### 1. Werkbank

Nur in der Werkstatt benutzbar (`g.where === "werkstatt"`), sonst ein Hinweis „Geh in die Werkstatt, um zu brauen.“ und alles ausgegraut.

- **Zutaten** als Karten: Name, Anzahl (`s.stock`), sichtbare Merkmale (`m.tags` ohne die versteckten: `fogtouched`, `hollow`, `sacred`, `twin`; Bezeichnungen aus `TAG_LABEL`). Klick oder Ziehen legt sie ins Gefäß.
- **Gefäß**: die Schritte in Reihenfolge (die Reihenfolge zählt!), je Schritt Dosis 1–3 Löffel und ab Ring 1 ein Vorgang (`PROCESSES_BY_RING[ring]`, Namen aus `PROCESS_LABEL`). Höchstens `[3, 4, 4, 5][ring]` Schritte. Schritte umsortieren per Ziehen oder Pfeilknöpfen.
- **Gefäßwahl** (`s.vessels`, Namen aus `vesselById(id).name`; Fassungsvermögen nur, wenn `unlocked(g.known, "cap:<id>")`), ab Ring 1 **Flamme** (kalt/klein/groß), Schalter **„nur eine Probe“**.
- **Brauen**: `doBrew(s, { steps, vessel, heat, probe })`. Ergebnis als großes Blatt: `describeObservation(result.fact.obs)`, abgefülltes Fläschchen, Warnung, Rückschlag (rot, mit Text aus dem Ergebnis), Zeichen (`signs`). Kurze Animation (Dampf, Farbe aus den Lesungen: rot/blau, warm/kalt), keine Soundeffekte.
- **Fläschchen**-Leiste: `s.potions`, Name, Form, Wirkung nur, wenn `s.knownEffects` sie enthält (`EFFECTS[id].name`, Stärke `POTENCY_LABEL`), sonst das beobachtete Zeichen.

### 2. Notizbuch

Drei Spalten auf breiten Schirmen (Seiten im Heft), sonst Unterreiter.

- **Befunde** (`s.facts`, neueste zuerst): jede Zeile ein Versuch (Zutaten mit Dosis und Vorgang, Gefäß, Tageszeit, Probe) und die Beobachtung. Filter nach Zutat, Gefäß, Tageszeit, Wirkung. **Zwei Befunde markieren → Vergleich** nebeneinander, Unterschiede hervorgehoben (die alte Version: `App.compare()`).
- **Theorien** (`s.theories`): Status über `theoryStatus(s, t)` als Stempel: *ungeprüft* (grau), *gestützt* (grün), *widerlegt* (rot, durchgestrichen, mit dem Befund, der sie widerlegt), *bewiesen* (gold). Text aus `describeTheory`. **Theorie anlegen** mit einem Satzbaukasten statt eines Formulars: „[Zutat] macht [Kanal] [Richtung]“, „[Achse] und [Achse] löschen sich“, „Bei [Tageszeit] wirkt [Achse] nicht“ usw. Alle Arten stehen in `TheoryInput` (`src/game/run.ts`) und `Theory` (`src/game/knowledge.ts`). Anlegen: `addTheory(s, input)`.
- **Kodex**: bewiesene Gesetze (`s.codex`, Text über `describeLaw`). Knopf „In den Kodex schreiben“ an bewiesenen Theorien: `writeCodex(s, t)`, Antworttext als Toast.
- Leere Zustände: „Noch keine Befunde. Brau etwas.“ usw.

### 3. Anliegen

- Karten je offenem Anliegen (`s.requests` mit `status === "open"`): Bewohner (`villagerOf(c, ar.villager)`: Name, Beruf), Symptom, Frist (`ar.deadline - day(s)` Tage, ab 1 Tag rot), gesagte Zeilen `ar.lines` als Sprechblasen.
- Knöpfe: **Nachfragen** (`askMore(s, c, ar)`), **Aufbrechen** bei Anliegen mit `journey` (Text `Aufbrechen ${journey.nameTo}`, ruft `g.onJourney(ar.id)` und schließt das Panel; deaktiviert, wenn `ar.journeyDone`), **Übergeben** mit Fläschchen-Wahl (`deliver(s, c, ar.id, potionId)`, Antworttext anzeigen).
- Darunter eingeklappt: erledigt, gescheitert, verfallen.

### 4. Vorrat & Garten

- **Wegrand und Brunnen** (`s.sources`): Sammeln nur draußen (`g.where !== "werkstatt"`), `gather(s, id)`.
- **Beete** (`s.beds`): leer → Pflanzen (Auswahl der Zutaten mit `plant`), wachsend → Tage bis zur Ernte, reif → `harvest(s, i)`.
- **Krämer**: Instrumente je Kanal (`INSTRUMENT_FOR`, `buyInstrument`), Gefäße (`VESSELS`, `buyVessel`). Gekauftes abgehakt, zu teures ausgegraut mit Preis.

### 5. Laternen

- Die **Nebelfront** des aktuellen Rings in Sinnesworten (wie bisher in `App.lamps()`: Kanal + Richtung + stark/schwach), nie als Zahl, außer das passende Instrument ist gekauft.
- Brennende Laternen (`s.lamps`): Rahmen, Füllung, Nächte übrig, ob sie letzte Nacht gehalten hat.
- **Laterne anzünden**: Fläschchen + Rahmen wählen, Vorschau über `lampTest(s, potion, frame)` (ohne Garantie formulieren: „Es könnte halten“ / „Es wird nicht halten“), dann `lightLamp(s, potionId, frame)`.
- Fortschritt: „3 brennende Laternen öffnen den nächsten Ring“ als drei Lampensymbole.

### 6. Lehrbuch

`GK_POOL`: bekannte Einträge (`g.known`) als Seiten, unbekannte als leere, verschlossene Seiten mit Hinweis, woher sie kommen (`from`: Anliegen, Laterne, Kodex, Ring, Kampf, Weg). Kurzer Satz oben: „Was in jeder Welt gilt. Es bleibt, wenn alles andere vergessen ist.“

### 7. Protokoll

`s.log`, neueste zuerst, nach Tag gruppiert, gefärbt nach `kind`.

### 8. Kampf (`runFightUi` in `src/ui/kampf.ts`)

Vollbild über der Welt. Logik bleibt in `src/combat/fight.ts`; du baust nur Darstellung und Eingabe. Ablauf pro Runde, wie jetzt:

1. **Wahl**: Zuschlagen (Leertaste), Fläschchen werfen/trinken/auftragen/hinlegen (je nach Form, `potionAction(form)`, Kosten über `canAct`), Zurück auf den Pfad.
2. **Timing-Balken** bei Schlag und Wurf: `makeZone`, Marke läuft `QTE.dur` ms, Druck → `judgeTiming`. Gold = perfekt, Ocker = gut.
3. **Abwehr** je Schlag aus `enemyPlan(f)`: ein Ring schließt sich in `attack.lead` ms um den Kern; **Leertaste = parieren** (knapp, `WINDOW.parry`), **Umschalt = ausweichen** (großzügig, `WINDOW.dodge`), auf Touch zwei große Knöpfe. `judgeDefense` → `enemyResolve`. Schadensart (Polname der Achse, z. B. „Glut“) groß am Ring.
4. `endRound(f)`.

Anzeigen: Lebensleisten, Sammlung als Punkte (max. `KAMPF.apMax`), Zustände (gesalbter Stock, Rauch, Bann, Trankwirkung), die Kreatur über ihre Sinneszeichen (`tells`), die sich im Kampf verändern, Kampfprotokoll (letzte 7 Zeilen). Am Ende Ergebnis und „Weiter“ → `done(f)`.

### 9. Verloren (`lostScreen`)

Schwarz, langsam einblendend: „Letzthof hat dich vergessen.“, ein Satz, wie viele Lehrbuch-Seiten bleiben, Knopf „Neue Welt“ → `g.newRun()`.

## Stil der Platzhalter

- Farben aus `:root` in `style.css` weiterverwenden (dunkles Papier, Gold für Bewiesenes, Rot für Gefahr, Graugrün für Nebel). Schrift: eine Serifenschrift aus dem System (Georgia), keine Webfonts laden.
- Keine Bilder von außen. Icons als kleine Inline-SVGs (Kolben, Laterne, Buch, Auge, Hand), schlicht und einfarbig. Später ersetzt jemand sie durch Pixel-Icons; halte sie deshalb an einer Stelle (`src/ui/icons.ts`).
- Ruhige Animationen (150–250 ms), nichts blinkt außer der Nebelleiste ab Stufe 7. `prefers-reduced-motion` respektieren.
- Fokus sichtbar, alle Knöpfe mit Tastatur erreichbar, Kontrast mindestens 4.5:1.

## Text

Alle Texte im Spiel auf Deutsch, Hüter wird geduzt. Bestehende Texte aus `src/game/` und `content/` nicht umschreiben. Eigene UI-Texte kurz und im Ton: „Noch keine Befunde. Brau etwas.“, nicht „Keine Daten vorhanden“.

## Abnahme (Schleife, bis alles grün ist)

```
npx tsc --noEmit
npx vitest run
npx vite build
```

Und ein Rundgang im Browser (`npx vite`, dann `/?seed=PROBE-1&neu`), mit Playwright oder von Hand:

1. Start ohne Konsolenfehler. Werkstatt betreten (E an der Tür), drei verschiedene Versuche brauen, die Ergebnisse stehen im Notizbuch.
2. Zwei Befunde vergleichen. Eine Theorie anlegen, ihr Status ändert sich nach einem passenden Versuch.
3. Anliegen: Nachfragen, Fläschchen übergeben (Antwort erscheint).
4. Garten: pflanzen; Zeit vorspulen mit `window.spiel.s.time += 600` in der Konsole, ernten.
5. Laterne anzünden, Nacht abwarten (Zeit vorspulen), Laternen-Reiter zeigt das Ergebnis.
6. Ein Anliegen mit Weg: Aufbrechen, neben den Pfad treten, Kampf mit Timing-Balken und Abwehr-Ring bis zum Ende spielen.
7. Fenster auf 390×844 verkleinern: alles bedienbar.

Commit nach jedem grünen Stapel (kurze deutsche Nachricht), Zweig `codex/ui` von `origin/main`. Am Ende: was gebaut ist, was fehlt, und die Wünsche aus `docs/codex/UI-wuensche.md` in deiner Abschlussnotiz.
