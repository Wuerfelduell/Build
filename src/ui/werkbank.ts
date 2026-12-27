import { describeObservation, HEAT_LABEL, PHASE_LABEL, PROCESS_LABEL, PROCESSES_BY_RING, TAG_LABEL, TUNING, vesselById, type Heat, type Process, type Step } from "../magic/index.ts";
import { HIDDEN_TAGS } from "../magic/grammar/tags.ts";
import { unlocked } from "../game/knowledge-general.ts";
import { conditions, phase, matName, FORM_NAME } from "../game/run.ts";
import { freieProben } from "../game/kunst.ts";
import { have, unkey } from "../game/verarbeiten.ts";
import { button, ding, empty, h, heading, knopfwahl, mehrfach, row } from "./dom.ts";
import { icon, art } from "./icons.ts";
import { potionReading, stapel, type View } from "./views.ts";
import { recipeBook, rezeptLeiste } from "./rezeptbuch.ts";
import { imBuch, noteRecipe, type Recipe } from "../game/rezepte.ts";
import { braue, erwarte, type Befund } from "../game/entdeckung.ts";
import { abweichungsListe, erwartungsLeiste, insKodex, theorieText } from "./entdeckung.ts";
import { passt, zettelAktiv, zettelText } from "../game/einstieg.ts";
import { istNeu, werkbankGanz } from "../game/einfuehrung.ts";

const HEAT_NAME: Record<Heat, string> = { none: "Kalt", low: "Kleine Flamme", high: "Große Flamme" };

export class Bench {
  steps: Step[] = [];
  vessel = "clay";
  heat: Heat = "none";
  /** The fire station: only the flame for the next brew. */
  fire(v: View) {
    const base = `${import.meta.env.BASE_URL}art/stationen/feuerstelle_`;
    const flame = this.heat === "none" ? bildFolge([`${base}aus.png`]) : bildFolge([1, 2, 3].map(i => `${base}${this.heat === "high" ? "gross" : "klein"}_0${i}.png`));
    flame.classList.add("feuer-bild");
    return h("section", "stores feuerstelle", h("h2", "", "Feuerstelle"), flame, 
      knopfwahl("Flamme", "heat", (["none","low","high"] as const).map(x => [x, HEAT_NAME[x]]), this.heat, value => { this.heat = value as Heat; v.refresh(); },
        x => h("span", "flamme", art("heat:" + x, "flask"), HEAT_NAME[x as Heat])),
      h("p", "dim", "So brennt es unter jedem Gebräu, bis du es änderst. Ein Rezept stellt die Flamme von selbst ein."));
  }
  probe = false;
  last: Befund | null = null;
  /** Laws written into the codex from the result card: what was said about it stays on the card. */
  private kodexText = new Map<number, string>();
  private animate = false;
  /** Looks only (juice.css): the step just added, and the ingredient it came from, pop once on the next render. */
  private neuSchritt = -1;
  private neuZutat = "";

  /** What the finding means to the keeper: foreseen, or a deviation that hides a law, and which theories moved. */
  private einsicht(v: View, b: Befund): (HTMLElement | null)[] {
    const s = v.g.s;
    if (!b.result.ok) return [];
    const st = b.result.fact.exp.steps, neu = st.length === 1 && b.erwartung.unbekannt.length === 1;
    return [
      b.getroffen ? h("p", "getroffen", "✦ Genau so hast du es vorhergesehen.") : null,
      neu ? h("p", "getroffen", `Jetzt weißt du, was ${matName(s, st[0]!.material)} allein bewirkt. Das hilft bei jeder Vorhersage.`) : null,
      b.abweichungen.length ? h("div", "abweichung", h("h4", "", "Das passt nicht zu dem, was du weißt"), abweichungsListe(b.abweichungen),
        h("p", "small", "Hier wirkt etwas, das du noch nicht kennst."),
        v.book ? button("Im Notizbuch nachsehen", () => v.book!("notizbuch"), { cls: "quiet small", key: "zum-raetsel" }) : null) : null,
      ...b.theorien.map(({ theory, status, lawId }) => {
        const geschrieben = this.kodexText.get(theory.id);
        return h("div", "theorie-wandel", h("span", "stamp status-" + status, status), h("p", "theory-text" + (status === "widerlegt" ? " struck" : ""), theorieText(s, theory)),
          geschrieben ? h("p", "success small", geschrieben) : status === "bewiesen" && lawId && !s.codex.includes(lawId)
            ? button("In den Kodex schreiben", () => { const r = insKodex(s, theory); if (r.ok) this.kodexText.set(theory.id, r.text); v.changed(r.text, r.ok ? "win" : "info"); }, { cls: "primary", key: "bench-codex-" + theory.id }) : null);
      }),
    ];
  }

  render(v: View) {
    const { g } = v, s = g.s, here = g.where === "werkstatt", ganz = werkbankGanz(s), note = zettelAktiv(s);
    const max = TUNING.maxSteps[s.ring] ?? 3;
    // Raw ingredients and the processed ones from the stations: each is its own card, the step keeps its process
    const items: { id: string; process: Process; name: string; tags: string[] }[] = [
      ...s.world.materials.filter(m => s.stock[m.id] !== undefined).map(m => ({ id: m.id, process: "none" as Process, name: m.name, tags: m.tags.filter(t => !HIDDEN_TAGS.includes(t)).map(t => TAG_LABEL[t]) })),
      ...Object.entries(s.processed).filter(([, n]) => n > 0).map(([k]) => { const u = unkey(k), m = s.world.materials.find(x => x.id === u.material)!; return { id: u.material, process: u.process as Process, name: `${m.name}, ${PROCESS_LABEL[u.process as Process]}`, tags: [PROCESS_LABEL[u.process as Process]] }; }),
    ];
    // What has run out moves to the end, so the full jars stand together
    items.sort((a, b) => Number(have(s, a.id, a.process) < 1) - Number(have(s, b.id, b.process) < 1));
    const enabled = here && !s.lost;
    if (!s.vessels.includes(this.vessel)) this.vessel = s.vessels[0] ?? "clay";
    const amount = (id: string, process: Process) => have(s, id, process) - this.steps.filter(st => st.material === id && st.process === process).reduce((n, st) => n + (this.probe ? 1 : st.dose), 0);
    const add = (id: string, process: Process = "none") => {
      if (!enabled || this.steps.length >= max || amount(id, process) < 1 || !items.some(m => m.id === id && m.process === process)) return;
      this.steps.push({ material: id, dose: 1, process });
      this.neuSchritt = this.steps.length - 1;
      this.neuZutat = process === "none" ? id : id + "|" + process;
      v.refresh();
    };
    const move = (from: number, to: number) => {
      if (!enabled || from === to || from < 0 || from >= this.steps.length || to < 0 || to >= this.steps.length) return;
      const [st] = this.steps.splice(from, 1); this.steps.splice(to, 0, st!); v.refresh();
    };
    const ingredients = h("div", "ingredient-grid", ...items.map(m => {
      const key = m.process === "none" ? m.id : m.id + "|" + m.process;
      const b = button("", () => add(m.id, m.process), { cls: "ingredient" + (key === this.neuZutat ? " genommen" : ""), disabled: !enabled || amount(m.id, m.process) < 1 || this.steps.length >= max, key: "mat-" + key });
      b.append(art("mat:"+m.id, "flask", m.name), h("strong", "", m.name), h("span", "quantity", String(have(s, m.id, m.process))), h("span", "small dim tags", m.tags.join(" · ")));
      b.draggable = !b.disabled;
      b.addEventListener("dragstart", e => e.dataTransfer?.setData("text/material", key));
      return b;
    }));
    const vessel = h("div", "mixing", h("h3", "", "Im Gefäß"), h("p", "small dim", `Reihenfolge und Löffel zählen · ${this.steps.length} / ${max} Schritte`));
    vessel.addEventListener("dragover", e => { if (enabled && e.dataTransfer?.types.includes("text/material")) e.preventDefault(); });
    vessel.addEventListener("drop", e => { e.preventDefault(); const id = e.dataTransfer?.getData("text/material"); if (id) { const [m, p] = id.split("|"); add(m!, (p ?? "none") as Process); } });
    if (!this.steps.length) vessel.append(empty("Noch leer. Wähl eine Zutat aus."));
    const steps = h("ol", "steps");
    let offen = 0;
    this.steps.forEach((st, i) => {
      const dose = knopfwahl("Löffel für Schritt " + (i + 1), "dose-" + i, ["1","2","3"].map(d => [d, d]), String(st.dose), value => {
        this.steps[i] = { ...st, dose: Number(value) as Step["dose"] }; v.refresh();
      });
      dose.querySelectorAll("button").forEach(b => { b.title = `${b.textContent} Löffel`; b.setAttribute("aria-label", b.title); });
      const grab=h("span","drag-handle","⠿");
      grab.title="Schritt "+(i+1)+" ziehen";
      grab.setAttribute("aria-hidden","true");grab.draggable=enabled;
      // An amount the note does not tell: say that this is the one to try out
      const verwischt = !!note && this.steps.length === note.materials.length && this.steps.every((x, j) => x.material === note.materials[j]) && note.doses?.[i] == null;
      if (verwischt) { dose.classList.add("verwischt"); offen++; }
      const li = h("li", "step" + (i === this.neuSchritt ? " neu" : ""), h("div","step-head",grab,h("strong", "", matName(s, st.material) + (st.process === "none" ? "" : ", " + PROCESS_LABEL[st.process]))), row(h("span", "small dim loeffel", "Löffel"), dose,
        button("↑", () => move(i,i-1), { disabled: i === 0, title: "Früher hinein: Schritt nach oben", key: "up-" + i }),
        button("×", () => { this.steps.splice(i,1); v.refresh(); }, {key:"rm-"+i})));
      li.querySelectorAll<HTMLButtonElement>(".row>button").forEach(b=>b.setAttribute("aria-label",b.title?b.title+" "+(i+1):"Schritt "+(i+1)+" entfernen"));
      li.draggable = enabled;
      li.addEventListener("dragstart", e => e.dataTransfer?.setData("text/step", String(i)));
      li.addEventListener("dragover", e => { if (enabled && e.dataTransfer?.types.includes("text/step")) e.preventDefault(); });
      li.addEventListener("drop", e => { const from = e.dataTransfer?.getData("text/step"); if (from) { e.preventDefault(); e.stopPropagation(); move(Number(from), i); } });
      steps.append(li);
    });
    vessel.append(steps);
    if (offen) vessel.append(h("p", "small verwischt-hinweis", `${offen === 1 ? "Die rote Menge ist" : "Die roten Mengen sind"} auf dem Zettel verwischt. Probier 1, 2 oder 3 Löffel.`));
    // What the keeper's own findings and codex say about this mix (never the world's hidden laws)
    if (this.steps.length && enabled && ganz) vessel.append(erwartungsLeiste(s, erwarte(s, { steps: this.steps, vessel: this.vessel, heat: s.ring >= 1 ? this.heat : "none", probe: this.probe, cond: conditions(s) }), this.vessel));
    this.neuSchritt = -1; this.neuZutat = "";
    const probe = h("input"); probe.type = "checkbox"; probe.checked = this.probe; probe.dataset.control = "probe";
    probe.addEventListener("change", () => { this.probe = probe.checked; v.refresh(); });
    const lack = this.steps.some(st => amount(st.material, st.process) < 0);
    const brauen = () => {
      if (g.where !== "werkstatt" || s.lost) return;
      // Engine speichert die übergebenen Schritte; spätere UI-Änderungen dürfen den Befund nicht ändern.
      this.last = braue(s, { steps: this.steps.map(st => ({...st})), vessel: this.vessel, heat: s.ring >= 1 ? this.heat : "none", probe: this.probe });
      this.animate = this.last.result.ok;
      this.kodexText.clear();
      if (this.last.result.ok) { this.steps = []; v.changed(); } else v.refresh();
      document.querySelector("#panel .bench-rechts>.result")?.scrollIntoView({ block: "nearest" });
    };
    const brauKnopf = (key: string) => { const b = button("Brauen", brauen, {disabled: !enabled || !this.steps.length || lack, cls:"primary", key}); b.prepend(icon("flask")); return b; };
    const brew = brauKnopf("brew");
    const gefaess = (id: string) => vesselById(id).name + (unlocked(g.known, "cap:" + id) ? ` · trägt ${vesselById(id).capacity}` : "");
    // Phones: the vessel lies below the shelf, so what is in it and the button stay in reach at the bottom (einfuehrung.css)
    // There a tap on a step gives one spoon more (after three it starts again at one)
    const leiste = this.steps.length ? h("div", "brau-leiste", h("div", "leiste-schritte", ...this.steps.map((st, i) => {
      const b = button(`${st.dose}× ${matName(s, st.material)}`, () => { this.steps[i] = { ...st, dose: (st.dose % 3 + 1) as Step["dose"] }; v.refresh(); }, { cls: "small", key: "leiste-" + i });
      b.setAttribute("aria-label", `Schritt ${i + 1}: ${st.dose} Löffel ${matName(s, st.material)}. Antippen ändert die Menge.`);
      return b;
    })), brauKnopf("brew-leiste")) : null;
    vessel.append(h("div", "gefaess", h("p", "small", h("span", "dim", "Gefäß: "), h("strong", "", gefaess(this.vessel)), ...(s.ring >= 1 ? [h("span", "dim", " · Feuerstelle: "), h("strong", "", HEAT_LABEL[this.heat])] : [])),
      s.vessels.length > 1 ? knopfwahl("Gefäß", "vessel", s.vessels.map(id => [id, gefaess(id)]), this.vessel, value => { this.vessel = value; v.refresh(); }, id => art("ves:" + id, "flask")) : null),
      ganz ? h("label", "check", probe, freieProben(s) ? "nur eine Probe (heute noch frei: kostet keine Zutaten)" : "nur eine Probe") : "",
      lack ? h("p","danger","Dafür reicht dein Vorrat nicht.") : document.createTextNode(""),
      row(brew, button("Leeren", () => { this.steps=[]; v.refresh(); }, {disabled: !this.steps.length, key:"clear"}), h("span","dim small",PHASE_LABEL[phase(s)])));
    const auflegen = (r: Recipe) => { this.steps = r.steps.map(st => ({ ...st })); this.vessel = r.vessel; this.heat = r.heat; this.probe = false; v.refresh(); };
    // The finding sits where the keeper is looking: above the empty vessel, below it once the next mix is begun
    const rechts = h("div", "bench-rechts", vessel);
    const controls = h("fieldset", "bench-controls", h("legend", "sr-only", "Brauen"), h("h3", "", "Zutaten"), h("div", "bench-links", enabled ? rezeptLeiste(v, auflegen) : null, ingredients), rechts);
    controls.disabled = !enabled;
    // The old master's note (einstieg.ts): lays its ingredients out in order, one spoon each; the amounts are the puzzle
    const z = note;
    const zettel = z ? h("aside", "zettel", h("strong", "", z.von ? `Zettel von ${z.von}` : "Zettel des Meisters"), h("p", "", zettelText(s)),
      button("Zettel auflegen", () => { this.steps = z.materials.map((material, j) => ({ material, dose: (z.doses?.[j] ?? 1) as Step["dose"], process: (z.processes?.[j] ?? "none") as Process })); if (s.vessels.includes(z.vessel)) this.vessel = z.vessel; if (z.heat) this.heat = z.heat; v.refresh(); },
        { disabled: !enabled, key: "zettel", cls: istNeu(s) && !s.facts.length && !this.steps.length ? "primary" : "", title: "Legt die Zutaten in dieser Reihenfolge ins Gefäß, mit den Mengen, die noch lesbar sind. Die verwischten musst du selbst finden." })) : null;
    const root = h("section", "bench", heading("Werkbank"), here ? null : h("p","notice","Geh in die Werkstatt, um zu brauen."), zettel, controls);
    if (this.last) {
      const r = this.last.result;
      const zeige = (el: HTMLElement) => (this.steps.length ? rechts.append(el) : rechts.prepend(el));
      if (!r.ok) zeige(h("article","result danger",r.error));
      else {
        // Brewed after the note, and no lamp of one's own burns with it yet: say where to take it
        const vomZettel = !!z && !!r.potion && passt(z, r.fact.exp) && !s.lamps.some(l => l.ring === s.ring && l.fuel.name !== "Des Meisters Licht");
        const obs = r.fact.obs, colour = obs.readings.find(x => x.channel === "COLOUR" && !x.masked && x.sign), heat = obs.readings.find(x => x.channel === "HEAT" && !x.masked && x.sign);
        const tone = colour?.sign ? (colour.sign > 0 ? "warm" : "cold") : heat?.sign ? (heat.sign > 0 ? "warm" : "cold") : "neutral";
        // Codex brewing signs (public/art/effekte/brau_<channel>_<pos|neg>_0n.png): one per reading that showed, at most three
        const shown = obs.readings.filter(x => !x.masked && x.sign).slice(0, 3);
        const mark = h("div", `brew-mark ${tone} ${this.animate ? "steam" : ""}`, ...(shown.length ? shown.map(x => brauZeichen(x.channel, x.sign > 0)) : [icon("flask")]));
        const frisch = this.animate;
        this.animate = false;
        zeige(h("article", `result ${obs.backfire ? "bad" : ""}${frisch ? " frisch" : ""}`, mark, h("h3","","Versuch " + (Math.max(0, s.facts.findIndex(f => f.id === r.fact.id)) + 1) + (obs.backfire ? " · Rückschlag" : "")),
          h("p", "observation" + (obs.backfire || obs.warning ? " danger" : ""),describeObservation(obs)),
          obs.backfire && obs.warning ? h("p","danger", "Vorsicht: " + obs.warning) : null,
          obs.backfire && obs.signs.length ? h("p","dim", "Zeichen: " + obs.signs.join(" · ")) : null,
          ...this.einsicht(v, this.last),
          r.potion ? (r.potion.sign ? h("p","sign-yes", `✦ Es trägt ein Zeichen: ${r.potion.sign}.`+(vomZettel ? "" : " Dieses Fläschchen wirkt auf etwas.")) : vomZettel ? null : h("p","dim","Kein Zeichen. Dieses Fläschchen wirkt auf nichts, aber der Befund hilft beim Verstehen.")) : null,
          r.potion ? h("p","success", `Abgefüllt: ${r.potion.name} · ${FORM_NAME[r.potion.form] ?? r.potion.form}`) : !obs.backfire ? h("p","dim","Nur eine Probe. Nichts abgefüllt.") : null,
          vomZettel && s.potions.some(p => p.id === r.potion!.id) ? h("p", "wohin", "Bring es zu einem Laternenpfahl am Dorfrand. Dort siehst du, ob es den Nebel hält.") : null,
          row(this.steps.length ? null : button("Noch einmal auflegen", () => { const e = r.fact.exp; this.steps = e.steps.map(st => ({ ...st })); this.vessel = e.vessel; this.heat = e.heat; v.refresh(); }, { key: "noch-einmal", title: "Dieselben Zutaten, dasselbe Gefäß, dieselbe Flamme" }),
          r.potion && imBuch(s, r.fact.exp) ? h("span", "small success", `✓ Im Rezeptbuch: ${imBuch(s, r.fact.exp)!.name}`)
            : ganz && r.potion && s.potions.some(p => p.id === r.potion!.id) ? button("Ins Rezeptbuch", () => { const n = noteRecipe(s, r.potion!.id); v.changed(n.text, n.ok ? "win" : "info"); }, { key: "note-recipe" }) : null)));
      }
    }
    if (enabled && (ganz || s.recipes.length)) root.append(recipeBook(v));
    if (ganz || s.potions.length) root.append(h("h3","","Fläschchen ("+s.potions.length+")"), s.potions.length ? h("div","ding-liste", ...stapel(s.potions).map(({ p, n }) => ding(art("ves:" + p.exp.vessel, "flask"), p.name + mehrfach(n), `${FORM_NAME[p.form] ?? p.form} · ${potionReading(s,p)}`))) : empty("Noch kein Fläschchen abgefüllt."));
    if (leiste) root.append(leiste);
    return root;
  }
}

/** A brewing sign from the effects set, three frames cycling in CSS (.brau-anim in schlicht.css). */
function brauZeichen(channel: string, pos: boolean): HTMLElement {
  const span = bildFolge([1, 2, 3].map(i => `${import.meta.env.BASE_URL}art/effekte/brau_${channel}_${pos ? "pos" : "neg"}_0${i}.png`));
  span.title = channel;
  return span;
}

/** Up to three pictures shown one after the other (one picture stands still). */
function bildFolge(srcs: string[]): HTMLElement {
  const span = h("span", "brau-anim" + (srcs.length === 1 ? " still" : ""));
  for (const src of srcs) {
    const img = document.createElement("img");
    img.src = src; img.alt = ""; img.className = "pix"; img.draggable = false;
    span.append(img);
  }
  return span;
}
