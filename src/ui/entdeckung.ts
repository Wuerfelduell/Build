// Pieces the bench and the notebook share for discovery (src/game/entdeckung.ts): sense marks, the expectation strip,
// deviations, and writing a law into the codex.
import { CHANNEL_LABEL, HEAT_LABEL, PHASE_LABEL, PROCESS_LABEL, vesselById, type Channel, type Experiment, type Reading } from "../magic/index.ts";
import { ahnungen, nieProbiert } from "../game/ahnung.ts";
import { BALANCE } from "../game/balance.ts";
import { leseWort, schreibeGesetz, type Abweichung, type Erwartung } from "../game/entdeckung.ts";
import { describeTheory, type Theory, type TheoryIdea } from "../game/knowledge.ts";
import { matName, phase, type RunState } from "../game/run.ts";
import { h } from "./dom.ts";

const BASE = import.meta.env.BASE_URL;
/** Sense marks (Codex order 12): one small picture per sense that answered, so a finding can be read at a glance. */
export function sinnBild(r: Reading): HTMLImageElement {
  const img = document.createElement("img");
  img.className = "sinn" + (r.bin === 2 ? " stark" : "");
  img.src = `${BASE}art/notizbuch/sinn_${r.channel}_${r.sign > 0 ? "pos" : "neg"}.png`;
  img.alt = "";
  img.title = `${CHANNEL_LABEL[r.channel]}: ${leseWort(r)}`;
  return img;
}

export const theorieText = (s: RunState, t: Theory | TheoryIdea) =>
  describeTheory(t as Theory, s.world, (ch: Channel) => CHANNEL_LABEL[ch], (id) => matName(s, id));

const laut = (r: Reading) => !r.masked && r.bin !== 0 && r.sign !== 0;

/** What the keeper can foresee of the brew on the bench, one chip per sense. */
export function erwartungsLeiste(s: RunState, e: Erwartung, vessel: string): HTMLElement {
  const chips = e.sinne.map(({ channel, moeglich }) => {
    const unklar = !moeglich || moeglich.length > 3;
    const el = h("li", "erwartung-sinn" + (unklar ? " offen" : moeglich.length > 1 ? " unsicher" : ""),
      h("span", "erwartung-name", CHANNEL_LABEL[channel]),
      unklar ? h("span", "erwartung-frage", "?") : null,
      ...(unklar ? [] : [1, -1].flatMap((v) => moeglich.filter((r) => laut(r) && r.sign === v).slice(-1)).map(sinnBild)),
      h("span", "small", unklar ? "ungewiss" : moeglich.map(leseWort).join(" oder ")));
    return el;
  });
  return h("div", "erwartung", h("h4", "", "Was du erwartest"),
    e.unbekannt.length
      ? h("p", "small dim", `Noch nie allein gebraut: ${e.unbekannt.map((id) => matName(s, id)).join(", ")}. Erst dann weißt du, was ${e.unbekannt.length === 1 ? "sie" : "jede davon"} beiträgt.`)
      : h("ul", "erwartung-liste", ...chips),
    e.zuViel === "sicher" ? h("p", "danger small", `Das hält das Gefäß nicht aus: ${vesselById(vessel).name}.`) : e.zuViel === "vielleicht" ? h("p", "danger small", `Es könnte zu viel sein für das Gefäß: ${vesselById(vessel).name}.`) : null,
    e.nebelruf ? h("p", "danger small", "Das könnte den Nebel rufen.") : null);
}

export const abweichungsListe = (xs: readonly Abweichung[]) => h("ul", "abweichungen", ...xs.map((a) => h("li", "", a.text)));

/** What no brew has tried yet, in one paragraph. Nothing to show when everything was. */
export function nieProbiertText(s: RunState): HTMLElement | null {
  const { umstaende, paare } = nieProbiert(s), kurz = paare.slice(0, 3).map(([a, b]) => `${CHANNEL_LABEL[a]} und ${CHANNEL_LABEL[b]}`);
  if (!s.facts.length || (!umstaende.length && !kurz.length)) return null;
  return h("div", "nie-probiert", h("h3", "", "Noch nie probiert"),
    umstaende.length ? h("p", "small", `Gebraut hast du noch nie: ${umstaende.join(", ")}.`) : null,
    kurz.length ? h("p", "small", `Noch nie zusammen im Gefäß: ${kurz.join("; ")}${paare.length > 3 ? " und andere" : ""}.`) : null);
}

/** Hunches about the laws a ring still hides. */
export function ahnungsListe(s: RunState, ring: number): HTMLElement | null {
  const xs = ahnungen(s, ring);
  return xs.length ? h("ul", "ahnungen", ...xs.map((x) => h("li", "small", `Eine Ahnung: ${x}`))) : null;
}

/** Writes a proven theory into the codex and says what that explains. */
export function insKodex(s: RunState, t: Theory): { ok: boolean; text: string } {
  const r = schreibeGesetz(s, t), b = BALANCE.entdeckung;
  if (!r.ok) return r;
  const erklaert = r.erklaert ? ` Das erklärt ${r.erklaert === 1 ? "einen rätselhaften Befund" : `${r.erklaert} rätselhafte Befunde`}.` : "";
  const ring = r.ring !== null ? ` Alle Gesetze von Ring ${r.ring} verstanden (+${b.ringMuenzen} Münzen).` : "";
  return { ok: true, text: `Im Kodex: ${r.text}${erklaert} +${b.gesetzMuenzen} Münzen.${ring}` };
}

/** A planned brew in one sentence, as an instruction. */
export function versuchText(s: RunState, e: Experiment): string {
  const zutaten = e.steps.map((st) => `${st.dose}× ${matName(s, st.material)}${st.process === "none" ? "" : ` (${PROCESS_LABEL[st.process]})`}`).join(", dann ");
  const wann = e.cond.phase === phase(s) ? "jetzt gleich" : `bei ${PHASE_LABEL[e.cond.phase]}`;
  return `${zutaten}. Gefäß: ${vesselById(e.vessel).name}${e.heat === "none" ? "" : `, ${HEAT_LABEL[e.heat]}`}${e.probe ? ", nur als Probe" : ""}. Brau es ${wann}.`;
}
