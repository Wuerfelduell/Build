# Auftrag 03: Die Leute von Letzthof vertiefen

Repo `Wuerfelduell/Build`. Zweig: `git fetch origin && git checkout -b codex/03-leute origin/claude/project-thread-922mf8`. Pull Request am Ende **in `claude/project-thread-922mf8`** (nicht in `main`).

Lies zuerst `AGENTS.md`, `docs/codex/regeln.md`, `docs/codex/format.md` (Abschnitt 1, Bewohner) und alle zwölf Dateien in `content/dorf/bewohner/`. Lies `content/dorf/gespraeche.json`, damit du weißt, wie jede Person schon spricht.

## Warum

Im Gesprächsfenster (`src/game/gespraech.ts`) zieht das Spiel direkt aus den Bewohnerdateien:

- **„Wie geht's dir?“** sagt jeden Tag den nächsten Satz aus `voice.sampleLines`. Es gibt nur 3 pro Person, nach drei Tagen ist Schluss.
- **„Was erzählt man sich?“** erzählt pro Tag eine `bonds`-Notiz über einen anderen Bewohner (je stärker die Bindung, desto mehr Vertrauen braucht es). Es gibt nur 2 bis 4 pro Person.
- **Eigenheiten** (`quirks`) fallen dem Spieler beim Reden auf.

Du schreibst nur Inhalt in die zwölf Bewohnerdateien. Kein Code, keine anderen Felder ändern (keine Geheimnisse, keine Routinen, kein Vertrauen, keine IDs).

## Was du schreibst, pro Person

1. **`voice.sampleLines` auf 15.** Neue Sätze in ihrer Stimme (`voice.syntax`, `favouriteWord`, `tic`, `voiceRules`). Alltag, Wetter, ihr Gewerbe, ihre Angst, die anderen im Dorf, der alte Meister. Wiederhol dich nicht. Sie verraten **keine** Geheimnisse, höchstens dass da etwas ist. Du statt Sie. Kinder (unter 16) reden wie Kinder.
2. **`bonds` auf mindestens 7.** Jede Person hat eine Meinung zu mindestens sieben anderen aus den zwölf. `note` ist **eine Beobachtung in der dritten Person, aus Sicht der Person**, wie die bestehenden: konkret, gern gemein, gern unheimlich, mit einem Detail, das man im Dorf nachprüfen könnte (wo jemand nachts ist, was jemand isst, wem jemand ausweicht). Gegenseitig denken: Wer eine Fehde mit jemandem hat, steht auch beim anderen, aus dessen Sicht und anders erzählt. `strength` 1 bis 5 (5 = sehr persönlich, wird erst spät erzählt). Unter 18 keine `love`.
   - Die Notizen dürfen auf Geheimnisse **anspielen**, aber nie das Geheimnis ausschreiben, außer die Person steht in dessen `knownBy`.
   - Siedler (`tier: settler`) kennen die anderen erst kurz: weniger und schwächere Bindungen sind dort in Ordnung (mindestens 4).
3. **`quirks` auf 3**, wo es weniger sind. `behaviour` sagt, was der Spieler daraus ablesen oder nutzen kann.

## Ton

Deutsch, alte Dorfsprache, trocken, unheimlich, manchmal komisch. Jede Person klingt anders. Keine Namen außer den zwölf Bewohnern und dem „alten Meister“. Keine Magiegesetze, Stoffe oder Wirkungen nennen.

## Prüfen

```
node src/dorf/check-cli.ts bewohner
npm test -- tests/gespraech.test.ts
```

Ohne FEHLER. Nach jeder fertigen Person committen („Leute: Ambros vertieft“) und pushen. Fertig, wenn alle zwölf durch sind: Pull Request in `claude/project-thread-922mf8` mit einer Zählung (Sätze, Bindungen, Eigenheiten pro Person).
