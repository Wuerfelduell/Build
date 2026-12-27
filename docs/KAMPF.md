# Kampf: Wesen, Phasen, Ankündigungen

Grundlage ist MAGIC.md Abschnitt 18 (Schaden ist Physik: jeder Pol jeder wachen Achse ist eine Schadensart). Dieses Blatt beschreibt, was darauf aufbaut. Code: `src/combat/fight.ts`. Zahlen: `src/combat/werte.ts`. Wesen: `src/combat/wesen.ts`. Seb balanciert beide Datendateien selbst.

## Prüfen

- `npm run kampf -- [seeds] [offset]`: Balance-Bericht. Für jeden Ring, jedes Wesen und den Boss: wie oft der Kampf-Bot **ungeschwächt** gewinnt, wie viele Runden und Tränke er braucht (nachts, alle fünf Wetter).
- `npm run loesbar`: der volle Lösbarkeits-Check. Pro Ring jetzt auch `Boss 5/5 (ungeschwächt x/5)`.
- Ein Wesen, das der Bot mit den in diesem Ring brau­baren Wurftränken nicht schlägt, kommt so nie ins Spiel: `spawnCreature`/`spawnBoss` würfeln neu oder schwächen es, bis er gewinnt (Seb: alles muss lösbar sein).

Der Bot spielt fair, nicht perfekt: gutes Timing (nie genau), pariert jeden zweiten Schlag, weicht dem angekündigten schweren Schlag aus (parieren geht da nicht), verschwendet keine Tränke auf eine Kruste oder ein geschwundenes Wesen, wirft Besänftigen/Abwehren, wenn ein schwerer Schlag kommt. Höchstens `BOT.maxPotions` Tränke (Bosse `+ BOT.bossExtra`).

## Kampfplatz

`npm run dev`, dann `localhost:5173/arena.html`: jedes Wesen in jedem Ring direkt im echten Kampffenster, ohne Spielstand. Mit `?art=buettel&ring=3&gestalt=1&absicht=wueten&flaschen=4&leben=24&welt=LOESBAR-0` springt die Seite gleich an eine Stelle (`tools/arena.ts`). Im gebauten Spiel ist sie nicht dabei.

## Der Zug (wie in Nebelakten)

Der Ablauf folgt Nebelakten (`src/core/Combat.js`, `CombatGegner.js`, `kampfWerte.js` dort):

- **Dein Zug:** Zuschlagen (Leertaste) läuft über den Taktbalken. Dunkelgrün gut, hellgrün genau, der kleine rote Kern in der Mitte ist ein **Meistertreffer** (× `GRADE_MULT.meister`). Ein Schlag gibt `apPerStrike` Sammlung, ein genauer oder Meistertreffer `apPerPerfect`. Fläschchen kosten Sammlung.
- **Ansage:** Über dem Wesen steht, was es als Nächstes tut, wie in Nebelakten mit Namen der Attacke, Zahl der Schläge, Schadensart und Schaden je Schlag („Als Nächstes: Nasser Griff (2 Schläge) · Glut 3 · Frost 2“) und Warnungen („⚠ nicht parierbar, ausweichen!“, „in Rage: setzt nach!“, „Treffer heilen es“). Die Anzeige ist immer der aktuelle Stand: Wirfst du Besänftigen, steht dort, dass es sich nicht rührt. Hast du etwas getrunken, steht bei jedem Schlag, ob dein Trank ihn **fängt** (gleiches Vorzeichen) oder **schlimmer macht** (Gegenpol). Das macht Trinken zu einer echten Entscheidung.
- **Gegnerzug am Stück:** Ansage, kurze Pause (`telegraph`), dann ein Ring je Schlag (`telegraph`: ab Runde 3 kürzer). Ein Ring erscheint erst, wenn der vorige eingeschlagen hat (`ringGap`). Jeder Ring schließt sich mit eigener Kurve (`RING_CURVES`: linear, schnell-langsam, stocken, Finte …). Gewöhnliche Wesen nutzen die sanften fünf (`RING_CURVES_SANFT`), Bosse alle und wechselnde Takte (`RHYTHMS`: anziehen, bremsen, zögern, Salve). Vorlauf: erster Ring `ringLeadFirst`, Folgeringe `ringLeadFollow`, Locken verlängert ihn.
- **Abwehr wie in Nebelakten:** **Leertaste weicht aus** (± `WINDOW.dodge`), **F pariert** (± `WINDOW.parry`, gibt Sammlung und einen kleinen Konter). Zu frühe Drücke (mehr als `earlyLimit` vor dem Einschlag) zählen noch nicht.
- **Was schiefging, steht da** (2026-12-27): Der Taktbalken bleibt kurz stehen und zeigt, wo die Marke war („Gut getroffen, etwas zu früh“). Bei der Abwehr steht „Zu früh“, „Knapp zu spät“ und so weiter. Ein zu früher Druck verbraucht die Abwehr für diesen Schlag, der Ring läuft aber zu Ende und der Schlag trifft erst dann (wie in Nebelakten). Ein Druck kurz nach einem verpassten Schlag (`nachDruck`) gilt diesem und verdirbt nicht den nächsten; doppelte Drücke (`prellen`) und der Druck, der den Balken geöffnet hat (`QTE.erst`), zählen nicht.
- **Der schwere Schlag** (nach „holt aus“) kommt als langer, gerader, goldener Ring (`heavyLead`) und ist **nicht parierbar**: nur Ausweichen, Besänftigen/Abwehren/Vergessen vorher, oder einstecken.
- **Gegenschlag:** Alle Schläge einer Runde pariert (auch vom Bann abgehalten) → am Rundenende ein voller Schlag (`riposteMult`), mit Salbe, wenn der Stock gesalbt ist.
- **Bosse in ihrer letzten Gestalt** hängen manchmal einen Schlag an (`followupChance`, Ansage „in Rage: setzt nach!“).
- **Blöße:** Kommst du ohne Treffer durch eine Runde (ausgewichen oder teils pariert), macht dein nächster Schlag `bloesse` mehr.
- **Genau zählt:** Genaue Schläge und Meistertreffer machen auch mit dem bloßen Stock mehr (`strikeExtra`).
- **Zerfasern:** Lange Kämpfe zehren am Wesen: ab Runde `zerfasern.ab` macht jeder Schlag 1 mehr, alle `zerfasern.alle` Runden noch 1. Nur mit dem Stock dauert der erste Boss damit etwa 8 bis 10 statt 11 bis 18 Runden, der von Ring 1 etwa 10 bis 12. Tränke bleiben der schnellere Weg.
- **Stil:** Fällt das Wesen durch einen Meistertreffer, einen Gegenschlag oder einen Konter beim Parieren, liegt `BEUTE.styleBonus` mehr von der letzten Zutat da.
- **Ergebnis:** Nach dem Kampf stehen Runden, ausgeteilter und eingesteckter Schaden, Paraden, Gegenschläge und die Beute. Ein **sauberer Sieg** (kein Schaden eingesteckt) lässt `BEUTE.cleanBonus` mehr von der ersten Zutat liegen.

Attackennamen: `strike` je Wesen in `wesen.ts`, sonst `ATTACK_NAME` je Absicht.

## Eigenarten: jedes Wesen will etwas anderes (2026-12-22)

Jede Art hat genau eine eigene Regel (`eigen` in `wesen.ts`, Text in `EIGEN_TEXT`, Zahlen in `werte.ts` `EIGENART`, Regeln in `fight.ts` `eigenEnde`/`eigenMult`). Sie steht im Kampf unter der Ansage, mit der Antwort darauf. Jede Antwort geht auch ohne Trank.

| Wesen | Eigenart | Antwort |
|---|---|---|
| Ertrunkene | nach einem Treffer läuft dein nächster Takt schneller | nicht treffen lassen |
| Hohle | ein genauer Schlag lässt ihn wanken | genau zielen |
| Wollkind | dein Konter beim Parieren zählt doppelt | parieren |
| Glockenbock | läuft beim schweren Schlag ins Leere, wenn du ausweichst: benommen | dem schweren Schlag ausweichen |
| Ofenkachel | ein genauer Schlag sprengt die Kruste | genau zielen |
| Nachhallding | derselbe Zug zweimal wirkt nur halb | abwechseln |
| Lichtfresserin | ihre Ringe verlöschen auf halbem Weg, kommen aber immer gleich schnell | mitzählen, Enthüllen |
| Hunger | nährt ihn ein Trank, verdaut er eine Runde lang | auch der falsche Trank hilft |
| Bienenkorb | Rauch betäubt ihn eine Runde | Rauch |
| Garnwinde | Fläschchen kosten 1 Sammlung mehr | eine Parade reißt den Faden ab (bis zur nächsten Gestalt) |
| Vergessene | kommst du ohne Wunde durch, vergisst sie dich eine Runde | sauber abwehren |
| Gesichtsloser | du siehst nur die Zahl der Schläge | genauer Schlag, Enthüllen; ab Gestalt 2 lesbar |
| Zählender | ein Schlag, zwei, drei, von vorn | alle parieren: zurück auf eins |
| Vorkosterin | erster Trank je Gestalt halb, danach × 1,3 | den schwächsten zuerst |
| Grabspaten | drei Runden mit Wunde: du rutschst ins Grab | Runden ohne Wunde schütten es zu |
| Leichenmotte | das helle Feld in deinem Takt wandert | mitgehen, Enthüllen |
| Gliederbündel | ein Treffer ab 5 schlägt ein Glied ab (ein Schlag weniger) | kräftig zuschlagen |
| Richtwaage | Wurf nach Schlag × 1,4, Schlag nach Wurf + 3 | abwechseln |
| Büttel | trifft der letzte Schlag, hängt ein Fläschchen am Haken | eine Parade holt es zurück; nach dem Kampf hast du es in jedem Fall wieder |
| Mühlrad | dreht alle drei Runden seine stärkste Achse um | Zähler beachten, Verankern |
| **Flutmutter** | das Wasser steigt, bei 4 kommt die Flutwelle | genaue Schläge und Tränke drücken es zurück |
| **Stimmlose** | hinter Echos nimmt sie nur halben Schaden | Echos parieren, Rauch |
| **Krähenmutter** | alles pariert: die Krähen stieben auf, sie ist enthüllt | parieren |
| **Spiegelmann** | jeder zweite Ring wächst von innen nach außen | auf den gestrichelten Kreis achten |
| **Nebelkern** | trägt je Gestalt eine bekannte Eigenart: Nachhall, Licht, Gesicht, Zählen | was du unterwegs gelernt hast |

**Takt:** Jede Art schlägt immer mit denselben Ringkurven und demselben Rhythmus (`takt` in `wesen.ts`), damit man sie kennenlernen kann. Nur Bosse wechseln.

**Keine Wiederholung:** Kruste und Schwinden kommen nie zweimal hintereinander, wenn das Wesen etwas anderes kann; dreimal dasselbe ist selten (`WIEDERHOLUNG`).

## Lesbarkeit und Treffergefühl (2026-12-27)

- **Ansage:** je Schlag eine Raute mit Schaden und Art, darunter kurze Warnungen (auch „deine Treffer wirken nur halb“ und „nichts trifft es jetzt, nur Rauch“). Während es zuschlägt, steht dort „Jetzt“ statt „Als Nächstes“.
- **Auf dem Knopf steht, was dafür oder dagegen spricht** (`zugHinweis` in `fight.ts`): Kruste, geht hindurch, zweimal gleich, Echos davor, Blöße. Was der Hüter nicht lesen kann (Taub, Gesichtsloser), verrät auch der Knopf nicht.
- **Über den Figuren** steht, was gewirkt hat und was nicht (`Zeichen` mit `gut` und `du`): „Prallt ab“, „Nur halb“, „Blöße!“, „Gegenschlag!“, „Fluch: Klamm“.
- **Neue Gestalt:** Der Kampf hält kurz an (`wandelPause`, jeder Druck geht weiter) und sagt, was der Wandel bedeutet (`lage.wandel`). Zu zweit entfällt die Pause.
- **Bewegung:** Der Stock ist schon unterwegs, während der Balken steht; das Wesen holt über die ganze Zeit des Rings aus und stößt beim Einschlag zu. Handys vibrieren kurz bei Wunden und Paraden.
- **Ergebnis:** zählt auf, wie die Schläge abgewehrt oder verfehlt wurden, und nennt nach einer Niederlage die Regel des Wesens.

## Zwei weitere Züge und das Wanken

- **Voller Schwung** (Taste 2, `KAMPF.schwung`): kostet 3 Sammlung, macht 6/8/11 Schaden, bricht Krusten, lässt das Wesen wanken. Die Marke läuft schneller. Damit hat Sammlung auch ohne Fläschchen einen Zweck.
- **Wappnen** (Taste 3, `KAMPF.wappnen`): kein eigener Schlag, dafür breitere Fenster, halbe Wunden, +1 Sammlung.
- **Wanken** (`KAMPF.wanken`): Ein Wurf, der den **Gegenpol** der stärksten Achse mit mindestens 6 Schaden trifft, oder ein Voller Schwung nimmt dem Wesen die gesammelte Kraft und einen Schlag (ein einzelner Schlag trifft halb). Danach steht es 1 Runde fest, Bosse 2.
- **Parierte Echos zerfallen.** Der schwere Schlag nimmt höchstens `heavyMax` (halbes Leben).
- Tasten 4 bis 9 greifen zu den Fläschchen. Auf dem Knopf steht, was dieser Sud eben bewirkt hat. Das Protokoll nennt die Pole („Flut gegen Dürre: doppelt“).
- Im allerersten Kampf eines Spielers kommen die zwei neuen Züge erst ab Runde 3 dazu.

**Messen wie ein Mensch:** `node --experimental-transform-types --no-warnings tools/kampf-spieler.ts [Welten] [Fläschchen] [Kämpfe je Art]` spielt mit Fehlern statt perfekt.

## Wer was kann (neue Bewegungen, 2026-12-20)

Ring 0 bleibt zum Lernen schlicht (nur die Flutmutter wütet in ihrer letzten Gestalt). Ring 1 zehrt (Nachhallding, Lichtfresserin, Stimmlose), der Hunger wütet in seiner letzten Gestalt statt eines Extraschlags. Ring 2: der Zählende und die Krähenmutter wüten. Ring 3 spiegelt (Gesichtsloser in Gestalt 2, Spiegelmann oft), das Gliederbündel wütet zuletzt. Der Nebelkern spiegelt in Gestalt 3 und wütet in Gestalt 4.

## Boss-Balance (2026-12-20)

Die Bosse in Ring 2 bis 4 töteten den Bot fast immer in drei Treffern (24 Leben gegen bis zu 8 je Schlag) und wurden deshalb fast immer automatisch geschwächt. Geändert in `wesen.ts`: Krähenmutter Schaden 1.05 → 0.85; Spiegelmann Leben 2.5 → 2.0, Schaden 1.05 → 0.8; Nebelkern Leben 2.3 → 1.7, Schaden 0.8 → 0.6. Ungeschwächt schlägt der Bot sie jetzt (10 Welten × 5 Wetter): Krähenmutter 45/50, Spiegelmann 50/50, Nebelkern 45/50 (vorher etwa 30/50, 15/50, 5/50). Die automatische Schwächung bleibt als Sicherheitsnetz.

## Phasen (gegen One-Shots)

Jedes Wesen hat 2 bis 4 Gestalten (`phases`). Eine neue Gestalt beginnt bei `at × Leben`. **Schaden trägt in einem Treffer nie über eine Phasengrenze**; der Rest verpufft. Zu viel auf einmal (über `capacity`) lässt ein Wesen nur in seiner letzten Gestalt zerfallen, vorher reißt es nur bis zur nächsten Gestalt auf. Ein starker Trank beendet also keinen Bosskampf mehr.

Beim Wandel ändert sich das Wesen (`shift`):

| shift | Wirkung |
|---|---|
| `flip` | die stärkste Achse kehrt sich um: was eben half, nährt es jetzt |
| `wake` | eine neue Achse erwacht (`KAMPF.wakeBase + Ring`) |
| `grow` | alle Anteile +1 |
| `mimic` | es nimmt an, was du getrunken hast (dein K); ohne Trank wie `grow` |

Verankern (oder Bewahren) als Wurftrank verhindert den nächsten Wandel.

## Ankündigungen

Am Ende jeder Runde sagt das Wesen an, was es als Nächstes tut (`intentOf(f)`, Text in `INTENT_TEXT`):

| Absicht | Was passiert | Antwort |
|---|---|---|
| `schlag` | normale Schläge | parieren, ausweichen |
| `sammeln` | kein Schlag, nächste Runde `schwer` | Besänftigen, Abwehren, Vergessen werfen, oder ausweichen |
| `schwer` | ein Schlag × `heavyMult` auf seine stärkste Achse, nicht parierbar | ausweichen |
| `haut` | deine Treffer diese Runde × `hautMult` | zuschlagen (Sammlung holen), Öffnen werfen |
| `ruf` | ein Echo mehr (bis `echoMax`), jedes schlägt jede Runde schwach | Rauch (alle weg), Pulver (eins weg), Verstummen, Trennen |
| `saugen` | seine Schläge heilen es | Versiegeln, gut abwehren |
| `schwinden` | Schläge und Würfe gehen durch es durch, nur Rauch hält | Sammlung holen, Rauch, Enthüllen/Binden/Versiegeln |
| `fluch` | ein Schlag, der einen Fluch hinterlässt | Bewahren trinken, Läutern trinken |
| `spiegeln` | ein Schlag; ein Wurf in dieser Runde fliegt zu dir zurück (× `mirrorMult`) | nicht werfen (zuschlagen, trinken, salben), oder vorher Enthüllen: dann siehst du durch die Spiegel |
| `zehren` | seine Schläge nehmen dir je `zehrAp` Sammlung, wenn sie treffen | Sammlung vorher ausgeben, abwehren, Verstummen |
| `wueten` | `wuetenExtra` Schläge mehr zu je × `wuetenMult`, schnelle Salve | alle parieren = Gegenschlag; Binden macht daraus normale Schläge |

Flüche auf dir (`KAMPF.curseTurns` Runden): **Fäule** (Leben pro Runde), **Klamm** (Schläge bringen keine Sammlung), **Taub** (du kannst das Wesen und seine Absicht nicht lesen).

## Trankwirkungen als Zustände

Die Wirkung eines geworfenen Tranks (auch Rauch, auch der erste Schlag mit gesalbtem Stock) wirkt aufs Wesen, egal ob du ihren Namen schon kennst. Dauer: `statusBase + Stärke × statusPerPotency` Runden, Bosse eine weniger (mindestens 1).

| Wirkung | geworfen | getrunken |
|---|---|---|
| Besänftigen | setzt seine nächsten Schläge aus, gesammelte Kraft verfällt | |
| Abwehren, Bannen | wie Besänftigen (zurückgedrängt) | |
| Binden | ein Schlag weniger, kann nicht schwinden | |
| Verstummen | keine Rufe, Flüche, Echos | |
| Versiegeln | heilt nicht, schwindet nicht | |
| Enthüllen | genaue Werte sichtbar, schwindet nicht, nimmt × `revealMult` | wie geworfen |
| Öffnen | bricht die Kruste | |
| Verankern, Bewahren | kein Wandel | Bewahren: Flüche halten nicht |
| Locken | seine Schläge kommen `lureLead` ms langsamer | |
| Austreiben | stärkste Achse fort (Boss: halbiert) | |
| Läutern | jeder Anteil −1 | entfernt deine Flüche |
| Vergessen | vergisst Sammeln, Kruste | |
| Trennen | alle Echos fort, dazu versiegelt | |
| Heilen | **heilt das Wesen** | heilt dich (Stärke × `mendPerPotency`) |
| Beleben | **macht es schneller** (ein Schlag mehr) | + `quickenAp` Sammlung |

## Die Nacht formt die Wesen

Wesen werden beim Erscheinen durch die Umweltgesetze der Welt geschickt (`applyEnvironment`): Stundenzug, Wetter und Mond. Was du am Werktisch über Regen und Vollmond bewiesen hast, gilt draußen auch für sie. Gefäß- und Hitzegesetze wirken nicht auf Wesen.

## Wesen und Bosse

Ids entsprechen den Sprite-Namen aus dem Codex-Auftrag 09 (`kre_<id>_…`).

| Ring | Wesen | Boss |
|---|---|---|
| 0 | Ertrunkene, Hohle, Wollkind | **Flutmutter** (3 Gestalten) |
| 1 | + Nachhallding, Lichtfresserin, Hunger | **Stimmlose** (3) |
| 2 | Wollkind, Nachhallding, Lichtfresserin, Hunger, Vergessene, Gesichtsloser, Zählender | **Krähenmutter** (3) |
| 3 | Nachhallding, Hunger, Vergessene, Gesichtsloser, Zählender, Gliederbündel | **Spiegelmann** (3) |
| 4 | Nachhallding, Vergessene, Gesichtsloser, Gliederbündel (mit Nebelachse) | **Nebelkern** (4), bewacht den Nebelkompass |

**Wo die Bosse stehen** (Vorschlag, im Spiel umgesetzt): Der Boss eines Rings bewacht das Ziel des ersten Auftrags in diesen Ring. Erst nach dem Sieg kommst du ans Ziel. Fliehen geht (zweiter Versuch klappt immer), der Boss wartet dann dort. Besiegte Bosse bleiben für den Lauf besiegt (`RunState.bossesBeaten`), ein Sieg zählt als Errungenschaft `boss` (Allgemeinwissen: Phasen, Nacht, Zerfall).

## Beute

Ein besiegtes Wesen hinterlässt Zutaten, aus denen es gemacht war (`spoils`, Zahlen in `BEUTE`): eine Zutat bis zu seinem Ring, die seine Anteile mit gleichem Vorzeichen teilt, gemessen an seiner Gestalt beim Erscheinen. Die Beute ist also ein Hinweis darauf, was es war. Bosse hinterlassen mehr, darunter eine Zutat ihres eigenen Rings.

## Ring 4: die Nebelgrenze

Auf dem Pfad zur Nebelgrenze (`docs/NEBEL.md`) tragen die Wesen die verborgene **Nebelachse** (`fogAxisMin`–`fogAxisMax`). Ohne Nebelkompass sind sie **verschleiert**: diesen Anteil kannst du weder lesen noch treffen, alles andere wirkt nur × `veilMult`. Schläge auf der Nebelachse treffen immer voll, dein K hält sie nicht. Mit dem Kompass zeigt der Kampf den Wert („Der Kompass zittert: …“) und die Nebelachse ist eine Schadensart wie jede andere.

Am Ende des Pfads bewacht der **Nebelkern** den Kompass (vier Gestalten). Hook: `spawnCreature(world, 4, key, cond, { kompass })` und `spawnBoss(world, 4, cond, { kompass })`. Der Lösbarkeits-Check prüft zehn Grenzkämpfe und den Nebelkern ohne Kompass. Gewinnen muss der Bot dabei mit Tränken aus den Zutaten bis Ring 3.

Grenzwesen: Nachhallding, Vergessene, Gesichtsloser, Gliederbündel.

## Spielarten

Ein Wesen kann eine Eigenheit mitbringen (`TRAITS` in `wesen.ts`, Chance pro Ring `TRAIT_CHANCE`, Bosse nie): die **flinke** Ertrunkene schlägt öfter und hält weniger aus, der **uralte** Hohle verkrustet gern, das **rufende** Nachhallding ruft mehr Echos, die **verblassende** Lichtfresserin schwindet öfter. Die Eigenheit steht im Namen, ändert Zahlen und Verhaltensgewichte und kann einen Fluch mitbringen. Die Lösbarkeit wird wie immer geprüft.
