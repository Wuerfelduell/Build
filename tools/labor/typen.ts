export const spieler = ["kenner", "forscher", "probierer", "helfer", "kaempfer"] as const;
export type Spieler = typeof spieler[number];
export type Werte = Record<string, number>;
/** Was ein Spieler auslassen kann. So lässt sich messen, was jedes Teil des Spiels bringt. */
export const systeme = ["regal", "stuecke", "kelch", "kessel", "uebung", "gerede", "orte", "pruefen"] as const;
export type System = typeof systeme[number];
/** Die Art des Laufs. Fehlt alles, ist es das gewöhnliche Spiel mit allem, was es gibt. */
export type Fall = { umstaende?: string[]; stufe?: number; ohne?: System[]; /** Am Boss steht eine zweite Person. */ zuzweit?: boolean };
export type Zahl = { pfad: string; wert: number; datei: string; zeile: number; kommentar: string; hinweis?: string; fest?: boolean };
export type Lauf = {
  seed: string; spieler: Spieler; patzer: number; ergebnis: "Sieg" | "Verlust" | "Zeitlimit";
  tag: number; ringe: (number | null)[]; nebel: number; muenzen: number[];
  anliegen: number; versuche: number; gesetze: number; kaempfe: number; wege: number;
  offen: string[]; pfade: string[]; verloren: string[]; leer: number[]; durst: number;
  /** Was die späteren Teile des Spiels im Lauf bewirkt haben (verlauf.ts). */
  mehr: Record<string, number>;
};
export type Gruppe = { werte: Werte; fall?: Fall; laeufe: Lauf[] };
export type Studie = { pfad: string; staerke: number; gruppen: Gruppe[] };
export type Bericht = {
  commit: string; inhalt: string; sekunden: number; anzLaeufe: number; katalog: Zahl[];
  basis: Gruppe; grob: Studie[]; fein: Studie[]; vorschlaege: (Gruppe & { name: string })[];
};
export const merkmale = ["sieg", "siegtag", "leer", "nebel"] as const;
export type Merkmal = typeof merkmale[number];
export type Effekt = { wert: number | null; delta: number | null; von: number | null; bis: number | null; paare: number };
