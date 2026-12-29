// Sensory channels (MAGIC.md 3.2): each awake axis shows on exactly one channel, in coarse bins.
export const CHANNELS = ["COLOUR", "GLOW", "SOUND", "SMELL", "HEAT", "TEXTURE", "MOTION", "SHADOW"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Channels for the first awake axes (clearest senses), 13.2. */
export const CLEAR_CHANNELS: readonly Channel[] = ["COLOUR", "SOUND", "HEAT", "GLOW"];

/** A strong (bin 2) reading on the key channel makes the value channel unreadable. */
export const MASKS: readonly (readonly [Channel, Channel])[] = [["SOUND", "SMELL"], ["GLOW", "COLOUR"], ["MOTION", "TEXTURE"]];

export const CHANNEL_LABEL: Readonly<Record<Channel, string>> = {
  COLOUR: "Farbe", GLOW: "Licht", SOUND: "Klang", SMELL: "Geruch", HEAT: "Wärme", TEXTURE: "Beschaffenheit", MOTION: "Bewegung", SHADOW: "Schatten",
};

/** One side of a sense as a noun, for sentences about laws: [negative, positive]. */
const SINN_WORT: Readonly<Record<Channel, readonly [string, string]>> = {
  COLOUR: ["blau* Farbe", "rot* Farbe"], GLOW: ["kalt* Licht", "warm* Licht"], SOUND: ["tief* Klang", "hoh* Klang"], SMELL: ["beißend* Geruch", "süß* Geruch"],
  HEAT: ["Kälte", "Hitze"], TEXTURE: ["Körnigkeit", "Glätte"], MOTION: ["Sinken", "Steigen"], SHADOW: ["kurz* Schatten", "lang* Schatten"],
};
/** Adjective endings without an article, by case. */
const ENDUNG: Partial<Record<Channel, Readonly<Record<Fall, string>>>> = {
  COLOUR: { wer: "e", wen: "e", wem: "er" }, GLOW: { wer: "es", wen: "es", wem: "em" }, SOUND: { wer: "er", wen: "en", wem: "em" }, SMELL: { wer: "er", wen: "en", wem: "em" }, SHADOW: { wer: "er", wen: "en", wem: "em" },
};
/** The noun's case, by the question it answers: "hoher Klang" (wer), "hohen Klang" (wen), "hohem Klang" (wem). */
export type Fall = "wer" | "wen" | "wem";
export const sinnWort = (c: Channel, sign: number, fall: Fall = "wer"): string => SINN_WORT[c][sign > 0 ? 1 : 0].replace("*", ENDUNG[c]?.[fall] ?? "");

/** German phrases per channel: [negative sign, positive sign] x [faint, strong]. */
export const CHANNEL_WORDS: Readonly<Record<Channel, { readonly neg: readonly [string, string]; readonly pos: readonly [string, string]; readonly negWord: string; readonly posWord: string }>> = {
  COLOUR: { neg: ["ein bläulicher Stich", "tief schieferblau"], pos: ["ein rötlicher Stich", "tief rostrot"], negWord: "blau", posWord: "rot" },
  GLOW: { neg: ["ein schwaches, kaltes Licht", "ein grelles, kaltes Leuchten"], pos: ["ein schwaches, warmes Licht", "ein helles, warmes Leuchten"], negWord: "kaltes Licht", posWord: "warmes Licht" },
  SOUND: { neg: ["ein leises, tiefes Brummen", "ein lautes, tiefes Dröhnen"], pos: ["ein leises, hohes Summen", "ein lautes, hohes Singen"], negWord: "tief", posWord: "hoch" },
  SMELL: { neg: ["riecht kaum merklich beißend", "riecht scharf und beißend"], pos: ["riecht kaum merklich süßlich", "riecht schwer und süß"], negWord: "beißend", posWord: "süßlich" },
  HEAT: { neg: ["das Gefäß wird kühl", "das Gefäß beschlägt vor Kälte"], pos: ["das Gefäß wird warm", "das Gefäß wird glühend heiß"], negWord: "kalt", posWord: "warm" },
  TEXTURE: { neg: ["etwas körnig", "grob und sandig"], pos: ["etwas seidig", "glatt wie Öl"], negWord: "körnig", posWord: "seidig" },
  MOTION: { neg: ["sinkt träge", "sackt zu Boden wie Blei"], pos: ["regt sich leicht", "brodelt und steigt"], negWord: "sinkend", posWord: "steigend" },
  SHADOW: { neg: ["der Schatten ist etwas zu kurz", "es wirft fast keinen Schatten"], pos: ["der Schatten ist etwas zu lang", "der Schatten reicht bis zur Wand"], negWord: "kurzer Schatten", posWord: "langer Schatten" },
};
