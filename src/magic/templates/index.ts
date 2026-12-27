// Template registry: id -> Template.
import type { Law } from "../types.ts";
import { crowding, doseCeiling, firstSetsAspect, lastSeals } from "./mix.ts";
import { catalyst, inhibitor } from "./catalyse.ts";
import { heatLaw, moonLaw, timeGate, timeShift, vesselAmplify, vesselMute, weatherLaw } from "./environment.ts";
import { dominance, mirror, opposition, resonance, threshold, transmutation } from "./interact.ts";
import { processAmplify, processInvert, processShift } from "./prepare.ts";
import { fogCall, taboo, volatilePair } from "./stability.ts";
import type { Template } from "./types.ts";

export type { Template, BrewState, Distortion } from "./types.ts";

export const TEMPLATES: Readonly<Record<string, Template>> = Object.fromEntries(
  [threshold, opposition, timeGate, timeShift,
    processInvert, processShift, processAmplify, firstSetsAspect, doseCeiling, resonance, dominance, vesselMute, vesselAmplify, heatLaw, catalyst, inhibitor, taboo, volatilePair, fogCall,
    transmutation, lastSeals, crowding, weatherLaw, moonLaw,
    mirror].map((t) => [t.id, t]),
);

export function templateOf(law: Pick<Law, "template">): Template {
  const t = TEMPLATES[law.template];
  if (!t) throw new Error(`Unbekannte Gesetzesvorlage ${law.template}`);
  return t;
}
