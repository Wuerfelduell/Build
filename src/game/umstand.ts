// What makes a run its own (docs/LAEUFE.md): the Umstände (special circumstances, each with something good and something
// hard) and the Prüfungen (optional harder levels, one more rule each). All their numbers stand here (Seb balances).
// They never touch the world: laws, materials and fronts are the ones the solver checked. Every number is an addition to
// the plain game, so a run without Umstand and Prüfung plays exactly as BALANCE and NEBEL say.
import type { Weather } from "../magic/index.ts";
import { BALANCE } from "./balance.ts";
import type { ThemaId } from "./gerede-werte.ts";
import type { RunState } from "./run.ts";

/** What an Umstand or a Prüfung can change. Everything adds up; what is missing counts 0. */
export type Wirkung = {
  // --- At the start ---
  readonly muenzen?: number; /** Per first ingredient. */ readonly vorrat?: number; readonly beete?: number; /** More of every plant. */ readonly saat?: number;
  readonly nebelStart?: number; readonly vertrauen?: number; readonly instrumente?: number; readonly meisterNaechte?: number; readonly anliegenStart?: number;
  // --- Garden, well, shop ---
  /** Days more until a plant is ripe. */ readonly wachstum?: number; readonly ernte?: number;
  readonly quelleNach?: number; readonly quelleMax?: number; /** Coins per bottle sold. */ readonly verkauf?: number; readonly saatPreis?: number;
  // --- Requests and laws ---
  readonly anliegenProTag?: number; readonly maxOffen?: number; /** New requests only every so many days more. */ readonly anliegenPause?: number;
  /** Share of the coins more or less. */ readonly lohn?: number; readonly gesetzMuenzen?: number; readonly gesetzNebel?: number;
  /** Requests with a path come first. */ readonly pfadZuerst?: number;
  // --- Bench and lamps ---
  readonly brauMinuten?: number; readonly laternenNaechte?: number; /** Lamps more to open a ring and to win. */ readonly laternenMehr?: number;
  /** Lamps behind the front push only half as much (rounded up). */ readonly halbHinten?: number;
  // --- Fog ---
  /** Fog more per night and open ring. */ readonly nebelProRing?: number; /** Chance per night for a tongue on quiet nights. */ readonly zungen?: number;
  readonly zungeNebel?: number; readonly zungeMuenzen?: number;
  // --- Out on the paths ---
  readonly leben?: number; readonly funde?: number; /** Share of life creatures have more. */ readonly wesenLeben?: number;
};

/** What a side goal counts (lauf.ts zielStand). */
export type ZielArt = "ernten" | "laternen" | "blueten" | "anliegen" | "gesetze" | "zungen" | "verkauft" | "klar" | "gebraue" | "wege" | "geheimnisse" | "vorhersagen";
export type Umstand = {
  readonly id: string; readonly name: string; readonly text: string; readonly gut: string; readonly schwer: string; readonly bild: string;
  readonly wirkung: Wirkung; /** Weather is drawn from this list instead of the usual one. */ readonly wetter?: readonly Weather[];
  /** What the village begins to talk about first (gerede.ts). */ readonly gerede: { readonly t: ThemaId; readonly seite: 1 | -1 };
  readonly ziel: { readonly art: ZielArt; readonly n: number; readonly was: string; /** Only until this day. */ readonly bis?: number };
  /** Not together with these. */ readonly nichtMit?: readonly string[];
};

export const UMSTAENDE: readonly Umstand[] = [
  { id: "regenzeit", name: "Regenzeit", bild: "wetter:rain", text: "Es regnet seit Wochen. Die Dächer haben aufgehört, sich zu wehren.",
    gut: "Der Regen gießt für dich, jede Ernte bringt 1 mehr.", schwer: "Klare Tage sind selten: Was nur bei gutem Wetter gilt, siehst du kaum.",
    wetter: ["rain", "rain", "rain", "rain", "storm", "storm", "mist", "clear"], wirkung: { ernte: 1 }, gerede: { t: "brunnen", seite: -1 }, ziel: { art: "ernten", n: 12, was: "Ernten" }, nichtMit: ["frostjahr"] },
  { id: "frostjahr", name: "Das lange Frostjahr", bild: "wetter:frost", text: "Der Winter ist gekommen und hat sich hingesetzt.",
    gut: "In der Kälte brennt jede Laterne eine Nacht länger.", schwer: "Im Garten braucht alles einen Tag mehr.",
    wetter: ["frost", "frost", "frost", "frost", "frost", "clear", "storm", "mist"], wirkung: { laternenNaechte: 1, wachstum: 1 }, gerede: { t: "laternen", seite: 1 }, ziel: { art: "laternen", n: 16, was: "Laternen angezündet" }, nichtMit: ["regenzeit"] },
  { id: "garten", name: "Das überwucherte Dorf", bild: "ui:garten", text: "Niemand hat die Beete gepflegt. Die Beete haben sich selbst gepflegt.",
    gut: "Alle sechs Beete sind von Anfang an da, dazu 2 mehr von jeder Saat.", schwer: "Am Brunnen wächst jeden Morgen nur halb so viel nach.",
    wirkung: { beete: 3, saat: 2, quelleNach: -1, quelleMax: -2 }, gerede: { t: "beete", seite: -1 }, ziel: { art: "blueten", n: 4, was: "Nebelblüten" } },
  { id: "tueren", name: "Viele Türen", bild: "ui:anliegen", text: "Es hat sich herumgesprochen, dass in der Werkstatt wieder Licht brennt.",
    gut: "Jeden Morgen klopft jemand mehr, bis zu sechs Anliegen warten zugleich.", schwer: "Wer viel fragt, zahlt wenig: ein Viertel weniger Münzen.",
    wirkung: { anliegenProTag: 1, maxOffen: 2, anliegenStart: 1, lohn: -0.25 }, gerede: { t: "flaschen", seite: 1 }, ziel: { art: "anliegen", n: 18, was: "Anliegen gelöst" }, nichtMit: ["stille"] },
  { id: "stille", name: "Niemand klopft", bild: "book:notizbuch", text: "Die Leute sehen das Licht und gehen schneller.",
    gut: "Zeit zum Denken: Jedes Gesetz im Kodex bringt 6 Münzen mehr und drängt den Nebel eine Stufe weiter.", schwer: "Nur jeden zweiten Morgen kommt ein Anliegen, höchstens zwei zugleich.",
    wirkung: { anliegenPause: 1, maxOffen: -2, gesetzMuenzen: 6, gesetzNebel: 1 }, gerede: { t: "meister", seite: -1 }, ziel: { art: "gesetze", n: 6, was: "Gesetze im Kodex" }, nichtMit: ["tueren"] },
  { id: "unruhe", name: "Unruhiger Nebel", bild: "nebel:dense", text: "Er schläft nicht mehr. Er steht am Zaun und probiert die Latten.",
    gut: "Jede vertriebene Nebelzunge bringt 5 Münzen und drängt den Nebel eine Stufe zurück.", schwer: "Fast jede Nacht legt sich eine Zunge auf einen Ort im Dorf.",
    wirkung: { zungen: 0.6, zungeNebel: 1, zungeMuenzen: 5 }, gerede: { t: "laternen", seite: -1 }, ziel: { art: "zungen", n: 5, was: "Nebelzungen vertrieben" } },
  { id: "kontor", name: "Das Kontor", bild: "coin:beutel", text: "Die Krämerin hat einen Abnehmer gefunden. Sie sagt nicht, wen.",
    gut: "Die Krämerin zahlt für jedes Fläschchen 2 Münzen mehr, Saat kostet eine weniger.", schwer: "Die Leute sind arm: Anliegen bringen nur halb so viele Münzen.",
    wirkung: { verkauf: 2, saatPreis: -1, lohn: -0.5 }, gerede: { t: "kraemer", seite: 1 }, ziel: { art: "verkauft", n: 20, was: "Fläschchen verkauft" } },
  { id: "belagerung", name: "Belagerung", bild: "nebel:crushing", text: "Du kommst spät. Das äußerste Haus ist schon leer.",
    gut: "Die Laterne des Meisters brennt 2 Nächte länger, und im Kasten liegen 15 Münzen.", schwer: "Der Nebel steht am ersten Tag schon 2 Stufen näher.",
    wirkung: { nebelStart: 2, meisterNaechte: 2, muenzen: 15 }, gerede: { t: "zuviel", seite: -1 }, ziel: { art: "klar", n: 1, was: "Nebel auf 0 gedrängt, spätestens an Tag 7", bis: 7 } },
  { id: "haende", name: "Fliegende Hände", bild: "item:zunder", text: "Du hast schlecht geschlafen und bist sehr, sehr wach.",
    gut: "Brauen dauert nur halb so lang.", schwer: "Was schnell gebraut ist, brennt schnell: Jede Laterne hält eine Nacht weniger.",
    wirkung: { brauMinuten: -10, laternenNaechte: -1 }, gerede: { t: "glocke", seite: -1 }, ziel: { art: "gebraue", n: 50, was: "Gebräue und Proben" } },
  { id: "wanderjahr", name: "Wanderjahr", bild: "item:karte", text: "Im Schuppen des Meisters stehen fünf Paar Stiefel. Alle durchgelaufen.",
    gut: "Anliegen mit einem Weg kommen zuerst, draußen hast du 6 Leben mehr und hebst am ersten Fund 2 mehr auf.", schwer: "Das Regal daheim ist halb leer.",
    wirkung: { pfadZuerst: 1, leben: 6, funde: 2, vorrat: -3 }, gerede: { t: "pfade", seite: 1 }, ziel: { art: "wege", n: 6, was: "Wege gegangen" } },
  { id: "bekannt", name: "Alle kennen dich", bild: "stimmung:hope", text: "Sie nennen dich beim Namen. Du warst noch nie hier.",
    gut: "Alle vertrauen dir von Anfang an deutlich mehr (+25).", schwer: "Der Nebel kennt dich auch: Er steht eine Stufe näher, und dein Beutel ist leer.",
    wirkung: { vertrauen: 25, nebelStart: 1, muenzen: -6 }, gerede: { t: "zuviel", seite: -1 }, ziel: { art: "geheimnisse", n: 6, was: "Geheimnisse erfahren" } },
  { id: "auge", name: "Das geerbte Auge", bild: "ins:COLOUR", text: "Der Meister hat dir seine Geräte gelassen. Seine Vorräte hat er mitgenommen.",
    gut: "Zwei Instrumente liegen vom ersten Tag an bereit.", schwer: "Von jeder ersten Zutat sind nur noch 2 Löffel da.",
    wirkung: { instrumente: 2, vorrat: -4 }, gerede: { t: "meister", seite: 1 }, ziel: { art: "vorhersagen", n: 4, was: "Gebräue richtig vorhergesehen" } },
];

/** One rule each; a Prüfung has its own and those of all before it. The next one opens when one is won. */
export const PRUEFUNGEN: readonly { readonly name: string; readonly text: string; readonly wirkung: Wirkung }[] = [
  { name: "Rastlose Zungen", text: "Nebelzungen kommen auch in ruhigen Nächten oft.", wirkung: { zungen: 0.25 } },
  { name: "Hungriger Nebel", text: "Der Nebel kriecht schneller: je offenem Ring eine Stufe mehr pro Nacht.", wirkung: { nebelProRing: 1 } },
  { name: "Zähe Wesen", text: "Was draußen wartet, hat ein Viertel mehr Leben.", wirkung: { wesenLeben: 0.25 } },
  { name: "Licht im Rücken", text: "Laternen hinter der Front drängen den Nebel nur noch halb so weit zurück.", wirkung: { halbHinten: 1 } },
  { name: "Kurze Dochte", text: "Jede Laterne brennt eine Nacht weniger.", wirkung: { laternenNaechte: -1 } },
  { name: "Eine mehr", text: "Jede Front verlangt eine Laterne mehr.", wirkung: { laternenMehr: 1 } },
];

/** Limits no mix of Umstände and Prüfungen goes below, so that every run can be won (tests/laeufe.test.ts). */
export const GRENZEN = {
  /** A lamp burns at least this many nights: the front must hold two nights in a row, the border three. */
  laternenNaechte: 2,
  vorrat: 2, quelleNach: 1, quelleMax: 4, maxOffen: 2, brauMinuten: 5, saatPreis: 1, zungenChance: 0.95,
} as const;

/**
 * Nachschub: in a run with an Umstand or a Prüfung the Krämer also sells what grows at the well and the wayside, so that
 * a world whose lamp fuel hangs on one scarce thing can still be held when more is asked of it. Coins per piece by
 * rarity, and pieces per day. (Plants he sells as seed anyway.)
 */
export const NACHSCHUB = { proTag: 6, preis: { common: 2, uncommon: 3, rare: 5 } as Record<"common" | "uncommon" | "rare", number> } as const;

/** How many circumstances a new world offers, and from which Prüfung on a win earns the third seal. */
export const LAEUFE = { angebot: 3, hartAb: 3 } as const;

/** What was chosen for this run. */
export type LaufWahl = {
  readonly umstaende: readonly string[]; readonly stufe: number;
  /** The choice is still to be made (the page comes up again after a reload); until then the run is a plain one. */
  readonly offen?: boolean; readonly angebot?: readonly string[];
};

export const umstand = (id: string): Umstand | undefined => UMSTAENDE.find((u) => u.id === id);
/** Is this run anything but the plain game? */
export const besonders = (s: RunState): boolean => !!s.lauf && (s.lauf.umstaende.length > 0 || s.lauf.stufe > 0);
export const umstaendeOf = (s: RunState): Umstand[] => (s.lauf?.umstaende ?? []).flatMap((id) => umstand(id) ?? []);
export const stufeOf = (s: RunState): number => s.lauf?.stufe ?? 0;
export const passenZusammen = (a: string, b: string): boolean => a !== b && !umstand(a)?.nichtMit?.includes(b);

/** What this run's Umstände and Prüfungen add to a number of the plain game. */
export function plus(s: RunState, key: keyof Wirkung): number {
  if (!s.lauf) return 0;
  let n = 0;
  for (const u of umstaendeOf(s)) n += u.wirkung[key] ?? 0;
  for (const p of PRUEFUNGEN.slice(0, s.lauf.stufe)) n += p.wirkung[key] ?? 0;
  return n;
}
/** The weather this run draws from, or null for the usual one. Two lists are mixed. */
export function wetterListe(s: RunState): readonly Weather[] | null {
  const l = umstaendeOf(s).flatMap((u) => u.wetter ?? []);
  return l.length ? l : null;
}

/** Changes a base number, never past the limit in GRENZEN (and never touches it when nothing applies). */
export function mitGrenze(s: RunState, basis: number, key: keyof Wirkung & keyof typeof GRENZEN): number {
  const n = plus(s, key);
  return n === 0 ? basis : n < 0 ? Math.max(Math.min(basis, GRENZEN[key]), basis + n) : basis + n;
}

// ---------- The numbers of the rules, as this run has them ----------

/** Fog that creeps in every night beyond BALANCE.fogBase. */
export const nebelMehr = (s: RunState): number => plus(s, "nebelProRing") * s.ring;
/** How many lamps count against the fog tonight, of those that hold at the front and behind it. */
export const wirksameLaternen = (s: RunState, front: number, hinten: number): number => front + (plus(s, "halbHinten") > 0 ? Math.ceil(hinten / 2) : hinten);
export const reifTage = (s: RunState): number => Math.max(1, BALANCE.growDays + plus(s, "wachstum"));
export const maxOffenOf = (s: RunState): number => mitGrenze(s, BALANCE.maxOpenRequests, "maxOffen");
/** Creatures' life, as a factor for spawnCreature and spawnBoss. */
export const wesenLeben = (s: RunState): number => 1 + plus(s, "wesenLeben");
