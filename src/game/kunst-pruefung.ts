// Solvability of the later craft (kunst.ts): in every ring enough tones can be heard, each of them likes one that can be
// bottled, and every place of every open Meisterstück can be filled with this ring's brews.
import { KUNST_TEXT, erreichbar, forderungText, hoerbar, neigungen, pruefeStuecke, tonName } from "./kunst.ts";
import type { RunState } from "./run.ts";

/** What is missing in this ring (empty: everything can be done). Lays out the run's Meisterstücke as dawn would. */
export function kunstLuecken(s: RunState): string[] {
  if (s.ring < 1) return [];
  const out: string[] = [], da = hoerbar(s), regeln = neigungen(s);
  if (da.length < 3) out.push(`nur ${da.length} Töne hörbar`);
  for (const t of da) if (!da.includes(regeln.get(t)?.mag ?? -1)) out.push(`${tonName(s, t)} mag einen Ton, den es nicht gibt`);
  for (const st of pruefeStuecke(s)) if (st.fertig === undefined) for (const p of st.plaetze) if (!p.voll && !erreichbar(s, p.will)) out.push(`${KUNST_TEXT.stuecke[st.id].name}: ${forderungText(s, p.will)}`);
  return out;
}
