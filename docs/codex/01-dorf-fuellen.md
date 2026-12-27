# Auftrag 01: die Siedlung bevölkern und ihr eine Stimme geben

**Zum Einfügen in Codex:**

> Lies `AGENTS.md` und dann `docs/codex/01-dorf-fuellen.md` und arbeite den Auftrag ab. Arbeite in der Schleife, bis das Endziel erreicht ist, und frag nicht zwischendurch nach. Wenn du unterbrochen wirst, zeigt dir `node src/dorf/check-cli.ts`, wo du stehst.

---

Ziel: rund 60 Bewohner mit Geheimnissen, rund 130 Anliegen (ein Drittel davon mit Auftrag in den Nebel) und eine Textbank, die sich nicht wiederholt. Der Satzpool darf groß werden, aber **kein Satz ist Füllstoff.**

## Jeder Satz verdient seinen Platz

Im ersten Playtest hat sich jeder vierte Satz wiederholt, und viele Sätze haben nichts gesagt. Deshalb gilt für jede Zeile, die du schreibst:

- **Sie trägt etwas.** Mindestens eins davon: einen Hinweis (auf das Problem, eine Bedingung, eine Ursache), Charakter (man erkennt, was für ein Mensch das ist), Handlung (eine Drohung, ein Geheimnis, das durchscheint, eine Beziehung zu jemandem) oder Spannung (der Nebel, die Frist, was schiefgehen kann). Ein Satz, der nur höflich ist oder nur das Gefühl benennt („Ich hab solche Angst.“), fliegt raus.
- **Sie ist kein Zwilling.** Wenn ein Satz dasselbe sagt wie ein anderer, nur mit getauschten Wörtern, ist er wertlos. Die Prüfung meldet `SIMILAR_TEXT` und `NEAR_DUPLICATE`; beides muss am Ende jedes Stapels auf null.
- **Lieber kürzer und anders als länger und gleich.** Zwanzig wirklich verschiedene Sätze sind besser als sechzig Varianten von fünf Ideen.
- **Vor jedem Stapel:** Lies die vorhandenen Sätze der Zelle. Schreib nur Ideen, die dort noch nicht stehen. Wenn dir für eine Zelle nichts Neues mehr einfällt, hör bei dieser Zelle auf und nimm die nächste. Das ist erlaubt und besser als Füllstoff.
- **Anliegen-Details:** Jedes Detail bringt eine neue Information. Zwei Details, die dasselbe sagen, bedeuten eine Nachfrage, die nichts bringt (`SIMILAR_DETAIL`).

Der Auftrag ist lang. Du arbeitest ihn in Phasen ab, jede Phase in einer Schleife, und hörst erst auf, wenn das Endziel erreicht ist.

## Vorbereitung

1. `AGENTS.md`, Abschnitt „Vor jedem Auftrag“ (neuester Stand, Zweig `codex/dorf` von `origin/main`). Wenn `codex/dorf` schon existiert, mach dort weiter.
2. Lies `docs/codex/regeln.md` und `docs/codex/format.md` ganz.
3. Lies die Vorbilder: alle Dateien in `content/dorf/bewohner/`, `content/anliegen/` und `content/stimmen/`. Lies `CONCEPT.md`.
4. Lass `node src/dorf/probe-cli.ts gerlinde-haas brunnen-eisen 3` und `node src/dorf/probe-cli.ts wendelin-faehr grab-der-hebamme 7` laufen. So klingt ein Besuch, wenn Bewohner, Anliegen und Bank zusammenkommen.

## Phase A: Bewohner (Ziel: 60)

Zusammensetzung: 4 `anchor` (2 sind da, schreib 2 dazu), etwa 36 `core`, 20 `settler` (aus Ring 1 bis 4, je weiter draußen, desto seltsamer).

Schleife, in Stapeln zu 5 Personen:

1. Plane den Stapel zuerst als Gruppe: Wer ist mit wem verwandt, wer schuldet wem, wer hasst wen. Jede neue Person bekommt mindestens 2 Bindungen, davon mindestens eine zu jemandem, der schon existiert. Trag die Gegenseite bei der anderen Person nach.
2. Verteile Gewerbe so, dass die Siedlung funktioniert: Bäckerin, Bauer, Schmied, Totengräberin, Lampenmacher, Weberin, Kinder, Alte, ein Kapellenhüter ohne Glocke. Höchstens 3 pro Gewerbe.
3. Mischung pro 10 Personen ungefähr: 2 Kinder (unter 16), 2 Alte (über 65); `fog` gestreut, `afraid` am häufigsten; `problemHonesty` meistens `sometimes`; jede Person mit `lore.topics`, aber mit verschiedenen `distortions` (nicht alle `true`).
4. `domains` so verteilen, dass jeder der 11 Bereiche von mindestens 5 Personen gebracht werden kann.
5. `node src/dorf/check-cli.ts bewohner`: alle FEHLER beheben, `UNKNOWN_PERSON`-Hinweise am Ende der Phase auf null bringen.
6. Committen („Bewohner: 5 neue, jetzt 25“), pushen, weiter bei 1.

## Phase B: Anliegen (Ziel: 12 pro Bereich, 132)

Schleife, ein Bereich pro Durchgang (`content/anliegen/<domain>.json`):

1. Schreib 12 Anliegen für den Bereich, jedes mit 3 bis 4 Details, die alle etwas Neues verraten. Davon etwa 4 mit `journey`. Verteile `ring`: ungefähr 5 in Ring 0, 4 in Ring 1, 2 in Ring 2, 1 in Ring 3.
2. Jedes Anliegen hat 2 bis 3 Wirkungen in `needs.anyOf`, und jede Wirkung hat einen eigenen Ausgang in `outcomes`. Die Ausgänge unterscheiden sich wirklich: Eine Wirkung heilt mit Haken, eine andere löst es anders, mit anderen Folgen für andere Leute.
3. Jede Bedingung braucht `clues`, die man im Gespräch verstehen kann, ohne die Fachwörter zu kennen. Nicht „kein Metall“, sondern „Kein Eisen an mein Kind. Sein Vater hatte Eisen, und jetzt hat er nichts mehr.“
4. Symptome beschreiben das Problem. Nie die Lösung, nie eine Wirkung, nie einen Stoff.
5. Verwende die Personen aus Phase A: `askers` über `trades`, Alter oder direkt `villagers`. Schreib persönliche Anliegen zu Geheimnissen (wie `schatten-bleibt-stehen` zu Kaspars Schatten).
6. `journey`: das Ziel ist ein Ort mit Geschichte, nicht „eine Ruine“. Die Wegbeschreibung hat Landmarken, die man im Spiel als Pfad bauen kann. `atDestination` ist der unheimlichste Text des Anliegens.
7. `node src/dorf/check-cli.ts anliegen`: FEHLER beheben, HINWEISE lesen.
8. Committen („Anliegen: livestock, 12“), pushen, nächster Bereich.

## Phase C: Signatursätze (Ziel: 8 bis 12 pro Person)

Pro Person `content/stimmen/figuren/<slug>.jsonl`. Die Sätze klingen nur nach dieser Person (ihr Lieblingswort, ihr Tick, ihre Anrede, ihr Gewerbe). Pro Person mindestens: 1 `greeting`, 2 `bring_problem` (mit ihrer üblichen Haltung), 1 `try_item`, 1 `thanks` oder `failed`, 1 `hint`, 1 `fog_fear`, 1 Satz mit `secret` zu einem ihrer Geheimnisse. Signatursätze bekommen keine Vor- und Nachsätze vom Stimmfilter, sie müssen schon fertig klingen.

`node src/dorf/check-cli.ts stimmen`, committen, pushen.

## Phase D: die gemeinsame Textbank

**Zuerst die Nachfrage-Rahmen.** Im Playtest hat sich das Nachfragen wiederholt, weil es nur vier Rahmensätze für `describe_symptom` gab. Deshalb beginnt Phase D mit `describe_symptom`, `no_more` und `not_today`, bevor irgendeine andere Zelle drankommt:

- `describe_symptom`: pro Haltung (`honest`, `lying`, `hiding`) und pro Temperament (`soft`, `hard`, `cold`, `sly`, `mad`) mindestens 20 Rahmen mit `temperament`-Filter, dazu je Gefühl 20 ohne Filter. Das sind rund 500 Rahmen, alle verschieden gebaut: Rahmen vorne, hinten, um das Detail herum, als Frage zurück, mit Zögern, mit Gegenleistung („Erzähl ich dir, wenn du …“), mit Seitenblick auf jemanden.
- `no_more` (nichts Neues mehr) und `not_today` (morgen wieder): je Temperament mindestens 15 verschiedene Sätze.
- Danach `bring_problem` genauso, weil auch dieser Rahmen in jedem Gespräch kommt.

Ein Rahmen trägt Charakter, auch wenn das Detail die Information liefert: ein harter Mensch rahmt anders als ein verschlagener. „Mehr? Na gut. {Detail}“ gibt es schon, schreib ihn nicht in zehn Varianten.

Schleife, bis die Stufe erreicht ist:

1. `node src/dorf/check-cli.ts stimmen` (in Stufe 2 mit `--target 100`). Es zeigt die dünnsten Zellen (Anlass · Gefühl · Haltung).
2. Nimm 5 bis 10 der dünnsten Zellen. Schreib pro Zelle 20 bis 60 neue Bausteine in `content/stimmen/<occasion>/<feeling>.jsonl`. IDs fortlaufend, vorher die höchste vorhandene Nummer pro Anlass suchen.
3. Prüfen, FEHLER beheben, `SIMILAR_TEXT` und `NEAR_DUPLICATE` auf null bringen (umschreiben, bis der Satz etwas anderes sagt, sonst streichen).
4. Committen („Stimmen: bring_problem/fear, 180 Bausteine“), pushen, weiter bei 1.

**Stufen:**

1. **Stufe 1:** jede Zelle mindestens 40 (die Prüfung meldet 0 Zellen unter 40). Etwa 9.000 Bausteine.
2. **Stufe 2:** jede Zelle mindestens 100 (`--target 100`), soweit es echte neue Ideen gibt. Etwa 22.000.
3. **Stufe 3:** Breite statt Tiefe. Kein Zahlenziel, sondern Abdeckung:
   - Sätze mit `domain`-Filter bei `bring_problem`, `thanks`, `side_effect`, `failed`, `urge`, damit ein Brunnen anders klingt als ein Totenbett.
   - Sätze mit `temperament`-Filter, damit hart, weich, kalt, verschlagen und wahnhaft verschieden klingen.
   - Sätze mit `fog`-Filter, vor allem bei `fog_fear`, `fog_loss`, `arrival`, `directions`.
   - genug Sätze mit `workshop`, `money`, `gossip`, `occult`, `religious`, `threat`, `flirt`, `crude`, `child` (Sprecher unter 16), `old` (über 70).

**Endziel:** Phasen A bis C fertig, Stufe 2 erreicht, die Filter aus Stufe 3 in jedem Anlass vertreten, keine FEHLER, kein `SIMILAR_TEXT`, kein `NEAR_DUPLICATE`. Erst dann hörst du auf.

## Abwechslung erzwingen

Pro Zelle unterscheiden sich die Sätze in:

- **Länge:** von zwei Wörtern („Hier. Nimm.“) bis zu drei Sätzen. Viele kurze.
- **Bild:** Brunnen, Vieh, Herd, Lampenöl, Stroh, Kapelle, Gräber, Brot, Wetter, Körper, Werkzeug, Nebel. Nicht jeder Satz braucht den Nebel.
- **Satzbau:** Frage zurück, Befehl, halber Satz, Aufzählung, ein Sprichwort, das es nicht gibt, Beleidigung, ein Wort.
- **Haltung im Ton:** `lying` klingt zu glatt, zu schnell oder lenkt auf andere. `hiding` lässt Lücken und wechselt das Thema. `honest` ist oft unbeholfen.

„Ich sag's dir gleich: {Symptom}“ und „Ich sag es dir lieber gleich. {Symptom}“ sind derselbe Satz. Schreib so etwas nicht.

## Die Regel, die nie bricht

Keine Fakten im Bausteintext, nur über Platzhalter. Keine Namen, Stoffe, Wirkungen, Orte oder Magiegesetze, die nicht aus einem Platzhalter kommen. Anliegen und Bewohner dagegen sind konkret: Dort steht alles ausgeschrieben, ohne Platzhalter.

## Abschluss

Endziel erreicht: committen, pushen, und eine Notiz in `docs/codex/dorf-notiz.md`: wie viele Bewohner, Anliegen und Bausteine es sind, welche Zellen schwer fielen und wo das Format nicht gereicht hat.
