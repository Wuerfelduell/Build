// Laws somebody has told in full: at a place in the fog, on a page of the old master, or handed over by a villager.
// They are true, but the codex wants proof. The notebook collects them so they can be pinned as a theory with one tap.
// What villagers only murmur (geruechte.ts) is not in here: that may be bent, and the keeper has to judge it.
import { describeLaw } from "../magic/index.ts";
import { angepinnt, theorieFuer, type TheoryIdea } from "./knowledge.ts";
import type { RunState } from "./run.ts";

export type Gehoert = { readonly law: string; readonly von: string; readonly text: string; readonly idee: TheoryIdea | null };

/** Told and neither proven nor pinned yet, the newest last. */
export function gehoert(s: RunState): Gehoert[] {
  const von = new Map<string, string>();
  for (const id of Object.values(s.geschichte?.gesetze ?? {})) if (id) von.set(id, "Auf einem Blatt des alten Meisters");
  for (const x of s.gesagt ?? []) von.set(x.law, x.von);
  for (const id of s.stattWahrheit ?? []) von.set(id, "An einem Ort im Nebel");
  return [...von].flatMap(([law, wo]) => {
    const l = s.codex.includes(law) ? undefined : s.world.laws.find((x) => x.id === law);
    if (!l) return [];
    const idee = theorieFuer(s.world, l);
    return idee && angepinnt(s.theories, idee) ? [] : [{ law, von: wo, text: describeLaw(l, s.world), idee }];
  });
}
