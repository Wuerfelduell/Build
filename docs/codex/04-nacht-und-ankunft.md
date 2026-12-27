# Auftrag 04: Nachtzeichen, Ankunft und die restlichen Stimmen

Repo `Wuerfelduell/Build`. Zweig: `git fetch origin && git checkout -b codex/04-nacht origin/claude/project-thread-922mf8`. Pull Request am Ende **in `claude/project-thread-922mf8`**.

Lies zuerst `AGENTS.md`, `docs/codex/regeln.md`, `docs/codex/format.md`, `docs/codex/02-stimmen.md` (dieselben Regeln gelten), alle Dateien in `content/dorf/bewohner/` und `content/dorf/gespraeche.json`.

## 1. Nachtzeichen-Varianten (`content/dorf/gespraeche.json`, Objekt `_nachtzeichen`)

Jede Nacht zeigt das Dorf mit einem Satz auf ein Geheimnis, das der Spieler noch nicht kennt (`src/game/gespraech.ts`, `nachtZeichen`). Pro Geheimnis gibt es bisher einen Satz. Mach aus jedem Wert eine **Liste mit 5 Sätzen**: den vorhandenen zuerst, dann 4 neue.

- Jeder Satz zeigt auf **Person, Ort oder Stunde** aus der Routine (`routine` in der Bewohnerdatei, vor allem der Schritt mit `reveals`), damit der Spieler weiß, wo und wann er hinsehen muss.
- Er verrät das Geheimnis **nicht**. Er macht neugierig und unheimlich: ein Geräusch, ein Licht, ein Geruch, ein Schatten, etwas, das nicht stimmt.
- Höchstens 220 Zeichen, kein Platzhalter, du-Form, Präsens.
- `_info` bleibt ein String. Ändere sonst nichts in der Datei.

## 2. Leere Zellen der Textbank

`node src/dorf/check-cli.ts stimmen` zeigt die dünnsten Zellen. Fülle zuerst alle Zellen von `arrival` (Neuankömmling aus dem Nebel, wichtig: Siedler ziehen ein), dann `complain`, `journey_back`, `farewell`, `pay`, `refuse_pay`, `side_effect`, `hint` (mit `{Hinweis}`, Haltungen `sure`/`unsure`), `directions` (mit `{ZumZiel}`), bis jede Zelle mindestens 40 hat (Stufe 1 aus `01-dorf-fuellen.md`).

## 3. Signatursätze für die Siedler

Pro Siedler (`tier: settler`) in `content/stimmen/figuren/<slug>.jsonl` 5 `arrival`-Sätze in ihrer Stimme.

## Prüfen

```
node src/dorf/check-cli.ts stimmen
node -e "JSON.parse(require('fs').readFileSync('content/dorf/gespraeche.json','utf8'))"
```

Ohne FEHLER, `SIMILAR_TEXT` und `NEAR_DUPLICATE` auf null. Nach jedem grünen Stapel committen und pushen. Fertig: Pull Request in `claude/project-thread-922mf8` mit Zählung.
