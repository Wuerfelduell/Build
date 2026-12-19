// Stations: real places in the world where the keeper works (Seb: "nicht alles im Notebook, sondern tatsächliche Orte").
// Plain data, no Phaser and no DOM. The world places a spot per station; the UI opens the matching screen.
// See docs/STATIONEN.md.

export type StationId =
  | "werkbank" | "feuer" | "regal" | "instrumente" // in the workshop (today all at the door, later a room of their own)
  | "beet" | "brunnen" | "kraemer" | "laterne" | "lehrbuch" | "haus"; // in Letzthof

/** Screens the UI can show. Books (notizbuch, anliegen, vorrat, protokoll) are carried, stations are not. */
export type Screen = "brauen" | "flamme" | "vorrat" | "messen" | "garten" | "sammeln" | "laden" | "laternen" | "lehrbuch" | "anliegen";

export type Station = {
  readonly id: StationId;
  readonly name: string;
  readonly screen: Screen;
  /** Where it stands: "werkstatt" = inside the workshop (for now at its door), "dorf" = in Letzthof. */
  readonly where: "werkstatt" | "dorf";
  /** First ring in which it is usable (the flame comes with ring 1, like the heat choice today). */
  readonly fromRing: number;
  readonly hint: string;
};

export const STATIONEN: readonly Station[] = [
  { id: "werkbank", name: "Werkbank", screen: "brauen", where: "werkstatt", fromRing: 0, hint: "Zutaten, Gefäß, brauen" },
  { id: "feuer", name: "Feuerstelle", screen: "flamme", where: "werkstatt", fromRing: 1, hint: "Flamme für das nächste Gebräu" },
  { id: "regal", name: "Regal", screen: "vorrat", where: "werkstatt", fromRing: 0, hint: "Vorrat und Fläschchen" },
  { id: "instrumente", name: "Messtisch", screen: "messen", where: "werkstatt", fromRing: 0, hint: "Instrumente, genaue Werte" },
  { id: "beet", name: "Beet", screen: "garten", where: "dorf", fromRing: 0, hint: "säen, ernten" },
  { id: "brunnen", name: "Brunnen und Wegrand", screen: "sammeln", where: "dorf", fromRing: 0, hint: "sammeln" },
  { id: "kraemer", name: "Krämerstand", screen: "laden", where: "dorf", fromRing: 0, hint: "Gefäße und Instrumente kaufen" },
  { id: "laterne", name: "Laternenpfahl", screen: "laternen", where: "dorf", fromRing: 0, hint: "Laterne anzünden" },
  { id: "lehrbuch", name: "Pult in der Kapelle", screen: "lehrbuch", where: "dorf", fromRing: 0, hint: "Lehrbuch" },
  { id: "haus", name: "Haus", screen: "anliegen", where: "dorf", fromRing: 0, hint: "mit Bewohnern reden" },
];

export const station = (id: StationId): Station => STATIONEN.find((s) => s.id === id)!;
export const usable = (id: StationId, ring: number): boolean => ring >= station(id).fromRing;
