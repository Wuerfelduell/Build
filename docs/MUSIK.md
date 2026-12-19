# Musik: Kapitel, Orte, Kämpfe und Bosse

Seb (2026-12-19): „liste mit allen kapiteln inkl orte und bosskämpfen damit wir für alles hintergrund musik machen können“

Dieses Dokument listet alles, was Musik braucht. Das Spiel hat keine klassischen Kapitel: Die Kapitel sind die **Nebelringe** (Ring 0 bis 5+, siehe `MAGIC.md` Abschnitt 15). Ein Ring ist erreicht, wenn die Laternen den Nebel bis dorthin zurückdrängen.

**Was es schon gibt und was Vorschlag ist:**

- Ringe, Ringnamen, Stationen, Ziele der Nebelpfade (`src/dorf/vocab.ts`) und die Kreaturenarten (`src/combat/fight.ts`) gibt es schon im Code oder in `MAGIC.md`.
- **Bosskämpfe gibt es noch nicht.** Alle Bosse unten sind mit **[Vorschlag]** markiert. Sie sind so gebaut, dass sie zu den Regeln passen (Kreatur = Vektor, Treffer über die Gesetze der Welt, alles lösbar), aber Seb muss sie noch absegnen.
- Welches Pfadziel in welchem Ring liegt, ist für die Musik vorgeschlagen. Im Inhalt legt jedes Anliegen seinen Ring selbst fest (`journey.ring`).
- Sound ist im Spiel noch nicht eingebaut (Seb: „kein Sound vorerst“). Die Liste ist zum Komponieren gedacht.

---

## 1. Grundidee für den Klang

**Gruselig, nicht gemütlich** (Säule 5). Die Musik ist meistens leise und karg und lässt Raum für die Stille. Das Unheimliche kommt aus dem, was fehlt.

**Instrumente als roter Faden:** Werkstatt-Klänge (Glas, Holz, Metall, ein Spinnrad, eine verstimmte Drehleier oder Fidel), dazu tiefe Streicher, Atemgeräusche, Chor ohne Worte, präpariertes Klavier, gestrichenes Metall. Keine Fanfaren, kein Orchesterbombast. Früher Neuzeit im Ohr: Bordun, Modi (Dorisch, Phrygisch, Äolisch).

**Drei Leitmotive** (in vielen Stücken versteckt):

| Motiv | Wo es auftaucht | Idee |
|---|---|---|
| **Werkstatt-Motiv** | Werkstatt, Lehrbuch, Gesetz bestätigt | drei bis fünf Töne auf einem Glas- oder Holzklang, warm, ruhig: „hier ist man sicher, solange man denkt“ |
| **Nebel-Motiv** | Nacht, Nebelpfade, Kämpfe | ein tiefer, langer Ton, der sich langsam um einen Halbton verschiebt; kein klarer Rhythmus |
| **Das vergessene Lied** | ganz leise in Ring 0 bis 3, laut erst in Ring 4 | eine Volksliedmelodie, von der immer Töne fehlen. In Ring 4 (Enthüllung) hört man sie zum ersten Mal ganz. Das ist der Moment wie in Outer Wilds, nur in der Musik. |

**Schichten statt Wechsel:** Jeder Ort hat ein Grundstück, über das Schichten gelegt werden. So muss nicht für jede Tageszeit ein eigenes Stück her.

| Schicht | Wann | Wirkung |
|---|---|---|
| Tag | Tag | Grundstück |
| Dämmerung | Morgengrauen, Abenddämmerung | Grundstück dünner, ein Instrument fällt weg |
| Nacht | Nacht | anderes Stück oder Grundstück fast weg, Nebel-Motiv drunter |
| Nebel nah | wenn eine Laterne nicht hält oder der Nebel heute Nacht viel gewinnt | tiefes Brummen, Atem, Knistern darüber |

**Technischer Vorschlag** (für später, wenn Sound kommt): Dateien als `.ogg`, loopbar, unter `public/musik/`. Namen wie in den Tabellen unten (`r0_letzthof_tag`). Schichten als eigene Dateien gleicher Länge, die gleichzeitig laufen und ein- und ausgeblendet werden.

---

## 2. Allgemeine Stücke (in jedem Ring)

| Datei | Wofür | Stimmung |
|---|---|---|
| `menue` | Titelbild und Hauptmenü | Eine einzelne Laterne im Nebel. Langsam, sehr leise, das Werkstatt-Motiv auf Glas, darunter das Nebel-Motiv. Endloser Loop ohne Höhepunkt. |
| `neuer_lauf` | Seed wählen, neuer Lauf beginnt | Kurz (20 bis 40 s). Erwartung, ein Tor geht auf. Endet in einem offenen Akkord, der in `r0_letzthof_morgen` übergeht. |
| `lehrbuch` | Pult in der Kapelle, Lehrbuch | Kapellenhall, Orgel oder Harmonium sehr leise, Chor ohne Worte. Ernst, ruhig, wie Lesen bei Kerzenlicht. Die Kapelle hat keine Glocke: ein Glockenton, der nie kommt, darf als Lücke spürbar sein. |
| `notizbuch` | Notizbuch, Theorien, Gesetze (falls es eigene Musik bekommt, sonst Ortsmusik weiter) | Kratzende Feder als Rhythmus, gezupfte Saiten. Denkmusik, keine Melodie, die ablenkt. |
| `laden` | Krämerstand | Etwas bewegter, ein Hauch Leben: Fidel, Holzklappern. Aber verstimmt, der Krämer weiß mehr, als er sagt. |
| `lauf_verloren` | Der Nebel hat die Werkstatt erreicht, Lauf vorbei | Das Werkstatt-Motiv zerfällt Ton für Ton, bis nur das Nebel-Motiv übrig ist. Kein Schock, eher stille Trauer: „die Welt hat dich vergessen“. 60 bis 90 s, dann Stille. |
| `allgemeinwissen` | Bildschirm „Allgemeinwissen“ nach dem Verlust (was in den nächsten Lauf mitgeht) | Ein kleiner Trost: das Werkstatt-Motiv kommt zurück, einzelne Töne des vergessenen Liedes. |

### Kurze Signale (Stinger, 1 bis 5 s)

| Datei | Auslöser | Stimmung |
|---|---|---|
| `sig_gesetz` | Gesetz bestätigt | warmer Glasakkord, kleiner Sieg |
| `sig_anomalie` | Notizbuch: „Das passt zu nichts.“ | ein Ton, der falsch klingt, ein fehlender Ton des vergessenen Liedes |
| `sig_fehlschlag` | Gebräu schlägt fehl (Backfire) | Glas knackt, dumpfer Schlag |
| `sig_warnung` | Vorzeichen: „das Glas knistert“, „der Topf summt bedrohlich“ | leises Knistern, steigend |
| `sig_anliegen_geloest` | Anliegen gelöst, Übergabe hat gewirkt | kurz, freundlich, aber nicht fröhlich |
| `sig_laterne_an` | Laterne hält den Nebel | Atemzug, Licht geht auf |
| `sig_laterne_aus` | Laterne versagt in der Nacht | Flamme erstickt, tiefes Brummen |
| `sig_haus_verloren` | Ein Haus wird still, ein Bewohner ist vergessen | eine Stimme, die mitten im Lied aufhört |
| `sig_ring_offen` | Nebel bis zum nächsten Ring zurückgedrängt | das einzige große Signal: Nebel reißt auf, ein neues Land. Ehrfurcht und Angst zugleich. |
| `sig_kampf_sieg` | Kampf gewonnen | Zerfall-Klang, dann Stille |
| `sig_kampf_flucht` | Zurück auf den Pfad geflohen | schnelles Ausatmen |

---

## 3. Die Kapitel (Ringe)

Jeder Ring hat dieselbe Liste an Orten. Die Orte im Dorf bleiben dieselben, bekommen aber pro Ring eine Variante oder eine zusätzliche Schicht, weil das Dorf wächst und der Nebel anders wird. Neu pro Ring sind die Nebelpfade, die Ziele, die Kämpfe und der Boss.

**Faustregel für Seb:** Ring 0 braucht am meisten eigene Stücke. Ab Ring 1 reicht oft eine neue Schicht für das Dorf und neue Stücke für Pfad, Ziele, Kampf und Boss.

### Kapitel 0: Die Lichtung

*„Dinge haben Eigenschaften.“* Die Werkstatt, ein Brunnen, ein paar Beete, ein Ring Laternen, elf Häuser von Letzthof. Kurz, aber schon gefährlich. **Ist im aktuellen Spiel schon spielbar.**

| Datei | Ort oder Moment | Stimmung |
|---|---|---|
| `r0_letzthof_tag` | Letzthof am Tag: Dorfplatz, Wege, Häuser, Brunnen | Karges Dorf, Bordun, eine Fidel oder Flöte, viel Pause. Leben, aber geduckt. |
| `r0_letzthof_morgen` | Morgengrauen: Bewohner kommen mit Anliegen | Wie Tag, nur fragiler, ein Hahn, der nicht kräht. Hoffnung mit Vorbehalt. |
| `r0_letzthof_abend` | Abenddämmerung: Gaben liefern, Laternen anzünden | Tag-Stück wird dünner, das Nebel-Motiv schiebt sich drunter. Eile. |
| `r0_letzthof_nacht` | Nacht: „Der Nebel kriecht über den Zaun.“ | Fast keine Melodie, nur Atem, Holzknarren, Nebel-Motiv. Man soll das Licht der Laternen hören wollen. |
| `werkstatt_innen` | Werkstatt innen: Werkbank, Feuerstelle, Regal, Messtisch | Das Herz. Werkstatt-Motiv, Glasklänge, leises Brodeln als Rhythmus. Sicher, konzentriert, warm. Funktioniert über Stunden ohne zu nerven. (Ein Stück für alle Ringe, pro Ring eine Schicht, siehe unten.) |
| `werkstatt_innen_nacht` | Werkstatt innen bei Nacht | Gleiche Harmonie, ohne Glas, mit Klopfen am Fenster ganz weit weg. |
| `garten` | Garten mit Beeten, am Rand des Lichts | Ruhig, organisch, Holz und Atem. Am Beetrand (fogtouched Pflanzen) ein kaltes Element. Sieht gemütlich aus, klingt nur fast so. |
| `r0_nebelrand` | Nebelrand, Laternenpfähle | Übergang: Dorfmusik bricht ab, Nebel-Motiv kommt. Gut als Schicht über Dorfmusik, je näher man dem Rand ist. |
| `r0_nebelpfad` | Der schmale Pfad durch den Nebel zu einem Ziel (nur nach Auftrag) | Gehen auf einem Faden. Langsamer Puls, wie Schritte, Nebel-Motiv. Stimmen am Rand („Was neben dem Weg ruft, kennt deinen Namen nicht wirklich.“). |
| `ziel_speicher` | Ziel: der verlassene Speicher am Feldrand (`farm`, Anliegen *field*) | Staub, Holz, ein Sitzender, der sich nicht rührt. Stillstand, sehr leise, ein einzelner hoher Ton. |
| `r0_kampf` | Kampf (Schritt in den Nebel, Kreaturen der Nacht) | Rundenkampf mit Timing (wie Nebelakten): klarer Puls, damit Ausweichen und Parieren gefühlt werden. Schlagwerk aus Holz und Metall, tiefe Streicher. Noch nicht zu wild, Ring-0-Gegner haben nur ein bis zwei Achsen. |
| `r0_boss` | **[Vorschlag] Boss: Der Sitzende im Speicher** | siehe unten |

**Kämpfe in Ring 0:** ein bis zwei Arten aus dem Bestiar (z. B. *der Hohle*, *das Wollkind*), wenige Achsen, wenig Stabilität. Lehre: das Zeichen lesen, den Gegenpol wählen, nicht füttern.

**[Vorschlag] Boss: Der Sitzende im Speicher.** Der „Großvater“ auf dem Salzfass aus dem Anliegen *field*. Er erscheint, wenn man den Nebel zum ersten Mal bis Ring 1 zurückdrängen will: in der Nacht, in der die erste Laterne am Ringrand brennen soll, kommt er die Ackerfurche herauf. Ein Vektor auf zwei Achsen, eine davon ist die, die man in Ring 0 gelernt hat. Erste Phase: er sitzt und tut nichts, nur wer ihn füttert, weckt ihn. Zweite Phase, wenn eine Achse abgetragen ist: er steht auf und wird schneller. Das salzige Material aus dem Speicher (Katalysator) ist der Schlüssel.
*Musik:* fängt fast stumm an (nur ein hoher Ton, Staub), dann setzt ein schwerer, schleppender Dreiertakt ein. In Phase zwei wird es schneller und ein verzerrtes Kinderlied kommt dazu.

### Kapitel 1: Der Moorrand

*„Die Werkzeuge zählen.“* Gefäße, Feuer, Verarbeitung, Katalysatoren, das erste Tabu, das erste Instrument. Die Feuerstelle kommt dazu.

| Datei | Ort oder Moment | Stimmung |
|---|---|---|
| `r1_dorf_schicht` | Schicht über Letzthof: mehr Häuser, mehr Lichter | Ein Instrument mehr im Dorf (z. B. Spinnrad-Rhythmus). Das Dorf wächst hörbar. |
| `werkstatt_schicht_feuer` | Schicht über `werkstatt_innen`: die Feuerstelle | Knistern, Blasebalg-Atmen als zweiter Puls. |
| `r1_nebelpfad` | Pfade ins Moor | Nass, gluckernd, Schritte im Schlamm. Tiefer als in Ring 0. |
| `ziel_moor` | Ziel: Moor (`bog`) | Blubbern, Frösche, die verstummen. Etwas atmet unter der Oberfläche. |
| `ziel_grab` | Ziel: das Grab der alten Hebamme am Kreuzweg (`grave`, Anliegen *dead*) | Ein Wiegenlied, das zu langsam gespielt wird. Ein Wickeltuch, das sich hebt und senkt. Zärtlich und falsch. |
| `ziel_hain` | Ziel: Hain (`grove`) | Holzbläser, Wind in Ästen, Krähen. |
| `r1_kampf` | Kampf: Rudel, Kreaturen mit einem eigenen Gesetz (z. B. „in der Dämmerung unverwundbar“) | Mehr Stimmen, Rufe zwischen Gegnern. Wenn ein Gegner unverwundbar ist, fällt ein Instrument weg. |
| `r1_boss` | **[Vorschlag] Boss: Die Krähenmutter** | siehe unten |

**[Vorschlag] Boss: Die Krähenmutter** (*die Krähenmutter* steht schon im Bestiar). Ein Rudel aus Krähen, das einen gemeinsamen Vektor teilt, und in der Mitte die Mutter. Das Rudel muss mit *Durchtrennen* (sever) getrennt werden, sonst heilen sich alle gegenseitig. Ihr eigenes Gesetz: in der Dämmerung nimmt sie keinen Schaden, also muss man den Kampf um die Uhrzeit planen. Prüft Gefäß- und Gestellwissen, denn ihre Federn (Krähenfeder, *fogtouched*) sind auch ein Material.
*Musik:* viele kleine Stimmen (Flatterklänge, Klappern), über einem tiefen Choral. Wenn das Rudel getrennt ist, bricht das Geflatter weg und nur der Choral bleibt, nackt und laut.

### Kapitel 2: Die versunkenen Höfe

*„Die Welt zählt.“* Wetter, Mond, Verbindungen, Verfall, eine fünfte Achse wacht auf. Planen über Tage.

| Datei | Ort oder Moment | Stimmung |
|---|---|---|
| `r2_dorf_schicht` | Schicht über Letzthof | Regen-Variante und Mond-Variante als eigene kleine Schichten (Tropfen, kalter Glanz). |
| `werkstatt_schicht_lager` | Schicht über `werkstatt_innen`: Vorräte, Ketten von Verbindungen | Mehr Bewegung, ein zweites Motiv, das mit dem Werkstatt-Motiv verschränkt läuft. |
| `r2_nebelpfad` | Pfade über überflutete Felder | Wasser bis zu den Knien, Glocken unter Wasser. Langsam, schwer. |
| `ziel_hof` | Ziel: versunkener Hof (`farm`, tiefer) | Ein Hof, halb im Wasser. Tiere, die nicht mehr da sind, als Echo. |
| `ziel_muehle` | Ziel: Mühle (`mill`) | Ein Mühlrad als Rhythmus, das ab und zu hakt. |
| `ziel_bruecke` | Ziel: Brücke (`bridge`) | Weite, Leere, Wind. Unten Wasser, das nicht fließt. |
| `ziel_brunnen` | Ziel: ein fremder Brunnen (`well`) | Hall, Tropfen, eine Stimme aus der Tiefe, die das Werkstatt-Motiv summt. |
| `r2_kampf` | Kampf: Kreaturen ändern sich mit Wetter und Mond, Rückstände auf Feldern zählen | Musik mit Wetter-Schichten wie das Dorf: Regen im Kampf klingt anders als Frost. |
| `r2_boss` | **[Vorschlag] Boss: Die Ertrunkene der Mühle** | siehe unten |

**[Vorschlag] Boss: Die Ertrunkene der Mühle** (*die Ertrunkene* steht schon im Bestiar). Ihr Vektor hängt am Wetter: bei Regen wächst eine Achse, bei Frost wird sie schwer und langsam. Man wählt die Nacht des Kampfes selbst (Barometer zeigt das Wetter von morgen) und bereitet Mittel vor. Rückstände auf den Feldern machen Kombos möglich (Flut und Reif auf demselben Feld, je nach Welt). Ein Kampf, der über mehrere Tage vorbereitet wird.
*Musik:* ein Wasserwalzer, langsam, unter Wasser gefiltert. Bei Regen kommen Tropfen und Streicher dazu, bei Frost friert die Musik ein (lange Haltetöne, Klirren), das Mühlrad hakt.

### Kapitel 3: Das stille Dorf

*„Gesetze haben Ausnahmen.“* Ein zweites, verlassenes Dorf im Nebel. Verhältnisse, Parität, Ketten, Ausnahmen, Anwesenheit. Man zweifelt an dem, was man sicher wusste.

| Datei | Ort oder Moment | Stimmung |
|---|---|---|
| `r3_dorf_schicht` | Schicht über Letzthof | Das eigene Dorf klingt plötzlich wie das stille Dorf: dieselbe Melodie, ein Ton anders. Unbehagen. |
| `werkstatt_schicht_zweifel` | Schicht über `werkstatt_innen` | Ein Glas, das einen Hauch zu tief gestimmt ist. |
| `r3_nebelpfad` | Pfade zum stillen Dorf | Keine Schritte mehr hörbar. Fast nichts. Der Pfad ist leiser als der Nebel. |
| `ziel_stilles_dorf` | Das stille Dorf: leere Häuser, gedeckte Tische | Die Letzthof-Melodie, rückwärts oder in Moll, ohne Bordun. |
| `ziel_kapelle_glocke` | Ziel: Schrein mit Glocke (`shrine`) | Hier hängt eine Glocke, die in Letzthof fehlt. Sie schlägt nicht, man hört nur ihren Nachklang. |
| `ziel_lager` | Ziel: Lager (`camp`) | Erloschenes Feuer, Spuren von Leuten, die wie man selbst waren. |
| `ziel_wrack` | Ziel: Wrack (`wreck`) | Holz, das knarrt wie ein Schiff, obwohl kein Meer da ist. |
| `r3_kampf` | Kampf: Ausnahmen, Paritätstricks, Nachahmer, die das eigene K kopieren | Die Kampfmusik nimmt das eigene Werkstatt-Motiv auf und spielt es gegen einen. |
| `r3_boss` | **[Vorschlag] Boss: Das Nachhallding im Glockenturm** | siehe unten |

**[Vorschlag] Boss: Das Nachhallding im Glockenturm** (*das Nachhallding* steht schon im Bestiar). Es wiederholt jede Aktion des Hüters eine Runde später gegen ihn und kopiert sein K (Nachahmer). Ein Gesetz mit Ausnahme schützt es: das Mittel, das laut Notizbuch wirken *müsste*, prallt ab, weil genau hier die Ausnahme greift. Wer die Ausnahme gefunden hat, gewinnt. *Verstummen* (silence) stoppt das Echo für eine Runde. Wenn es fällt, schlägt die Glocke zum ersten Mal, und man kann sie nach Letzthof bringen.
*Musik:* jede Phrase wird eine Takt später verzerrt zurückgeworfen (Delay als Kompositionsmittel). Wenn *Verstummen* wirkt, bricht die Musik komplett ab, nur Atmen. Sieg: der erste echte Glockenschlag im ganzen Spiel.

### Kapitel 4: Die Nebelgrenze

*„Etwas hat die ganze Zeit gefehlt.“* Die verborgene Achse des Nebels (*das Vergessene*), der Nebelkompass, Nebelgesetze. Alle Anomalien werden erklärbar. Das ist der Wendepunkt des Spiels.

| Datei | Ort oder Moment | Stimmung |
|---|---|---|
| `r4_dorf_schicht` | Schicht über Letzthof | Das vergessene Lied ist jetzt im Dorf zu hören, aber noch mit Lücken. |
| `werkstatt_schicht_kompass` | Schicht über `werkstatt_innen`: der Nebelkompass | Ein neuer Ton, den es vorher nie gab (neues Instrument, z. B. Glasharmonika). Ein neuer Sinn. |
| `enthuellung` | Der Moment, in dem das Notizbuch alle alten Anomalien neu bewertet | Das vergessene Lied zum ersten Mal **ganz**, jede Anomalie füllt einen fehlenden Ton. Das emotionale Herz des Spiels. |
| `r4_nebelpfad` | Pfade an der Grenze | Der Nebel klingt jetzt wie Stimmen, die man fast versteht. |
| `ziel_ruine` | Ziel: Ruine der früheren Werkstatt (`ruin`) | Das Werkstatt-Motiv, aber älter, auf verstimmtem Instrument. Hier hat der vorige Hüter gearbeitet. |
| `ziel_hoehle` | Ziel: Höhle (`cave`) | Tiefe, Tropfen, ein Puls von unten. |
| `r4_kampf` | Kampf: Kreaturen der Nebelachse, unverwundbar bis zum Nebelkompass | Vor dem Kompass: Musik ohne Grundton, man findet keinen Halt. Danach: der Grundton ist da, man hört, wo man hinschlagen muss. |
| `r4_boss` | **[Vorschlag] Boss: Der vorige Hüter** | siehe unten |

**[Vorschlag] Boss: Der vorige Hüter.** *Eine Vergessene* aus dem Bestiar, aber mit Gesicht: der Hüter, dessen Notizbuchseiten man in den Ruinen findet. Er wurde vom Nebel vergessen, während er schrieb. Er kämpft mit seinen eigenen alten Rezepten (aus den gefundenen Seiten), sein Vektor liegt fast ganz auf der verborgenen Achse. Ohne Nebelkompass trifft man ihn nicht. Man besiegt ihn nicht durch Vernichten, sondern indem man seinen Vektor auf Null bringt (erinnern statt zerstören), danach ist sein Name wieder im Register.
*Musik:* das Werkstatt-Motiv des Spielers gegen das ältere Werkstatt-Motiv des Hüters, zwei Versionen derselben Melodie im Kampf. Am Ende verschmelzen sie, das vergessene Lied klingt mit.

### Kapitel 5+: Das Innere

*„Auch Gedanken folgen Gesetzen.“* Optional, spät: Ideen-Netze zwischen Menschen (Gerüchte, Ängste, Glauben, `MAGIC.md` Abschnitt 19), und das letzte Rätsel: ein Bann gegen den Vektor des Nebels selbst, in der schlimmsten Nacht.

| Datei | Ort oder Moment | Stimmung |
|---|---|---|
| `r5_ideennetz` | Ideen-Brett: Wirtshaus, Kapelle, Markt als Knoten | Minimal Music, wiederholte Muster, die sich verschieben. Fast mechanisch, wie ein Gedanke, der sich ausbreitet. |
| `r5_dorf_schicht` | Schicht über Letzthof | Das Dorf summt: Stimmen, die Gerüchte tragen. |
| `r5_inneres` | Das Innere des Nebels | Kein Ort mehr, nur Erinnerungen: Fetzen aller früheren Ortsstücke, übereinander. |
| `r5_kampf` | Kampf im Inneren | Kreaturen aus Ideen: Angst, Glaube. Chor wird zur Waffe. |
| `endboss` | **[Vorschlag] Endkampf: Das Vergessene selbst** | siehe unten |
| `abspann` | Sieg, Ende des Laufs mit gelöstem Nebel | Das vergessene Lied, gesungen vom ganzen Dorf (alle Bewohner, die man gerettet hat). Erst danach das Werkstatt-Motiv allein. |

**[Vorschlag] Endkampf: Das Vergessene selbst.** Kein Monster, sondern die schlimmste Nacht. Der Nebel hat einen eigenen Vektor (`MAGIC.md` 16.4). Über mehrere Runden (oder eine ganze Nacht in Echtzeit) greift er alle Laternen und Häuser an, sein Vektor dreht sich mit der Dichte. Der Spieler kämpft mit dem Bann, den er gebaut hat, und mit Kämpfen an mehreren Stellen gleichzeitig. Gewonnen ist, wenn der Bann den Nebelvektor bis zum Morgengrauen aufhebt.
*Musik:* alle drei Leitmotive gleichzeitig. Je dichter der Nebel, desto mehr fällt weg; jede gehaltene Laterne fügt eine Stimme hinzu. Wenn der Morgen kommt, bleibt das vergessene Lied übrig.

---

## 4. Pfadziele im Überblick

Alle Ziele aus `src/dorf/vocab.ts` (DESTINATIONS), mit dem vorgeschlagenen Ring für die Musik. Ein Ziel kann in mehreren Ringen vorkommen; dann reicht ein Stück mit einer Ring-Schicht (tieferer Nebel = tieferes Brummen).

| Ziel | Deutsch | Erster Ring (Vorschlag) | Datei |
|---|---|---|---|
| farm | Hof, Speicher | 0 (Speicher), 2 (versunkener Hof) | `ziel_speicher`, `ziel_hof` |
| grave | Grab | 1 (Hebamme am Kreuzweg, schon im Inhalt) | `ziel_grab` |
| bog | Moor | 1 | `ziel_moor` |
| grove | Hain | 1 | `ziel_hain` |
| mill | Mühle | 2 | `ziel_muehle` |
| bridge | Brücke | 2 | `ziel_bruecke` |
| well | fremder Brunnen | 2 | `ziel_brunnen` |
| shrine | Schrein | 3 | `ziel_kapelle_glocke` |
| camp | Lager | 3 | `ziel_lager` |
| wreck | Wrack | 3 | `ziel_wrack` |
| ruin | Ruine | 4 | `ziel_ruine` |
| cave | Höhle | 4 | `ziel_hoehle` |

---

## 5. Reihenfolge zum Komponieren

Was im Spiel heute schon passiert, zuerst:

1. `werkstatt_innen`, `r0_letzthof_tag`, `r0_letzthof_nacht`, `r0_kampf` (das hört man am meisten)
2. `r0_nebelpfad`, `garten`, `menue`, `lauf_verloren`
3. `lehrbuch`, `laden`, `r0_letzthof_morgen`, `r0_letzthof_abend`, die Signale `sig_laterne_an`, `sig_laterne_aus`, `sig_gesetz`, `sig_fehlschlag`
4. Ring-0-Ziel und Ring-0-Boss (sobald Bosse beschlossen sind)
5. Ab dann Ring für Ring: Pfad, Ziele, Kampf, Boss, Dorf-Schicht
6. Ganz am Ende: `enthuellung`, `endboss`, `abspann` (die brauchen alle Motive, die vorher entstanden sind)

**Umfang grob:** 7 allgemeine Stücke, 11 Signale, Ring 0 etwa 12 Stücke, jeder weitere Ring 6 bis 9 Stücke (davon 1 bis 2 nur Schichten). Insgesamt etwa 60 Stücke und Schichten, viele davon kurz.

## 6. Offene Fragen an Seb

- Bosse: passen die fünf Vorschläge (Sitzender im Speicher, Krähenmutter, Ertrunkene der Mühle, Nachhallding im Glockenturm, voriger Hüter) und der Endkampf? Sollen Bosse den Ringwechsel bewachen (so vorgeschlagen) oder an Anliegen hängen?
- Soll ein Lauf, der nach einem Verlust neu beginnt, dieselbe Musik haben, oder verändert sich etwas (z. B. ein Ton des vergessenen Liedes mehr pro Allgemeinwissen)?
