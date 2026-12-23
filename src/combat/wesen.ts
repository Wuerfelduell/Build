// Bestiary (Seb balances these): the fog things, their phases, behaviours and tells. Pure data.
// Every creature is a vector on the world's axes (rolled per seed, see fight.ts); this file only says how it behaves.
//
// How a creature works:
// - phases: it starts in phase 0. Each later phase begins when its life falls to `at` × max life. Damage never
//   carries past a phase line in one hit, so one strong potion can't end a fight with phases (Seb: no one-shots).
// - On entering a phase the creature changes (`shift`): flip = its strongest axis turns around, wake = it grows a new
//   axis, grow = everything it is gets stronger, mimic = it takes on what you drank (falls back to grow).
// - behaviours: what it may do each round, with weights. The next one is announced at the end of every round
//   (telegraph), so you always know what's coming.

/** What a creature can announce for its next round. */
export type Behaviour =
  /** Ordinary blows. */
  | "schlag"
  /** Gathers itself: no blow this round, next round one heavy blow (forced "schwer"). */
  | "sammeln"
  /** The heavy blow after "sammeln". Only reachable through "sammeln". */
  | "schwer"
  /** A crust: your hits this round do less (KAMPF.hautMult). Öffnen-potions break it. */
  | "haut"
  /** Calls an echo out of the fog: one more weak blow every round from now on (max KAMPF.echoMax). */
  | "ruf"
  /** Its blows this round heal it by the damage they do. */
  | "saugen"
  /** It thins out: your strikes and thrown potions pass through it this round, only smoke still clings. One blow. */
  | "schwinden"
  /** One blow that leaves a curse on you (the creature's `curse`). */
  | "fluch"
  /** Shards turn towards you: a potion thrown this round flies back at you. Enthüllt sees through it. One blow. */
  | "spiegeln"
  /** Its blows drink your concentration: each one that lands takes KAMPF.zehrAp Sammlung. Verstummt stops it. */
  | "zehren"
  /** A flurry: KAMPF.wuetenExtra more blows at KAMPF.wuetenMult damage, quick rhythm. Parry them all for a counter-strike. Gebunden stops it. */
  | "wueten";

export type Shift = "none" | "flip" | "wake" | "grow" | "mimic";

/** Curses on the keeper. */
export type Curse = "faeule" | "klamm" | "taub";

/**
 * Eigenart: the one rule a kind has for itself, on top of its moves, so that every creature asks for something else.
 * Numbers in werte.ts EIGENART, rules in fight.ts. Each has an answer that works without a potion.
 */
export type Eigen =
  | "nass" | "hohl" | "wolle" | "glocke" | "kachel"
  | "nachhall" | "dunkel" | "satt" | "schwarm" | "faden"
  | "vergisst" | "gesichtslos" | "zaehlen" | "kosten" | "grab" | "falter"
  | "glieder" | "waage" | "pfand" | "rad"
  | "pegel" | "chor" | "kraehen" | "spiegel";

/** Shown under the creature: the name of its rule, and what it does and how to answer it. */
export const EIGEN_TEXT: Record<Eigen, { name: string; text: string }> = {
  nass: { name: "Nasse Hände", text: "Trifft sie dich, rutscht dir der Stock: Dein nächster Takt läuft schneller." },
  hohl: { name: "Hohl", text: "Ein genauer Schlag bringt ihn ins Wanken." },
  wolle: { name: "Lose Fäden", text: "Parierst du, bleibt die Wolle am Stock hängen: Dein Konter reißt doppelt so viel weg." },
  glocke: { name: "Schwerer Kopf", text: "Weichst du dem schweren Schlag aus, rennt er ins Leere und ist eine Runde benommen." },
  kachel: { name: "Spröde", text: "Ein genauer Schlag sprengt die Kruste." },
  nachhall: { name: "Nachhall", text: "Es kennt deinen letzten Zug. Derselbe noch einmal wirkt nur halb." },
  dunkel: { name: "Frisst Licht", text: "Ihre Ringe verlöschen, bevor sie ankommen. Sie kommen aber immer gleich schnell. Zähl mit." },
  satt: { name: "Nie satt", text: "Fütterst du ihn mit einem Trank, der ihn nährt, heilt es ihn, aber er verdaut eine Runde lang." },
  schwarm: { name: "Schwarm", text: "Rauch macht die Bienen träge: Eine Runde lang sticht nichts." },
  faden: { name: "Dein Faden", text: "Solange dein Faden auf der Winde liegt, kosten Fläschchen 1 Sammlung mehr. Eine Parade reißt ihn ab." },
  vergisst: { name: "Vergisst dich", text: "Kommst du ohne Wunde durch ihre Schläge, vergisst sie eine Runde lang, dass du da bist." },
  gesichtslos: { name: "Kein Gesicht", text: "Du siehst nicht, was er vorhat, nur wie oft er zuschlägt. Ein genauer Schlag verrät es dir." },
  zaehlen: { name: "Zählt mit", text: "Ein Schlag, zwei, drei, dann von vorn. Parierst du alle, verzählt er sich und beginnt bei eins." },
  kosten: { name: "Kostet vor", text: "Der erste Trank wirkt in jeder Gestalt nur halb, jeder weitere stärker." },
  grab: { name: "Dein Grab", text: "Jede Runde mit einer Wunde gräbt es tiefer. Eine Runde ohne Wunde schüttet es wieder zu." },
  falter: { name: "Flattert", text: "Das helle Feld in deinem Takt wandert hin und her." },
  glieder: { name: "Lose Glieder", text: "Ein kräftiger Treffer schlägt ihm ein Glied ab: ein Schlag weniger in dieser Runde." },
  waage: { name: "Wägt ab", text: "Nach einem Schlag wiegt dein Wurf schwerer, nach einem Wurf dein Schlag." },
  pfand: { name: "Pfändet", text: "Trifft dich sein letzter Schlag, hängt ein Fläschchen an seinem Haken. Eine Parade holt es zurück." },
  rad: { name: "Dreht sich", text: "Alle drei Runden dreht es sich um: Was es eben zerlegt hat, nährt es dann." },
  pegel: { name: "Das Wasser steigt", text: "Steht es ganz oben, kommt die Flutwelle. Genaue Schläge und Tränke, die treffen, drücken es zurück." },
  chor: { name: "Verschluckte Stimmen", text: "Solange Echos vor ihr stehen, trifft sie alles nur halb. Parierst du ein Echo, zerfällt es." },
  kraehen: { name: "Hundert Augen", text: "Parierst du alle Schläge einer Runde, stieben die Krähen auf, und sie steht offen da." },
  spiegel: { name: "Seitenverkehrt", text: "Jeder zweite Ring läuft verkehrt herum: Er wächst von innen nach außen." },
};

/** How a kind strikes, always the same way, so its beat can be learned: ring curves, rhythm (werte.ts), pace of the rings. */
export type Takt = { readonly curves?: readonly string[]; readonly rhythm?: string; readonly lead?: number };

export type PhaseDef = {
  /** Share of max life at which this phase begins (phase 0: 1). */
  readonly at: number;
  readonly shift: Shift;
  readonly behaviours: Partial<Record<Behaviour, number>>;
  /** Extra blows in this phase. */
  readonly attacks?: number;
  /** Shown when the phase begins. "{name}" is replaced with the creature's name. */
  readonly text: string;
};

export type KindDef = {
  readonly id: string;
  readonly name: string;
  /** Rings it appears in (inclusive). */
  readonly rings: readonly [number, number];
  readonly boss?: boolean;
  /** Multipliers on the ring's base numbers (KAMPF.creature). */
  readonly hp: number;
  readonly dmg: number;
  /** Extra non-zero axes on top of the ring's default. */
  readonly axes?: number;
  /** Extra blows per round on top of the ring's default. */
  readonly attacks?: number;
  readonly curse?: Curse;
  /** Its own rule (EIGEN_TEXT); a list gives one per form. */
  readonly eigen?: Eigen | readonly Eigen[];
  readonly takt?: Takt;
  /** Name of its ordinary attack, shown in the announcement (Nebelakten: "Gegner: Attacke (2 Schläge)"). */
  readonly strike?: string;
  /** First line when it steps out of the fog. */
  readonly intro: string;
  readonly phases: readonly PhaseDef[];
};

export const CURSE_TEXT: Record<Curse, { name: string; onHit: string; desc: string }> = {
  faeule: { name: "Fäule", onHit: "Etwas Weiches bleibt in der Wunde.", desc: "verliert jede Runde Leben" },
  klamm: { name: "Klamm", onHit: "Deine Finger werden steif und kalt.", desc: "Schläge bringen keine Sammlung" },
  taub: { name: "Taub", onHit: "Du hörst deinen eigenen Namen nicht mehr.", desc: "du kannst es nicht mehr lesen" },
};

/** The telegraph line for each behaviour. "{name}" = creature name. */
export const INTENT_TEXT: Record<Behaviour, string> = {
  schlag: "{Name} lauert.",
  sammeln: "{Name} zieht sich zusammen und holt aus.",
  schwer: "{Name} ist gespannt bis zum Zerreißen. Gleich kommt der Schlag, mit aller Kraft.",
  haut: "Eine graue Kruste legt sich über {name}.",
  ruf: "{Name} ruft in den Nebel. Etwas antwortet.",
  saugen: "{Name} öffnet sich und will von dir trinken.",
  schwinden: "{Name} wird dünn. Du siehst durch es hindurch.",
  fluch: "{Name} flüstert etwas, das wie dein Name klingt.",
  spiegeln: "{Name} dreht sich, und plötzlich siehst du dich selbst darin. Was du jetzt wirfst, kommt zu dir zurück.",
  zehren: "{Name} atmet ein, und du spürst, wie deine Gedanken mitgezogen werden.",
  wueten: "{Name} zuckt und zittert und schlägt gleich wild um sich.",
};

/** Attack names per behaviour, shown when the creature attacks; "schlag" uses the kind's own `strike` if it has one. */
export const ATTACK_NAME: Record<Behaviour, string> = {
  schlag: "Schlag", sammeln: "Holt aus", schwer: "Mit aller Kraft", haut: "Hieb aus der Kruste", ruf: "Ruf in den Nebel",
  saugen: "Trinkender Griff", schwinden: "Durchscheinender Hieb", fluch: "Flüsterhieb",
  spiegeln: "Spiegelstoß", zehren: "Zehrender Griff", wueten: "Wüten",
};

/** Short form of the telegraph for the UI chip. */
export const INTENT_SHORT: Record<Behaviour, string> = {
  schlag: "Angriff", sammeln: "Holt aus", schwer: "Schwerer Schlag", haut: "Kruste", ruf: "Ruft",
  saugen: "Saugt", schwinden: "Schwindet", fluch: "Fluch",
  spiegeln: "Spiegelt", zehren: "Zehrt", wueten: "Wütet",
};

export const BESTIARY: readonly KindDef[] = [
  // ---------- Ring 0: read the tell, pick the opposing pole, don't feed it ----------
  {
    id: "ertrunkene", name: "die Ertrunkene", strike: "Nasser Griff", rings: [0, 1], hp: 1, dmg: 1,
    eigen: "nass", takt: { curves: ["linear", "schnell_langsam"], lead: 1.1 },
    intro: "Wasser tropft aus ihren Haaren, obwohl es nicht regnet.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 3, saugen: 1 }, text: "" },
      { at: 0.45, shift: "grow", behaviours: { schlag: 2, saugen: 2 }, text: "Wasser läuft aus dem Mund von {name}, und sie wird schwerer." },
    ],
  },
  {
    id: "hohle", name: "der Hohle", strike: "Hohler Hieb", rings: [0, 1], hp: 1.1, dmg: 0.9,
    eigen: "hohl", takt: { curves: ["stocken"], lead: 1.05 },
    intro: "Wo sein Bauch sein sollte, pfeift der Wind hindurch.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 3, haut: 1 }, text: "" },
      { at: 0.4, shift: "flip", behaviours: { schlag: 2, sammeln: 1 }, text: "Etwas in {name} dreht sich um. Es riecht jetzt anders." },
    ],
  },
  {
    id: "wollkind", name: "das Wollkind", strike: "Kratzen", rings: [0, 2], hp: 0.8, dmg: 0.9, curse: "klamm",
    eigen: "wolle", takt: { curves: ["schnell_langsam"], rhythm: "paare", lead: 0.85 },
    intro: "Es ist klein und aus nasser grauer Wolle, und es kichert.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 3, schwinden: 1, fluch: 1 }, text: "" },
      { at: 0.5, shift: "wake", behaviours: { schlag: 2, fluch: 2 }, text: "Die Wolle von {name} reißt auf. Darunter ist etwas anderes." },
    ],
  },
  // ---------- Ring 1: packs, forms and areas ----------
  {
    id: "nachhallding", name: "das Nachhallding", strike: "Widerhall", rings: [1, 4], hp: 0.9, dmg: 0.8, curse: "taub",
    eigen: "nachhall", takt: { curves: ["linear"] },
    intro: "Jedes Geräusch, das du machst, kommt einen Atemzug später von ihm zurück.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 2, ruf: 2 }, text: "" },
      { at: 0.5, shift: "wake", behaviours: { schlag: 2, ruf: 1, fluch: 1, zehren: 1 }, text: "{Name} spricht jetzt mit deiner Stimme." },
    ],
  },
  {
    id: "lichtfresserin", name: "die Lichtfresserin", strike: "Dunkler Saum", rings: [1, 2], hp: 0.7, dmg: 1.2,
    eigen: "dunkel", takt: { curves: ["linear"] },
    intro: "Wo sie steht, wird es dunkel. Nur ihr Saum leuchtet, mit dem Licht, das sie gefressen hat.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 2, schwinden: 2, zehren: 1 }, text: "" },
      { at: 0.5, shift: "flip", behaviours: { schlag: 2, schwinden: 1, sammeln: 1 }, text: "{Name} spuckt das Licht wieder aus. Es hat jetzt eine andere Farbe." },
    ],
  },
  {
    id: "hunger", name: "der Hunger", strike: "Kauen", rings: [1, 3], hp: 1.1, dmg: 0.85,
    eigen: "satt", takt: { curves: ["langsam_schnell"], rhythm: "anziehen" },
    intro: "Er hat keinen Mund. Du hörst ihn trotzdem kauen.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 2, saugen: 2 }, text: "" },
      { at: 0.6, shift: "grow", behaviours: { saugen: 2, sammeln: 1 }, text: "{Name} wird größer, je mehr er frisst." },
      { at: 0.25, shift: "none", behaviours: { schlag: 2, saugen: 1, wueten: 2 }, text: "{Name} ist verzweifelt. Er schlägt wild um sich." },
    ],
  },
  // ---------- Ring 2: weather and moon change them, prepare per night ----------
  {
    id: "vergessene", name: "eine Vergessene", strike: "Kalte Hand", rings: [2, 4], hp: 1.1, dmg: 1, curse: "faeule",
    eigen: "vergisst", takt: { curves: ["spaeter_start"], lead: 1.2 },
    intro: "Sie trägt ein Kleid aus Letzthof. Niemand weiß mehr ihren Namen.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 2, haut: 1, fluch: 1 }, text: "" },
      { at: 0.55, shift: "flip", behaviours: { schlag: 2, fluch: 2 }, text: "{Name} erinnert sich an etwas. Es macht sie wütend." },
      { at: 0.25, shift: "wake", behaviours: { sammeln: 1, schlag: 2 }, text: "{Name} vergisst sich selbst. Was übrig bleibt, ist fremd." },
    ],
  },
  {
    id: "gesichtslos", name: "der Gesichtslose", strike: "Gesichtsloser Stoß", rings: [2, 4], hp: 1, dmg: 1.1, curse: "taub",
    eigen: "gesichtslos", takt: { curves: ["schnell_langsam", "langsam_schnell"] },
    intro: "Er dreht sich zu dir. Es dauert lange, bis du merkst, dass er kein Gesicht hat.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 2, schwinden: 1, fluch: 1 }, text: "" },
      { at: 0.5, shift: "mimic", behaviours: { schlag: 2, sammeln: 1, haut: 1, spiegeln: 1 }, text: "{Name} hat jetzt ein Gesicht. Es ist deins." },
    ],
  },
  {
    id: "zaehlende", name: "der Zählende", strike: "Kerbe", rings: [2, 3], hp: 1, dmg: 1.1, curse: "klamm",
    eigen: "zaehlen", takt: { curves: ["ruck"], rhythm: "gleich", lead: 1.1 },
    intro: "Ein dürrer Mann mit zu vielen Fingern. Er zählt sie ab, immer wieder, und bei jeder Zahl kerbt er sich in den Arm.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 5, sammeln: 1, fluch: 1 }, text: "" },
      { at: 0.5, shift: "grow", behaviours: { schlag: 4, sammeln: 1, haut: 1, wueten: 1 }, text: "{Name} hat sich verzählt. Er fängt von vorn an, schneller." },
    ],
  },
  // ---------- Ring 3: exceptions, mimics, doubt your assumptions ----------
  {
    id: "gliederbuendel", name: "das Gliederbündel", strike: "Klappernde Glieder", rings: [3, 4], hp: 1.2, dmg: 1,
    eigen: "glieder", takt: { curves: ["ruck", "stocken"], rhythm: "salve" },
    intro: "Knochen und Äste, mit nassem Strick zusammengeschnürt. Es kriecht, und es klappert.",
    phases: [
      { at: 1, shift: "none", behaviours: { ruf: 2, schlag: 1, haut: 1 }, text: "" },
      { at: 0.6, shift: "grow", behaviours: { schlag: 2, sammeln: 1, ruf: 1 }, text: "Der Strick um {name} reißt. Was herausfällt, kriecht weiter." },
      { at: 0.3, shift: "flip", behaviours: { schlag: 2, saugen: 1, wueten: 2 }, text: "{Name} bricht sich selbst die Glieder und setzt sie falsch herum wieder ein." },
    ],
  },

  // Erst die Hornstöße parieren. Sobald die Glocke fällt, beim Ausholen zuschlagen und danach ausweichen.
  {
    id: "glockenbock", name: "der Glockenbock", strike: "Hornstoß", rings: [0, 1], hp: 1.15, dmg: 1,
    eigen: "glocke", takt: { curves: ["langsam_schnell"], rhythm: "pendel" },
    intro: "In der Schelle am Hals des Bocks schlägt eine Zunge aus Fleisch an den Rand.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 3 }, text: "" },
      { at: 0.6, shift: "grow", behaviours: { sammeln: 3 }, text: "Die Schelle fällt ins Gras und {name} senkt die Hörner bis auf den Boden." },
    ],
  },
  // An der Kruste mit dem Stock Sammlung holen. Nach dem Sprung den Gegenpol neu wählen und erst dann werfen.
  {
    id: "ofenkachel", name: "die Ofenkachel", strike: "Scherbenbiss", rings: [0, 1], hp: 1.12, dmg: 0.9,
    eigen: "kachel", takt: { curves: ["linear"], rhythm: "salve", lead: 0.9 },
    intro: "Eine Kachel kriecht auf vier rußigen Fingern aus dem Gras und bleckt die aufgemalten Zähne.",
    phases: [
      { at: 1, shift: "none", behaviours: { haut: 3 }, text: "" },
      { at: 0.52, shift: "flip", behaviours: { schlag: 3, haut: 1 }, text: "Mit einem Knacks kehrt {name} die rußige Seite nach vorn. Die Zähne sitzen auch dort." },
    ],
  },

  // Die Echos mit Rauch vertreiben, ehe sich die Waben schließen. Die Kruste danach mit Öffnen brechen.
  {
    id: "bienenkorb", name: "der Bienenkorb", strike: "Wabenstich", rings: [1, 2], hp: 1.07, dmg: 0.8,
    eigen: "schwarm", takt: { curves: ["linear", "pulsieren"], rhythm: "salve", lead: 0.9 },
    intro: "Ein Strohkorb hängt frei in der Luft, und aus dem Flugloch ruft einer nach seiner Frau.",
    phases: [
      { at: 1, shift: "none", behaviours: { ruf: 3 }, text: "" },
      { at: 0.58, shift: "wake", behaviours: { haut: 3 }, text: "Von innen verklebt {name} das Flugloch mit Wachs. Jetzt hörst du den Mann nur noch klopfen." },
      { at: 0.23, shift: "grow", behaviours: { schlag: 2, zehren: 3 }, text: "Unten platzt {name} auf. Die Bienen tragen Strohhalme zwischen den Beinen." },
    ],
  },
  // Sammlung vor dem Zehren für Rauch ausgeben. Er bleibt auch dann hängen, wenn die Winde schwindet.
  {
    id: "garnwinde", name: "die Garnwinde", strike: "Peitschenschlag", rings: [1, 2], hp: 1.08, dmg: 0.82,
    eigen: "faden", takt: { curves: ["finte"], rhythm: "zoegern" },
    intro: "Ein Faden läuft aus deinem Ärmel auf eine Winde, obwohl du die Hand zur Faust geballt hast.",
    phases: [
      { at: 1, shift: "none", behaviours: { zehren: 4, schlag: 1 }, text: "" },
      { at: 0.48, shift: "flip", behaviours: { schwinden: 3, saugen: 2 }, text: "Rückwärts spult {name} das Garn ab. Stellenweise siehst du den Weg durch das Holz." },
    ],
  },

  // Die Tinktur bis nach dem zweiten Kosten aufheben. Sonst kann sie zweimal Anteile des Tranks übernehmen.
  {
    id: "vorkosterin", name: "die Vorkosterin", strike: "Löffelhieb", rings: [2, 3], hp: 1.04, dmg: 0.82, curse: "faeule",
    eigen: "kosten", takt: { curves: ["stocken", "linear"], rhythm: "bremsen" },
    intro: "Sie hält dir einen Löffel hin, auf dem noch der Abdruck deiner Lippen steht.",
    phases: [
      { at: 1, shift: "none", behaviours: { fluch: 3, schlag: 2 }, text: "" },
      { at: 0.67, shift: "mimic", behaviours: { saugen: 3, schlag: 1 }, text: "Als {name} den Löffel ableckt, hast du den Geschmack im Mund." },
      { at: 0.32, shift: "mimic", behaviours: { fluch: 1, zehren: 2 }, text: "Noch einmal schluckt {name}. Dir zieht es die Kehle zu." },
    ],
  },
  // Trotz Klamm mit Paraden Sammlung aufbauen. In der Mitte die Kruste öffnen, zuletzt dem Spatenblatt ausweichen.
  {
    id: "grabspaten", name: "der Grabspaten", strike: "Spatenstich", rings: [2, 3], hp: 1.14, dmg: 0.9, curse: "klamm",
    eigen: "grab", takt: { curves: ["langsam_schnell"], rhythm: "bremsen", lead: 1.1 },
    intro: "Zwei Hände stecken noch in den Handschuhen am Stiel, die Ärmel liegen im Gras.",
    phases: [
      { at: 1, shift: "none", behaviours: { fluch: 4, haut: 1 }, text: "" },
      { at: 0.62, shift: "grow", behaviours: { haut: 2, schlag: 3 }, text: "Schicht um Schicht schaufelt {name} sich Lehm auf die Schneide." },
      { at: 0.29, shift: "wake", behaviours: { sammeln: 3, fluch: 1 }, text: "Mit einem Ruck hebt {name} die ganze Scholle an. Deine Schuhabdrücke sind schon drin." },
    ],
  },
  // Taub rechtzeitig läutern, damit der Wechsel zwischen durchsichtigem und spiegelndem Flügel lesbar bleibt.
  {
    id: "leichenmotte", name: "die Leichenmotte", strike: "Flügelschnitt", rings: [2, 3], hp: 1.08, dmg: 0.78, curse: "taub",
    eigen: "falter", takt: { curves: ["pulsieren"], rhythm: "paare" },
    intro: "Auf jedem Flügel sitzt ein schwarzes Kreuz aus den Stichen eines Leichentuchs.",
    phases: [
      { at: 1, shift: "none", behaviours: { fluch: 3, schwinden: 1 }, text: "" },
      { at: 0.65, shift: "wake", behaviours: { spiegeln: 2, schwinden: 2, schlag: 3 }, text: "Jetzt schlägt {name} die Flügel auf. Mal siehst du dich im Tuch, mal die Gräber dahinter." },
      { at: 0.28, shift: "flip", behaviours: { schlag: 2, schwinden: 1 }, text: "Lautlos wendet {name} das Tuch. Auf der Rückseite hängen die losen Fäden." },
    ],
  },

  // Die blanke Schale mit dem Stock treffen. Beim Ausholen nach der Umkehr werfen, vor dem nächsten Spiegel salben.
  {
    id: "richtwaage", name: "die Richtwaage", strike: "Schalenschlag", rings: [3, 4], hp: 1.06, dmg: 0.79,
    eigen: "waage", takt: { curves: ["schnell_langsam"], rhythm: "pendel" },
    intro: "In der linken Schale liegt ein abgetrennter Daumen, in der rechten dein Siegel.",
    phases: [
      { at: 1, shift: "none", behaviours: { spiegeln: 2, schlag: 3 }, text: "" },
      { at: 0.65, shift: "flip", behaviours: { sammeln: 3, haut: 1 }, text: "Knarrend kippt {name} zur anderen Seite. Das Siegel wiegt jetzt mehr." },
      { at: 0.3, shift: "wake", behaviours: { spiegeln: 2, wueten: 3 }, text: "Beide Ketten reißen und {name} schlägt mit den losen Enden um sich." },
    ],
  },
  // Die erste Salve parieren und die Sammlung in Verstummen stecken. Das stoppt den Entzug und die späteren Rufe.
  {
    id: "buettel", name: "der Büttel", strike: "Haken am Kragen", rings: [3, 4], hp: 1.12, dmg: 0.75,
    eigen: "pfand", takt: { curves: ["letzte_pause"], rhythm: "zoegern" },
    intro: "Er zerrt einen leeren Rock vor Gericht und du erkennst den Flicken an deinem Ärmel.",
    phases: [
      { at: 1, shift: "none", behaviours: { wueten: 3, schlag: 2 }, text: "" },
      { at: 0.68, shift: "grow", behaviours: { zehren: 3, sammeln: 1 }, text: "Jetzt greift {name} den Haken mit beiden Händen. Der Flicken spannt sich." },
      { at: 0.34, shift: "flip", behaviours: { ruf: 2, wueten: 1, schlag: 2 }, text: "In den leeren Kragen brüllt {name} die Namen der Zeugen. Einer nach dem anderen tritt vor." },
    ],
  },
  // Versiegeln gegen Sog und Schwinden, Binden für die Salve nach dem Richtungswechsel aufheben.
  {
    id: "muehlrad", name: "das Mühlrad", strike: "Schaufelhieb", rings: [3, 4], hp: 1.03, dmg: 0.74,
    eigen: "rad", takt: { curves: ["linear"], rhythm: "gleich", lead: 0.95 },
    intro: "Das Rad der abgebrannten Mühle rollt bergauf und schüttet aus jeder Schaufel einen nassen Schuh.",
    phases: [
      { at: 1, shift: "none", behaviours: { saugen: 2, sammeln: 3 }, text: "" },
      { at: 0.74, shift: "wake", behaviours: { schwinden: 1, schlag: 3 }, text: "Für einen Atemzug besteht {name} ganz aus Wasser. Dann knarrt das Holz wieder." },
      { at: 0.46, shift: "flip", behaviours: { wueten: 3, sammeln: 2 }, text: "Gegen den Lauf des Wassers dreht {name} sich zurück. Die Schuhe fliegen aus den Schaufeln." },
      { at: 0.22, shift: "grow", behaviours: { spiegeln: 1, schlag: 3 }, text: "Mit einem Krachen bleibt {name} stehen. Aus dem Wasser in der Nabe schaut dein Gesicht." },
    ],
  },

  // ---------- Bosses: one per ring, three phases each ----------
  {
    id: "flutmutter", name: "die Flutmutter", strike: "Schlammwelle", rings: [0, 0], boss: true, hp: 2.2, dmg: 1.25,
    eigen: "pegel", takt: { rhythm: "bremsen" },
    intro: "Der alte Brunnen am Weg ist übergelaufen. Was herausgestiegen ist, ist aus Schlamm und Wasser und schwappt bei jedem Schritt.",
    phases: [
      { at: 1, shift: "none", behaviours: { schlag: 2, saugen: 1 }, text: "" },
      { at: 0.66, shift: "grow", behaviours: { sammeln: 2, schlag: 1 }, text: "{Name} zieht den Brunnen hinter sich her. Das Wasser steigt dir bis an die Knöchel." },
      { at: 0.33, shift: "flip", attacks: 1, behaviours: { saugen: 2, schlag: 1, sammeln: 1, wueten: 1 }, text: "Das Gesicht von {name} kehrt sich nach innen. Sie riecht jetzt nach etwas anderem." },
    ],
  },
  {
    id: "stimmlose", name: "die Stimmlose", strike: "Stummer Schrei", rings: [1, 1], boss: true, hp: 2.3, dmg: 1.05, curse: "taub",
    eigen: "chor",
    intro: "Ihr Mund steht weit offen, aber es kommt nichts heraus. Die Geräusche ringsum laufen in ihn hinein.",
    phases: [
      { at: 1, shift: "none", behaviours: { ruf: 2, schlag: 2 }, text: "" },
      { at: 0.66, shift: "wake", behaviours: { fluch: 2, schlag: 1, ruf: 1, zehren: 2 }, text: "{Name} hat deine Schritte geschluckt. Du hörst dich selbst nicht mehr gehen." },
      { at: 0.33, shift: "grow", behaviours: { sammeln: 2, schlag: 1 }, text: "{Name} schreit. Es ist der Schrei von allen, die sie geschluckt hat." },
    ],
  },
  {
    id: "kraehenmutter", name: "die Krähenmutter", strike: "Krähenschwarm", rings: [2, 2], boss: true, hp: 2.4, dmg: 0.85, curse: "faeule",
    eigen: "kraehen",
    intro: "Erst die Krähen, hunderte, still. Dann sie, und alle drehen den Kopf zu dir.",
    phases: [
      { at: 1, shift: "none", behaviours: { ruf: 2, schlag: 1, schwinden: 1, wueten: 1 }, text: "" },
      { at: 0.66, shift: "flip", behaviours: { haut: 1, schlag: 2, fluch: 1 }, text: "{Name} hüllt sich in ihre Federn. Darunter ist sie anders." },
      { at: 0.33, shift: "wake", behaviours: { sammeln: 1, saugen: 2, schlag: 1 }, text: "Die Krähen fallen tot vom Himmel. {Name} hat sie gefressen." },
    ],
  },
  {
    id: "spiegelmann", name: "der Spiegelmann", strike: "Scherbenhieb", rings: [3, 3], boss: true, hp: 2.0, dmg: 0.8, curse: "taub",
    eigen: "spiegel",
    intro: "Eine Gestalt aus Spiegelscherben. In jeder Scherbe stehst du, nur ein bisschen falsch.",
    phases: [
      { at: 1, shift: "none", behaviours: { fluch: 2, schwinden: 1, schlag: 1, spiegeln: 2 }, text: "" },
      { at: 0.66, shift: "mimic", behaviours: { schlag: 2, haut: 1, sammeln: 1 }, text: "Die Scherben von {name} drehen sich zu dir. Jetzt ist er wie du." },
      { at: 0.33, shift: "flip", behaviours: { saugen: 1, sammeln: 1, schlag: 2, spiegeln: 1 }, text: "{Name} zerspringt und setzt sich verkehrt herum wieder zusammen." },
    ],
  },
  // Ring 4: the end of the fog (hidden axis revealed). Uses Ring 3 numbers until Ring 4 exists.
  {
    id: "nebelkern", name: "der Nebelkern", strike: "Nebelfinger", rings: [4, 4], boss: true, hp: 1.7, dmg: 0.6, curse: "taub", axes: 1,
    // It wears the faces of what you have met: one rule per form
    eigen: ["nachhall", "dunkel", "gesichtslos", "zaehlen"],
    intro: "Eine Kugel aus Nebel mit einem dunklen Kern. Aus ihr tauchen Gesichter auf, und du kennst einige davon.",
    phases: [
      { at: 1, shift: "none", behaviours: { ruf: 2, schlag: 1, fluch: 1 }, text: "" },
      { at: 0.75, shift: "wake", behaviours: { schwinden: 1, haut: 1, schlag: 2 }, text: "Ein Gesicht aus Letzthof löst sich aus {name}. Es ruft deinen Namen." },
      { at: 0.5, shift: "mimic", behaviours: { sammeln: 2, saugen: 1, schlag: 1, spiegeln: 1 }, text: "{Name} hat sich gemerkt, was du getrunken hast." },
      { at: 0.25, shift: "flip", behaviours: { schlag: 2, saugen: 1, sammeln: 1, wueten: 1 }, text: "Der Kern bricht auf. Darin ist nichts. Es kämpft trotzdem weiter." },
    ],
  },
];

/**
 * Spielarten: a creature may come with a trait that shifts its numbers and habits, so the same kind plays differently.
 * The adjective goes in front of the noun ("die flinke Ertrunkene"); weak ending -e works after der/die/das/eine.
 */
export type Trait = {
  readonly id: string;
  /** Adjective stem with ending, as it stands after the article. */
  readonly adj: string;
  readonly hp?: number;
  readonly dmg?: number;
  readonly attacks?: number;
  /** Added to every phase's behaviour weights. */
  readonly behaviours?: Partial<Record<Behaviour, number>>;
  /** Gives a curse to a kind that has none. */
  readonly curse?: Curse;
  /** Shown after the intro. */
  readonly text: string;
  /** Lowest ring it appears in. */
  readonly minRing: number;
};

export const TRAITS: readonly Trait[] = [
  { id: "flink", adj: "flinke", hp: 0.8, attacks: 1, minRing: 0, text: "Es bewegt sich ruckartig, zu schnell für etwas so Nasses." },
  { id: "uralt", adj: "uralte", hp: 1.3, dmg: 0.9, behaviours: { haut: 2 }, minRing: 0, text: "Moos wächst darauf. Es ist schon sehr lange im Nebel." },
  { id: "hungrig", adj: "hungrige", behaviours: { saugen: 3 }, minRing: 0, text: "Es starrt auf deinen Hals." },
  { id: "laut", adj: "rufende", behaviours: { ruf: 3 }, minRing: 1, text: "Hinter ihm im Nebel antwortet etwas, jedes Mal, wenn es atmet." },
  { id: "fluesternd", adj: "flüsternde", behaviours: { fluch: 3 }, curse: "taub", minRing: 1, text: "Es flüstert ununterbrochen. Du verstehst Bruchstücke deines Namens." },
  { id: "geduldig", adj: "geduldige", dmg: 1.1, behaviours: { sammeln: 3 }, minRing: 1, text: "Es wartet. Es hat Zeit." },
  { id: "verblassend", adj: "verblassende", hp: 0.9, behaviours: { schwinden: 3 }, minRing: 2, text: "An den Rändern ist es kaum noch da." },
  { id: "verwest", adj: "verweste", curse: "faeule", behaviours: { fluch: 2 }, minRing: 2, text: "Es riecht süß und falsch." },
  { id: "schartig", adj: "schartige", hp: 0.9, dmg: 1.08, behaviours: { schlag: 2 }, minRing: 0, text: "An den Rändern fehlen Stücke. Die Bruchstellen sind scharf." },
  { id: "raunend", adj: "raunende", hp: 0.95, dmg: 0.9, behaviours: { zehren: 2 }, minRing: 1, text: "Du zählst die Fläschchen am Gürtel. Beim dritten musst du von vorn anfangen." },
  { id: "bereift", adj: "bereifte", dmg: 0.9, behaviours: { fluch: 2, haut: 1 }, curse: "klamm", minRing: 2, text: "Ein weißer Saum knistert im Gras. Am Stock frieren deine Finger fest." },
  { id: "versilbert", adj: "versilberte", hp: 0.93, behaviours: { spiegeln: 2 }, minRing: 2, text: "Im dünnen Belag erkennst du deine Hand. Sie greift schon nach einem Fläschchen." },
];

/** Chance that a creature of a ring has a trait (bosses never do). */
export const TRAIT_CHANCE = [0.3, 0.45, 0.6, 0.75, 0.75];

/** "die Ertrunkene" + "flinke" → "die flinke Ertrunkene". */
export const traitName = (name: string, adj: string) => { const i = name.indexOf(" "); return i < 0 ? `${adj} ${name}` : `${name.slice(0, i)} ${adj} ${name.slice(i + 1)}`; };

/** Nouns made from adjectives, which take an -n outside the nominative ("den Hohlen", "der Ertrunkenen"). */
const SCHWACH = /^(Hohle|Gesichtslose|Zählende|Ertrunkene|Vergessene|Stimmlose)$/;
function beuge(name: string, artikel: Record<string, string>, maennlich: boolean): string {
  const [a, ...rest] = name.split(" ");
  const neu = artikel[a!] ?? a!, n = rest.length - 1;
  // Accusative changes only the masculine; the dative changes everything
  const wie = rest.map((x, i) => (!maennlich || a === "der" ? (i < n ? `${x}n` : SCHWACH.test(x) ? `${x}n` : x) : x));
  return [neu, ...wie].join(" ");
}
/** Accusative: "den flinken Hohlen", "die Ertrunkene". */
export const wen = (name: string) => beuge(name, { der: "den" }, true);
/** Dative: "dem Spiegelmann", "der Ertrunkenen", "einer Vergessenen". */
export const wem = (name: string) => beuge(name, { der: "dem", das: "dem", die: "der", eine: "einer" }, false);
/** Puts a creature's name into a text line; after a preposition it takes the right case. */
export const setzeNamen = (t: string, name: string) => t
  .replace(/\b(von|aus|in|neben|mit) \{name\}/g, (_, p: string) => `${p} ${wem(name)}`)
  .replace(/(?<!\p{L})(um|über|für|durch|nährt|schließt|siehst|hast) \{name\}/gu, (_, p: string) => `${p} ${wen(name)}`)
  .replaceAll("{Name}", name.charAt(0).toUpperCase() + name.slice(1)).replaceAll("{name}", name);

export const kindsForRing = (ring: number) => BESTIARY.filter((k) => !k.boss && ring >= k.rings[0] && ring <= k.rings[1]);
export const bossOfRing = (ring: number) => BESTIARY.find((k) => k.boss && ring >= k.rings[0] && ring <= k.rings[1]) ?? null;
/** The rule a creature follows in its current form, or null. */
export const eigenOf = (c: { readonly id: string; readonly phase: number }): Eigen | null => {
  const e = kindById(c.id)?.eigen;
  return !e ? null : typeof e === "string" ? e : e[Math.min(c.phase, e.length - 1)] ?? null;
};
export const kindById = (id: string) => BESTIARY.find((k) => k.id === id);
