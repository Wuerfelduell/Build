# Gerede: was das Dorf glaubt

Gerüchte, Ängste und Mut wandern abends von einem zum nächsten. Glauben genug Leute daran, ändert es etwas im Spiel.
Man kann es sehen, zurückverfolgen und lenken. Regeln in `src/game/gerede.ts`, Zahlen in `src/game/gerede-werte.ts`,
Texte in `content/dorf/gerede.json`, Seite und Gespräch in `src/ui/gerede.ts`, die Falter in `src/world/motten.ts`.

**Abschalten:** `GEREDE_WERTE.an = false`. Dann breitet sich nichts aus, nichts wird gezeigt, nichts wirkt.

## Regeln

- Neun Themen: Brunnen, Laternen, Flaschen, Krämer, Beete, Glocke, das Haus mit einem zu viel, Pfade, alter Meister.
  Jedes hat eine Seite Angst und eine Seite Mut, je drei Sätze in drei Stärken.
- Ein Thema beginnt mit einem Anlass (zum Beispiel einem Verlust oder einer Laterne, die hält) oder ohne Grund, frühestens
  an Tag `abTag`, höchstens `zugleich` auf einmal. In der ersten Welt wartet es, bis die Einführung vorbei ist.
- In der Dämmerung erzählt es jeder genau einer Person weiter: der vertrautesten, die es noch nicht so sieht.
- Wie es ankommt, hängt davon ab, wer erzählt. Jede Welt teilt es neu aus: **treu** (wie gehört), **laut** (eine Stufe
  mehr), **leise** (eine weniger), **verdreht** (aus Angst wird Mut und umgekehrt).
- Angst und Mut in einer Person heben sich auf.
- Nach `haelt` Tagen ist es vergessen, danach will die Person `satt` Tage nichts davon hören. Was älter ist als
  `neuigkeit` Tage, erzählt keiner mehr. So endet jedes Gerede.

## Was es bewirkt

Es zählt der Durchschnitt über alle Leute. Ab `stufen[0]` wirkt es, ab `stufen[1]` ganz.

| Thema | wirkt auf |
|---|---|
| Brunnen | wie viel am Brunnen nachwächst |
| Laternen | Nebel in der Nacht |
| Flaschen | Lohn für Anliegen |
| Krämer | Verkaufspreise |
| Beete | Ernte, und ob nachts jemand gießt |
| Glocke | Vertrauen nach einem Gespräch |
| Einer zu viel | wie oft der Ruf kommt |
| Pfade | Leben auf den Pfaden |
| Alter Meister | ob Hinweise auf ihn stimmen |

Voller Mut an `brauchNaechte` Morgen hintereinander wird ein **Brauch**. Er bleibt für diese Welt und hält mindestens die
erste Stufe Mut.

## Sehen, verfolgen, lenken

- **Sehen:** Um den Kopf von Leuten, die etwas glauben, kreisen Falter: grau für Angst, golden für Mut. In der Dämmerung
  fliegen sie von Ohr zu Ohr. Wer nah dabeisteht, merkt sich, wer es wem gesagt hat.
- **Verfolgen:** „Wo hast du das her?“ im Gespräch nennt die Person davor, am Ende die Quelle und den Anlass. Hat man
  gehört, was jemand glaubt und was er daraus macht, weiß man, wie er erzählt. Im Buch Leute (L) unter „Gerede“ steht das
  Netz mit allem, was man weiß, und gestrichelt, was heute Abend passiert.
- **Lenken:** Zwei Worte am Tag. Mut oder Angst machen wiegt nach Vertrauen 1 bis 3. Ein bekanntes Fläschchen, das zum
  Thema passt, beweist es und wiegt 3. Es ist danach weg. Wer verdreht erzählt, dem macht man besser Angst.

## Was du tust, redet mit

Das Gerede hängt an allem anderen im Spiel (`tat` in `gerede.ts`). Eine Tat kostet kein Wort:

| Tat | Thema |
|---|---|
| Anliegen gelöst (Mut) oder verstrichen (Angst) | das Thema hinter der Not (`THEMA_VON`): Wasser → Brunnen, Feld → Beete, Handel → Krämer, Nebel → Laternen, Besuch und Haus → Einer zu viel, Geist → Glocke, Tote → Meister, sonst → Flaschen |
| Falsch geliefert | Flaschen, Angst |
| Nebelzunge vertrieben | der Ort, an dem sie lag |
| Ausbau, den alle sehen | je Stück eines (`AUSBAU_THEMA`): Winde → Brunnen, neue Beete → Beete, Ständer → Laternen, Bank → Einer zu viel |
| Nebelblüte, Bestellung, Meisterstück | Beete, Krämer, alter Meister |
| Ort im Nebel gelöst | je Ort eines (`STATT_THEMA`) |

- Redet das Dorf schon darüber, denkt die betroffene Person sofort um `tat` Stufen anders. Sonst kann eine Tat der
  letzten `tatTage` Tage am Morgen ein neues Gerede beginnen, und es beginnt bei ihr.
- Gehört ein noch ungelöster Ort im Nebel zum Thema, sagt es die Seite im Leutebuch (`ortZumGerede`), und der nächste
  Wegweiser trägt dessen Namen. Wer ihn löst, macht damit Mut.
- Umgekehrt bringen Leute eher Anliegen zu dem, wovor das Dorf oder sie selbst Angst haben (`requestMix.angst`).
  Das Anliegen sagt dann, dass man damit das Gerede dreht.
- Ein Lauf mit einem Umstand beginnt mit dem Gerede, das zu ihm passt (`gerede` in `umstand.ts`).
- `GARTEN=1 npm run lauf -- SEED` zeigt am Ende, was umging und womit es begann. 8 Welten, vorher und jetzt: Tage mit
  Angst 45 → 35, mit Mut 74 → 99, Siege 8 → 8, Siegtag im Schnitt 13,5 → 14.

## Lösbar

- Angst senkt keine Zahl unter 1, kostet nie ein Haus und nie den Lauf. Das Gerede allein wirft kein Haus um.
- Gesetze, Zutaten und Fronten bleiben, wie sie geprüft sind.
- `npm run gerede -- [Welten] [Tage]` misst die Stimmung ohne Eingriff, mit planlosen und mit geplanten Worten.
  40 Welten, 16 Tage: ohne Eingriff 22 % der Zeit Angst, 29 % Mut und 0,4 Bräuche je Welt; geplant 11 % Angst, 89 % Mut
  und 3 Bräuche.
- `npm run labor -- vergleich` gegen den Stand davor: gleiche Siegquoten bei allen fünf Spielern in je 10 Welten. Diese
  Spieler lenken das Gerede nicht.

## Zu zweit

Beide Hälften teilen einen Stand. Alles, was die Welt meldet (`geredeSehen`, `wortGesehen`), darf doppelt kommen.
