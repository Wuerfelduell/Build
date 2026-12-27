// Effects (MAGIC.md 8.1): what villagers need. Ids are shared with the request/villager format.
import type { Archetype } from "./archetypes.ts";

export const EFFECT_IDS = ["purify", "bind", "reveal", "calm", "mend", "repel", "preserve", "lure", "anchor", "open", "seal", "purge", "forget", "quicken", "silence", "ward", "sever"] as const;
export type EffectId = (typeof EFFECT_IDS)[number];

export type EffectDef = {
  readonly id: EffectId;
  readonly name: string;
  readonly use: string;
  /** Thematic primary conditions: [archetype, sign]. The signature's primary condition comes from one of them. */
  readonly themes: readonly (readonly [Archetype, 1 | -1])[];
  /** Visible signs when the effect resolves before its name is known (10.6). */
  readonly signs: readonly string[];
};

export const EFFECTS: Readonly<Record<EffectId, EffectDef>> = {
  purify: { id: "purify", name: "Läutern", use: "Wasser, Speisen, Luft", themes: [["TIDE", 1], ["LIGHT", 1], ["ROT", -1]], signs: ["die Flüssigkeit wird klar und kalt", "ein Schleier sinkt zu Boden und das Übrige wird durchsichtig"] },
  bind: { id: "bind", name: "Binden", use: "Schatten, Geister, Zerbrochenes", themes: [["WEIGHT", 1], ["BLOOD", 1], ["MEMORY", 1]], signs: ["die Oberfläche zieht sich zusammen wie eine Haut", "Fäden spannen sich vom Rand zur Mitte"] },
  reveal: { id: "reveal", name: "Enthüllen", use: "Verborgenes, Lügen, Wege im Nebel", themes: [["LIGHT", 1], ["ECHO", 1], ["MEMORY", 1]], signs: ["auf der Oberfläche erscheinen Linien, die vorher nicht da waren", "der Raum wirkt plötzlich zu deutlich"] },
  calm: { id: "calm", name: "Besänftigen", use: "Angst, Tiere, Stürme", themes: [["DREAM", 1], ["TIDE", 1], ["HEAT", -1]], signs: ["die Mischung liegt vollkommen glatt", "du atmest langsamer, ohne es zu wollen"] },
  mend: { id: "mend", name: "Heilen", use: "Wunden, Werkzeug, Mauern", themes: [["BLOOD", 1], ["BONE", 1], ["HEAT", 1]], signs: ["ein Riss im Gefäßrand schließt sich", "es riecht nach frischem Brot und Eisen"] },
  repel: { id: "repel", name: "Abwehren", use: "Dinge in der Nacht", themes: [["HEAT", 1], ["LIGHT", 1], ["THRESHOLD", -1]], signs: ["Insekten fliehen aus der Werkstatt", "die Flamme der Kerze neigt sich weg"] },
  preserve: { id: "preserve", name: "Bewahren", use: "Speisen, Leichen, Erinnerungen", themes: [["ROT", -1], ["MEMORY", 1], ["BONE", 1]], signs: ["eine Fliege darin bewegt sich nicht mehr, verwest aber auch nicht", "die Mischung wird nicht kälter"] },
  lure: { id: "lure", name: "Locken", use: "Fische, verlaufenes Vieh, andere Dinge", themes: [["HUNGER", 1], ["ECHO", 1]], signs: ["eine Motte kommt herein und setzt sich auf den Rand", "du willst näher heran"] },
  anchor: { id: "anchor", name: "Verankern", use: "Häuser am Nebel, Leute, die abdriften", themes: [["WEIGHT", 1], ["BONE", 1]], signs: ["das Gefäß lässt sich nicht mehr verschieben", "der Boden darunter wird kalt und fest"] },
  open: { id: "open", name: "Öffnen", use: "Schlösser, versiegelte Ruinen", themes: [["THRESHOLD", 1], ["TIDE", 1]], signs: ["die Schranktür springt auf", "ein Luftzug, wo keiner sein kann"] },
  seal: { id: "seal", name: "Versiegeln", use: "Türen, Brunnen, Gräber", themes: [["THRESHOLD", -1], ["WEIGHT", 1]], signs: ["eine Kruste schließt die Oberfläche", "die Werkstatt wird dumpf, als wäre sie verschlossen"] },
  purge: { id: "purge", name: "Austreiben", use: "Fäule, Flüche, Besessenheit", themes: [["ROT", 1], ["HUNGER", 1]], signs: ["schwarzer Schaum steigt auf und vergeht", "etwas Dunkles kriecht über den Rand und verdunstet"] },
  forget: { id: "forget", name: "Vergessen", use: "Trauer, Schuld, Zeugen", themes: [["MEMORY", -1]], signs: ["du weißt kurz nicht mehr, was du hineingetan hast", "die Mischung sieht jedes Mal anders aus, wenn du hinsiehst"] },
  quicken: { id: "quicken", name: "Beleben", use: "Pflanzen, Kranke, vielleicht Tote", themes: [["BLOOD", 1], ["ROT", 1]], signs: ["ein vertrocknetes Blatt daneben wird grün", "die Mischung pulsiert"] },
  silence: { id: "silence", name: "Verstummen", use: "Stimmen, Glocken, Echos", themes: [["ECHO", -1]], signs: ["die Werkstatt wird so still, dass es in den Ohren drückt", "dein Atem macht kein Geräusch mehr"] },
  ward: { id: "ward", name: "Bannen", use: "Nebel, Siedlungsrand, Laternen", themes: [["LIGHT", 1], ["THRESHOLD", -1]], signs: ["der Nebel am Fenster weicht zurück", "um das Gefäß bleibt ein klarer Kreis in der Luft"] },
  sever: { id: "sever", name: "Trennen", use: "Bindungen, Flüche an einer Person", themes: [["BLOOD", -1], ["THRESHOLD", 1], ["BONE", -1]], signs: ["die Mischung teilt sich in zwei Schichten", "ein Faden, den du nicht gesehen hast, reißt"] },
};

export const POTENCY_LABEL = ["", "schwach", "ordentlich", "stark", "mächtig", "ungeheuer"] as const;
