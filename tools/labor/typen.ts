export const spieler = ["kenner", "forscher", "probierer", "helfer", "kaempfer"] as const;
export type Spieler = typeof spieler[number];
export type Werte = Record<string, number>;
export type Zahl = { pfad: string; wert: number; datei: string; zeile: number; kommentar: string; hinweis?: string; fest?: boolean };
export type Lauf = {
  seed: string; spieler: Spieler; patzer: number; ergebnis: "Sieg" | "Verlust" | "Zeitlimit";
  tag: number; ringe: (number | null)[]; nebel: number; muenzen: number[];
  anliegen: number; versuche: number; gesetze: number; kaempfe: number; wege: number;
  offen: string[]; pfade: string[]; verloren: string[]; leer: number[]; durst: number;
};
export type Gruppe = { werte: Werte; laeufe: Lauf[] };
export type Studie = { pfad: string; staerke: number; gruppen: Gruppe[] };
export type Bericht = {
  commit: string; inhalt: string; sekunden: number; anzLaeufe: number; katalog: Zahl[];
  basis: Gruppe; grob: Studie[]; fein: Studie[]; vorschlaege: (Gruppe & { name: string })[];
};
export const merkmale = ["sieg", "siegtag", "leer", "nebel"] as const;
export type Merkmal = typeof merkmale[number];
export type Effekt = { wert: number | null; delta: number | null; von: number | null; bis: number | null; paare: number };
