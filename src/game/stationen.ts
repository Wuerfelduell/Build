// Stations: real places in the world where the keeper works (Seb: "nicht alles im Notebook, sondern tatsächliche Orte").
// Plain data, no Phaser and no DOM. The world places a spot per station; the UI opens the matching screen.
// See docs/STATIONEN.md.

export type StationId =
  | "werkbank" | "feuer" | "regal" | "instrumente" | "braukessel" // in the workshop
  | "moerser" | "feuerschale" | "bottich" | "destille" | "eiskiste" | "grabkiste" | "mondfenster" // processing, in the workshop
  | "reiferegal" | "mischkelch" // the later craft (kunst.ts)
  | "trockengestell" | "lehrlingspult" | "kompost" // built up over a run (ausbau.ts, garten.ts)
  | "beet" | "brunnen" | "kraemer" | "laterne" | "lehrbuch" | "haus"; // in Letzthof

/** Screens the UI can show. Books (notizbuch, anliegen, vorrat, protokoll) are carried, stations are not. */
export type Screen = "verarbeiten" | "kessel" | "brauen" | "flamme" | "vorrat" | "messen" | "garten" | "sammeln" | "laden" | "laternen" | "lehrbuch" | "anliegen" | "blueten" | "lehrling" | "kompost" | "reifen" | "mischen";

export type Station = {
  readonly id: StationId;
  readonly name: string;
  readonly screen: Screen;
  /** Where it stands: "werkstatt" = inside the workshop (for now at its door), "dorf" = in Letzthof. */
  readonly where: "werkstatt" | "dorf";
  /** First ring in which it is usable (the flame comes with ring 1, like the heat choice today). */
  readonly fromRing: number;
  readonly hint: string;
  /** Processing stations: which process they do (verarbeiten.ts). */
  readonly process?: "grind" | "burn" | "steep" | "distil" | "freeze" | "bury" | "moonlight";
};

export const STATIONEN: readonly Station[] = [
  { id: "werkbank", name: "Werkbank", screen: "brauen", where: "werkstatt", fromRing: 0, hint: "Zutaten, Gefäß, brauen" },
  { id: "feuer", name: "Feuerstelle", screen: "flamme", where: "werkstatt", fromRing: 1, hint: "Flamme für das nächste Gebräu" },
  { id: "regal", name: "Regal", screen: "vorrat", where: "werkstatt", fromRing: 0, hint: "Vorrat und Fläschchen" },
  { id: "instrumente", name: "Messtisch", screen: "messen", where: "werkstatt", fromRing: 0, hint: "Instrumente, genaue Werte" },
  { id: "braukessel", name: "Braukessel", screen: "kessel", where: "werkstatt", fromRing: 1, hint: "mehrere Portionen eines Rezepts auf einmal" },
  { id: "moerser", name: "Mörser", screen: "verarbeiten", where: "werkstatt", fromRing: 1, hint: "mahlen", process: "grind" },
  { id: "feuerschale", name: "Feuerschale", screen: "verarbeiten", where: "werkstatt", fromRing: 1, hint: "verbrennen", process: "burn" },
  { id: "bottich", name: "Einweichbottich", screen: "verarbeiten", where: "werkstatt", fromRing: 1, hint: "einweichen", process: "steep" },
  { id: "destille", name: "Destille", screen: "verarbeiten", where: "werkstatt", fromRing: 2, hint: "destillieren", process: "distil" },
  { id: "eiskiste", name: "Eiskiste", screen: "verarbeiten", where: "werkstatt", fromRing: 2, hint: "gefrieren", process: "freeze" },
  { id: "grabkiste", name: "Grabkiste", screen: "verarbeiten", where: "werkstatt", fromRing: 3, hint: "vergraben, bis zum nächsten Morgen", process: "bury" },
  { id: "mondfenster", name: "Mondfenster", screen: "verarbeiten", where: "werkstatt", fromRing: 3, hint: "ins Mondlicht legen, nur nachts", process: "moonlight" },
  { id: "reiferegal", name: "Reiferegal", screen: "reifen", where: "werkstatt", fromRing: 1, hint: "Fläschchen nebeneinander reifen lassen" },
  { id: "mischkelch", name: "Mischkelch", screen: "mischen", where: "werkstatt", fromRing: 1, hint: "Meisterstücke, später zwei Fläschchen vereinen" },
  { id: "trockengestell", name: "Trockengestell", screen: "blueten", where: "werkstatt", fromRing: 0, hint: "gesammelte Nebelblüten" },
  { id: "lehrlingspult", name: "Lehrlingspult", screen: "lehrling", where: "werkstatt", fromRing: 0, hint: "sagen, was morgens zu tun ist" },
  { id: "kompost", name: "Komposthaufen", screen: "kompost", where: "dorf", fromRing: 0, hint: "Übriges wird zu Erde" },
  { id: "beet", name: "Beet", screen: "garten", where: "dorf", fromRing: 0, hint: "säen, ernten" },
  { id: "brunnen", name: "Brunnen und Wegrand", screen: "sammeln", where: "dorf", fromRing: 0, hint: "sammeln" },
  { id: "kraemer", name: "Krämerstand", screen: "laden", where: "dorf", fromRing: 0, hint: "Gefäße und Instrumente kaufen" },
  { id: "laterne", name: "Laternenpfahl", screen: "laternen", where: "dorf", fromRing: 0, hint: "Laterne anzünden" },
  { id: "lehrbuch", name: "Pult in der Kapelle", screen: "lehrbuch", where: "dorf", fromRing: 0, hint: "Lehrbuch" },
  { id: "haus", name: "Haus", screen: "anliegen", where: "dorf", fromRing: 0, hint: "mit Bewohnern reden" },
];

export const station = (id: StationId): Station => STATIONEN.find((s) => s.id === id)!;
export const usable = (id: StationId, ring: number): boolean => ring >= station(id).fromRing;
