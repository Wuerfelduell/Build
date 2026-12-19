// Minimal placeholder UI for the bench, notebook, requests, stores, lamps and the Lehrbuch.
// Plain DOM and template strings. Codex rebuilds the real UI from docs/codex/UI.md against the same hooks.
import {
  CHANNEL_LABEL, CHANNEL_WORDS, EFFECTS, PHASE_LABEL, POTENCY_LABEL, PROCESS_LABEL, PROCESSES_BY_RING, TAG_LABEL, VESSELS, describeLaw, describeObservation, vesselById,
  type Channel, type Phase, type Process, type Step,
} from "../magic/index.ts";
import { BALANCE } from "../game/balance.ts";
import { clockText, moonOf } from "../game/clock.ts";
import type { GameContent } from "../game/content.ts";
import { describeTheory, type Theory } from "../game/knowledge.ts";
import { GK_POOL, unlocked } from "../game/knowledge-general.ts";
import {
  FORM_NAME, INSTRUMENT_FOR, addTheory, askMore, buyInstrument, buyVessel, day, deliver, doBrew, gather, harvest, lampTest, lightLamp, matName, phase, plant, theoryStatus, villagerOf, writeCodex,
  type RunState, type TheoryInput,
} from "../game/run.ts";

export type Tab = "werkbank" | "notizbuch" | "anliegen" | "vorrat" | "laternen" | "lehrbuch" | "protokoll";
const TABS: [Tab, string, string][] = [["werkbank", "Werkbank", "B"], ["notizbuch", "Notizbuch", "N"], ["anliegen", "Anliegen", "Q"], ["vorrat", "Vorrat & Garten", "V"], ["laternen", "Laternen", "L"], ["lehrbuch", "Lehrbuch", "K"], ["protokoll", "Protokoll", "P"]];

export type Game = {
  s: RunState;
  readonly c: GameContent;
  known: string[];
  /** Set by the world scene: where the keeper stands decides what can be done there. */
  where: "werkstatt" | "dorf" | "garten";
  save(): void;
  toast(text: string): void;
  onJourney(requestId: number): void;
  paused: boolean;
  newRun(): void;
};

const esc = (x: unknown) => String(x).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
const PH: Record<Phase, string> = PHASE_LABEL;
const WEATHER: Record<string, string> = { clear: "klar", rain: "Regen", storm: "Sturm", frost: "Frost", mist: "Dunst" };
const MOON: Record<string, string> = { new: "Neumond", waxing: "zunehmend", full: "Vollmond", waning: "abnehmend" };

export class App {
  tab: Tab = "werkbank";
  steps: Step[] = [];
  vessel = "clay";
  heat: "none" | "low" | "high" = "none";
  probe = false;
  lastResult = "";
  selected: number[] = [];
  filter = "";
  private panel = document.getElementById("panel")!;
  private hud = document.getElementById("hud")!;

  constructor(private g: Game) {
    window.addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "SELECT") return;
      const t = TABS.find(([, , k]) => k.toLowerCase() === e.key.toLowerCase());
      if (t) { this.open(t[0]); e.preventDefault(); }
      if (e.key === "Escape") this.close();
      if (e.key === " " && e.shiftKey) { g.paused = !g.paused; this.renderHud(); }
    });
    this.panel.addEventListener("click", (e) => this.click(e));
    this.panel.addEventListener("change", (e) => this.change(e));
  }

  get s() { return this.g.s; }
  isOpen() { return !this.panel.hidden; }
  open(tab: Tab) { this.tab = tab; this.panel.hidden = false; this.render(); }
  close() { this.panel.hidden = true; }

  renderHud() {
    const s = this.s;
    const fogCls = s.fog >= 7 ? "danger" : "fog";
    this.hud.innerHTML = `<span>Tag <b>${day(s)}</b></span><span><b>${clockText(s.time)}</b> ${PH[phase(s)]}</span>
      <span>${WEATHER[s.weather]}</span><span>${MOON[moonOf(day(s))]}</span>
      <span class="${fogCls}">Nebel ${s.fog}/${BALANCE.fogLossLevel}</span><span>Ring ${s.ring}</span><span>${s.coins} Münzen</span>
      <span class="dim">${this.g.paused ? "PAUSE (Umschalt+Leertaste)" : esc(this.g.where === "werkstatt" ? "Werkstatt" : this.g.where === "garten" ? "Garten" : "Letzthof")}</span>
      <button data-act="panel">Bücher (B/N/Q)</button>`;
    this.hud.querySelector("button")!.onclick = () => (this.isOpen() ? this.close() : this.open(this.tab));
  }

  render() {
    if (this.panel.hidden) return;
    const nav = TABS.map(([t, label, k]) => `<button data-tab="${t}" class="${t === this.tab ? "on" : ""}">${label} <span class="dim small">${k}</span></button>`).join("");
    const body = { werkbank: () => this.bench(), notizbuch: () => this.notebook(), anliegen: () => this.requests(), vorrat: () => this.stores(), laternen: () => this.lamps(), lehrbuch: () => this.lehrbuch(), protokoll: () => this.logView() }[this.tab]();
    this.panel.innerHTML = `<nav>${nav}<button data-act="close" style="margin-left:auto">×</button></nav><div class="body">${body}</div>`;
  }

  // ---------- Werkbank ----------
  private label(ch: Channel) { return CHANNEL_LABEL[ch]; }
  private channels(): Channel[] { return this.s.world.axes.filter((a) => a.channel && !a.hidden && a.wakesAtRing <= this.s.ring).map((a) => a.channel!); }

  bench() {
    const s = this.s;
    const here = this.g.where === "werkstatt";
    const mats = s.world.materials.filter((m) => (s.stock[m.id] ?? 0) > 0 || m.ring <= s.ring && s.stock[m.id] !== undefined);
    const procs = PROCESSES_BY_RING[Math.min(s.ring, 3)]!;
    const capShown = (v: string) => unlocked(this.g.known, `cap:${v}`) ? ` (trägt ${vesselById(v).capacity})` : "";
    const steps = this.steps.map((st, i) => `<div class="row"><span>${i + 1}. ${esc(matName(s, st.material))}</span>
      <select data-dose="${i}">${[1, 2, 3].map((d) => `<option ${d === st.dose ? "selected" : ""}>${d}</option>`).join("")}</select> Löffel
      ${procs.length > 1 ? `<select data-proc="${i}">${procs.map((p) => `<option value="${p}" ${p === st.process ? "selected" : ""}>${PROCESS_LABEL[p as Process]}</option>`).join("")}</select>` : ""}
      <button data-rm="${i}">entfernen</button></div>`).join("");
    const maxSteps = [3, 4, 4, 5][s.ring] ?? 3;
    return `<h2>Werkbank</h2>${here ? "" : `<p class="dim">Du bist nicht in der Werkstatt. Geh hinein, um zu brauen.</p>`}
      <h3>Zutaten (anklicken)</h3><div>${mats.map((m) => `<span class="chip mat" data-add="${m.id}" title="${esc(m.tags.filter((t) => !["fogtouched", "hollow", "sacred", "twin"].includes(t)).map((t) => TAG_LABEL[t]).join(", "))}">${esc(m.name)} ×${s.stock[m.id] ?? 0}</span>`).join("") || '<span class="dim">Der Vorrat ist leer.</span>'}</div>
      <h3>Im Gefäß (Reihenfolge zählt, höchstens ${maxSteps})</h3>${steps || '<p class="dim">Noch nichts.</p>'}
      <div class="row">Gefäß <select data-vessel>${s.vessels.map((v) => `<option value="${v}" ${v === this.vessel ? "selected" : ""}>${vesselById(v).name}${capShown(v)}</option>`).join("")}</select>
      ${s.ring >= 1 ? `Flamme <select data-heat>${(["none", "low", "high"] as const).map((h) => `<option value="${h}" ${h === this.heat ? "selected" : ""}>${{ none: "kalt", low: "klein", high: "groß" }[h]}</option>`).join("")}</select>` : ""}
      <label><input type="checkbox" data-probe ${this.probe ? "checked" : ""}> nur eine Probe</label></div>
      <div class="row"><button data-act="brew" ${!here || !this.steps.length ? "disabled" : ""}>Brauen (${PH[phase(s)]})</button><button data-act="clear">Leeren</button></div>
      ${this.lastResult}
      <h3>Fläschchen (${s.potions.length})</h3>${s.potions.map((p) => `<div class="small">${esc(p.name)}: ${p.effect && s.knownEffects.includes(p.effect) ? `${EFFECTS[p.effect].name} (${POTENCY_LABEL[p.potency]})` : p.sign ? esc(p.sign) : "träge"}</div>`).join("") || '<p class="dim">Keine.</p>'}`;
  }

  // ---------- Notizbuch ----------
  notebook() {
    const s = this.s;
    const facts = [...s.facts].reverse().filter((f) => !this.filter || f.exp.steps.some((st) => st.material === this.filter));
    const factHtml = (f: (typeof s.facts)[number]) => `<div class="fact ${this.selected.includes(f.id) ? "sel" : ""}" data-fact="${f.id}">
      <div class="small dim">#${f.id} · Tag ${f.day} · ${PH[f.exp.cond.phase]} · ${vesselById(f.exp.vessel).name}${f.exp.probe ? " · Probe" : ""}${f.exp.heat !== "none" ? ` · Flamme ${f.exp.heat}` : ""}</div>
      <div>${f.exp.steps.map((st) => `${st.dose}× ${esc(matName(s, st.material))}${st.process !== "none" ? ` (${PROCESS_LABEL[st.process]})` : ""}`).join(" → ")}</div>
      <div>${esc(describeObservation(f.obs))}</div></div>`;
    const cmp = this.selected.length === 2 ? this.compare() : "";
    const theories = s.theories.map((t) => {
      const r = theoryStatus(s, t);
      return `<div class="card"><span class="status-${r.status}">${esc(describeTheory(t, s.world, (c) => this.label(c), (id) => matName(s, id)))}</span>
        <div class="small"><span class="status-${r.status}">${r.status}</span>${r.killer ? ` (widerlegt durch #${r.killer})` : ""}${r.note ? ` · ${esc(r.note)}` : ""}
        ${r.status === "bewiesen" && r.lawId && !s.codex.includes(r.lawId) ? ` <button data-codex="${t.id}">In den Kodex schreiben</button>` : ""}
        <button data-deltheory="${t.id}">streichen</button></div></div>`;
    }).join("");
    const chOpts = this.channels().map((c) => `<option value="${c}">${this.label(c)}</option>`).join("");
    const matOpts = s.world.materials.filter((m) => m.ring <= s.ring).map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
    const phOpts = (["dawn", "day", "dusk", "night"] as const).map((p) => `<option value="${p}">${PH[p]}</option>`).join("");
    return `<h2>Notizbuch</h2>
      <h3>Kodex (${s.codex.length})</h3>${s.codex.map((id) => `<div class="status-bewiesen">${esc(describeLaw(s.world.laws.find((l) => l.id === id)!, s.world))}</div>`).join("") || '<p class="dim">Noch kein Gesetz bewiesen.</p>'}
      <h3>Theorien</h3>${theories || '<p class="dim">Pinne eine Theorie an. Das Notizbuch sagt dir, ob deine Versuche sie stützen.</p>'}
      <div class="card small">
        <div class="row"><select data-th="kind">
          <option value="prop">___ hat ___ (positiv/negativ/keins)</option>
          <option value="opposition">___ und ___ löschen einander aus</option>
          <option value="gate">Nur bei ___ wirkt ___</option>
          <option value="shift">Bei ___ kommt ___ hinzu</option>
          <option value="threshold">Viel ___ bringt ___ mit sich</option>
          ${s.ring >= 1 ? '<option value="vessel">Im ___ wird ___ stärker/still</option><option value="catalyst">Ein wenig ___ verdoppelt ___</option>' : ""}
          <option value="note">freie Notiz</option></select></div>
        <div class="row">Zutat <select data-th="material">${matOpts}</select> Sinn <select data-th="channel">${chOpts}</select> zweiter Sinn <select data-th="channel2">${chOpts}</select></div>
        <div class="row">Richtung <select data-th="sign"><option value="1">+</option><option value="-1">−</option><option value="0">keins</option></select>
          zweite Richtung <select data-th="sign2"><option value="1">+</option><option value="-1">−</option></select>
          Stunde <select data-th="phase">${phOpts}</select>
          Gefäß <select data-th="vessel">${s.vessels.map((v) => `<option value="${v}">${vesselById(v).name}</option>`).join("")}</select>
          <select data-th="mode"><option value="stronger">stärker</option><option value="silent">still</option></select>
          Merkmal <select data-th="tag">${["metal", "salt", "ash", "organic", "liquid", "living", "bone"].map((t) => `<option value="${t}">${TAG_LABEL[t as keyof typeof TAG_LABEL]}</option>`).join("")}</select></div>
        <div class="row"><input data-th="text" placeholder="Notiz" style="flex:1"><button data-act="theory">Anpinnen</button></div>
      </div>
      <h3>Tatsachen (${s.facts.length})</h3>
      <div class="row small">Filter <select data-filter><option value="">alle</option>${matOpts.replace(`value="${this.filter}"`, `value="${this.filter}" selected`)}</select> <span class="dim">Zwei anklicken zum Vergleichen.</span></div>
      ${cmp}${facts.slice(0, 80).map(factHtml).join("") || '<p class="dim">Noch keine Versuche.</p>'}`;
  }

  compare() {
    const [a, b] = this.selected.map((id) => this.s.facts.find((f) => f.id === id)!);
    if (!a || !b) return "";
    const line = (f: typeof a) => f.obs.readings.map((r) => `${this.label(r.channel)}: ${r.masked ? "überdeckt" : r.exact !== undefined ? r.exact : r.bin === 0 ? "–" : `${r.bin === 1 ? "schwach" : "stark"} ${r.sign > 0 ? CHANNEL_WORDS[r.channel].posWord : CHANNEL_WORDS[r.channel].negWord}`}`);
    const la = line(a), lb = line(b);
    return `<div class="card"><b>Vergleich #${a.id} / #${b.id}</b>${la.map((x, i) => `<div class="${x !== lb[i] ? "status-bewiesen" : "dim"}">${esc(x)} | ${esc(lb[i] ?? "")}</div>`).join("")}
      <div class="${a.obs.effectSign !== b.obs.effectSign ? "status-bewiesen" : "dim"}">Zeichen: ${esc(a.obs.effectSign ?? "–")} | ${esc(b.obs.effectSign ?? "–")}</div></div>`;
  }

  // ---------- Anliegen ----------
  requests() {
    const s = this.s, c = this.g.c;
    const open = s.requests.filter((r) => r.status === "open");
    const potionOpts = s.potions.map((p) => `<option value="${p.id}">${esc(p.name)} – ${p.effect && s.knownEffects.includes(p.effect) ? EFFECTS[p.effect].name : esc(p.sign ?? "träge")}</option>`).join("");
    const card = (ar: (typeof s.requests)[number]) => {
      const v = villagerOf(c, ar.villager);
      const r = c.requests.find((x) => x.id === ar.request);
      const left = ar.deadline === null ? "keine Frist" : ar.deadline - day(s) <= 0 ? "Frist: heute Nacht!" : `Frist: noch ${ar.deadline - day(s)} Tage`;
      return `<div class="card"><b>${esc(v?.name ?? "?")}</b> <span class="dim small">${esc(v?.trade ?? "")} · ${left}</span>
        ${ar.lines.map((l) => `<div class="small">„${esc(l)}“</div>`).join("")}
        <div class="row"><button data-ask="${ar.id}">Nachfragen</button>
        ${r?.journey ? `<button data-journey="${ar.id}" ${ar.journeyDone ? "disabled" : ""}>${ar.journeyDone ? "Weg gegangen" : `Aufbrechen ${esc(r.journey.nameTo)}`}</button>` : ""}
        <select data-potion="${ar.id}">${potionOpts}</select><button data-deliver="${ar.id}" ${s.potions.length ? "" : "disabled"}>Übergeben</button></div></div>`;
    };
    const done = s.requests.filter((r) => r.status !== "open").slice(-8).reverse();
    return `<h2>Anliegen</h2>${open.map(card).join("") || '<p class="dim">Gerade bittet dich niemand um etwas. Morgen früh kommt wer.</p>'}
      <h3>Erledigt und verloren</h3>${done.map((ar) => `<div class="small ${ar.status === "done" ? "status-bewiesen" : "status-widerlegt"}">${esc(villagerOf(c, ar.villager)?.name ?? "?")}: ${esc(ar.symptom)}</div>`).join("") || '<p class="dim">–</p>'}`;
  }

  // ---------- Vorrat & Garten ----------
  stores() {
    const s = this.s;
    const inVillage = this.g.where !== "werkstatt";
    const stock = Object.entries(s.stock).filter(([, n]) => n > 0).map(([m, n]) => `<span class="chip">${esc(matName(s, m))} ×${n}</span>`).join("") || '<span class="dim">leer</span>';
    const sources = Object.entries(s.sources).map(([m, n]) => `<div class="row">${esc(matName(s, m))} <span class="dim small">(${esc(s.world.materials.find((x) => x.id === m)?.source ?? "")})</span> ${n} bereit <button data-gather="${m}" ${n && inVillage ? "" : "disabled"}>Sammeln</button></div>`).join("");
    const plants = s.world.materials.filter((m) => m.plant && (s.stock[m.id] ?? 0) > 0);
    const beds = s.beds.map((b, i) => b.material
      ? `<div class="row">Beet ${i + 1}: ${esc(matName(s, b.material))}, ${day(s) - b.planted >= BALANCE.growDays ? `reif <button data-harvest="${i}">Ernten</button>` : `wächst (noch ${BALANCE.growDays - (day(s) - b.planted)} Tage)`}</div>`
      : `<div class="row">Beet ${i + 1}: leer <select data-bedsel="${i}">${plants.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select><button data-plant="${i}" ${plants.length ? "" : "disabled"}>Säen</button></div>`).join("");
    const shopInst = this.channels().filter((c) => !s.instruments.includes(c)).map((c) => `<div class="row">${INSTRUMENT_FOR[c].name} <span class="dim small">(zeigt ${this.label(c)} genau)</span> ${INSTRUMENT_FOR[c].price} Münzen <button data-inst="${c}" ${s.coins >= INSTRUMENT_FOR[c].price ? "" : "disabled"}>Kaufen</button></div>`).join("");
    const shopVes = VESSELS.filter((v) => !s.vessels.includes(v.id) && v.ring <= s.ring && v.price > 0).map((v) => `<div class="row">${v.name} ${v.price} Münzen <button data-ves="${v.id}" ${s.coins >= v.price ? "" : "disabled"}>Kaufen</button></div>`).join("");
    return `<h2>Vorrat</h2><div>${stock}</div><h3>Quellen im Dorf (füllen sich jeden Morgen)</h3>${inVillage ? "" : '<p class="dim small">Sammeln geht nur draußen im Dorf.</p>'}${sources}
      <h3>Garten</h3>${beds}<h3>Händlerin</h3>${shopInst}${shopVes || ""}`;
  }

  // ---------- Laternen ----------
  lamps() {
    const s = this.s;
    const front = s.world.fog.fronts[s.ring] ?? [];
    const frontText = front.map((v, a) => [v, a] as const).filter(([v]) => v !== 0).map(([v, a]) => {
      const ch = s.world.axes[a]!.channel;
      if (!ch) return "etwas, das du nicht wahrnehmen kannst";
      const w = CHANNEL_WORDS[ch];
      return (v > 0 ? w.pos : w.neg)[Math.abs(v) >= 3 ? 1 : 0];
    }).join(", ");
    const opts = s.potions.map((p) => `<option value="${p.id}">${esc(p.name)} – ${p.effect && s.knownEffects.includes(p.effect) ? EFFECTS[p.effect].name : esc(p.sign ?? "träge")}</option>`).join("");
    return `<h2>Nebellaternen</h2><p>Der Nebel an diesem Ring: <i>${esc(frontText || "still")}</i>. Eine Laterne hält nur, wenn ihr Brennstoff ein Bann ist und diesem Nebel widerspricht, jede Nacht von Neuem.</p>
      <p class="dim small">${BALANCE.lampsToOpenRing} Laternen, die in derselben Nacht halten, drängen den Nebel bis zum nächsten Ring zurück.</p>
      ${s.lamps.map((l) => `<div class="card">Laterne im ${vesselById(l.frame).name}-Gestell mit ${esc(l.fuel.name)} · noch ${l.nightsLeft} Nächte · letzte Nacht: ${l.lastNight === null ? "–" : l.lastNight ? "hielt" : "flackerte"} · heute Nacht wohl: ${lampTest(s, l.fuel, l.frame) ? "hält" : "flackert"}</div>`).join("") || '<p class="dim">Keine Laterne brennt.</p>'}
      <div class="row">Brennstoff <select data-lampfuel>${opts}</select> Gestell <select data-lampframe>${s.vessels.map((v) => `<option value="${v}">${vesselById(v).name}</option>`).join("")}</select><button data-act="lamp" ${s.potions.length ? "" : "disabled"}>Anzünden</button></div>`;
  }

  lehrbuch() {
    const known = GK_POOL.filter((e) => this.g.known.includes(e.id));
    return `<h2>Lehrbuch</h2><p class="dim small">Was du hier liest, gilt in jeder Welt. Es bleibt, auch wenn Letzthof dich vergisst. (${known.length} von ${GK_POOL.length})</p>
      ${known.map((e) => `<div class="card status-bewiesen">${esc(e.text)}</div>`).join("") || '<p class="dim">Noch leer. Jede erledigte Aufgabe kann eine Seite füllen.</p>'}
      <h3>Lauf</h3><p class="small">Saat: ${esc(this.s.seed)}</p><button data-act="newrun">Neuer Lauf (neue Welt)</button>`;
  }

  logView() {
    return `<h2>Protokoll</h2><div class="log">${[...this.s.log].reverse().slice(0, 120).map((l) => `<div class="${l.kind}"><span class="dim small">Tag ${l.day} ${l.time}</span> ${esc(l.text)}</div>`).join("")}</div>`;
  }

  // ---------- Events ----------
  private val(sel: string) { return (this.panel.querySelector(sel) as HTMLInputElement | HTMLSelectElement | null)?.value ?? ""; }

  click(e: Event) {
    const el = (e.target as HTMLElement).closest("[data-tab],[data-act],[data-add],[data-rm],[data-fact],[data-codex],[data-deltheory],[data-ask],[data-deliver],[data-journey],[data-gather],[data-plant],[data-harvest],[data-inst],[data-ves]") as HTMLElement | null;
    if (!el) return;
    const d = el.dataset;
    const s = this.s;
    const max = [3, 4, 4, 5][s.ring] ?? 3;
    if (d.tab) this.tab = d.tab as Tab;
    else if (d.act === "close") { this.close(); return; }
    else if (d.add) { if (this.steps.length < max) this.steps.push({ material: d.add, dose: 1, process: "none" }); }
    else if (d.rm) this.steps.splice(Number(d.rm), 1);
    else if (d.act === "clear") this.steps = [];
    else if (d.act === "brew") {
      const r = doBrew(s, { steps: this.steps, vessel: this.vessel, heat: this.heat, probe: this.probe });
      if (!r.ok) this.lastResult = `<div class="result bad">${esc(r.error)}</div>`;
      else {
        this.lastResult = `<div class="result ${r.outcome.backfire ? "bad" : ""}"><b>Versuch #${r.fact.id}</b><br>${esc(describeObservation(r.fact.obs))}${r.potion ? `<div class="small dim">Abgefüllt: ${esc(r.potion.name)} (${FORM_NAME[r.potion.form] ?? r.potion.form})</div>` : ""}</div>`;
        this.g.save();
      }
    } else if (d.fact) {
      const id = Number(d.fact);
      this.selected = this.selected.includes(id) ? this.selected.filter((x) => x !== id) : [...this.selected, id].slice(-2);
    } else if (d.act === "theory") this.pinTheory();
    else if (d.codex) { const t = s.theories.find((x) => x.id === Number(d.codex)); if (t) this.g.toast(writeCodex(s, t).text); this.g.save(); }
    else if (d.deltheory) s.theories = s.theories.filter((x) => x.id !== Number(d.deltheory));
    else if (d.ask) { const ar = s.requests.find((x) => x.id === Number(d.ask)); if (ar) askMore(s, this.g.c, ar); }
    else if (d.deliver) { const res = deliver(s, this.g.c, Number(d.deliver), Number(this.val(`[data-potion="${d.deliver}"]`))); this.g.toast(res.text); this.g.save(); }
    else if (d.journey) { this.close(); this.g.onJourney(Number(d.journey)); return; }
    else if (d.gather) { const n = gather(s, d.gather); this.g.toast(n ? `${n}× ${matName(s, d.gather)} gesammelt.` : "Hier ist nichts mehr."); }
    else if (d.plant) { if (!plant(s, Number(d.plant), this.val(`[data-bedsel="${d.plant}"]`))) this.g.toast("Das lässt sich nicht säen."); }
    else if (d.harvest) { const n = harvest(s, Number(d.harvest)); if (n) this.g.toast(`${n} geerntet.`); }
    else if (d.inst) buyInstrument(s, d.inst as Channel);
    else if (d.ves) buyVessel(s, d.ves);
    else if (d.act === "lamp") { const r = lightLamp(s, Number(this.val("[data-lampfuel]")), this.val("[data-lampframe]")); this.g.toast(r.text); this.g.save(); }
    else if (d.act === "newrun") { if (confirm("Diese Welt aufgeben und eine neue beginnen? Das Lehrbuch bleibt.")) this.g.newRun(); return; }
    this.render();
    this.renderHud();
  }

  change(e: Event) {
    const el = e.target as HTMLSelectElement | HTMLInputElement;
    const d = el.dataset;
    if (d.dose !== undefined) this.steps[Number(d.dose)] = { ...this.steps[Number(d.dose)]!, dose: Number(el.value) as 1 | 2 | 3 };
    else if (d.proc !== undefined) this.steps[Number(d.proc)] = { ...this.steps[Number(d.proc)]!, process: el.value as Process };
    else if (d.vessel !== undefined) this.vessel = el.value;
    else if (d.heat !== undefined) this.heat = el.value as "none" | "low" | "high";
    else if (d.probe !== undefined) this.probe = (el as HTMLInputElement).checked;
    else if (d.filter !== undefined) { this.filter = el.value; this.render(); }
  }

  pinTheory() {
    const v = (k: string) => this.val(`[data-th="${k}"]`);
    const kind = v("kind");
    const ch = v("channel") as Channel, ch2 = v("channel2") as Channel;
    let t: TheoryInput | null = null;
    switch (kind) {
      case "prop": t = { kind, material: v("material"), channel: ch, sign: Number(v("sign")) as 1 | -1 | 0 }; break;
      case "opposition": if (ch !== ch2) t = { kind, a: ch, b: ch2 }; break;
      case "gate": t = { kind, channel: ch, phase: v("phase") as Phase }; break;
      case "shift": t = { kind, phase: v("phase") as Phase, channel: ch, sign: (Number(v("sign")) || 1) as 1 | -1 }; break;
      case "threshold": if (ch !== ch2) t = { kind, channel: ch, sign: (Number(v("sign")) || 1) as 1 | -1, target: ch2, tsign: Number(v("sign2")) as 1 | -1 }; break;
      case "vessel": t = { kind, vessel: v("vessel"), channel: ch, mode: v("mode") as "stronger" | "silent" }; break;
      case "catalyst": t = { kind, tag: v("tag"), channel: ch }; break;
      default: if (v("text").trim()) t = { kind: "note", text: v("text").trim() };
    }
    if (!t) { this.g.toast("Die Theorie ergibt so keinen Sinn."); return; }
    addTheory(this.s, t);
    this.g.save();
  }
}

export function lostScreen(g: Game) {
  const d = document.createElement("div");
  d.className = "lost";
  d.innerHTML = `<div><h2>Letzthof hat dich vergessen.</h2><p>Der Nebel ist in der Werkstatt. Dein Notizbuch ist leer, als hättest du nie geschrieben.</p><p class="dim">Das Lehrbuch bleibt (${g.known.length} Seiten).</p><button>Neue Welt</button></div>`;
  d.querySelector("button")!.onclick = () => { d.remove(); g.newRun(); };
  document.body.appendChild(d);
}

export type { Theory };
