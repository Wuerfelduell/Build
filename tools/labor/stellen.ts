// Nur die Datenmodule laden. Spielregeln (z. B. clock.ts und run.ts)
// übernehmen Werte schon beim Import und müssen deshalb erst nach setzen()
// im frischen Kindprozess dynamisch importiert werden.
import * as balance from "../../src/game/balance.ts";
import * as nebel from "../../src/game/nebel-werte.ts";
import * as kampf from "../../src/combat/werte.ts";
import * as gerede from "../../src/game/gerede-werte.ts";
import * as umstand from "../../src/game/umstand.ts";
import * as wege from "../../src/game/wege-werte.ts";
import type { Werte } from "./typen.ts";

export const quellen: Record<string, object> = {
  "src/game/balance.ts": balance,
  "src/game/nebel-werte.ts": nebel,
  "src/combat/werte.ts": kampf,
  "src/game/gerede-werte.ts": gerede,
  "src/game/umstand.ts": umstand,
  "src/game/wege-werte.ts": wege,
};

type Feld = { datei: string; objekt: object; key: string; wert: number };

/** Wirkliche numerische Blätter, auch in Arrays und neuen Exporten.
 * Keine Zahlen aus Formeln (RING_CURVES), Arraylängen oder Prototypen. */
export function felder() {
  const liste = new Map<string, Feld>();
  function besuche(datei: string, objekt: object, prefix: string) {
    for (const [key, wert] of Object.entries(objekt)) {
      const pfad = prefix ? prefix + "." + key : key.toLowerCase();
      if (typeof wert === "number") {
        if (liste.has(pfad)) throw new Error("Doppelter Zahlenpfad: " + pfad);
        liste.set(pfad, { datei, objekt, key, wert });
      } else if (wert && typeof wert === "object") besuche(datei, wert, pfad);
    }
  }
  for (const [datei, modul] of Object.entries(quellen)) besuche(datei, modul, "");
  return liste;
}

const positiv = new Set([
  "balance.daySeconds", "balance.fogLevelsPerHouse", "balance.askPerDay",
  "gerede_werte.nebelBrauchAlle", "kampf.zerfasern.alle", "kampf.wuchtMult", "kampf.substancePer",
]);

export function setzen(werte: Werte): void {
  const liste = felder();
  const aenderungen = Object.entries(werte).map(([pfad, neu]) => {
    const feld = liste.get(pfad);
    if (!feld) throw new Error("Unbekannte Zahl: " + pfad);
    if (!Number.isFinite(neu) || (positiv.has(pfad) && neu <= 0)) throw new Error("Unzulässiger Wert: " + pfad);
    if (pfad === "beute.choices" && neu < 1) throw new Error("Die Beuteauswahl braucht mindestens eine Zutat.");
    if (pfad.startsWith("balance.phaseShares.") && !(neu > 0 && neu < 1))
      throw new Error("Der Anteil einer Tagesphase muss zwischen 0 und 1 liegen.");
    if ((pfad.endsWith("Minutes") || pfad.endsWith(".minutes")) && neu < 0)
      throw new Error("Negative Dauer: " + pfad);
    return { ...feld, neu, pfad };
  });
  // advance() prüft in Schritten bis fünf Sekunden, ob ein neuer Tag
  // anbricht. Eine kürzere Morgendämmerung könnte übersprungen werden.
  const tag = werte["balance.daySeconds"] ?? balance.BALANCE.daySeconds;
  const morgen = werte["balance.phaseShares.0"] ?? balance.BALANCE.phaseShares[0]!;
  if (tag * morgen < 5) throw new Error("Das Morgengrauen muss mindestens fünf Sekunden dauern.");
  for (const { objekt, key, neu, pfad } of aenderungen) {
    if (!Reflect.set(objekt, key, neu) || Reflect.get(objekt, key) !== neu)
      throw new Error("Nicht verstellbar: " + pfad);
  }
}
