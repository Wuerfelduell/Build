// General Knowledge (Allgemeinwissen, MAGIC.md 20): small insights that hold in every world, earned one at a
// time after quests and tasks, kept across runs in the Lehrbuch. Only grammar, never a seed's vocabulary.
export type GKEntry = { readonly id: string; readonly text: string; readonly from: readonly string[]; readonly unlock?: string };

export const GK_POOL: readonly GKEntry[] = [
  { id: "determinism", text: "Derselbe Versuch unter denselben Umständen gibt immer dasselbe Ergebnis.", from: ["quest", "codex"] },
  { id: "additive", text: "Bevor ein Gesetz greift, addieren sich die Zutaten einfach: zwei Löffel sind doppelt so viel wie einer.", from: ["quest", "codex"] },
  { id: "stages", text: "Jedes Gebräu durchläuft dieselben Stufen in derselben Reihenfolge: Zubereiten, Mischen, Wechselwirken, Umgebung, Anstoßen, Halt, Wirkung.", from: ["codex"], unlock: "stages" },
  { id: "one-channel", text: "Jede Eigenschaft zeigt sich an genau einem Sinn, und jeder Sinn zeigt genau eine Eigenschaft.", from: ["quest"] },
  { id: "bipolar", text: "Jede Eigenschaft hat zwei Pole, und für beide gibt es Zutaten.", from: ["quest", "codex"] },
  { id: "cap-clay", text: "Eine Tonschale trägt nicht mehr als fünf.", from: ["quest:house", "quest:trade", "quest"], unlock: "cap:clay" },
  { id: "cap-iron", text: "Ein Eisentopf trägt nicht mehr als acht.", from: ["quest", "lamp"], unlock: "cap:iron" },
  { id: "cap-glass", text: "Ein Glaskolben trägt sechs, und im Glas sieht man die Farbe immer klar.", from: ["quest"], unlock: "cap:glass" },
  { id: "cap-bone", text: "Ein Knochenbecher trägt nur vier. Er ist gefährlich und stark.", from: ["quest:dead"], unlock: "cap:bone" },
  { id: "probe", text: "Eine Probe halbiert alles, abgerundet zur Null hin. Sie platzt fast nie, aber kleine Werte verschwinden.", from: ["quest", "codex"] },
  { id: "bins", text: "Ohne Instrument sieht man nur: nichts, schwach (eins oder zwei), stark (drei und mehr).", from: ["quest"] },
  { id: "mask-sound", text: "Ein lauter Klang überdeckt einen schwachen Geruch.", from: ["quest"], unlock: "mask" },
  { id: "mask-glow", text: "Helles Licht überdeckt die Farbe, außer im Glas.", from: ["quest"], unlock: "mask" },
  { id: "mask-motion", text: "Starke Bewegung überdeckt die Beschaffenheit.", from: ["quest"], unlock: "mask" },
  { id: "warn", text: "Jede Gefahr warnt vorher: knistert das Gefäß, ist es kurz vor dem Platzen.", from: ["quest", "codex"] },
  { id: "side", text: "Was stark ist und nicht zur Wirkung gehört, wird zur Nebenwirkung.", from: ["quest"] },
  { id: "kind-opposition", text: "Es gibt Gesetze der Art „das eine löscht das andere“.", from: ["codex"], unlock: "form:opposition" },
  { id: "kind-gate", text: "Es gibt Eigenschaften, die nur zu bestimmten Stunden wirken.", from: ["codex"], unlock: "form:gate" },
  { id: "kind-threshold", text: "Manches springt erst über, wenn genug davon da ist.", from: ["codex"], unlock: "form:threshold" },
  { id: "kind-vessel", text: "Gefäße haben eigene Gesetze.", from: ["codex"], unlock: "form:vessel" },
  { id: "lamp", text: "Eine Laterne hält nur, wenn ihr Licht ein Bann ist und dem Nebel an jeder seiner Eigenschaften widerspricht.", from: ["lamp", "ring"] },
  { id: "lamp-frame", text: "Das Gestell einer Laterne trägt so viel wie das Gefäß, aus dem es gemacht ist.", from: ["lamp"] },
  { id: "fog-forgets", text: "Wen der Nebel nimmt, den vergisst man.", from: ["ring", "lamp"] },
  { id: "feed", text: "Wer einem Ding gibt, woraus es gemacht ist, heilt es.", from: ["fight"] },
  { id: "unmake", text: "Wer einem Ding das Gegenteil gibt, woraus es gemacht ist, zerlegt es.", from: ["fight"] },
  { id: "telegraph", text: "Ein Ding aus dem Nebel zeigt, was es vorhat, bevor es es tut. Wer hinsieht, wird nicht überrascht.", from: ["fight"] },
  { id: "night-shapes", text: "Was am Werktisch für Regen, Mond und Stunde gilt, gilt draußen auch für die Dinge im Nebel.", from: ["fight", "boss"] },
  { id: "phases", text: "Was im Nebel lange lebt, wechselt die Gestalt. Nach jedem Wandel musst du es neu lesen.", from: ["boss"] },
  { id: "too-much", text: "Ein Ding, das noch eine Gestalt übrig hat, zerfällt nicht. Zu viel auf einmal verpufft.", from: ["boss", "fight"] },
  { id: "path", text: "Die Steine des Pfads gehören dem Nebel nicht. Was neben dem Pfad ruft, ruft jeden.", from: ["journey"] },
  { id: "cleared", text: "Wo du ein Ding aus dem Nebel vertrieben hast, bleibt der Boden frei, bis du gehst.", from: ["journey", "fight"] },
  { id: "waking", text: "Wenn eine neue Eigenschaft erwacht, bleibt alles Bewiesene wahr. Es kommt nur etwas dazu.", from: ["ring"] },
  { id: "routine", text: "Wer etwas verbirgt, tut es jeden Tag zur selben Stunde. Wer zur richtigen Stunde hinsieht, sieht es.", from: ["geheimnis"] },
  { id: "trust", text: "Was die Leute dir erzählen, hängt davon ab, wie oft du ihnen geholfen hast, nicht davon, wie oft du fragst.", from: ["vertrauen", "beichte"] },
  { id: "story", text: "Jeder im Dorf trägt etwas, das mit dem Nebel zu tun hat. Wer es ausspricht, trägt es nicht mehr allein.", from: ["geschichte"] },
  { id: "soil", text: "Erde merkt sich jede Ernte. Sie wird besser davon, nicht schlechter, und noch besser, wenn man ihr etwas zurückgibt.", from: ["garten"] },
  { id: "blossom", text: "Jede Pflanze hat eine Stunde, in der sie zeigt, was sie verbirgt. Wer sie reif stehen lässt und wiederkommt, sieht es.", from: ["bluete", "garten"] },
  { id: "house", text: "Eine Werkstatt wird nicht fertig. Sie wird nur besser.", from: ["ausbau"] },
  { id: "one-more", text: "Es gibt immer noch eine Eigenschaft mehr.", from: ["ring"] },
];

const KEY = "letzte-werkstatt:lehrbuch";

export function loadKnown(storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null): string[] {
  try { return JSON.parse(storage?.getItem(KEY) ?? "[]") as string[]; } catch { return []; }
}

export function saveKnown(ids: readonly string[], storage: Pick<Storage, "setItem"> | null = globalThis.localStorage ?? null): void {
  storage?.setItem(KEY, JSON.stringify(ids));
}

/** Picks one new entry for an achievement ("quest:water", "lamp", "codex", "ring", "fight"). */
export function award(known: readonly string[], achievement: string, rnd: () => number = Math.random): GKEntry | null {
  const kind = achievement.split(":")[0]!;
  const fits = GK_POOL.filter((e) => !known.includes(e.id) && (e.from.includes(achievement) || e.from.includes(kind)));
  if (!fits.length) return null;
  return fits[Math.floor(rnd() * fits.length)]!;
}

export const unlocked = (known: readonly string[], key: string) => GK_POOL.some((e) => known.includes(e.id) && e.unlock === key);
