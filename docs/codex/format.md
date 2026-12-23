# Format: Bewohner, Anliegen, Stimmen

Drei Arten Inhalt, alle in `content/`. Die erlaubten Werte stehen in `src/dorf/vocab.ts`; wenn diese Datei und `src/dorf/vocab.ts` sich widersprechen, gilt `vocab.ts`. Prüfen mit:

```
node src/dorf/check-cli.ts            # alles
node src/dorf/check-cli.ts bewohner   # nur Personen
node src/dorf/check-cli.ts anliegen   # nur Anliegen
node src/dorf/check-cli.ts stimmen    # nur Textbank (mit --target 100 für Stufe 2)
node src/dorf/probe-cli.ts gerlinde-haas brunnen-eisen 3   # ein Besuch zum Lesen
```

Exit-Code 1, solange es FEHLER gibt. HINWEISE sind erlaubt, aber lies sie. `SIMILAR_TEXT` (zwei Bausteine eines Anlasses mit über 60 % gleichen Wörtern) und `SIMILAR_DETAIL` (zwei Details eines Anliegens, die dasselbe sagen) behebst du immer: umschreiben, bis der Satz etwas anderes sagt, oder streichen. Node 22 reicht, nichts installieren.

Das Spiel erfindet nie Text. Es wählt aus, füllt Platzhalter und legt die Stimme der Person darüber. Was du schreibst, ist das ganze Material.

---

## 1. Bewohner: `content/dorf/bewohner/<slug>.json`

Eine Datei pro Person. Der Dateiname ist die ID: `wendelin-faehr.json` ist `bewohner:wendelin-faehr`. Vorbild: die vier Dateien, die schon da sind.

| Feld | Inhalt |
|---|---|
| `tier` | `anchor` (von Anfang an da, das Rückgrat, 4 Stück), `core` (die Startsiedlung), `settler` (kommt später aus dem Nebel). |
| `ring` | `0` für anchor und core. Für settler der Ring, aus dem sie kommen (1 bis 4). |
| `name`, `sex` (`f`/`m`), `age` | Vor- und Nachname, Geschlecht, Alter. |
| `trade` | Gewerbe, konkret und gern seltsam: „Fährmann ohne Fluss“. Höchstens 3 Personen pro Gewerbe. |
| `home` | Wo und wie die Person wohnt, ein greifbares Bild. |
| `temperament` | `soft`, `hard`, `cold`, `sly`, `mad`: wie Gefühle herauskommen. |
| `fog` | Verhältnis zum Nebel: `afraid` (Angst), `drawn` (zieht sie an), `touched` (gezeichnet, war drin), `denies` (leugnet ihn), `knows` (weiß etwas). |
| `secrets` | 1 bis 3. `{ id, text, severity 1-5, knownBy: ["bewohner:…"] }`. Konkret, mit Folgen. Mindestens eins hat mit Nebel, Toten oder der Werkstatt zu tun. |
| `standingLie` | `{ claim, protects }`: der Satz, den die Person immer sagt, und welches eigene Geheimnis er schützt. |
| `quirks` | 1 bis 3 `{ text, behaviour }`. `text`: die verrückte Sache. `behaviour`: was das im Spiel bewirkt (was der Spieler merken, ausnutzen oder fürchten kann). |
| `voice` | `{ syntax, favouriteWord, tic, sampleLines }`. `syntax`: wie die Person Sätze baut. `sampleLines`: mindestens 3 typische Sätze. |
| `voiceRules` | Der Stimmfilter. `address`: wie sie den Meister anspricht (füllt `{Anrede}`, leer = nie). `nameStyle`: `full`, `surname`, `firstname`. `prefixes`/`suffixes`: kurze Ticks vor oder nach einem Satz. `affixChance`: 0 bis 0.15. `forbiddenTags`: Stil-Tags, die sie nie benutzt (Kinder: immer `drink`, `flirt`, `crude`, `violence`, `old`). `replace`: Wortersatz `{ from, to }`. |
| `price` | `{ takes, insultedBy, favourite, favourAsk }`. Zahlungsarten: `coin`, `goods` (Material für die Werkbank), `favour`, `labour`, `gossip`. `favourite`: das eine Geschenk, für das sie fast alles tut. `favourAsk`: der Gefallen, um den sie den Meister bittet, gern ein Gang in den Nebel. |
| `bonds` | Mindestens 2 `{ to, kind, strength 1-5, note }`. Arten: `family`, `love`, `loyalty`, `owes` (sie schuldet), `owed` (man schuldet ihr), `feud`, `complicity`. Gegenseitig denken: Wer eine Fehde hat, steht auch beim anderen. |
| `trust` | Vertrauen zum Meister am Anfang, -100 bis 100. Die meisten zwischen -30 und 30. |
| `patience` | 1 bis 10: wie viele vergeigte oder liegen gelassene Anliegen, bis sie nicht mehr kommt. |
| `domains` | Welche Anliegen sie bringt (mindestens 1): `water`, `livestock`, `field`, `body`, `mind`, `child`, `house`, `dead`, `trade`, `fog`, `visitor`. |
| `problemHonesty` | `never`, `sometimes`, `often`: wie oft sie über ihr eigenes Anliegen lügt oder etwas verschweigt. |
| `routine` | Freiwillig, aber erwünscht: Tagesablauf. `{ dawn, day, dusk, night }`, jedes `{ at, does, reveals? }`. `at`: wo sie ist (`haus`, `werkstatt`, `brunnen`, `kapelle`, `kraemer`, `schaenke`, `beet`, `tor`, `rand`, `schmiede`, `backstube`, `friedhof`, `unterwegs`). `does`: was man sieht, wenn man hinschaut, ein Satz, konkret. `reveals`: die `id` eines eigenen Geheimnisses, das dieser Anblick verrät. Mindestens ein Zeitpunkt sollte etwas verraten: Wer die Leute beobachtet, soll mehr wissen als wer nur fragt. |
| `lore` | Was sie über Magie weiß. `topics`: worüber sie Hinweise geben kann (`vessel`, `time`, `weather`, `moon`, `order`, `dose`, `process`, `fog`, `tag:metal`, `tag:salt`, … siehe vocab). `distortions`: wie sie es verbiegt, mindestens eins von `true`, `partial`, `shifted`, `inverted`, `superstition`. `source`: woher sie es hat, ein Satz. |

Regeln, die die Prüfung erzwingt: `standingLie.protects` ist ein eigenes Geheimnis; settler haben `ring` ab 1; unter 18 keine `love`-Bindung; keine Zahlungsart zugleich in `takes` und `insultedBy`; kein Siezen in den Beispielsätzen.

---

## 2. Anliegen: `content/anliegen/<domain>.json`

Eine Datei pro Bereich, darin eine Liste. Ein Anliegen ist ein Problem, das ein Bewohner in die Werkstatt bringt. Das Spiel sucht jemanden aus, der es bringen kann (`askers`, `domains` der Person), und der Spieler muss herausfinden, welche Wirkung hilft.

| Feld | Inhalt |
|---|---|
| `id` | Slug, eindeutig: `brunnen-eisen`. |
| `domain` | Der Bereich, gleich dem Dateinamen. |
| `ring` | Ab welchem Ring es vorkommen kann. Ring 0: einfache Fälle. |
| `symptoms` | Mindestens 3 Sätze in Ich-Form, wie die Person das Problem erzählt. **Problem, nie Lösung.** Jeder Satz muss allein stehen (er wird in `{Symptom}` eingesetzt). |
| `details` | 3 bis 4 Sätze, die auf Nachfrage kommen (`{Detail}`). **Jedes Detail bringt etwas Neues:** einen Hinweis auf die Wirkung, die Ursache, eine Bedingung oder ein Geheimnis. Das Spiel lässt nur so oft nachfragen, wie es Details und Hinweise (`clues`) gibt, jedes kommt einmal, die Hinweise zuerst, und nur zweimal pro Tag. Danach `not_today` (morgen wieder) oder `no_more` (nichts Neues mehr). |
| `needs` | `{ anyOf, minPotency, form? }`. `anyOf`: welche Wirkungen helfen (mindestens 1, besser 2 bis 3 verschiedene, jede mit eigener Geschichte). `minPotency`: 1 bis 5 (schwach, ordentlich, stark, mächtig, ungeheuer); Ring 0 höchstens 2. `form` (freiwillig): `tincture`, `powder`, `salve`, `smoke`, `ward_object`. |
| `constraints` | 0 bis 3 Bedingungen, jede mit `clues` (mindestens 1 Satz, mit dem die Person die Bedingung verrät). Arten: `{ "kind": "forbidTag", "tag": … }`, `{ "kind": "requireTag", "tag": … }`, `{ "kind": "useAt", "time": "dawn"/"day"/"dusk"/"night" }`, `{ "kind": "forbidSideEffect", "sideEffect": … }`. Nebenwirkungen heißen nach Achsen-Urbild: `heat`, `weight`, `memory`, `hunger`, `echo`, `light`, `rot`, `tide`, `blood`, `dream`, `bone`, `threshold`. |
| `journey` | Freiwillig: ein Auftrag in den Nebel, siehe unten. |
| `deadlineDays` | Tage bis zu spät, oder `null`. |
| `ifIgnored` | `{ consequence, text }`. Folge: `none`, `trust_loss`, `villager_hurt`, `villager_lost`, `house_lost`, `fog_gain`, `visitor`. `text`: was dann passiert, konkret und böse. Schwere Folgen brauchen eine Frist. |
| `outcomes` | Pro Wirkung aus `anyOf` ein Text: was nach der Lieferung passiert. Jede Wirkung hilft, aber jede anders, und fast jede hat einen Haken. |
| `reward` | `{ kind, amount }`: `coin`, `goods`, `favour`, `settler`, `clarity` (drängt den Nebel zurück), `hint`. |
| `after` | Freiwillig: Geschichtskette. Liste von Anliegen-`id`s, die vorher dran sein müssen (gelöst, vergeigt oder abgelaufen). Das Vorgänger-Anliegen muss im selben oder einem früheren Ring liegen. Kam ein Vorgänger in dieser Welt nie (nicht lösbar) und sein Ring ist vorbei, geht die Kette trotzdem weiter. |
| `reveals` | Freiwillig: `[{ "villager": "bewohner:…", "secret": "<id>" }]`. Diese Geheimnisse erfährt der Meister, wenn das Anliegen gelöst ist; ihr Text steht dann im Protokoll. So lösen sich die verknüpften Geheimnisse über einen Durchlauf auf. |
| `askers` | Wer es bringen kann, alles freiwillig: `villagers` (`["bewohner:…"]`), `trades`, `minAge`, `maxAge`. |

Wirkungen (`anyOf`): `purify`, `bind`, `reveal`, `calm`, `mend`, `repel`, `preserve`, `lure`, `anchor`, `open`, `seal`, `purge`, `forget`, `quicken`, `silence`, `ward`, `sever`.
Tags: `metal`, `salt`, `ash`, `organic`, `liquid`, `living`, `bone`, `glass`, `perishable`, sowie verborgen `fogtouched`, `hollow`, `sacred`, `twin` (in Ring 0 nicht benutzen).

Anliegen-Texte haben **keine Platzhalter**: Sie sind schon die fertigen Sätze.

### Aufträge in den Nebel (`journey`)

Manche Anliegen schicken den Meister hinaus. Der Auftrag öffnet einen schmalen Pfad zu genau einem Ziel. Wer vom Pfad geht, kämpft.

| Feld | Inhalt |
|---|---|
| `destination` | Art des Ziels: `ruin`, `grave`, `well`, `grove`, `bog`, `shrine`, `farm`, `camp`, `wreck`, `bridge`, `mill`, `cave`. |
| `name` | Nominativ mit Artikel, füllt `{Ziel}`: „die ersoffene Mühle“. |
| `nameTo` | Wohin, füllt `{ZumZiel}`: „zur ersoffenen Mühle“. |
| `nameAt` | Wo, füllt `{AmZiel}`: „an der ersoffenen Mühle“. |
| `ring` | In welchem Ring das Ziel liegt (nicht innerer als `ring` des Anliegens). |
| `task` | `fetch_material` (mit `materialTag`), `place_item` (das Gefertigte dort anbringen), `find_person`, `retrieve_object`, `witness`. |
| `goal` | Ein bis zwei Sätze fürs Notizbuch: was dort zu tun ist. |
| `directions` | Mindestens 2 Sätze Wegbeschreibung mit Landmarken, so wie die Person sie gibt. |
| `atDestination` | Was dort wartet. Hier darf es richtig unheimlich werden. |

---

## 3. Stimmen: `content/stimmen/<occasion>/<feeling>.jsonl`

Ein Baustein ist ein Satzmuster, das das Spiel einer Person in den Mund legt. Eine Zeile = ein JSON-Objekt. Höchstens 5000 Zeilen pro Datei, danach `<feeling>-2.jsonl`. Leere Zeilen und `//`-Zeilen werden übersprungen. Signatursätze einer Person: `content/stimmen/figuren/<slug>.jsonl`.

```
{"id":"bring_problem.fear.honest.00001","occasion":"bring_problem","feeling":"fear","stance":"honest","text":"Ich sag's dir gleich, bevor ich's mir anders überleg. {Symptom}"}
```

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `<occasion>.<feeling>.<stance>.<fünfstellige Nummer>`, für `*` steht `any`. Signatursätze: `fig.<slug>.<dreistellige Nummer>`. Eindeutig. |
| `occasion` | ja | Anlass, siehe unten. |
| `feeling` | ja | `fear`, `hope`, `anger`, `grief`, `gratitude`, `greed`, `distrust`, `indifference`, `madness`, oder `*`. |
| `stance` | ja | Nur bei drei Anlässen eine Haltung, sonst `*`. |
| `text` | ja | 2 bis 320 Zeichen, Platzhalter in `{}`. |
| `temperament` | nein | Nur für diese Temperamente. |
| `fog` | nein | Nur für Personen mit diesem Nebelverhältnis. |
| `domain` | nein | Nur bei Anliegen dieses Bereichs (für Sätze, die zum Thema passen müssen). |
| `tags` | nein | Stil-Tags, siehe unten. |
| `villager` | Signatur | `"bewohner:<slug>"`: nur diese Person sagt es, und sie zieht es der Bank vor. |
| `secret` | nein | Nur mit `villager`: der Satz kommt nur, wenn es um dieses Geheimnis geht. |
| `weight` | nein | Gewicht, Standard 1. |

### Anlässe

| `occasion` | Wann | Pflicht-Platzhalter | `stance` |
|---|---|---|---|
| `greeting` | Morgenbesuch an der Werkstatttür | | `*` |
| `arrival` | Neuankömmling, gerade aus dem Nebel | | `*` |
| `bring_problem` | trägt ein Anliegen vor | `{Symptom}` | `honest`, `lying`, `hiding` |
| `describe_symptom` | erzählt auf Nachfrage mehr | `{Detail}` | `honest`, `lying`, `hiding` |
| `no_more` | alles ist erzählt, es gibt nichts Neues mehr: kurz abwinken | | `*` |
| `not_today` | für heute genug gefragt: morgen wieder | | `*` |
| `urge` | Frist läuft ab | `{Frist}` | `*` |
| `try_item` | nimmt das Ding entgegen, beäugt, riecht | (`{Ding}`) | `*` |
| `thanks` | es hat gewirkt | | `*` |
| `side_effect` | gewirkt, aber etwas ist passiert | `{Nebenwirkung}` | `*` |
| `failed` | hat nicht gewirkt | | `*` |
| `complain` | Beschwerde: Preis, Gestank, Rauch, Lärm aus der Werkstatt | | `*` |
| `pay` | bezahlt | `{Preis}` | `*` |
| `refuse_pay` | feilscht, zahlt nicht | | `*` |
| `gossip` | Gerede über jemanden | `{Person}`, `{Geruecht}` | `*` |
| `hint` | gibt Wissen über Magie weiter | `{Hinweis}` | `sure`, `unsure` |
| `fog_fear` | abends, Angst vor Nebel und Nacht | | `*` |
| `fog_loss` | jemand ist im Nebel verschwunden | `{Person}` | `*` |
| `directions` | beschreibt den Weg ins Ziel | `{ZumZiel}` | `*` |
| `journey_back` | der Meister ist vom Ziel zurück | (`{AmZiel}`) | `*` |
| `farewell` | geht wieder | | `*` |

**Nachfragen sind begrenzt.** Pro Anliegen kommt jeder `clue` und jedes Detail genau einmal, die `clues` zuerst, höchstens zweimal pro Tag (`askPerDay` in `src/game/balance.ts`). Ist das Tageslimit erreicht, kommt ein `not_today`-Satz; ist alles erzählt, ein `no_more`-Satz, und die Nachfrage ist zu Ende. Kein Satz wird wiederholt.

**Haltungen bei `bring_problem` und `describe_symptom`:** `honest` (erzählt es, wie es ist), `lying` (das Symptom stimmt, aber die Person lügt drumherum: über die Ursache, die eigene Schuld, wie schlimm es ist), `hiding` (verschweigt etwas, man merkt es am Rahmen). Das Symptom selbst kommt immer aus dem Anliegen; der Rahmen färbt es.

**Haltungen bei `hint`:** `sure` (die Person glaubt fest daran), `unsure` (sie hat es von jemandem). Ob der Hinweis stimmt, entscheidet die Welt, nicht der Satz. Also nie „das stimmt sicher“ oder „das ist Unsinn“ über den Hinweis selbst.

### Platzhalter

| Platzhalter | Was das Spiel einsetzt |
|---|---|
| `{Anrede}` | wie die Person den Meister anspricht; kann leer sein, dann fällt es samt Komma weg |
| `{Symptom}` | ganzer Satz aus dem Anliegen, Ich-Form |
| `{Detail}` | ganzer Satz mit Einzelheiten |
| `{Ding}` | das gelieferte Ding mit Artikel: „das graue Pulver“ |
| `{Nebenwirkung}` | ganzer Satz: „Das Wasser leuchtet jetzt nachts.“ |
| `{Preis}` | „drei Münzen“, „einen Sack Asche“ |
| `{Frist}` | „bis morgen früh“, „heute Nacht“ |
| `{Person}` | ein anderer Bewohner, so genannt, wie die Person Namen sagt |
| `{Geruecht}` | ganzer Satz Gerede über {Person} |
| `{Hinweis}` | ganzer Satz über ein Gesetz der Magie |
| `{Tageszeit}` | „heute Nacht“, „bei Sonnenaufgang“ |
| `{Siedlung}` | Name der Siedlung |
| `{Ziel}` / `{ZumZiel}` / `{AmZiel}` | das Ziel im Nebel: „die alte Mühle“ / „zur alten Mühle“ / „an der alten Mühle“ |

Ganze Sätze (`{Symptom}`, `{Detail}`, `{Nebenwirkung}`, `{Geruecht}`, `{Hinweis}`) stehen im Rahmen als eigener Satz, nie mitten in einem Satz. `{Ziel}` nie nach einer Präposition (dafür gibt es `{ZumZiel}` und `{AmZiel}`).

**Keine Fakten außer über Platzhalter.** Keine Namen, keine Stoffe, keine Orte, keine Wirkungen, die nicht aus einem Platzhalter kommen. Sonst passt der Satz in neun von zehn Fällen nicht.

### Stil-Tags

`sitting`, `food`, `drink`, `religious`, `fog` (der Nebel als Wesen), `occult`, `workshop` (Werkstatt, Gestank, Geräte), `crude`, `flirt` (nur Erwachsene), `threat`, `violence` (nie gegen Kinder), `laugh`, `money`, `gossip`, `child` (Sprecher unter 16), `old` (über 70). Setz einen Tag, wenn der Satz so ist, damit Personen ihn verbieten können.
