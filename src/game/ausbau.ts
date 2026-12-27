// Ausbau der Werkstatt: things the keeper buys once per world with coins (a coin sink with visible wins). Each one stands
// somewhere in the workshop or the village (world/kunst-wahl.ts), and enough of them raise the workshop's rank.
// They only ever help, so no solvability check depends on them. Prices and amounts live in BALANCE.ausbau.
import { BALANCE } from "./balance.ts";
import { kunstKann } from "./kunst.ts";
import { kann } from "./handgriffe.ts";
import { mitGerede, redet } from "./gerede-werte.ts";
import { log, type RunState } from "./run.ts";
import { zaehle, zaehlerOf } from "./statistik.ts";
import { GRENZEN, mitGrenze, plus } from "./umstand.ts";

export type AusbauId = keyof typeof BALANCE.ausbau.price;
export type AusbauOrt = "garten" | "werkstatt" | "dorf";
/** `nach`: only once that one stands. `bild`: its icon (atlas:frame, ui/icons.ts bauBild). */
export type AusbauDef = { readonly id: AusbauId; readonly name: string; readonly text: string; readonly ort: AusbauOrt; readonly fromRing: number; readonly nach?: AusbauId; readonly bild: string;
  /** Offered once the keeper has met what it improves, so the first shop is short. From ring ALLES_AB on everything is on offer. */ readonly wenn?: (s: RunState) => boolean };
const A = BALANCE.ausbau;
const ALLES_AB = 2;
const geerntet = (s: RunState) => (zaehlerOf(s).ernten ?? 0) > 0;

export const AUSBAU: readonly AusbauDef[] = [
  { id: "kompost", name: "Komposthaufen", text: "Übrige Zutaten werden über Nacht zu dunkler Erde für die Beete.", ort: "garten", fromRing: 0, bild: "dorf:kompost", wenn: geerntet },
  { id: "beet4", name: "Beet am Brunnen", text: "Ein viertes Beet, links vom Platz.", ort: "garten", fromRing: 0, bild: "dorf:beet_besaet" },
  { id: "regentonne", name: "Regentonne", text: "Einmal gießen reicht für alle Beete.", ort: "garten", fromRing: 0, bild: "dorf:regentonne", wenn: geerntet },
  { id: "beet5", name: "Beet am Krämerstand", text: "Ein fünftes Beet, rechts vom Platz.", ort: "garten", fromRing: 1, nach: "beet4", bild: "dorf:beet_besaet" },
  { id: "beet6", name: "Beet am Hang", text: "Ein sechstes Beet, neben dem am Brunnen.", ort: "garten", fromRing: 2, nach: "beet5", bild: "dorf:beet_besaet" },
  { id: "werkbank2", name: "Dicke Bohlen", text: `Die Werkbank wackelt nicht mehr. Jedes Gebräu dauert ${A.werkbankMinuten} Minuten weniger.`, ort: "werkstatt", fromRing: 0, bild: "werk:werkbank_stufe-2" },
  { id: "pinnwand", name: "Pinnwand", text: `Neue Anliegen mit Frist lassen dir ${A.pinnwandTage === 1 ? "einen Tag" : `${A.pinnwandTage} Tage`} mehr.`, ort: "werkstatt", fromRing: 0, bild: "werk:pinnwand_voll", wenn: (s) => s.ring >= 1 },
  { id: "schrein", name: "Kodexschrein", text: `Zeigt, wie viel vom Kodex geschrieben ist. Jedes neue Gesetz bringt ${A.schreinMuenzen} Münzen mehr.`, ort: "werkstatt", fromRing: 0, bild: "werk:kodex-schrein_stufe-5", wenn: (s) => s.codex.length > 0 },
  { id: "truhe", name: "Gepolsterte Truhe", text: `Kein Fläschchen bekommt mehr Sprünge. Der Krämer zahlt ${A.truheMuenzen === 1 ? "eine Münze" : `${A.truheMuenzen} Münzen`} mehr dafür.`, ort: "werkstatt", fromRing: 0, bild: "werk:moebel_truhe", wenn: (s) => (zaehlerOf(s).verkauft ?? 0) > 0 },
  { id: "docht", name: "Gewachste Dochte", text: "Jede neue Laterne brennt eine Nacht länger.", ort: "werkstatt", fromRing: 1, bild: "werk:moebel_kerze" },
  { id: "kessel", name: "Kupferboden für den Braukessel", text: "Der Kessel fasst zwei Portionen mehr.", ort: "werkstatt", fromRing: 1, bild: "werk:kessel_leer", wenn: (s) => s.recipes.length > 0 },
  { id: "sanduhr", name: "Große Sanduhr", text: "Mahlen, Einweichen und alles andere Verarbeiten dauert nur halb so lang.", ort: "werkstatt", fromRing: 1, bild: "werk:moebel_sanduhr", wenn: (s) => Object.keys(s.processed).length > 0 },
  { id: "bett", name: "Ein richtiges Bett", text: `Ausgeruht geht es sich anders: draußen ${A.bettLeben} Leben mehr. Abends kannst du hier bis zum Morgen schlafen.`, ort: "werkstatt", fromRing: 1, bild: "werk:moebel_bett" },
  { id: "staender", name: "Laternenständer", text: "Eine Laterne, die flackert, verbraucht beim ersten Mal keine Nacht. Der Ständer zeigt, wie viele brennen.", ort: "werkstatt", fromRing: 1, bild: "werk:laternenstaender_stufe-5", wenn: (s) => s.lampNights.some((n) => !n.held) },
  { id: "lehrling", name: "Lehrlingspult", text: "Reihum hilft jemand aus dem Dorf: gießen, ernten oder sammeln. Du bestimmst am Pult.", ort: "werkstatt", fromRing: 1, bild: "werk:lehrlingspult_arbeitet_01", wenn: (s) => s.beds.length > 3 || geerntet(s) },
  { id: "werkbank3", name: "Aufsatz mit Fächern", text: `Alles in Griffweite. Jedes Gebräu dauert noch einmal ${A.werkbankMinuten} Minuten weniger.`, ort: "werkstatt", fromRing: 2, nach: "werkbank2", bild: "werk:werkbank_stufe-3" },
  { id: "korb", name: "Weidenkorb", text: "Am Brunnen geht das Sammeln doppelt so schnell.", ort: "dorf", fromRing: 0, bild: "werk:moebel_korb" },
  { id: "bank", name: "Bank vor der Tür", text: "Wer sitzen darf, redet mehr: Gespräche bringen etwas mehr Vertrauen.", ort: "dorf", fromRing: 0, bild: "dorf:bank", wenn: (s) => s.ring >= 1 },
  { id: "winde", name: "Brunnenwinde", text: "Am Brunnen liegt jeden Morgen mehr bereit.", ort: "dorf", fromRing: 0, bild: "dorf:eimer" },
];

/** The price today; the Handgriff "Augenmaß" makes everything a little cheaper. */
export const priceOf = (id: AusbauId, s?: RunState): number => (s && kann(s, "augenmass") ? Math.max(1, Math.round(A.price[id] * (1 - BALANCE.handgriffe.rabattProzent / 100))) : A.price[id]);
export const hatAusbau = (s: RunState, id: AusbauId): boolean => (s.ausbau ?? []).includes(id);
/** On offer now: far enough out, what it builds on stands, and there is a use for it. */
export const angeboten = (s: RunState, a: AusbauDef): boolean => s.ring >= a.fromRing && (!a.nach || hatAusbau(s, a.nach)) && (s.ring >= ALLES_AB || !a.wenn || a.wenn(s));

/** Puts an upgrade in place without paying (also at the start of a world, handgriffe.ts). */
export function stelleAuf(s: RunState, id: AusbauId): void {
  if (hatAusbau(s, id)) return;
  (s.ausbau ??= []).push(id);
  if (id === "beet4" || id === "beet5" || id === "beet6") s.beds.push({ material: null, planted: 0, ...(kann(s, "erdhand") ? { boden: BALANCE.handgriffe.erde } : {}) });
}

/** Buy an upgrade: false when owned, too early or too dear. */
export function kaufeAusbau(s: RunState, id: AusbauId): boolean {
  const def = AUSBAU.find((a) => a.id === id), preis = priceOf(id, s);
  if (!def || hatAusbau(s, id) || !angeboten(s, def) || s.coins < preis) return false;
  s.coins -= preis;
  const vor = rang(s);
  stelleAuf(s, id);
  zaehle(s, "ausbauten");
  s.achievements.push("ausbau");
  const nun = rang(s);
  if (nun > vor) {
    s.fog = Math.max(0, s.fog - A.rangNebel);
    log(s, `Die Werkstatt ist jetzt „${RANG[nun]}“. Man sieht ihr Licht von weitem. Der Nebel auch.`, "win");
  }
  return true;
}

/** Ranks of the workshop, by the number of upgrades (BALANCE.ausbau.rangAb). */
export const RANG = ["Das Erbe", "Eine brauchbare Werkstatt", "Eine gute Werkstatt", "Eine Meisterwerkstatt", "Die letzte Werkstatt"] as const;
export const rang = (s: RunState): number => A.rangAb.filter((n) => (s.ausbau ?? []).length >= n).length;
export const naechsterRang = (s: RunState): number | null => A.rangAb.find((n) => (s.ausbau ?? []).length < n) ?? null;

export const gatherMinutesOf = (s: RunState): number => (hatAusbau(s, "korb") ? Math.ceil(BALANCE.gatherMinutes / 2) : BALANCE.gatherMinutes);
export const sourceRefillOf = (s: RunState): number => mitGerede(s, mitGrenze(s, BALANCE.sourceRefill, "quelleNach") + (hatAusbau(s, "winde") ? A.windeExtra : 0), "brunnen", "brunnen");
export const sourceMaxOf = (s: RunState): number => mitGrenze(s, BALANCE.sourceMax, "quelleMax") + (hatAusbau(s, "winde") ? A.windeExtra : 0);
export const lampNightsExtra = (s: RunState): number => (hatAusbau(s, "docht") ? A.dochtNaechte : 0) + (kunstKann(s, "doppel") ? BALANCE.kunst.dochtNaechte : 0);
export const maxBatchOf = (s: RunState): number => BALANCE.kettle.maxBatch + (hatAusbau(s, "kessel") ? A.kesselExtra : 0);
export const brewMinutesOf = (s: RunState): number => Math.max(GRENZEN.brauMinuten, BALANCE.brewMinutes + plus(s, "brauMinuten") - A.werkbankMinuten * (Number(hatAusbau(s, "werkbank2")) + Number(hatAusbau(s, "werkbank3"))));
export const probeMinutesOf = (s: RunState): number => Math.max(1, BALANCE.probeMinutes - (kann(s, "ruhigeHand") ? BALANCE.handgriffe.probeMinuten : 0));
export const processTimeOf = (s: RunState): number => (hatAusbau(s, "sanduhr") ? A.sanduhrZeit : 1);
export const deadlineExtra = (s: RunState): number => (hatAusbau(s, "pinnwand") ? A.pinnwandTage : 0);
export const lawCoinsOf = (s: RunState): number => BALANCE.entdeckung.gesetzMuenzen + (hatAusbau(s, "schrein") ? A.schreinMuenzen : 0) + (kann(s, "schoenschrift") ? BALANCE.handgriffe.gesetzMuenzen : 0) + plus(s, "gesetzMuenzen");
export const sellExtra = (s: RunState): number => (hatAusbau(s, "truhe") ? A.truheMuenzen : 0);
export const lebenPlus = (s: RunState): number => (hatAusbau(s, "bett") ? A.bettLeben : 0) + (kann(s, "dickeHaut") ? BALANCE.handgriffe.leben : 0) + plus(s, "leben") + redet(s, "pfade", "leben");
export const talkTrustExtra = (s: RunState): number => (hatAusbau(s, "bank") ? A.bankVertrauen : 0);
