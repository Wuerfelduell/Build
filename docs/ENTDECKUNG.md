# Entdecken: Werkbank und Notizbuch

Die Schleife: **kosten → vorhersagen → brauen → Abweichung → Theorie → prüfen → Kodex → bessere Vorhersage.**

| Schritt | Wo | Code |
|---|---|---|
| Eine Zutat allein brauen zeigt, was sie beiträgt | Werkbank | `entdeckung.ts` `modellOf` |
| „Was du erwartest“ steht vor dem Brauen unter den Schritten | Werkbank | `erwarte` |
| Nach dem Brauen: vorhergesehen, oder „Das passt nicht zu dem, was du weißt“ | Werkbank | `braue` |
| Rätsel: Abweichungen nach Sinn und Art, und was sie gemeinsam haben | Notizbuch, Übersicht | `raetsel` |
| Zwei Befunde nebeneinander: der Knopf am Rätsel sucht ein Paar, das sich in nur einer Sache unterscheidet, oder legt den Versuch auf die Werkbank, der dafür noch fehlt | Notizbuch, Übersicht | `vergleichspaar`, `gegenprobe` |
| Was so ein Paar vermuten lässt, das Wahrscheinlichste zuerst | Notizbuch, Vergleich | `vermuten.ts` `ideasFrom`, `vermutungen` |
| Theorien: für jede Art von Gesetz gibt es einen Satz mit Lücken | Notizbuch, Theorien | `knowledge.ts`, `gesetzformen.ts` |
| „Wie prüfe ich das?“ nennt einen Versuch, der wahr und falsch trennt | Notizbuch, Theorien | `pruefversuch` |
| Kodex pro Ring, mit den Namen der Kräfte und ihrem Sinn | Notizbuch, Kodex | `schreibeGesetz` |

## Regeln

- Die Erwartung kennt **nie** die Wahrheit. Sie rechnet nur mit den Befunden einzeln gebrauter Zutaten, der Addition und den Gesetzen im Kodex. Wo ein unbekanntes Gesetz wirkt, liegt sie daneben. Genau das ist der Hinweis.
- Genaue Zahlen zeigt sie nur mit Instrument, sonst Worte („schwach rot oder stark rot“).
- Der Prüfversuch sagt, wo man hinsehen soll, nicht was man sehen wird. Er warnt, wenn nur ein Gebräu hilft, das platzen könnte.
- Ein Befund gilt in dem Ring, in dem er entstand (`Fact.ring`). Spätere Gesetze und Sinne widerlegen ihn nicht.
- Zahlen: `BALANCE.entdeckung` in `balance.ts` (Münzen je Gesetz, Bonus für einen ganzen Ring).

- Gesetze, Gerüchte, Meisterseiten und Orte im Nebel sprechen in Sinnen („Viel tiefer Klang bringt warmes Licht mit sich“), nie in den Namen der Kräfte oder in Zahlen. Die kennt niemand ohne Kodex und Instrument. Die Sätze stehen in `src/magic/templates`, die Wörter in `sinnWort`, `TAG_WORT` und `PHASE_WANN`.
- Eine widerlegte Theorie nennt den Versuch und den Sinn, der nicht passt (`grundText`).
- Bewiesen heißt: Kein nahes Gegenstück passt noch zu den Befunden. Bei einer Schwelle gehört dazu, dass sie auch nichts anderes bringen könnte.
- Vermutungen entstehen nur aus den beiden Befunden und dem, was die dazugelegte Zutat allein zeigte. Sie können falsch sein. Was die Befunde schon widerlegen, fällt weg.

## Neue Gesetzesvorlage?

Eintrag in `GESETZFORMEN` ergänzen, dann `npm run gesetze -- 6` laufen lassen: Es spielt ganze Welten durch und meldet jedes Gesetz, das man nicht aufschreiben oder beweisen kann, und jeden Befund, der am Ende unerklärt bleibt. Dazu nennt es die Gesetze, auf die in 1500 zufälligen Vergleichen keine Vermutung kam. Taucht eine Vorlage dort immer auf, fehlt ihr eine Regel in `vermuten.ts`.
