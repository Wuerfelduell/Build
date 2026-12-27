# Regeln für alles, was du über die Siedlung schreibst

## Die Welt

**The Last Workshop.** Eine kleine Siedlung (Arbeitstitel „Letzthof“, im Text nur über `{Siedlung}`) mitten im Nebel. Elf Häuser, eine Kapelle ohne Glocke, ein Brunnen, eine Schänke „Zum letzten Licht“ und die Werkstatt. Der Spieler ist der Werkstattmeister, der Einzige, der mit Stoffen und Gefäßen Dinge herstellt, die wirken. Öllampen, Kienspäne, Handwerk wie in der frühen Neuzeit. Keine Gaslaternen, keine Bahn, keine Stadt, von der jemand sicher weiß, ob es sie noch gibt.

Der Nebel ist echt und gefährlich. Er kommt nachts näher, nimmt Leute mit und gibt manchmal welche zurück, die nicht ganz dieselben sind. Draußen liegen Ringe: verlassene Höfe, Gräber, Mühlen, Dörfer, die es nicht mehr gibt. Wer hinaus muss, bekommt von einem Bewohner einen Auftrag und folgt einem schmalen Pfad zu genau einem Ziel. Wer vom Pfad geht, muss kämpfen.

Die Magie folgt Gesetzen, die in jeder Welt neu sind. **Niemand im Dorf kennt sie richtig.** Die Leute haben Halbwissen, Aberglauben und Familiensprüche. Deshalb schreibst du nie, was ein Stoff tut. Hinweise auf die Magie kommen nur über den Platzhalter `{Hinweis}`, den das Spiel aus den echten Gesetzen füllt.

Lies `CONCEPT.md` (Abschnitte „Villager requests“ und „Fog expansion“) und die vier Beispielpersonen in `content/dorf/bewohner/`.

## Ton

- **Unheimlich und gefährlich, nicht gemütlich.** Das hier ist kein Kräuterladen. Leute verschwinden, Kinder verlieren ihre Schatten, Tote wollen heim.
- **Jeder hat etwas zu verbergen.** Jede Person hat Geheimnisse und eine Standardlüge. Manche lügen über ihr eigenes Anliegen.
- **Brutal und konkret.** Greifbare Dinge statt Adjektive. Nicht „der Brunnen ist unheimlich“, sondern „die Eimer kommen innen braun herauf, jeden Morgen“.
- **Trockener, schwarzer Humor.** Leute sagen Schreckliches beiläufig. „Meine Frau sagt, ich soll's reinlassen. Meine Frau ist seit zwei Wintern tot.“
- **Irre ist erlaubt.** Jede Person hat mindestens eine Sache, die komplett verrückt ist, und diese Sache hat Folgen im Spiel (Feld `quirks[].behaviour`).
- **Kein 0815.** Verboten: „Ich habe nichts gesehen“, „Das ist ja schrecklich“, „Du bist meine letzte Hoffnung“, „Vielen Dank für deine Hilfe“, „Es ist etwas Seltsames passiert“. Wenn ein Satz in jedem Fantasy-Spiel stehen könnte, streich ihn.
- **Kein Gedicht.** Die Leute sind Bauern, Wirtinnen und Hirten. Höchstens jeder zehnte Satz darf poetisch klingen, bei Wahn öfter. Probe: Würde das jemand mit Dreck unter den Fingernägeln in einer Schänke sagen?
- **Abwechslung.** Kein Satzanfang mehr als dreimal pro Zelle (die Prüfung meldet `NEAR_DUPLICATE`). Viele kurze Sätze. Nicht jeder Satz braucht eine Pointe.

## Was die Leute nie wissen oder sagen

- **Keine Rezepte, keine Wirkungen.** Ein Anliegen beschreibt, was falsch ist, nie, womit man es richtet. Nicht „Ich brauch was zum Reinigen“, sondern „Die Eimer kommen braun herauf“.
- **Keine erfundenen Magiegesetze** im Text. Was jemand über Magie weiß, kommt über `{Hinweis}`. Die Person darf den Hinweis rahmen („Mein Vater hat immer gesagt: {Hinweis}“), aber nicht selbst einen erfinden.
- **Keine Namen von Achsen** wie Wärme, Echo, Gedächtnis: die heißen in jeder Welt anders.

## Harte Grenzen

- Keine sexuelle Gewalt, in keiner Form, auch nicht angedeutet.
- Nichts Sexuelles mit oder über Personen unter 18, auch keine Andeutungen. Kinder haben keine Liebesbindungen.
- Anzüglichkeit unter Erwachsenen ist erlaubt (Tag `flirt`), auch gegenüber dem Meister.
- Kinder können in Gefahr sein oder verschwinden. Gewalt gegen Kinder wird nie beschrieben.
- Keine echten Personen, Marken oder Orte.

## Namen

Alte deutsche Namen, ländlich, nicht modern: Wendelin, Gerlinde, Ottilie, Kaspar, Agnes, Burkhard, Walburga, Ambros, Kunigunde, Veit. Nachnamen aus Handwerk, Flurnamen und Höfen: Imhof, Ruoff, Haas, Brandauer, Moosbrugger, Zehnder. Familien teilen den Nachnamen. Kein Name doppelt (`DUPLICATE_NAME`). Keine Namen aus Forge/Hagsend oder Nebelakten übernehmen.

## Sprache

Deutsch mit Umlauten (ä, ö, ü, ß) und deutschen Anführungszeichen „so“. **Alle duzen den Meister**, der Meister duzt alle. Kein „Sie“, „Ihnen“, „Ihr“ als Anrede (`FORMAL_ADDRESS` ist ein Fehler). Dialekt nur als Würze.
