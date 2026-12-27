// Theory forms for the laws beyond the first eight sentence kinds (knowledge.ts): one entry per kind of law the
// generator can make, so every law of a world can be guessed, tested and written into the codex. A form is a sentence
// with blanks. It names senses and conditions, never numbers a keeper cannot see (how strong a law is stays open).
import {
  CHANNEL_LABEL, CHANNEL_WORDS, HEAT_LABEL, MOON_LABEL, PHASE_WANN, PROCESS_LABEL, TAG_LABEL, TAG_MIT, TAG_WORT, WEATHER_LABEL, describeLaw, vesselById,
  type Channel, type Law, type World,
} from "../magic/index.ts";

export type LueckenArt = "sinn" | "richtung" | "stunde" | "wetter" | "mond" | "gefaess" | "zubereitung" | "merkmal" | "flamme" | "zahl" | "wahl" | "gesetz";
export type Luecke = {
  readonly art: LueckenArt;
  readonly label: string;
  /** richtung, wahl: the blank holding the sense it belongs to. */
  readonly von?: string;
  /** zahl, wahl: the options. */
  readonly werte?: readonly (readonly [string, string])[];
};
export type Slots = Readonly<Record<string, string>>;
type Ctx = { readonly achse: (ch: string) => number };
export type Gesetzform = {
  readonly id: string;
  readonly name: string;
  readonly template: string;
  /** First ring in which this kind of law can exist. */
  readonly ring: number;
  readonly luecken: Readonly<Record<string, Luecke>>;
  /** Text and the keys of blanks (marked with @), in reading order. */
  readonly satz: readonly string[];
  readonly passt: (p: Law["params"], s: Slots, c: Ctx) => boolean;
};

const sinn = (label = "Sinn"): Luecke => ({ art: "sinn", label });
const richtung = (von: string): Luecke => ({ art: "richtung", label: "Richtung", von });
const paar = (p: Law["params"], s: Slots, c: Ctx) => {
  const x = c.achse(s.a!), y = c.achse(s.b!);
  return p.a === Math.min(x, y) && p.b === Math.max(x, y);
};
const zeichen = (v: unknown) => (Number(v) > 0 ? "1" : "-1");

export const GESETZFORMEN: readonly Gesetzform[] = [
  { id: "gesetzstunde", name: "Ein Gesetz gilt nur zu einer Tageszeit", template: "timeGate", ring: 0,
    luecken: { gesetz: { art: "gesetz", label: "Gesetz aus dem Kodex" }, phase: { art: "stunde", label: "Tageszeit" } },
    satz: ["Das Gesetz ", "@gesetz", " gilt nur ", "@phase", "."],
    passt: (p, s) => p.target === "law" && p.law === s.gesetz && (p.phases as readonly string[]).includes(s.phase!) },
  { id: "umkehr", name: "Eine Zubereitung kehrt einen Sinn um", template: "processInvert", ring: 1,
    luecken: { process: { art: "zubereitung", label: "Zubereitung" }, a: sinn() },
    satz: ["Ist eine Zutat ", "@process", ", schlägt ", "@a", " ins Gegenteil um."],
    passt: (p, s, c) => p.process === s.process && p.axis === c.achse(s.a!) },
  { id: "verschiebung", name: "Eine Zubereitung macht einen Sinn zum anderen", template: "processShift", ring: 1,
    luecken: { process: { art: "zubereitung", label: "Zubereitung" }, a: sinn(), b: sinn("Zweiter Sinn") },
    satz: ["Ist eine Zutat ", "@process", ", wird ", "@a", " zu ", "@b", "."],
    passt: (p, s, c) => p.process === s.process && p.from === c.achse(s.a!) && p.to === c.achse(s.b!) },
  { id: "staerkung", name: "Eine Zubereitung verdoppelt ein Merkmal", template: "processAmplify", ring: 1,
    luecken: { process: { art: "zubereitung", label: "Zubereitung" }, tag: { art: "merkmal", label: "Merkmal" } },
    satz: ["Alles mit dem Merkmal ", "@tag", " wirkt ", "@process", " doppelt."],
    passt: (p, s) => p.process === s.process && p.tag === s.tag },
  { id: "resonanz", name: "Zwei Sinne schaukeln sich auf", template: "resonance", ring: 1,
    luecken: { a: sinn(), b: sinn("Zweiter Sinn") },
    satz: ["@a", " und ", "@b", " machen einander stärker."],
    passt: paar },
  { id: "vorherrschaft", name: "Das Schwächste verschwindet", template: "dominance", ring: 1, luecken: {},
    satz: ["Das Stärkste verschluckt das Schwächste."], passt: () => true },
  { id: "gefaess-staerkstes", name: "Ein Gefäß dämpft das Stärkste", template: "vesselMute", ring: 1,
    luecken: { vessel: { art: "gefaess", label: "Gefäß" } },
    satz: ["Im Gefäß ", "@vessel", " schweigt immer das Stärkste."],
    passt: (p, s) => p.vessel === s.vessel && Number(p.axis) < 0 },
  { id: "flamme", name: "Eine Flamme verändert einen Sinn", template: "heatLaw", ring: 1,
    luecken: { heat: { art: "flamme", label: "Flamme" }, a: sinn(), art: { art: "wahl", label: "Veränderung", von: "a", werte: [["plus", "nach oben"], ["minus", "nach unten"], ["invert", "ins Gegenteil"]] } },
    satz: ["Über ", "@heat", " geht ", "@a", " ", "@art", "."],
    passt: (p, s, c) => p.heat === s.heat && p.axis === c.achse(s.a!) && p.mode === s.art },
  { id: "hemmer", name: "Ein Merkmal erstickt einen Sinn", template: "inhibitor", ring: 1,
    luecken: { tag: { art: "merkmal", label: "Merkmal" }, a: sinn() },
    satz: ["Schon ein wenig ", "@tag", " erstickt ", "@a", "."],
    passt: (p, s, c) => p.tag === s.tag && p.axis === c.achse(s.a!) },
  { id: "tabu", name: "Zwei Merkmale dürfen nie zusammen", template: "taboo", ring: 1,
    luecken: { t1: { art: "merkmal", label: "Merkmal" }, t2: { art: "merkmal", label: "Zweites Merkmal" } },
    satz: ["@t1", " und ", "@t2", " dürfen nie zusammen in ein Gefäß."],
    passt: (p, s) => s.t1 !== s.t2 && [p.a, p.b].includes(s.t1!) && [p.a, p.b].includes(s.t2!) },
  { id: "unruhe", name: "Zwei Sinne gegeneinander sprengen das Gefäß", template: "volatilePair", ring: 1,
    luecken: { a: sinn(), b: sinn("Zweiter Sinn") },
    satz: ["Ziehen ", "@a", " und ", "@b", " gegeneinander, hält das Gefäß viel weniger aus."],
    passt: paar },
  { id: "nebelruf", name: "Etwas ruft den Nebel", template: "fogCall", ring: 1,
    luecken: { a: sinn(), sign: richtung("a"), phase: { art: "stunde", label: "Tageszeit" } },
    satz: ["Viel ", "@a", " ", "@sign", " ", "@phase", " ruft den Nebel."],
    passt: (p, s, c) => p.axis === c.achse(s.a!) && zeichen(p.sign) === s.sign && p.phase === s.phase },
  { id: "hoechstmass", name: "Mehr Löffel nützen nichts", template: "doseCeiling", ring: 1,
    luecken: { n: { art: "zahl", label: "Löffel", werte: [["1", "einem Löffel"], ["2", "zwei Löffeln"]] }, tag: { art: "merkmal", label: "Merkmal" } },
    satz: ["Bei Zutaten mit dem Merkmal ", "@tag", " nützt nach ", "@n", " kein weiterer."],
    passt: (p, s) => p.tag === s.tag && String(p.max) === s.n },
  { id: "erstes", name: "Die erste Zutat bestimmt die Wirkung", template: "firstSetsAspect", ring: 1, luecken: {},
    satz: ["Die erste Zutat bestimmt, welche Wirkung entsteht."], passt: () => true },
  { id: "letztes", name: "Die letzte Zutat zählt am meisten", template: "lastSeals", ring: 2,
    luecken: { a: sinn() },
    satz: ["Bei ", "@a", " zählt die letzte Zutat doppelt und alles davor halb."],
    passt: (p, s, c) => p.axis === c.achse(s.a!) },
  { id: "gedraenge", name: "Zu viele Zutaten", template: "crowding", ring: 2,
    luecken: { n: { art: "zahl", label: "Zutaten", werte: [["2", "zwei"], ["3", "drei"]] } },
    satz: ["Bei mehr als ", "@n", " Zutaten schweigt die schwächste."],
    passt: (p, s) => String(p.n) === s.n },
  { id: "umwandlung", name: "Ein Merkmal macht einen Sinn zum anderen", template: "transmutation", ring: 2,
    luecken: { tag: { art: "merkmal", label: "Merkmal" }, a: sinn(), b: sinn("Zweiter Sinn") },
    satz: ["Mit ", "@tag", " im Gefäß wird ", "@a", " zu ", "@b", "."],
    passt: (p, s, c) => p.tag === s.tag && p.a === c.achse(s.a!) && p.b === c.achse(s.b!) },
  { id: "wetter", name: "Bei einem Wetter kommt etwas hinzu", template: "weatherLaw", ring: 2,
    luecken: { weather: { art: "wetter", label: "Wetter" }, a: sinn(), sign: richtung("a") },
    satz: ["Bei ", "@weather", " kommt ", "@a", " ", "@sign", " hinzu."],
    passt: (p, s, c) => p.weather === s.weather && p.axis === c.achse(s.a!) && zeichen(p.delta) === s.sign },
  { id: "mond", name: "Der Mond verändert einen Sinn", template: "moonLaw", ring: 2,
    luecken: { moon: { art: "mond", label: "Mond" }, a: sinn(), art: { art: "wahl", label: "Veränderung", werte: [["double", "doppelt"], ["silence", "gar nicht"]] } },
    satz: ["Bei ", "@moon", " wirkt ", "@a", " ", "@art", "."],
    passt: (p, s, c) => p.moon === s.moon && p.axis === c.achse(s.a!) && p.mode === s.art },
  { id: "spiegel", name: "Ein Sinn kennt nur eine Richtung", template: "mirror", ring: 3,
    luecken: { a: sinn() },
    satz: ["Bei ", "@a", " wird jedes Gebräu zur selben Richtung, egal was man hineingibt."],
    passt: (p, s, c) => p.axis === c.achse(s.a!) },
];

export const gesetzform = (id: string): Gesetzform | undefined => GESETZFORMEN.find((f) => f.id === id);

/** Two blanks of the same kind must not hold the same thing, and none may be empty. */
export function ausgefuellt(f: Gesetzform, s: Slots): boolean {
  const keys = Object.keys(f.luecken);
  if (keys.some((k) => !s[k])) return false;
  for (const art of ["sinn", "merkmal"] as const) {
    const vals = keys.filter((k) => f.luecken[k]!.art === art).map((k) => s[k]);
    if (new Set(vals).size !== vals.length) return false;
  }
  return true;
}

/** A codex law as quoted inside another sentence. */
export const gesetzZitat = (world: World, id: string): string => {
  const l = world.laws.find((x) => x.id === id);
  return l ? `„${describeLaw(l, world).split(":")[0]!.replace(/\.$/, "")}“` : "„?“";
};

/** A law as the codex shows it: a law about another law quotes it instead of naming its number. */
export const gesetzText = (law: Law, world: World): string => {
  const f = law.template === "timeGate" && law.params.target === "law" ? formFuer(law, world) : null;
  return f ? formSatz(gesetzform(f.form)!, f.slots, world) : describeLaw(law, world);
};

/** The options of a blank with fixed choices. Up and down are named by the sense they move: "Richtung hoch". */
export function werteText(f: Gesetzform, key: string, s: Slots): readonly (readonly [string, string])[] {
  const l = f.luecken[key]!, w = l.von ? CHANNEL_WORDS[s[l.von] as Channel] : undefined;
  return (l.werte ?? []).map(([v, text]) => [v, w && v === "plus" ? `Richtung ${w.posWord}` : w && v === "minus" ? `Richtung ${w.negWord}` : text]);
}

/** For sentences about two senses that pull the same way or against each other: which side goes with which. */
export function seitenText(f: Gesetzform, s: Slots): string | null {
  const gegen = f.id === "unruhe";
  if (!gegen && !["resonanz", "verschiebung", "umwandlung"].includes(f.id)) return null;
  const a = CHANNEL_WORDS[s.a as Channel], b = CHANNEL_WORDS[s.b as Channel];
  if (!a || !b || s.a === s.b) return null;
  const zu = f.id === "verschiebung" || f.id === "umwandlung" ? "zu" : "mit";
  return `Gemeint ist: ${a.posWord} ${zu} ${gegen ? b.negWord : b.posWord}, ${a.negWord} ${zu} ${gegen ? b.posWord : b.negWord}.`;
}

/** The text of one filled blank. */
export function lueckeText(f: Gesetzform, key: string, s: Slots, world: World): string {
  const l = f.luecken[key]!, v = s[key] ?? "";
  const aus = (m: Readonly<Record<string, string>>) => m[v] ?? v;
  switch (l.art) {
    case "sinn": return aus(CHANNEL_LABEL);
    case "richtung": { const w = CHANNEL_WORDS[s[l.von!] as Channel]; return w ? `(${v === "1" ? w.posWord : w.negWord})` : v; }
    case "stunde": return aus(PHASE_WANN);
    case "wetter": return aus(WEATHER_LABEL);
    case "mond": return aus(MOON_LABEL);
    case "gefaess": return vesselById(v).name;
    case "zubereitung": return aus(PROCESS_LABEL);
    case "merkmal": return aus(f.id === "umwandlung" ? TAG_MIT : f.id === "hemmer" || f.id === "tabu" ? TAG_WORT : TAG_LABEL);
    case "flamme": return aus({ low: "der kleinen Flamme", high: "der großen Flamme", none: HEAT_LABEL.none });
    case "gesetz": return gesetzZitat(world, v);
    default: return werteText(f, key, s).find(([w]) => w === v)?.[1] ?? v;
  }
}

export const formSatz = (f: Gesetzform, s: Slots, world: World): string =>
  f.satz.map((x) => (x.startsWith("@") ? lueckeText(f, x.slice(1), s, world) : x)).join("");

/** The sentence that states this law, or null (a law none of these forms covers). Used by tests and the coverage tool. */
export function formFuer(law: Law, world: World): { form: string; slots: Slots } | null {
  const kanal = (a: unknown) => world.axes[a as number]?.channel ?? "";
  const p = law.params;
  for (const f of GESETZFORMEN) {
    if (f.template !== law.template) continue;
    const s: Record<string, string> = {};
    for (const [k, l] of Object.entries(f.luecken)) {
      if (l.art === "sinn") s[k] = kanal(k === "a" ? p.axis ?? p.from ?? p.a : p.to ?? p.b);
      else if (l.art === "richtung") s[k] = zeichen(p.sign ?? p.delta);
      else if (l.art === "stunde") s[k] = String(p.phase ?? (p.phases as readonly string[])[0]);
      else if (l.art === "gesetz") s[k] = String(p.law);
      else if (l.art === "zahl") s[k] = String(p.max ?? p.n);
      else if (l.art === "wahl") s[k] = String(p.mode);
      else if (k === "t1") s[k] = String(p.a);
      else if (k === "t2") s[k] = String(p.b);
      else s[k] = String(p[k]);
    }
    const c: Ctx = { achse: (ch) => world.axes.find((a) => a.channel === ch)?.index ?? -9 };
    if (ausgefuellt(f, s) && f.passt(p, s, c)) return { form: f.id, slots: s };
  }
  return null;
}
