// Axis archetypes (MAGIC.md 3.1): the hidden thematic role of an axis. The player only ever sees the generated
// German pole names, never the archetype. Pole name banks are deliberately ambiguous and mixed with a neutral bank.

export const ARCHETYPE_IDS = ["HEAT", "WEIGHT", "MEMORY", "HUNGER", "ECHO", "LIGHT", "ROT", "TIDE", "BLOOD", "DREAM", "BONE", "THRESHOLD"] as const;
export type Archetype = (typeof ARCHETYPE_IDS)[number] | "FOG";

export type ArchetypeDef = {
  readonly id: Archetype;
  /** [negative pole, positive pole] name pairs. */
  readonly names: readonly (readonly [string, string])[];
  /** Side effect when strong, [negative, positive] (8.5). */
  readonly side: readonly [string, string];
  /** Backfire text, mild and severe (12.3). */
  readonly backfire: readonly [string, string];
};

export const ARCHETYPES: Readonly<Record<Archetype, ArchetypeDef>> = {
  HEAT: { id: "HEAT", names: [["Reif", "Glut"], ["Starre", "Fieber"], ["Frost", "Brand"], ["Kälte", "Zunder"]],
    side: ["Raureif bildet sich, wo es steht", "es hinterlässt Brandflecken und Fieberträume"],
    backfire: ["Die Werkbank ist versengt, die Zutaten sind verbrannt.", "Feuer in der Werkstatt. Eine Station ist für einen Tag hin, und der Nebel rückt nach."] },
  WEIGHT: { id: "WEIGHT", names: [["Leichte", "Schwere"], ["Schweben", "Last"], ["Treiben", "Senke"], ["Flaum", "Blei"]],
    side: ["Dinge in der Nähe werden leicht und treiben fort", "Dinge sinken ein, die Dielen knarren"],
    backfire: ["Das Gefäß bekommt einen Sprung.", "Der Boden gibt nach. Etwas Schweres ist verloren."] },
  MEMORY: { id: "MEMORY", names: [["Vergessen", "Erinnerung"], ["Verblassen", "Gedächtnis"], ["Leere", "Spur"], ["Fahl", "Nachbild"]],
    side: ["wer davon trinkt, vergisst kleine Dinge", "man erinnert sich an Dinge, die nie geschehen sind"],
    backfire: ["Dir entfällt, was du eben gesehen hast. Der letzte Eintrag ist grau.", "Eine Seite deines Notizbuchs ist leer, als hättest du sie nie geschrieben."] },
  HUNGER: { id: "HUNGER", names: [["Sättigung", "Hunger"], ["Gabe", "Gier"], ["Fülle", "Sog"], ["Überfluss", "Zehrung"]],
    side: ["es gibt Wärme und Kraft ab, bis nichts bleibt", "es zieht den Nebel an, Tiere folgen dir"],
    backfire: ["Die Zutaten sind aufgezehrt, einfach weg.", "Der Nebel wird in die Werkstatt gesogen. Die Nacht wird gefährlich."] },
  ECHO: { id: "ECHO", names: [["Stille", "Nachhall"], ["Schweigen", "Widerhall"], ["Dumpfheit", "Ruf"], ["Taubheit", "Klang"]],
    side: ["alles in der Nähe wird stumm", "nachts hört man Stimmen, Geräusche wiederholen sich"],
    backfire: ["Deine Ohren klingen. Einen Tag lang hörst du nichts Genaues.", "Stimmen. Jemand im Dorf hört sein Geheimnis laut ausgesprochen."] },
  LIGHT: { id: "LIGHT", names: [["Schatten", "Licht"], ["Dunkel", "Schein"], ["Dämmer", "Helle"], ["Schwärze", "Glanz"]],
    side: ["Schatten bewegen sich falsch", "es leuchtet nachts und lockt Blicke an"],
    backfire: ["Du bist geblendet. Einen Tag lang siehst du keine Farben.", "Dein Schatten löst sich von dir und geht."] },
  ROT: { id: "ROT", names: [["Starre", "Fäulnis"], ["Bestand", "Moder"], ["Dauer", "Wandel"], ["Ruhe", "Verfall"]],
    side: ["nichts in der Nähe verändert sich mehr, nicht einmal Wunden", "Schimmel, ein süßlicher Geruch"],
    backfire: ["Ein Teil deiner Vorräte ist verdorben.", "Fäule kriecht in den Garten."] },
  TIDE: { id: "TIDE", names: [["Dürre", "Flut"], ["Trockenheit", "Strom"], ["Staub", "Fluss"], ["Durst", "Nässe"]],
    side: ["alles in der Nähe trocknet aus", "Feuchtigkeit, Dinge tropfen"],
    backfire: ["Die Werkbank steht unter Wasser.", "Der Brunnen ist verdorben."] },
  BLOOD: { id: "BLOOD", names: [["Fremde", "Blut"], ["Kälte", "Sippe"], ["Bleiche", "Puls"], ["Ferne", "Herz"]],
    side: ["die Leute werden kühl und fremd zueinander", "die Leute werden besitzergreifend"],
    backfire: ["Nasenbluten. Du verlierst Zeit.", "Wer dabei war, ist seither seltsam."] },
  DREAM: { id: "DREAM", names: [["Wachheit", "Traum"], ["Schärfe", "Schlaf"], ["Klarheit", "Schlummer"], ["Unrast", "Vision"]],
    side: ["niemand kann mehr schlafen", "Schlafwandeln, geteilte Träume"],
    backfire: ["Du schläfst über der Dämmerung ein.", "Nachts gehen die Leute im Schlaf durchs Dorf."] },
  BONE: { id: "BONE", names: [["Weiche", "Knochen"], ["Biegung", "Härte"], ["Mürbe", "Gerüst"], ["Wachs", "Stein"]],
    side: ["Werkzeuge werden weich und biegsam", "Steifheit, spröde Werkzeuge"],
    backfire: ["Deine Werkzeuge werden spröde.", "Ein Instrument zerbricht."] },
  THRESHOLD: { id: "THRESHOLD", names: [["Siegel", "Schwelle"], ["Verschluss", "Tor"], ["Riegel", "Durchgang"], ["Bann", "Öffnung"]],
    side: ["Türen klemmen und gehen nicht mehr auf", "Türen bleiben nicht zu"],
    backfire: ["Alle Türen schlagen auf.", "Etwas ist hereingekommen."] },
  FOG: { id: "FOG", names: [["?", "?"]], side: ["", ""], backfire: ["", ""] },
};

/** Neutral pole names that fit any archetype, mixed in so names don't give the archetype away. */
export const NEUTRAL_NAMES: readonly (readonly [string, string])[] = [["Ebbe", "Sog"], ["Fahl", "Nachhall"], ["Leere", "Schwere"], ["Ruhe", "Drang"]];
