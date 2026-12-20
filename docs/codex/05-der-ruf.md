# Auftrag 05: Der Ruf, Bezahlen und Klagen

Repo `Wuerfelduell/Build`. Zweig: `git fetch origin && git checkout -b codex/05-ruf origin/claude/project-thread-922mf8`. Pull Request am Ende **in `claude/project-thread-922mf8`**.

Lies zuerst `AGENTS.md`, `docs/codex/regeln.md`, `docs/codex/format.md`, `docs/codex/02-stimmen.md` (dieselben Regeln gelten), alle Dateien in `content/dorf/bewohner/` und `content/dorf/gespraeche.json`.

## Worum es geht

Neu im Spiel (`src/game/gespraech.ts`, `nachtRuf`): Steht der Nebel hoch, ruft das Vergessene nachts manchmal eine Person aus dem Schlaf. Sie geht barfuß, mit offenen Augen, zu einer Laterne am Nebelrand. Weckt der Spieler sie vor der Dämmerung, hört er, was sie beim Aufwachen sagt. Kommt keiner, hat sie am Morgen ein Stück von ihm vergessen (sie behandelt ihn kühler, fremder). `{name}` ist der Vorname. Die bisherigen Sätze stehen in `gespraeche.json` unter `_ruf`.

## 1. Allgemeine Sätze (`_ruf`)

- `beginn`: auf **20** Sätze ergänzen (die 5 vorhandenen bleiben vorne). Was der Spieler nachts sieht: die Person auf dem Weg zum Rand, etwas Unheimliches dabei. Jeder Satz endet mit einer klaren Aufforderung in Spielsprache, dass man sie **vor der Dämmerung wecken** muss (Wortlaut variieren). Enthält `{name}` mindestens einmal.
- `wecken`: auf **15**. `vergessen`: auf **15**.

## 2. Pro Person (`<bewohner-id>.ruf`)

Füge bei **jeder** Person in `gespraeche.json` ein Objekt `ruf` hinzu:

```json
"ruf": {
  "wecken": ["…", "…", "…"],
  "vergessen": ["…", "…"]
}
```

- `wecken` (3 Sätze): was **diese** Person beim Aufwachen sagt oder tut, in ihrer Stimme (`voice` in der Bewohnerdatei). Was sie im Schlaf gehört oder gesucht hat, darf auf ihre Geheimnisse **anspielen**, ohne sie zu verraten (Gerlinde sucht etwas im Brunnen, Jost erkennt seine eigene Hand nicht, Ambros hört eine Glocke, die es nicht gibt …). Szene + wörtliche Rede in „…“, wie bei den vorhandenen Sätzen.
- `vergessen` (2 Sätze): der Morgen danach, aus Sicht des Spielers: wie diese Person ihn heute behandelt, woran man merkt, dass etwas fehlt. Nicht endgültig, eher kalt und fremd.
- `{name}` darf vorkommen, muss aber nicht. Kein anderer Platzhalter.
- Höchstens 260 Zeichen pro Satz, Präsens, du-Form zum Spieler, Stimmung: unheimlich, leise, nie albern.

## 3. Textbank: `pay` und `complain`

`node src/dorf/check-cli.ts stimmen` zeigt die dünnsten Zellen. Fülle alle Zellen von `pay` (mit `{Preis}`) bis jede mindestens 40 hat, danach `complain`, dann `refuse_pay`.

## Prüfen

```
node src/dorf/check-cli.ts stimmen
node -e "JSON.parse(require('fs').readFileSync('content/dorf/gespraeche.json','utf8'))"
npx vitest run tests/gespraech.test.ts
```

Ohne FEHLER, `SIMILAR_TEXT` und `NEAR_DUPLICATE` auf null, Tests grün. Ändere keinen Code. Nach jedem grünen Stapel committen und pushen. Fertig: Pull Request in `claude/project-thread-922mf8` mit Zählung.
