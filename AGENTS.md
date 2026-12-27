# Hinweise für Coding-Agenten (Codex)

Dieses Repo ist „The Last Workshop“: eine Werkstatt in einer Siedlung im Nebel, mit Magie, deren Gesetze jede Welt neu erzeugt (`CONCEPT.md`).

## Was du hier tust, wenn ein Auftrag aus `docs/codex/` kommt

Du schreibst **Inhalt**, keinen Code:

- Bewohner: `content/dorf/bewohner/<slug>.json`, eine Datei pro Person
- Anliegen: `content/anliegen/<domain>.json`
- Textbausteine: `content/stimmen/<occasion>/<feeling>.jsonl`, ein Baustein pro Zeile
- Signatursätze: `content/stimmen/figuren/<slug>.jsonl`

Lies vor jedem Auftrag `docs/codex/regeln.md` und `docs/codex/format.md`.

## Vor jedem Auftrag

1. `git fetch origin` und Zweig frisch von `origin/main` (`git checkout -b codex/<auftrag> origin/main`), oder auf dem bestehenden Zweig weitermachen.
2. `docs/codex/regeln.md` ganz lesen.
3. Die vorhandenen Beispiele in `content/` als Maßstab lesen.

## Was du nicht anfasst

- Nichts unter `src/`, `tests/`, keine `package.json`, keine Dateien außerhalb von `content/` und `docs/codex/`. Wenn das Format nicht reicht, schreib es in deine Abschlussnotiz.

## Prüfen, bis alles grün ist

```
node src/dorf/check-cli.ts           # alles, oder: bewohner | anliegen | stimmen
node src/dorf/check-cli.ts stimmen --target 100
```

Exit-Code 1, solange es FEHLER gibt. Nichts installieren, Node 22 reicht. Arbeite in Stapeln: schreiben, prüfen, Fehler beheben, committen.

## Git

- Eigener Zweig `codex/<auftrag>`, nie `main`.
- Nach jedem grünen Stapel committen (kurze deutsche Nachricht) und pushen.
- Wenn Commit oder Push in deiner Umgebung nicht gehen, arbeite weiter und lass die Dateien liegen.
- Kein Force-Push, kein Rebase fremder Commits.
