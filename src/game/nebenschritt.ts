// Co-op: what the second keeper can do while the first one follows the guide (leitfaden.ts). Never the same place twice:
// the garden, the well and the people always have something, and none of it needs the workbench. Pure, no DOM.
import type { GameContent } from "./content.ts";
import { durstig, reif } from "./garten.ts";
import { gabeWartet } from "./gespraech.ts";
import type { Ort, Schritt } from "./leitfaden.ts";
import { askState, day, phase, villagerOf, type RunState } from "./run.ts";
import { blockiert } from "./nebel.ts";

/** Below this many of an ingredient, fetching more is worth a walk to the well. */
const KNAPP = 3;

const gleich = (a: Ort | undefined, b: Ort | undefined) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);

/** A step beside `erster`, or null when there is none and both had better do the same. */
export function nebenschritt(s: RunState, c: GameContent, erster: Schritt): Schritt | null {
  const beet: Ort = { platz: "beet" }, brunnen: Ort = { platz: "brunnen" };
  const schritt = (id: string, kurz: string, tipp: string, ort: Ort): Schritt[] => (gleich(ort, erster.ort) ? [] : [{ id, kurz, tipp, ort, ziel: erster.ziel }]);
  const frei = s.beds.map((b, i) => ({ b, i })).filter(({ i }) => !blockiert(s, `beet:${i}`));
  const saat = s.world.materials.some((m) => m.plant && (s.stock[m.id] ?? 0) > 0);
  const knapp = s.world.materials.filter((m) => (s.sources[m.id] ?? 0) > 0 && (s.stock[m.id] ?? 0) < KNAPP);
  const name = (id: string) => villagerOf(c, id)?.name.split(" ")[0] ?? "Jemand";
  const wach = phase(s) !== "night", leute = wach ? s.villagers.filter((v) => !v.lost && !v.fort) : [];
  const gabe = leute.find((v) => gabeWartet(s, v.id));
  const frage = leute.length ? s.requests.find((r) => r.status === "open" && leute.some((v) => v.id === r.villager) && askState(s, c, r) === "new") : undefined;
  const still = leute.find((v) => s.leute?.[v.id]?.tag !== day(s));
  return [
    ...(frei.some(({ b }) => reif(s, b)) ? schritt("neben-ernte", "Ernte im Garten", "Ein Beet ist reif. Ernte es und säe gleich neu, dann geht der Nachschub nicht aus.", beet) : []),
    ...(saat && frei.some(({ b }) => !b.material) ? schritt("neben-saat", "Säe ein Beet", "Im Garten südlich vom Platz liegt ein Beet leer. Was du säst, fehlt euch später nicht an der Werkbank.", beet) : []),
    ...(knapp.length ? schritt("neben-sammeln", "Hol Nachschub", `Am Brunnen liegt, was knapp wird: ${knapp.slice(0, 3).map((m) => m.name).join(", ")}.`, brunnen) : []),
    ...(gabe ? schritt("neben-gabe", `Geh zu ${name(gabe.id)}`, `${name(gabe.id)} hat etwas für euch.`, { person: gabe.id }) : []),
    ...(durstig(s).length ? schritt("neben-giessen", "Gieß die Beete", "Wer gießt, erntet mehr. Es dauert nicht lang.", beet) : []),
    ...(frage ? schritt("neben-fragen", `Frag ${name(frage.villager)}`, `${name(frage.villager)} hat ein Anliegen. Nachfragen verrät, was hilft und was verboten ist.`, { person: frage.villager }) : []),
    ...(still ? schritt("neben-reden", `Rede mit ${name(still.id)}`, "Wer dir vertraut, erzählt mehr: Gerüchte, Hinweise zur Magie, Geheimnisse.", { person: still.id }) : []),
  ][0] ?? null;
}
