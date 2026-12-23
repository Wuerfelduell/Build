# Weltbestand

Bestandsaufnahme der Spielwelt von *The Last Workshop*, Stand 23.12.2026, Branch `claude/project-thread-hf0vqz` (Commit `ecbb63a`). Hier steht nur, was in Code, Texten und Docs schon vorhanden ist. Lücken und Widersprüche stehen unter „Offene Fragen“.

**Achtung, Spoiler.** Das Dokument nennt alle Geheimnisse und die Auflösung aus `docs/GESCHICHTE.md`.

## Lesehilfe

| Stand | Bedeutung |
|---|---|
| **fest** | Fest verankert. Der Spieler trifft es als Ort, Person, Regel oder Ereignis, oder das Spiel hält es selbst als Tatsache fest (zum Beispiel ein gelüftetes Geheimnis). |
| **angedeutet** | Nur angedeutet. Es kommt bloß in einer Erwähnung, einem Gerücht, einer Materialherkunft, einer Wegszene oder einem Doc vor, oder es ist im Spiel nicht erreichbar. |

- Nicht jeder Lauf zeigt alles. Welche Anliegen angeboten werden, entscheidet die Welt (`docs/DORF.md`). „Fest“ heißt also: vorhanden und erreichbar, nicht: in jedem Lauf zu sehen.
- Der Ausgang eines Anliegens oder Dorfereignisses gilt nur in dem Lauf, in dem er eintritt (für Anliegen: `docs/GESCHICHTE.md`). Er steht hier deshalb nicht als Tatsache.
- Aussagen von Figuren können falsch sein. Jede hat eine Standardlüge (`standingLie` in `content/dorf/bewohner/*.json`).
- `anliegen/x.json` → `y` heißt: Datei `content/anliegen/x.json`, Eintrag mit der id `y`.

---

## 1. Orte

### Letzthof

| Ort | Was existiert | Stand | Fundstelle |
|---|---|---|---|
| Letzthof | Kleine Siedlung mitten im Nebel. Öllampen und Kienspäne, kein Gas, keine Bahn. | fest | `content/dorf/siedlung.json` |
| „Elf Häuser“ | So steht es in der Beschreibung. Die Karte baut weitere Häuser, wenn Siedler zuziehen. | fest | `content/dorf/siedlung.json`, `src/world/karte.ts` |
| Werkstatt | Haus des Spielers, innen begehbar. Werkbank, Regal und Messtisch von Anfang an, weitere Stationen ab Ring 1, 2 und 3. | fest | `src/game/stationen.ts`, `src/world/karte.ts` |
| Kapelle ohne Glocke | Auf dem Pult liegt das Lehrbuch. Es gibt einen Altar, unter dem Altarstein liegen herausgeschnittene Seiten. | fest | `src/world/index.ts`, `content/dorf/bewohner/ambros-zehnder.json` |
| Brunnen | Sammelstelle. Unten liegen die Glocke und das Zeug, das Gerlinde hineingekippt hat. | fest | `src/game/stationen.ts`, `content/dorf/gespraeche.json` (`_faeden.brunnen`) |
| Krämerstand | Laden von Ottilie Brandauer, verkauft Gefäße und Instrumente. | fest | `src/game/stationen.ts` |
| Beete, Tor zum Nebel, Laternenpfähle | Begehbare Orte mit eigener Aufgabe. | fest | `src/world/karte.ts`, `src/game/stationen.ts` |
| Neue Plätze durch Ausbau | Komposthaufen, bis zu drei weitere Beete, Regentonne, Brunnenwinde, Bank vor der Tür. In der Werkstatt unter anderem Lehrlingspult, Kodexschrein und Trockengestell für Nebelblüten. | fest | `src/game/ausbau.ts`, `src/game/stationen.ts`, `docs/GARTEN.md` |
| Schänke „Zum letzten Licht“, Schmiede, Backstube, Friedhof | In Texten und Tagesabläufen fest. Auf der Karte haben sie noch kein eigenes Gebäude, die Leute stehen dafür an einer Ecke des Platzes. | fest | `content/dorf/bewohner/gerlinde-haas.json`, `src/dorf/vocab.ts`, `src/world/szene.ts` |
| Einzelne Wohnplätze | Imhof-Hof am Südweg, umgedrehter Kahn am Nordrand, Torhaus, Bienenhütte am Rand und andere. Nur als Text. | angedeutet | `content/dorf/bewohner/*.json` (`home`) |
| Neuer „unterer Rain“ | In einem Dorfereignis wollen Leute ohne festes Dach eine Gasse nach Hedwigs alter Gasse benennen. Auf der Karte gibt es sie nicht. | angedeutet | `content/dorf/ereignisse.json` (`der-untere-rain`, `die-erste-anschrift`) |
| Beinhaus am Friedhof | Kommt in einem Dorfereignis und als Herkunft einer Zutat vor. | angedeutet | `content/dorf/ereignisse.json` (`die-totenbirnen`), `src/magic/grammar/materials.ts` |
| Der Fluss | Wendelin hat dort übergesetzt. Er ist im Nebel verschwunden. | fest | `content/dorf/bewohner/wendelin-faehr.json` |
| Irgendeine Stadt | Niemand weiß, ob es noch eine gibt. | angedeutet | `content/dorf/siedlung.json` |

### Die Ringe

Ringe öffnen sich nacheinander, wenn genug Laternen die Front halten. Alle Merkmale stehen in `content/nebel/nebel.json` unter `ringe`.

| Ring | Name und Merkmale | Stand | Fundstelle |
|---|---|---|---|
| 0 | **Die Lichtung.** Umgestürzter Grenzstein, dessen Namen man sofort vergisst. Zaunpfahl ohne Zaun. Kinderschaukel mit neuem Seil. | fest | `content/nebel/nebel.json` |
| 1 | **Der Moorrand.** Steg ins Nichts. Torfstich mit warmem Spaten. Reste einer alten Nebellaterne. | fest | `content/nebel/nebel.json` |
| 2 | **Die versunkenen Höfe.** Hoftor mit unlesbarem Namen. Tisch mit vier Tellern. Zugeschütteter Brunnen, aus dem es klopft. | fest | `content/nebel/nebel.json` |
| 3 | **Das stille Dorf**, größer als Letzthof. Kirchenglocke ohne Klöppel. Marktplatz, auf dem alles „nichts“ kostet. Werkstatt mit einem Notizbuch in deiner Handschrift. | fest | `content/nebel/nebel.json` |
| 4 | **Die Nebelgrenze.** Letzter Laternenpfahl mit Hunderten Strichen. Nebelwand mit Gesichtern. Frisches Grab ohne Namen. Laterne, die nach innen leuchtet. Hier hängt der Nebelkompass. | fest | `content/nebel/nebel.json`, `docs/NEBEL.md` |

### Ziele im Nebel

Es gibt 64 Anliegen mit einem Weg (`journey` in `content/anliegen/*.json`). Alle Ziele sind im Spiel erreichbar und damit **fest**. Die folgenden tragen Geschichte:

| Ort | Ring | Was dort ist | Stand | Fundstelle |
|---|---|---|---|---|
| Verlassener Speicher am Feldrand | 0 | Einziges Ziel in Ring 0. | fest | `anliegen/field.json` → `korn-keimt-nach-innen` |
| Verschlucktes Haus am Moorweg | 1 | Alle Fenster, keine Tür. Tisch für vier, kalte Suppe, Liste des alten Meisters. | fest | `anliegen/trade.json` → `die-liste-am-moorweg` |
| Kate am Moor | 1 | Agnes' altes Haus, unter der Schwelle ein Kästchen, das zählt. | fest | `anliegen/dead.json` → `das-kaestchen-unter-der-schwelle` |
| Grab der alten Hebamme am Kreuzweg | 1 | Nicht dasselbe wie das Kindergrab. | fest | `anliegen/dead.json` → `grab-der-hebamme` |
| Holzschlag | 1 | Dort steht einer, der aussieht wie Jost. | fest | `anliegen/fog.json` → `der-andere-am-holzschlag` |
| Zugenagelter Hasenhof | 1 | Leonhard hat die Tür vernagelt, von innen klopft es. | fest | `anliegen/house.json` → `die-zugenagelte-tuer` |
| Erlenhof | 1 | Verlassener Hof der Geschwister Reiter. | fest | `anliegen/visitor.json` → `die-leine-am-erlenhof` |
| Ersoffene Mühle | 1 | Dort hängt Wendelins Ruder. | fest | `anliegen/water.json` → `das-ruder-in-der-muehle` |
| Süße Weide | 1 | Dorthin läuft die trockene Graue, Kaspars Ziege. | fest | `anliegen/livestock.json` → `die-suesse-weide` |
| Raitzbach, Laternenhaus | 2 | Mechthilds Dorf. Dreizehn Lampen brennen, ein Haken ist leer. | fest | `anliegen/fog.json` → `die-vierzehnte-lampe` |
| Kate aus dem Lehm | 2 | Ziel der Wege, die Jost im Schlaf zeichnet. | fest | `anliegen/fog.json` → `die-kate-aus-dem-lehm` |
| Hof mit der offenen Tür | 2 | Im Flur sitzt die Magd Vroni. | fest | `anliegen/house.json` → `die-offene-tuer` |
| Mühle hinterm Moor | 2 | Mahlt, obwohl niemand mehr da ist. | fest | `anliegen/field.json` → `die-muehle-die-mahlt` |
| Versunkene Mühle | 2 | Ulrichs Mühle. Unter Wasser läuft das Rad weiter und mahlt Nebel. | fest | `anliegen/field.json` → `der-sack-aus-der-muehle`, `content/dorf/bewohner/ulrich-karg.json` |
| Mooranger | 2 | Salomes Friedhof mit sechs leeren Gräbern. | fest | `anliegen/dead.json` → `die-volle-grube` |
| Kindergrab ohne Namen | 2 | Grab mit elf Kieseln. | fest | `anliegen/child.json` → `der-zwoelfte-knoten`, `docs/GESCHICHTE.md` |
| Gerichtssaal | 3 | Treppe mit dreizehn Stufen, Zellen, Bänke voller Leute aus Nebel, rotes Siegel. | fest | `anliegen/visitor.json` → `das-siegel-des-gerichts` |
| Archiv unter dem Gericht | 3 | Jedes Fach trägt einen Ortsnamen. Nur im Fach „Letzthof“ liegt noch etwas. | fest | `anliegen/mind.json` → `die-zweite-abschrift` |
| Botenlager vor dem Gericht | 3 | Zwölf Zelte, ein Bote ohne Gesicht. | fest | `anliegen/visitor.json` → `der-brief-ohne-gesicht` |
| Gewölbe unter dem Markt | 3 | Der Vogt und die Stundengläser. | fest | `anliegen/trade.json` → `die-marktstunde` |
| Ausgebranntes Zehnthaus | 3 | Ein Einnehmer zieht den Zehnten ein, als Schatten der Ernte. | fest | `anliegen/field.json` → `der-zehnte-schatten` |
| Grab des Laternenwärters | 3 | Zu ihm gehört der Fingerknochen in Mechthilds Laterne. | fest | `anliegen/fog.json` → `der-knochen-in-der-laterne`, `docs/GESCHICHTE.md` |
| Brücke über den verschwundenen Fluss | 3 | Endpunkt von Wendelins Geschichte. | fest | `anliegen/dead.json` → `die-hintere-bank` |
| Der grüne Wagen | 3 | Wrack von Ottilies Mann Lorenz. | fest | `anliegen/water.json` → `der-gruene-wagen` |

Weitere feste Ziele sind unter anderem der Bildstock am Rain, die Schule ohne Dach, der Schwurstein, die Pfändersbrücke, der Zollsteg am stillen Dorf und die ausgebrannte Gerichtsküche.

### Orte hinter dem Wegweiser

Acht begehbare Orte abseits der Auftragswege, `content/wege/staetten.json`, Regeln in `docs/WEGE.md`.

| Ort | Was existiert | Stand | Fundstelle |
|---|---|---|---|
| Wachhaus | Verlassenes Haus der Wache, vier Lampenpfähle, geputzte Stiefel vor der Tür. | fest | `staetten.json` → `wachhaus` |
| Bleiche | Eine Wäscherin hängt die Hemden von Verschwundenen auf. | fest | `staetten.json` → `bleiche` |
| Glashaus | Drei Töpfe, Handabdrücke von innen auf Kniehöhe. | fest | `staetten.json` → `glashaus` |
| Beinhaus im Nebel | Kerzenkreis um einen Altar, die Toten sagen wahre Gesetze. Ob es das Beinhaus am Friedhof ist, sagt niemand. | fest | `staetten.json` → `beinhaus` |
| Die Näherin | Näht den Nebel an den Boden. | fest | `staetten.json` → `naeherin` |
| Zollhaus | Ein Zöllner mit Waage und neun Münzen für die Augen der Toten. | fest | `staetten.json` → `zollhaus` |
| Läuthaus | Vier Glocken. Drüben im Nebel antwortet jemand an vier anderen. | fest | `staetten.json` → `laeuthaus` |
| Deine Werkstatt | Die eigene Werkstatt, nur steht sie hier schon lange. Wer im Fenster rührt, bleibt offen. | angedeutet | `staetten.json` → `kammer` |

### Nur gestreifte Orte

| Ort | Was existiert | Stand | Fundstelle |
|---|---|---|---|
| Alte Werkstatt im Nebel | Wegszene. Gleicht deiner, nur Jahre älter, mit einer Liste von Meisternamen. | angedeutet | `content/wege/begegnungen.json` (`alte-werkstatt`) |
| Treppe nach unten, Tür ohne Haus, Kreidekreis, Pfahl voller Namen | Wegszenen ohne festen Platz und ohne Auflösung. | angedeutet | `content/wege/begegnungen.json` |
| Herkunftsorte von Materialien | Zum Beispiel Galgenhügel, Steinbruch, Salzwiese. Sie stehen nur als Herkunft bei der Zutat. | angedeutet | `src/magic/grammar/materials.ts` |

---

## 2. Figuren

### Spieler und alter Meister

| Figur | Was existiert | Stand | Fundstelle |
|---|---|---|---|
| Der Spieler | Werkstattmeister, der Einzige, dessen Gebräue wirken. Alle duzen ihn. | fest | `docs/codex/regeln.md`, `CONCEPT.md` |
| Zweiter Hüter | Zu zweit an einem Rechner spielen Grün und Rot gemeinsam in derselben Welt. Eine Geschichte hat die zweite Figur nicht. | fest | `docs/KOOP.md`, `src/koop/` |
| Seine Herkunft | Bleibt ausdrücklich offen. | angedeutet | `docs/GESCHICHTE.md` (Abschnitt 5) |
| Der alte Meister | Vorgänger des Spielers. Hinterlässt eine brennende Laterne für drei Nächte, einen Zettel, vier Notizbuchseiten und 60 Blätter. | fest | `src/game/einstieg.ts`, `src/game/balance.ts`, `content/nebel/nebel.json` (`fragmente`), `content/geschichte/seiten.json` |
| Seine Schuld | Er nahm für einen Vergleichsversuch die Laterne vom Haus am Moorweg und trug das Haus als leer ein, obwohl die Frau am Herd noch dort war. | fest | `content/geschichte/seiten.json` (`r2-rechnung`, `r2-steg`, `r2-einwand`) |
| Seine Schwester | Kochte am Moorweg für die Nachtwachen. Erst das Blatt `r4-kueche` nennt sie Schwester. Ohne Namen. | fest | `content/geschichte/seiten.json` |
| Der Name „Severin Kienast“ | Steht nur im Doc und darf im Spiel nie genannt werden. | angedeutet | `docs/GESCHICHTE.md` (Abschnitte 4 und 5) |
| Frühere Meister | Hunderte Striche am letzten Pfahl. Der alte Meister erwähnt selbst einen Vorgänger. | angedeutet | `content/nebel/nebel.json`, `content/geschichte/seiten.json` (`r0-die-linke`, `r4-kerbe`) |

### Die zwanzig Bewohner

Alle zwanzig sind **fest**. Fundstelle ist jeweils `content/dorf/bewohner/<Datei>`. Die Geheimnisse stehen dort unter `secrets`.

**Von Anfang an in Letzthof**

| Figur | Wer | Geheimnisse | Stand | Datei |
|---|---|---|---|---|
| Gerlinde Haas, 41 | Wirtin | Kippte etwas in den Brunnen, um Bier zu verkaufen. Schreibt auf, was Leute im Suff erzählen. | fest | `gerlinde-haas.json` |
| Ambros Zehnder, 66 | Mesner | Versenkte die Glocke, weil nach jedem Läuten ein Haus fehlte. Schnitt die letzten Seiten aus dem Lehrbuch. Kann nicht lesen. | fest | `ambros-zehnder.json` |
| Ottilie Brandauer, 58 | Krämerin | Holt ihre Ware aus Häusern, die der Nebel genommen hat, und führt Buch über die Besitzer. Der Händler mit dem grünen Wagen war ihr Mann Lorenz. | fest | `ottilie-brandauer.json` |
| Wendelin Fähr, 74 | Fährmann ohne Fluss | Ein Fahrgast, der nie bezahlt hat, sitzt nachts in seinem Kahn. Sammelt die Augenmünzen der Toten. | fest | `wendelin-faehr.json` |
| Jost Imhof, 45 | Holzfäller | Zeichnet schlafend Wege durch den Nebel. Weiß, dass er nicht ganz derselbe ist, der in den Wald ging. | fest | `jost-imhof.json` |
| Walburga Imhof, 38 | Bäuerin | Zweifelt, ob der Heimgekehrte ihr Mann ist. Legt jeden Morgen ein halbes Brot an den Nebelrand. | fest | `walburga-imhof.json` |
| Kaspar Imhof, 12 | Ziegenhirte | Eine Ziege kommt trocken aus dem Regen. Sein Schatten bleibt manchmal stehen. | fest | `kaspar-imhof.json` |
| Kunigunde Pfister, 29 | Bäckerin | Lässt nachts ein Brot ohne Salz im Ofen, morgens ist es weg. Fand einen Fingernagel im Mehl und backte weiter. | fest | `kunigunde-pfister.json` |
| Leonhard Eisele, 51 | Schmied | Schlägt jede Nacht einen Nagel in seine Schwelle. Nagelt Türen am Rand zu, einmal war noch jemand drin. | fest | `leonhard-eisele.json` |

**Siedler, die mit den Ringen kommen**

| Figur | Ring | Wer | Geheimnisse | Stand | Datei |
|---|---|---|---|---|---|
| Agnes Ruoff, 33 | 1 | Hebamme und Knochenrichterin | Letzte aus einem Dorf im zweiten Ring. Elf Knoten für Kinder, die nicht geblieben sind. | fest | `agnes-ruoff.json` |
| Elsbeth Reiter, 37 | 1 | Wäscherin vom Erlenhof | Schnitt auf der Flucht das Laken durch, an dem ihre Mutter hing. | fest | `elsbeth-reiter.json` |
| Veit Reiter, 32 | 1 | Schafhirt ohne Herde, Elsbeths Bruder | Trieb die Schafe zwischen die Familie und die Rufe im Nebel. | fest | `veit-reiter.json` |
| Hedwig Saumer, 46 | 1 | Weberin vom unteren Rain | War selbst im Nebel. An ihrem Türgriff klebte ein Zettel „Niemand daheim“, obwohl sie dem Boten geöffnet hatte. | fest | `hedwig-saumer.json` |
| Mechthild Raitz, 15 | 2 | Laternenträgerin | Trägt einen Fingerknochen statt eines Dochts. Ließ in der letzten Nacht ihres Dorfs eine Lampe aus. | fest | `mechthild-raitz.json` |
| Salome Gruber, 68 | 2 | Totengräberin vom Mooranger | Schaufelte auf Weisung des Boten sechs leere Gräber zu. | fest | `salome-gruber.json` |
| Trude Moos, 10 | 2 | Gänsehirtin vom Schilfweg | Kannte den Welpennamen von Veits Hund. Las dreizehn Namen im Ruß der erloschenen Lampen. | fest | `trude-moos.json` |
| Ulrich Karg, 24 | 2 | Müllergeselle | Fand den Ehering seines Vaters in den ausgesiebten Dingen und warf ihn zurück ins Mehl. | fest | `ulrich-karg.json` |
| Hieronymus Strobl, 63 | 3 | Gerichtsschreiber | Schrieb das Urteil, nach dem der Nebel kam. Weiß von einer zweiten Abschrift, auf der Letzthof steht. | fest | `hieronymus-strobl.json` |
| Anselm Feder, 43 | 3 | Gerichtsschreiber für Zustellungen | Schrieb „Niemand daheim“ auf die Zettel, wenn jemand die Annahme verweigerte. | fest | `anselm-feder.json` |
| Dietrich Gassner, 56 | 3 | Imker von der alten Gerichtsgrenze | Verlor beim Einfangen eines Schwarms vierzig Jahre. | fest | `dietrich-gassner.json` |

### Fäden zwischen den Figuren

Kennt der Spieler alle Teile eines Fadens, schreibt der Meister seine Erkenntnis auf. Alle sieben stehen in `content/dorf/gespraeche.json` unter `_faeden`.

| Faden | Erkenntnis | Stand | Fundstelle |
|---|---|---|---|
| Was im Brunnen liegt | Glocke und das Zeug vom grünen Wagen liegen im selben Brunnen, aus dem alle trinken. | fest | `_faeden.brunnen` |
| Wer aus dem Nebel zurückkam | Etwas wartet draußen darauf, dass im Haus Imhof einer Platz macht. | fest | `_faeden.zurueck` |
| Wer nachts isst | Letzthof füttert seit Generationen etwas. Füttert es keiner, nimmt es sich die Kinder. | fest | `_faeden.brot` |
| Die Vergessenen | Der Nebel nimmt, an wen sich keiner mehr erinnert. Ottilies Hauptbuch hält Letzthof zusammen. | fest | `_faeden.vergessen` |
| Was den Toten gehört | Die Toten liegen nicht still, weil ihnen keiner gibt, was ihnen gehört. | fest | `_faeden.tote` |
| Das Urteil | Der Nebel ist eine Strafe. Ambros war Zeuge der Anklage. | fest | `_faeden.urteil` |
| Niemand daheim | Hedwig war zu Hause, als der Bote kam. Aus ihrer Weigerung wurde ein Zettel „Niemand daheim“ und daraus ein leeres Grab. | fest | `_faeden.fremde` |

### Leben im Dorf

| Was | Was existiert | Stand | Fundstelle |
|---|---|---|---|
| Dorfszenen | 150 kurze Gespräche zwischen den Bewohnern, die man im Vorbeigehen hört. Manche geben eine Spur zu einem Geheimnis. | fest | `content/dorf/szenen.json`, `docs/SZENEN.md` |
| Dorfereignisse | 60 Vorfälle mit Wahl: Tote, Streit, Nebel, Feste, Handel, Funde, Werkstatt, Fremde, Kinder, Vieh. | fest | `content/dorf/ereignisse.json`, `docs/EREIGNISSE.md` |
| Feste und Bräuche | Totenwache mit einem Stuhl aus jedem Haus, Reigen von Tür zu Tür, Krapfenschnappen, Kehraus mit Blumenkranz. | fest | `content/dorf/ereignisse.json` |
| Leben nach Siegen | Eigene Gespräche nach jedem Boss und nach dem Sieg an der Grenze. | fest | `content/dorf/szenen.json` |

### Randfiguren

| Figur | Was existiert | Stand | Fundstelle |
|---|---|---|---|
| Lorenz | Händler mit dem grünen Wagen, Ottilies Mann. Man findet nur seinen Wagen. | fest | `content/dorf/bewohner/ottilie-brandauer.json`, `anliegen/water.json` → `der-gruene-wagen` |
| Der andere Jost | Am Holzschlag zu sehen. Wer oder was er ist, bleibt offen. | fest | `anliegen/fog.json` → `der-andere-am-holzschlag` |
| Vroni | Magd der Hasenbauers. Leonhard hörte sie rufen, als er die Tür zunagelte. Man findet sie am Hof mit der offenen Tür. | fest | `anliegen/house.json` → `die-offene-tuer` |
| Vogt, Einnehmer, Boten | Leute des stillen Dorfs und des Gerichts, ohne Namen. | fest | `anliegen/trade.json` → `die-marktstunde`, `anliegen/field.json` → `der-zehnte-schatten`, `anliegen/visitor.json` → `der-brief-ohne-gesicht` |
| Wendelins Fahrgast | Sitzt nachts auf der hinteren Bank. Wer er ist, bleibt offen. | fest | `content/dorf/bewohner/wendelin-faehr.json` |
| Mutter der Geschwister Reiter | Blieb im Nebel zurück. Ihre Stimme rief zweimal zugleich. | angedeutet | `content/dorf/bewohner/elsbeth-reiter.json` |
| Bleß | Veits Hund. Veit redet ständig mit ihm. In manchen Texten sieht der Spieler ihn nicht, in anderen handelt er sichtbar. | fest | `content/dorf/bewohner/veit-reiter.json`, `content/dorf/szenen.json`, `content/dorf/ereignisse.json` (`die-tasche-der-gasse`) |
| Fremde am Tor | Blinder Kohlenmaler, Bader, Spielpfeiferin vom Moor, Frau mit der Wiege, Fremder mit dem Sündenrock, Frau mit den zwei Schalen. Sie kommen in je einem Ereignis vor, ihre Herkunft bleibt offen. | angedeutet | `content/dorf/ereignisse.json` |
| Begegnungen am Weg | Händler ohne Karren, Wanderarzt, Kind am Wegrand, Bote, Doppelgänger, Prozession. Man trifft sie, ihre Herkunft bleibt offen. | angedeutet | `content/wege/begegnungen.json` |

### Wesen im Nebel

Alle Wesen sind als Gegner **fest**, und jedes hat eine eigene Kampfregel (`docs/KAMPF.md`). Quelle ist `src/combat/wesen.ts`. Die meisten haben keine ausgeschriebene Herkunft.

| Gruppe | Wesen | Stand | Fundstelle |
|---|---|---|---|
| Ab Ring 0 | Ertrunkene, Hohler, Wollkind, Glockenbock, Ofenkachel | fest | `src/combat/wesen.ts` |
| Ab Ring 1 | Nachhallding, Lichtfresserin, Hunger, Bienenkorb, Garnwinde | fest | `src/combat/wesen.ts` |
| Ab Ring 2 | Vergessene, Gesichtsloser, Zählender, Vorkosterin, Grabspaten, Leichenmotte | fest | `src/combat/wesen.ts` |
| Ab Ring 3 | Gliederbündel, Richtwaage, Büttel, Mühlrad | fest | `src/combat/wesen.ts` |
| Bosse, Ring 0 bis 4 | Flutmutter, Stimmlose, Krähenmutter, Spiegelmann, Nebelkern. Der Nebelkern bewacht den Kompass. | fest | `src/combat/wesen.ts`, `docs/KAMPF.md` |

---

## 3. Fraktionen und Geheimbünde

**Einen Geheimbund gibt es bisher nicht**, weder im Code noch in Texten oder Docs. Als Macht mit eigenen Leuten gibt es nur das Gericht. Ein Fraktionssystem mit Ruf oder Zugehörigkeit gibt es im Code auch nicht, Vertrauen gilt je Person (`src/game/gespraech.ts`).

| Gruppe | Was existiert | Stand | Fundstelle |
|---|---|---|---|
| Das Gericht im dritten Ring | Verurteilte eine ganze Gegend zum Vergessen. Hat Schreiber, Boten, Gerichtsdiener, Siegel, Zellen und Archiv. | fest | `content/dorf/gespraeche.json` (`_faeden.urteil`), `content/dorf/bewohner/hieronymus-strobl.json` |
| Sein Zustand | Laut Strobls Beruf gibt es das Gericht nicht mehr. In Anliegen aus Ring 3 handelt es trotzdem weiter: Es pfändet, versteigert und stellt zu. | fest | `content/dorf/bewohner/hieronymus-strobl.json`, `anliegen/house.json` → `die-pfaendung`, `anliegen/trade.json` → `das-hoechste-gebot` |
| Frühere Prozesse | Gegen Hexen, Brunnenvergifter und Meister, mit Folter. Nur eine Zeile. | angedeutet | `content/dorf/bewohner/hieronymus-strobl.json` (`lore.source`) |
| Abgabenverwaltung | Zehnthaus, Einnehmer, Vogt und Zollsteg am stillen Dorf. Wie sie zum Gericht stehen, wird nicht erklärt. | angedeutet | `anliegen/field.json` → `der-zehnte-schatten`, `anliegen/trade.json` → `die-marktstunde`, `anliegen/visitor.json` → `das-freie-geleit` |
| Imkerzunft | Dietrich erkennt ihre Jahresnägel in einem Pfosten. Die einzige erwähnte Zunft. | angedeutet | `content/dorf/bewohner/dietrich-gassner.json` (`das-jahr`) |
| Nachtwache | Der alte Meister schreibt von Wachen, Ablösung und Wachbuch. In Dorfereignissen stehen auch heute Leute auf Wache. Eine Gruppe mit Führung oder Namen ist sie nicht. | fest | `content/geschichte/seiten.json` (`r0-kreis`, `r0-stunden`), `content/dorf/ereignisse.json` (`das-klopfen-der-wache`, `die-kleine-abloesung`) |
| Kette der Meister | Ein Amt, keine Gruppe. Wer die offene Werkstatt annimmt, übernimmt es, ohne Ernennung. | angedeutet | `docs/GESCHICHTE.md` (Abschnitt 4), `content/nebel/nebel.json` |
| Mitwisser im Dorf | Einzelne kennen Geheimnisse anderer und schweigen. Eine Absprache des ganzen Dorfs gibt es nicht. | fest | `content/dorf/bewohner/*.json` (`knownBy`, `bonds`) |
| Ein Kult aus Angst | Nur eine Idee für ein mögliches Spätspiel, nicht gebaut. | angedeutet | `CONCEPT.md` („automation of ideas“) |

---

## 4. Götter und Glaube

**Einen benannten Gott, ein Pantheon oder eine ausgearbeitete Lehre gibt es nicht.** Es gibt kirchliche Formen, Redensarten und Volksglauben.

| Punkt | Was existiert | Stand | Fundstelle |
|---|---|---|---|
| Kapelle und Mesner | Ambros hütet die Kapelle. Einen Pfarrer gibt es unter den Bewohnern nicht. | fest | `content/dorf/bewohner/ambros-zehnder.json` |
| Ein Pfarrer | Salome sagt einmal, jemand habe gelesen „wie der Pfarrer“. Mehr steht dazu nirgends. | angedeutet | `content/dorf/szenen.json` (`lauter-lesen`) |
| Gottesdienst | Kanzel, Gebet, Litanei, Segen, Amen, Stola, Kollekte, Opferstock, Sonntag. Ambros übernimmt das selbst, obwohl er nur Mesner ist. | fest | `content/anliegen/mind.json`, `content/anliegen/dead.json` |
| Taufname | Ambros' Taufname steht auf der zweiten Abschrift. Der Name selbst wird nie genannt. | fest | `src/game/gespraech.ts` (`taufname`), `docs/GESCHICHTE.md` |
| „Gott“, „Herrgott“, „Teufel“, „Hölle“ | Nur als Redensart, etwa „Vergelt's dir Gott“. Keine Figur, kein Wirken. | angedeutet | `content/stimmen/`, `content/anliegen/mind.json` |
| „Das andere Ufer“ | Wendelins Sprachfilter ersetzt „Gott“ durch „das andere Ufer“. Mehr steht dazu nirgends. | angedeutet | `content/dorf/bewohner/wendelin-faehr.json` (`replace`) |
| Bildstöcke und Schreine | Bildstock am Rain, Bildstock der Schreiber, kleiner Schrein am Weg mit Zähnen und Haaren. Wem sie gelten, ist offen. | fest | `anliegen/dead.json` → `das-wachs-im-mund`, `anliegen/visitor.json` → `die-frau-aus-den-falten`, `content/wege/begegnungen.json` (`schrein-klein`) |
| Geweihte Stoffe | Eigenschaft „Geweiht“ an acht Zutaten: Weihwasser, Weihrauch, Kerzenstumpf, Totenkerze, Holunder, Bernstein, Silberstaub, Glockenbronze. | fest | `src/magic/grammar/materials.ts`, `src/magic/grammar/tags.ts` |
| Wer oder was sie geweiht hat | Wird nicht gesagt. | angedeutet | `src/magic/grammar/tags.ts` |
| Opfergaben an den Nebel | Halbes Brot am Rand, kleines Brot im Ofen. Der Brauch geht mindestens auf Walburgas Großmutter zurück. | fest | `content/dorf/bewohner/walburga-imhof.json`, `content/dorf/bewohner/kunigunde-pfister.json` |
| Was gefüttert wird | Bleibt ohne Namen und Gestalt. | angedeutet | `content/dorf/gespraeche.json` (`_faeden.brot`) |
| Totenbräuche | Münzen auf den Augen, gute Worte am Grab. | fest | `content/dorf/bewohner/wendelin-faehr.json`, `content/dorf/bewohner/salome-gruber.json` |
| Beichte beim Fremden | Ein Fremder näht für jede gebeichtete Schandtat einen Flicken an seinen Rock und will sie forttragen. | angedeutet | `content/dorf/ereignisse.json` (`der-suendenrock`) |
| Glocke und Häuser | Ambros glaubt, jedes Läuten koste ein Haus. Der Faden „Was im Brunnen liegt“ übernimmt das als Erkenntnis. | fest | `content/dorf/bewohner/ambros-zehnder.json`, `content/dorf/gespraeche.json` |
| Aberglaube beim Brauen | Zehn Sprüche, etwa Salz über die linke Schulter oder rotes Garn um den Topf. Sie sagen nichts Wahres über die Magie. | fest | `src/game/geruechte.ts` (`SUPERSTITIONS`) |

---

## 5. Regeln der Welt

### Magie

| Regel | Was gilt | Stand | Fundstelle |
|---|---|---|---|
| Feste, verborgene Gesetze | Jede Welt würfelt ihre Gesetze neu aus. Derselbe Versuch unter denselben Umständen gibt immer dasselbe Ergebnis. | fest | `CONCEPT.md`, `src/game/knowledge-general.ts` |
| Eigenschaften mit zwei Polen | Zwölf mögliche Themen, etwa Hitze, Gewicht, Gedächtnis oder Schwelle. Die Namen wechseln je Welt. Jede Eigenschaft zeigt sich an genau einem Sinn. | fest | `src/magic/grammar/archetypes.ts`, `src/magic/grammar/channels.ts` |
| Die verborgene Eigenschaft | Eine weitere Achse gehört dem Nebel. Kein Sinn zeigt sie, erst der Nebelkompass. | fest | `src/magic/generate/world.ts`, `docs/NEBEL.md` |
| Siebzehn Wirkungen | Läutern, Binden, Enthüllen, Besänftigen, Heilen, Abwehren, Bewahren, Locken, Verankern, Öffnen, Versiegeln, Austreiben, Vergessen, Beleben, Verstummen, Bannen, Trennen. | fest | `src/magic/grammar/effects.ts` |
| Neun Gefäße | Von der Tonschale bis zur Bernsteinphiole. Jedes trägt nur eine bestimmte Menge und bestimmt die Form des Ergebnisses. | fest | `src/magic/grammar/vessels.ts` |
| Umstände zählen | Tageszeit, Wetter und Mond können das Ergebnis ändern. | fest | `src/game/clock.ts`, `src/game/knowledge-general.ts` |
| Gefahr | Zu viel lässt ein Gefäß platzen, vorher gibt es eine Warnung. Starke Reste werden zu Nebenwirkungen. | fest | `src/game/knowledge-general.ts`, `src/magic/grammar/archetypes.ts` |
| Dorfwissen ist unzuverlässig | Hinweise können stimmen, halb stimmen, verschoben, verkehrt oder reiner Aberglaube sein. | fest | `src/game/geruechte.ts`, `docs/codex/regeln.md` |
| Alles ist lösbar | Jeder Ring wird vor dem Öffnen geprüft. | fest | `CONCEPT.md` |
| Allgemeinwissen | Kleine Einsichten, die in jeder Welt gelten und einen verlorenen Lauf überdauern. | fest | `src/game/knowledge-general.ts` |
| Handgriffe | Zwölf bleibende Fertigkeiten, gezählt über alle Läufe und in jeder Welt gleich. | fest | `src/game/handgriffe.ts`, `docs/GARTEN.md` |
| Nebelblüten | Jede Gartenpflanze trägt bis zu drei. Sie öffnen sich zu ihrer Stunde, ihrem Mond und ihrem Wetter. Je drei Blüten weicht der Nebel um eine Stufe. | fest | `content/garten/garten.json`, `src/game/garten.ts` |
| Erde | Sie wird mit jeder Ernte besser, nicht schlechter. | fest | `src/game/garten.ts`, `src/game/knowledge-general.ts` |
| Tote beleben | Bei „Beleben“ steht als Verwendung „vielleicht Tote“. Eine Regel dazu gibt es nicht. | angedeutet | `src/magic/grammar/effects.ts` |

### Nebel

| Regel | Was gilt | Stand | Fundstelle |
|---|---|---|---|
| „Das Vergessene“ | Magischer Nebel. Gewöhnliches Licht und Feuer helfen nicht. | fest | `CONCEPT.md`, `content/nebel/nebel.json` (`fragmente`) |
| Er ist eine Strafe | Ein Gericht verurteilte die Gegend zum Vergessen. Eine Strafe kann man aufheben. | fest | `content/dorf/gespraeche.json` (`_faeden.urteil`) |
| Er nimmt Erinnerung | Wen der Nebel nimmt, den vergisst man. Namen verblassen auch im Buch des Spielers. | fest | `src/game/knowledge-general.ts`, `src/game/gespraech.ts` (`verblasst`) |
| Er kommt nachts näher | Skala von 0 bis 10, Start bei 2. Unterwegs verschluckt er Häuser vom Rand her. Bei 10 ist Letzthof verloren. | fest | `src/game/balance.ts`, `src/game/run.ts` |
| Er weicht vor der Werkstatt | Mit genug Ausbauten steigt ihr Rang. Jeder der vier Ränge drückt den Nebel eine Stufe zurück. | fest | `src/game/ausbau.ts` |
| Laternen | Der Brennstoff muss ein Bann sein und dem Nebel an jeder seiner Eigenschaften widersprechen. | fest | `src/game/knowledge-general.ts`, `docs/NEBEL.md` |
| Ringe öffnen | Ring 0 braucht vier haltende Laternen, danach sind es drei. Ab Ring 1 müssen sie zwei Nächte in Folge halten. | fest | `src/game/nebel-werte.ts`, `src/game/run.ts` |
| Nebelzungen | Legen sich nachts auf Beete, Brunnen, Krämer oder Laternenpfähle. Sie liegen, rufen oder zehren. | fest | `src/game/nebel.ts`, `docs/NEBEL.md` |
| Bannzeichen | Ein Trank mit Bannen, Versiegeln oder Abwehren schützt einen Ort für einige Nächte. | fest | `src/game/nebel-werte.ts` |
| Der Ruf | Bei hohem Nebel geht nachts jemand schlafend zum Rand. Man kann ihn bis zur Dämmerung wecken. | fest | `content/dorf/gespraeche.json` (`_ruf`) |
| Anomalien | Gebräue mit Nebelanteil zeigen Zeichen, die zu keinem Gesetz passen. | fest | `src/game/nebel.ts`, `docs/NEBEL.md` |
| Siegel des Gerichts | Wo es liegt, hält der Nebel Abstand. Übergibt Hieronymus es, sinkt der Nebel. | fest | `content/dorf/bewohner/hieronymus-strobl.json`, `src/game/gespraech.ts` (`FOLGEN`) |
| Schmale Wege | Hinaus geht es nur mit einem Anliegen, später auch zur Grenze. Ein Schritt in den Nebel ist ein Kampf. | fest | `docs/WEGE.md` |
| Fünf Wegstimmungen | Still, horchen, Schwaden, Lichter, folgt. | fest | `docs/WEGE.md`, `content/wege/wege.json` |
| Zeit im Nebel | Dietrich verlor dort vierzig Jahre. Eine allgemeine Regel gibt es nicht. | angedeutet | `content/dorf/bewohner/dietrich-gassner.json` |
| Nebel mit Körperteilen | In Dorfereignissen zeigt er einen Arm, ein gelbes Auge, ein Ohr und einen Atem. Was dahintersteckt, bleibt offen. | angedeutet | `content/dorf/ereignisse.json` (`der-wischlappen`, `der-hueter-draussen`, `das-grosse-ohr`, `die-atempausen`) |
| Sieg | Halten die Grenzlaternen drei Nächte in Folge, gibt der Nebel Namen, Häuser und Menschen zurück. | fest | `src/game/nebel-werte.ts`, `content/nebel/nebel.json` (`grenze`, `epilog`) |

### Tod und Verschwinden

| Regel | Was gilt | Stand | Fundstelle |
|---|---|---|---|
| Verschwinden statt Sterben | Bewohner gehen im Spiel durch den Nebel verloren. Einen eigenen Zustand „tot“ für sie gibt es nicht. | fest | `src/game/run.ts`, `src/game/fort.ts` |
| Rückkehr | Wer wegen eines versäumten Anliegens verschwindet und noch gebraucht wird, steht nach vier Nächten wieder am Tor. | fest | `src/game/fort.ts`, `src/game/balance.ts` |
| Heimkehrer sind verändert | Als allgemeine Regel nur im Doc. Im Spiel zeigt es sich an Jost. | angedeutet | `docs/codex/regeln.md`, `content/dorf/bewohner/jost-imhof.json` |
| Verletzte und Obdachlose | Versäumte Anliegen können verletzen oder ein Haus kosten. Beides heilt mit der Zeit. | fest | `src/game/folgen.ts` |
| Unruhige Tote | Tote kauen, klopfen, rufen und wollen heim. | fest | `content/anliegen/dead.json`, `content/dorf/gespraeche.json` (`_faeden.tote`) |
| Was nach dem Tod kommt | Kein Jenseits beschrieben. | angedeutet | `docs/codex/regeln.md` („Tote wollen heim“) |
| Niederlage im Kampf | Der Spieler stirbt nicht. Jemand findet ihn am Tor, und der Nebel ist näher. | fest | `src/game/journey.ts` |
| Ende eines Laufs | Letzthof ist verloren, sobald der Nebel die Werkstatt erreicht. Die Enden unterscheiden, ob dann noch Bewohner da sind. Danach beginnt eine neue Welt. | fest | `src/game/geschichte.ts`, `src/game/run.ts`, `CONCEPT.md` |
| Tod des Meisters | Drei Enden sind geschrieben (`nl-zeuge`, `nl-blaetter`, `nl-meister`), aber nicht erreichbar. | angedeutet | `content/geschichte/enden.json`, `src/game/geschichte.ts` |
| Zwanzig Enden | Zehn für den Sieg, zehn für die Niederlage, einschließlich der drei unerreichbaren. | fest | `content/geschichte/enden.json` |
| Träume | Vierzig Träume des Spielers. Sie gelten ausdrücklich nicht als Beweis. | fest | `content/geschichte/traeume.json`, `docs/GESCHICHTE.md` (Abschnitt 5) |

---

## 6. Ton und Stil

Hier heißt **fest**: als Regel festgelegt. Hauptquelle ist `docs/codex/regeln.md`.

| Regel | Inhalt | Stand | Fundstelle |
|---|---|---|---|
| Grundton | Unheimlich und gefährlich, nicht gemütlich. | fest | `docs/codex/regeln.md`, `CONCEPT.md` |
| Konkret statt vage | Greifbare Dinge statt Adjektive: „Die Eimer kommen innen braun herauf.“ | fest | `docs/codex/regeln.md` |
| Humor | Trocken und schwarz. Schreckliches wird beiläufig gesagt. | fest | `docs/codex/regeln.md` |
| Jeder verbirgt etwas | Jede Person hat Geheimnisse und eine Standardlüge. | fest | `docs/codex/regeln.md` |
| Wahn ist erlaubt | Jede Person hat mindestens eine völlig verrückte Eigenheit mit Folgen im Spiel. | fest | `docs/codex/regeln.md` |
| Wenig Poesie | Höchstens jeder zehnte Satz, bei Wahn öfter. Keine Fantasy-Floskeln. | fest | `docs/codex/regeln.md` |
| Sprache | Deutsch, alle duzen einander. Dialekt nur als Würze. | fest | `docs/codex/regeln.md` |
| Namen | Alte, ländliche deutsche Namen. Nachnamen aus Handwerk, Flur und Hof. | fest | `docs/codex/regeln.md` |
| Technikstand | Handwerk wie in der frühen Neuzeit. | fest | `docs/codex/regeln.md` |
| Keine Rezepte im Text | Figuren beschreiben, was falsch ist, nie die Lösung. Magiewissen kommt nur über Platzhalter. | fest | `docs/codex/regeln.md` |
| Harte Grenzen | Keine sexuelle Gewalt, nichts Sexuelles mit Minderjährigen, Gewalt gegen Kinder wird nie beschrieben, keine echten Personen, Marken oder Orte. | fest | `docs/codex/regeln.md` |
| Stimme des alten Meisters | Schreibt nah an seinen Händen, urteilt erst über andere. Später fehlen ihm die Wörter. | fest | `docs/GESCHICHTE.md` (Abschnitt 5), `content/geschichte/seiten.json` |
| Bild | Pixelart, Gebiete und Kacheln neu gezeichnet. | fest | `CONCEPT.md` |
| Klang | Vorerst kein Ton. | fest | `CONCEPT.md` |

---

## 7. Offene Fragen

### Bewusst offen gelassen

Laut Docs oder Texten sind diese Punkte ungeklärt. Der Stand bezieht sich auf die Antwort: Es gibt höchstens Hinweise.

| Frage | Stand | Fundstelle |
|---|---|---|
| Woher kommt der Spieler? | angedeutet | `docs/GESCHICHTE.md` (Abschnitt 5) |
| Was hat es mit dem Gericht auf sich? | angedeutet | `docs/GESCHICHTE.md` (Abschnitt 5) |
| Haben die Angezeigten etwas Unrechtes getan? | angedeutet | `docs/GESCHICHTE.md` (Abschnitt 1) |
| Warum liegt im stillen Dorf ein Notizbuch in deiner Handschrift? | angedeutet | `content/nebel/nebel.json`, `docs/GESCHICHTE.md` (Abschnitt 5) |
| Wer waren die vielen Meister, und für wen ist das frische Grab? | angedeutet | `content/nebel/nebel.json`, `docs/GESCHICHTE.md` (Abschnitt 5) |
| Wer im Haus Imhof soll Platz machen? | angedeutet | `docs/GESCHICHTE.md` (Abschnitt 3) |
| Hätte die Laterne das Haus am Moorweg gerettet? | angedeutet | `docs/GESCHICHTE.md` (Abschnitt 4) |
| Wie viel Zeit lag zwischen Urteil, ersten Verlusten und Amtswechsel? | angedeutet | `docs/GESCHICHTE.md` (Abschnitt 4) |

### Noch nicht entschieden oder nicht gebaut

Der Stand bezieht sich auf die Sache selbst: „Fest“ heißt, sie ist schon im Spiel.

| Frage | Stand | Fundstelle |
|---|---|---|
| Bleibt der Name „Letzthof“? Er ist als Arbeitstitel markiert. | fest | `content/dorf/siedlung.json` |
| Wie lang soll ein Lauf sein? | angedeutet | `CONCEPT.md` („Open questions“) |
| Bleiben Garten und Laternen der Hauptfortschritt? | fest | `CONCEPT.md` („Open questions“) |
| Kommt das Spätspiel mit Gerüchten, Ängsten und Glauben? Ja: das Gerede im Dorf und die Bräuche, die daraus werden. Eine Bibliothek und einen Kult gibt es nicht. | fest | `docs/GEREDE.md`, `content/dorf/gerede.json` |
| Sollen Nebelzungen auch Häuser treffen? | angedeutet | `docs/NEBEL.md` („Offen“) |
| Bekommt der Nebel eigene Gesetze im Generator? | angedeutet | `docs/NEBEL.md` („Offen“) |
| Kann der Meister sterben? Die Enden dafür warten. | angedeutet | `content/geschichte/enden.json` |

### Lücken und Widersprüche im Bestand

Das fiel beim Lesen auf. Hier ist jeder Punkt am Text oder Code belegt, die Lösung fehlt.

| Punkt | Stand | Fundstelle |
|---|---|---|
| `docs/MAGIC.md` wird als Grundlage genannt, fehlt aber auf diesem Branch. Es liegt nur auf `claude/project-thread-3ylimx`. | fest | `CONCEPT.md`, `docs/GESCHICHTE.md` |
| `docs/GESCHICHTE.md` beschreibt zwölf Bewohner und sechs Fäden. Im Spiel sind es zwanzig und sieben. | fest | `docs/GESCHICHTE.md`, `content/dorf/bewohner/`, `content/dorf/gespraeche.json` |
| Die Ringtabelle in `docs/KAMPF.md` nennt zehn gewöhnliche Wesen. Im Code und in der Tabelle der Eigenarten sind es zwanzig. | fest | `docs/KAMPF.md`, `src/combat/wesen.ts` |
| `CONCEPT.md` nennt drei Laternen je Ring. Im Code braucht Ring 0 vier. | fest | `CONCEPT.md`, `src/game/nebel-werte.ts` |
| `docs/EREIGNISSE.md` nennt das Fenster für Dorfereignisse noch offen. Es ist inzwischen eingebaut. | fest | `docs/EREIGNISSE.md`, `src/ui/ereignis.ts` |
| Bleß ist einmal unsichtbar und einmal ein Hund, den alle sehen. | fest | `content/dorf/ereignisse.json` (`die-tasche-der-gasse`), `content/dorf/szenen.json` (`zwei-kurze`) |
| Das Gericht gibt es laut Strobl nicht mehr, es handelt aber weiter. | fest | `content/dorf/bewohner/hieronymus-strobl.json`, `anliegen/house.json` → `die-pfaendung` |
| Die zweite Abschrift nennt Letzthof, das Datum der Vollstreckung ist aber noch leer. Trotzdem nimmt der Nebel dort schon Häuser. | fest | `anliegen/mind.json` → `die-zweite-abschrift`, `src/game/run.ts` |
| Ambros ist nur Mesner und kann nicht lesen, steht in Anliegen aber auf der Kanzel und gibt den Segen. | fest | `content/dorf/bewohner/ambros-zehnder.json`, `anliegen/mind.json` |
| Der Nebeltext spricht vom „Krämer“, im Laden steht aber die Krämerin Ottilie. | fest | `content/nebel/nebel.json`, `content/dorf/bewohner/ottilie-brandauer.json` |
| Schänke, Schmiede, Backstube und Friedhof haben noch kein Gebäude auf der Karte. | fest | `src/world/szene.ts` |
