// Faces (Codex order 22: public/art/gesichter/gesicht_<slug>_<ausdruck>.png, 40x48) and which of the six a person shows.
import type { Antwort } from "../game/gespraech.ts";
import { gerufen, stand } from "../game/gespraech.ts";
import { phase, type RunState } from "../game/run.ts";
import { figurOf } from "../world/kunst-wahl.ts";
import { h } from "./dom.ts";
import { icon } from "./icons.ts";

export type Ausdruck = "ruhig" | "misstrauisch" | "freundlich" | "angst" | "zorn" | "ertappt";

/** The face a person wears when nothing special was said: what they think of the keeper, and what stands at the fence. */
export function grundAusdruck(s: RunState, id: string): Ausdruck {
  const v = s.villagers.find((x) => x.id === id);
  if (!v) return "ruhig";
  if (gerufen(s, id) || s.fog >= 7 || (phase(s) === "night" && s.fog >= 4)) return "angst";
  if (v.trust < 0) return "misstrauisch";
  return v.trust >= 50 ? "freundlich" : "ruhig";
}

/** The face right after an answer to a topic (src/game/gespraech.ts themen). */
export function ausdruckNach(s: RunState, id: string, thema: string, a: Antwort): Ausdruck {
  if (thema === "wecken") return "angst";
  if (thema === "vorhalten") return a.kind === "danger" ? "zorn" : "ertappt";
  // The rehearsed lie, and being asked about what the keeper has seen
  if (thema === "nachbohren" || thema.startsWith("gesehen:")) return "ertappt";
  if (thema.startsWith("folge:") || thema === "taufname") return "ruhig";
  if (thema === "schenken" || thema.startsWith("hilfe:") || thema === "blatt") return a.kind === "danger" ? "zorn" : "freundlich";
  if (a.kind === "danger") return "zorn";
  // Gossip that stops short: they know more than they say
  if (thema === "tratsch" && a.zeilen.some((z) => z.includes("schweigt zu lange") || z.includes("Nicht mit dir"))) return "misstrauisch";
  const grund = grundAusdruck(s, id);
  if (grund !== "ruhig") return grund;
  return a.kind === "win" ? "freundlich" : "ruhig";
}

/** A lie the keeper has seen through shows in the greeting: they know that you know. */
export const beimGruss = (s: RunState, id: string): Ausdruck => {
  const st = stand(s, id), grund = grundAusdruck(s, id);
  return grund === "ruhig" && st.luege && !st.beichte && (s.secretsKnown ?? []).some((k) => k.startsWith(`${id}#`)) ? "misstrauisch" : grund;
};

/** The portrait in its frame. Without a drawn face the figure from the village stands there. */
export function bildnis(id: string, def?: { sex?: string; age?: number }, ausdruck: Ausdruck = "ruhig") {
  const img = document.createElement("img"), rahmen = h("span", "bildnis-rahmen gesicht", img), slug = id.replace(/^bewohner:/, "");
  img.className = "bildnis pix";
  img.alt = "";
  img.src = `${import.meta.env.BASE_URL}art/gesichter/gesicht_${slug}_${ausdruck}.png`;
  img.onerror = () => {
    rahmen.classList.remove("gesicht");
    img.onerror = () => img.replaceWith(icon("hand"));
    img.src = `${import.meta.env.BASE_URL}art/figuren/${figurOf(id, def)}.png`;
  };
  return rahmen;
}
