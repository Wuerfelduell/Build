# Auftrag 02: Die Stimmen von Letzthof füllen

Repo `Wuerfelduell/Build`. Zweig: `git fetch origin && git checkout -b codex/02-stimmen origin/claude/project-thread-922mf8`. Pull Request am Ende **in `claude/project-thread-922mf8`** (nicht in `main`).

Lies zuerst `AGENTS.md`, `docs/codex/regeln.md`, `docs/codex/format.md` (Abschnitt Textbausteine, Anlässe, Platzhalter, Stil-Tags) und `docs/codex/01-dorf-fuellen.md` Phase D und „Abwechslung erzwingen“. Das gilt alles auch hier.

## Warum

Man kann jetzt mit jedem Bewohner reden (Gesprächsfenster, `src/game/gespraech.ts`). Die Textbank hat aber nur 117 Bausteine, die meisten Zellen haben einen oder keinen Satz. Im Spiel wiederholt sich darum fast jeder Satz. Du schreibst nur Text, keinen Code.

## Was du schreibst, in dieser Reihenfolge

1. **`greeting`, alle Gefühle.** Der Gruß hängt jetzt am Vertrauen: `anger` (hasst den Meister), `distrust` (misstrauisch), `indifference` (kalt), `hope` (wärmt auf), `gratitude` (vertraut dir), dazu `fear` und `madness` (nachts, Nebel). Pro Gefühl mindestens 40. Kurz bis mittel, gesprochen an der Tür oder auf dem Platz, nicht nur morgens.
2. **`fog_fear`**: nachts, Angst vor Nebel und Dunkel. Mindestens 40 pro Gefühl `fear`, `madness`, `indifference`, dazu je 15 mit `fog`-Filter (`afraid`, `drawn`, `touched`, `denies`, `knows`). Unheimlich, leise, konkret (Fenster, Brunnen, Lampen, Namen, Zählen).
3. **`describe_symptom`, `not_today`, `no_more`**: genau wie in 01 Phase D beschrieben (Rahmen mit Charakter, je Temperament).
4. **`bring_problem`**, dann **`try_item`, `thanks`, `failed`, `side_effect`, `urge`**: je Zelle mindestens 40.
5. **`gossip`** (`{Person}`, `{Geruecht}`): mindestens 40 pro Gefühl `anger`, `distrust`, `indifference`, `greed`, `madness`.
6. **Signatursätze** `content/stimmen/figuren/<slug>.jsonl`: pro Bewohner 6 neue `greeting` (verschiedene Gefühle) und 4 `fog_fear`, in ihrer Stimme (`voice` und `voiceRules` in `content/dorf/bewohner/<slug>.json`).
7. **Zurufe** in `content/dorf/gespraeche.json`, Objekt `_zurufe`: das sind Sprechblasen im Vorbeigehen. Hänge an jede Liste (`kalt`, `lau`, `warm`, `nacht`, `vergessen`) Sätze an, bis jede 40 hat. Höchstens 60 Zeichen, keine Platzhalter, keine Namen. Sätze in Klammern sind Gesten: „(dreht sich weg)“. Ändere sonst nichts in dieser Datei.

## Regeln, die nie brechen

- Deutsch, du, alte Dorfsprache, unheimlich und trocken. Kein Siezen.
- Keine Fakten im Bausteintext außer über Platzhalter (keine Namen, Stoffe, Wirkungen, Orte).
- Jede Zelle abwechslungsreich: Länge, Bild, Satzbau. Keine Varianten desselben Satzes.

## Prüfen

```
node src/dorf/check-cli.ts stimmen
node -e "JSON.parse(require('fs').readFileSync('content/dorf/gespraeche.json','utf8'))"
```

Beides ohne FEHLER, `SIMILAR_TEXT` und `NEAR_DUPLICATE` auf null. Nach jedem grünen Stapel committen (kurze deutsche Nachricht) und pushen. Fertig, wenn 1 bis 7 erledigt sind: Pull Request in `claude/project-thread-922mf8`, mit einer kurzen Zählung pro Anlass.
