# UI-Wünsche an die Spiel- und Welt-Engine

Die UI funktioniert mit dem vorhandenen Spielstand und den vorhandenen Regeln. Die folgenden Punkte sind Anschlusswünsche, keine in diesem Auftrag vorgenommenen Regeländerungen.

## 1. Toasts mit Typ an der Quelle

**Warum:** `Game.toast(text)` und die private Funktion in `main.ts` transportieren keinen `LogEntry.kind`. Insbesondere Meldungen der Szene und Lehrbuch-Meldungen laufen teilweise an der UI vorbei.

**Vorschlag:** `Game.toast(text: string, kind?: LogEntry["kind"]): void`. Bei Logmeldungen den Typ des Eintrags mitgeben; Szenenmeldungen explizit kennzeichnen.

**Übergang:** Die UI färbt eigene Aktionsmeldungen explizit und ordnet die übrigen Meldungen anhand des letzten passenden Logeintrags ein. Unzuordenbare Meldungen bleiben neutral. Der bestehende 4,5-s-Timer bleibt; ein DOM-Beobachter begrenzt die Anzeige auf drei Meldungen.

## 2. Einheitliche Fläschchenform an der Kampfgrenze

**Warum:** `Potion.form` ist z. B. `powder` / `ward_object`, während `potionAction`, `canAct` und `playerAct` auf `Pulver` / `Bannding` prüfen. Ohne Adapter würden Pulver und Rauch getrunken, Salben und Banndinge nicht als solche angewendet.

**Vorschlag:** Eine gemeinsame typisierte Form-ID, beispielsweise `type PotionForm = keyof typeof FORM_NAME` (mit einer statisch definierten Literal-Union); Kampffunktionen nehmen durchgängig diese ID oder eine klar typisierte Konvertierung `toCombatPotion(p: Potion): PotionLike`.

**Übergang:** `runFightUi` übersetzt die kopierte Ansicht mit dem vorhandenen `FORM_NAME`, bevor es die vorhandenen Kampffunktionen aufruft. Der Lauf und seine Fläschchen bleiben unverändert.

## 3. Zeit vorspulen mit Phasenereignissen

**Warum:** `window.spiel.s.time += 600` verschiebt nur den Zeitstempel. `resolveNight` wird dabei nicht aufgerufen; die Laterne kann daher keine Prüfung für die übersprungene Nacht anzeigen. Außerdem braucht ein Beet laut `BALANCE.growDays` zwei Tage, also 1200 Sekunden, nicht einen.

**Vorschlag:** Für Debug-/Browser-Abnahmen `window.spiel.debugAdvance(seconds: number): void`, intern `advance(s, seconds, c)`, danach speichern und HUD/Panel aktualisieren. Nicht als regulärer Spielknopf anbieten.

**Übergang:** Das HUD erkennt Änderungen von Tag und Phase und aktualisiert Beete. Die Browserprüfung der Nacht verwendet das vorhandene `advance` aus der Konsole; die UI simuliert keine Nacht und ändert den Zeitsprung nicht.

## 4. Weltsteuerung für Zeiger statt synthetischer Tastaturereignisse

**Warum:** Die Szene kann über Maus/Touch nur begehbare Ziele ansteuern; `tap` schließt Nebelfelder ausdrücklich aus. Ein bewusster Schritt neben den Pfad und ein unmittelbar benutzbarer Ort lassen sich damit nicht durchgängig auf Touch auslösen.

**Vorschlag:** Eine schmale Schnittstelle der Szene, etwa `WorldView.setMove(dx: -1 | 0 | 1, dy: -1 | 0 | 1): void` und `WorldView.useNearby(): void` (mit Stopp bei Fokusverlust), die dieselbe Kollisions-/Interaktionslogik wie WASD verwendet.

**Übergang:** Ein Bildschirm-Steuerkreuz (mobil und auf Expeditionen auch mit der Maus) reicht nur die vorhandenen P1-Tasten WASD/E an die Szene weiter. Beim Loslassen, Fokusverlust, Öffnen der Bücher oder Kampfbeginn werden gehaltene Tasten freigegeben. Keine eigene Bewegung, kein eigener Nebel-/Kampftrigger.

## 5. Theorien entfernen

**Warum:** Der Platzhalter strich Theorien durch direkte Änderung von `s.theories`. Der Auftrag verlangt Zustandsänderungen über öffentliche Funktionen. Die neue UI bietet deshalb keine direkte Array-Manipulation.

**Vorschlag:** `removeTheory(s: RunState, theoryId: number): boolean`. Dann kann ein optionales „Streichen“ mit Speichern und Neuzeichnen ergänzt werden; bereits in den Kodex geschriebene Gesetze bleiben dabei bestehen.

## 6. Letztes Ergebnis abgebrannter Laternen

**Warum:** `resolveNight` entfernt abgebrannte Laternen vollständig. Die UI sieht anschließend nur die allgemeine Protokollmeldung, nicht mehr Rahmen, Füllung und den individuellen Ausgang dieser letzten Nacht.

**Vorschlag:** `type LampNightResult = { lampId: number; ring: number; frame: string; fuelName: string; held: boolean; burnedOut: boolean; day: number }`; im Lauf eine kleine, gespeicherte Liste dieser Ergebnisse bereitstellen.

**Übergang:** Solange eine Laterne existiert, zeigt die UI ihren tatsächlichen `lastNight`-Wert. Abgebrannte Laternen sind nicht mehr als brennend dargestellt; die bestehende Meldung bleibt im Protokoll.

---

## Erledigt (2026-12-19, Engine)

Alle sechs Wünsche sind umgesetzt; die Übergangslösungen in `src/ui/` sind entfernt.

1. `Game.toast(text, kind?)`. main.ts, die Szene und das Lehrbuch geben den Typ mit; der Toast trägt ihn als `data-kind`. Die UI rät nicht mehr.
2. `PotionForm` (`tincture | powder | salve | smoke | ward_object`) in `src/game/run.ts`, und `toCombatPotion(s, p)` als einzige Übersetzung an der Kampfgrenze (deutscher Formname, Wirkung, ob bekannt). `runFightUi` bekommt fertige Kampf-Fläschchen.
3. `window.spiel.debugAdvance(sekunden)`: lässt Zeit mit allen Phasenereignissen vergehen (Nächte, Beete), speichert und zeichnet neu. Nur für Tests.
4. `Game.move(dx, dy)` und `Game.use()` (intern `WorldView.setMove`/`useNearby`): dieselbe Kollision, derselbe Nebel, derselbe Kampfauslöser wie WASD und E. Das Steuerkreuz ruft sie direkt auf, keine künstlichen Tastenereignisse mehr.
5. `removeTheory(s, id)`; im Notizbuch gibt es „Streichen“. Der Kodex bleibt.
6. `RunState.lampNights: LampNightResult[]` (die letzten 24): Rahmen, Füllung, gehalten, erloschen, Tag. Der Laternen-Reiter zeigt heruntergebrannte Laternen mit ihrer letzten Nacht.
