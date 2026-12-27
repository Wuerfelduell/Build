import { zeichenNicht } from "../game/einstieg.ts";
import { anomalie, kompassText, kompassWert } from "../game/nebel.ts";
import { CHANNEL_LABEL, CHANNEL_WORDS, EFFECTS, HEAT_LABEL, MOON_LABEL, PHASE_LABEL, PROCESSES_BY_RING, PROCESS_LABEL, TAG_LABEL, WEATHER_LABEL, describeObservation, vesselById, type Channel, type Phase, type Reading } from "../magic/index.ts";
import { HIDDEN_TAGS, LAW_TAGS } from "../magic/grammar/tags.ts";
import { angepinnt, ideasFrom, type Fact, type Theory, type TheoryIdea } from "../game/knowledge.ts";
import { abweichungen, gesetzeImRing, pruefversuch, raetsel, type Pruefversuch } from "../game/entdeckung.ts";
import { gehoert } from "../game/gehoert.ts";
import { GESETZFORMEN, ausgefuellt, gesetzText, gesetzZitat, gesetzform, type Luecke } from "../game/gesetzformen.ts";
import { abweichungsListe, insKodex, sinnBild, theorieText, versuchText } from "./entdeckung.ts";
import { addTheory, matName, theoryStatus, type RunState, type TheoryInput, removeTheory } from "../game/run.ts";
import { istNeu, notizSeiten, type NotizSeite } from "../game/einfuehrung.ts";
import { merkeStelle } from "./zweiseitig.ts";
import { button, card, empty, field, h, heading, row, select, type Option } from "./dom.ts";
import { channelOptions, vesselOptions, type View } from "./views.ts";

const phases: Option[] = Object.entries(PHASE_LABEL);
const stepText = (s: RunState, f: Fact) => f.exp.steps.map(st => `${st.dose}× ${matName(s,st.material)}${st.process === "none" ? "" : ` (${PROCESS_LABEL[st.process]})`}`).join(" → ");
const readingText = (r?: Reading) => !r ? "nicht erfasst" : r.masked ? "überdeckt" : r.exact !== undefined ? String(r.exact) : r.bin === 0 ? "still" : `${r.bin === 1 ? "schwach" : "stark"} ${r.sign > 0 ? CHANNEL_WORDS[r.channel].posWord : CHANNEL_WORDS[r.channel].negWord}`;
const sinne = (rs: readonly Reading[]) => { const laut = rs.filter(r => !r.masked && r.sign !== 0 && r.bin !== 0); return laut.length ? h("span", "sinne", ...laut.map(sinnBild)) : null; };
const effectText = (s: RunState, f: Fact) => {
  const sign = f.obs.effectSign;
  if (!sign) return "träge";
  const known = s.world.effects.find(x => x.signText === sign && s.knownEffects.includes(x.effect));
  return f.obs.effectName ?? (known ? EFFECTS[known.effect].name : sign);
};

/** From this many findings on there is something to sort. */
const FILTER_AB = 5;

export class Notebook {
  private selected: number[] = [];
  /** Set by the app: lays a fact's recipe onto the bench (same ingredients, doses, order, vessel, flame). */
  onRebrew: ((f: Fact) => void) | null = null;
  /** Set by the app: lays a planned test onto the bench. */
  onPlan: ((e: Pruefversuch["exp"]) => void) | null = null;
  /** Findings of one puzzle only. */
  private nur: { titel: string; ids: readonly number[] } | null = null;
  /** Tests asked for, per theory (null: nothing in reach can tell). */
  private proben = new Map<number, { facts: number; p: Pruefversuch | null }>();
  private page = "befunde";
  /** The filters are folded away until asked for. */
  private filtern = false;
  private filters = { material: "", vessel: "", phase: "", effect: "" };
  private draft: Record<string,string> = {kind: "prop", sign: "1", sign2: "1", mode: "stronger", phase: "dawn"};
  render(v: View) {
    const s = v.g.s;
    const da = notizSeiten(s);
    if (!da.has(this.page as NotizSeite)) this.page = "befunde";
    const sections = ([
      ["befunde","Befunde", this.facts(v)],
      ["uebersicht","Übersicht",this.overview(v)],
      ["theorien","Theorien",this.theories(v)],
      ["kodex","Kodex",this.codex(s)]
    ] as const).filter(([id]) => da.has(id));
    // A wide book shows the findings on the left at all times and one other page on the right; a phone shows one page.
    const rechts = this.page !== "befunde" ? this.page : "uebersicht", comparison = this.compare(s,v);
    const tabs = h("nav","subtabs");
    tabs.setAttribute("aria-label","Notizbuchseiten");
    for (const [id,label] of sections) {
      const b = button(label, () => {this.page=id; this.selected=[]; v.refresh();}, {cls:`seite-${id}${id===this.page?" on":""}${id===rechts&&!comparison?" rechts":""}`,key:"page-"+id});
      b.setAttribute("aria-pressed", String(id===this.page)); tabs.append(b);
    }
    const pages = h("div","notebook-pages", ...sections.map(([id,,node])=>merkeStelle(h("section",`notebook-page seite-${id}${id===this.page?" current":""}${id===rechts&&!comparison?" rechts":""}`,node),"notiz-"+id)));
    if (comparison) pages.append(h("section",`notebook-comparison rechts${this.page==="befunde"?" current":""}`,comparison));
    return h("section","notebook",heading("Notizbuch"),tabs,pages);
  }
  /** What the keeper has seen so far, gathered: every sign and what it means, every ingredient and how it behaved alone.
   * Only bookkeeping of the facts (nothing the keeper has not observed), so the deduction stays theirs. */
  private overview(v: View) {
    const s = v.g.s, offen = raetsel(s);
    const raetselTeil = !offen.length && istNeu(s) ? [] : [h("h3", "", offen.length ? `Rätsel (${offen.length})` : "Rätsel"),
      offen.length ? h("ul", "overview-list raetsel", ...offen.slice(0, 6).map((r) => h("li", "", h("strong", "", r.titel), h("span", "small dim", ` · ${r.facts.length} ${r.facts.length === 1 ? "Befund" : "Befunde"}`),
        r.gemeinsam.length ? h("p", "small", `Gemeinsam ist ihnen: ${r.gemeinsam.join(", ")}`) : h("p", "small dim", r.facts.length > 1 ? "Nichts Auffälliges verbindet sie. Vielleicht steckt mehr als eine Ursache dahinter." : "Ein einzelner Befund. Wiederhol ihn und ändere dabei nur eine Sache."),
        button("Befunde zeigen", () => { this.nur = { titel: r.titel, ids: r.facts }; this.page = "befunde"; v.refresh(); }, { cls: "quiet small", key: "raetsel-" + r.key }))))
        : empty(s.facts.length ? "Alles bisher Gesehene passt zu dem, was du weißt." : "Noch nichts gesehen, also auch nichts Rätselhaftes.")];
    const signs = new Map<string, number>();
    for (const f of s.facts) if (f.obs.effectSign) signs.set(f.obs.effectSign, (signs.get(f.obs.effectSign) ?? 0) + 1);
    const signRows = [...signs].map(([sign, n]) => {
      const eff = s.world.effects.find((x) => x.signText === sign && s.knownEffects.includes(x.effect));
      return h("li", eff ? "known" : "", h("strong", "", `„${sign}“`), " · ", eff ? h("span", "success", EFFECTS[eff.effect].name) : h("span", "dim", (() => { const truth = s.world.effects.find((x) => x.signText === sign); const no = truth ? zeichenNicht(s, truth.effect) : []; return no.length ? `nicht: ${no.map((e) => EFFECTS[e].name).join(", ")}` : "Bedeutung noch unbekannt"; })()), h("span", "small dim", ` · ${n}× gesehen`));
    });
    const mats = [...new Set([...Object.keys(s.stock).filter((id) => (s.stock[id] ?? 0) > 0), ...s.facts.flatMap((f) => f.exp.steps.map((st) => st.material))])];
    const triesOf = (id: string) => s.facts.filter((f) => f.exp.steps.some((st) => st.material === id)).length;
    const nieGebraut = mats.filter((id) => !triesOf(id));
    const matRows = mats.filter((id) => triesOf(id)).sort((a, b) => triesOf(b) - triesOf(a)).map((id) => {
      const tries = s.facts.filter((f) => f.exp.steps.some((st) => st.material === id));
      const alone = [...tries].reverse().find((f) => f.exp.steps.length === 1 && f.exp.steps[0]!.process === "none" && !f.obs.backfire);
      return h("li", "", h("strong", "", matName(s, id)), h("span", "small dim", ` · in ${tries.length} ${tries.length === 1 ? "Versuch" : "Versuchen"}`),
        h("p", alone ? "" : "dim small", alone ? `Allein (${alone.exp.steps[0]!.dose} Löffel, ${PHASE_LABEL[alone.exp.cond.phase]}): ${describeObservation(alone.obs)}` : "Noch nie allein gebraut."));
    });
    return h("div", "overview", ...raetselTeil,
      h("h3", "", "Zeichen"), signRows.length ? h("ul", "overview-list", ...signRows) : empty("Noch kein Gebräu trug ein Zeichen."),
      h("h3", "", "Zutaten"), matRows.length ? h("ul", "overview-list", ...matRows) : null,
      nieGebraut.length ? h("p", "small dim", `Noch nie gebraut: ${nieGebraut.map((id) => matName(s, id)).join(", ")}. Eine Zutat allein zeigt am klarsten, was sie mitbringt.`) : matRows.length ? null : empty("Noch keine Zutaten."));
  }
  private facts(v: View) {
    const s = v.g.s;
    const unique = (values: Option[]): Option[] => [...new Map(values.map(x => [x[0],x])).values()];
    const opts = {
      material: unique(s.facts.flatMap(f => f.exp.steps.map(st => [st.material, matName(s,st.material)] as const))),
      vessel: unique(s.facts.map(f => [f.exp.vessel,vesselById(f.exp.vessel).name])),
      phase: phases,
      effect: unique(s.facts.map(f => [f.obs.effectSign ?? "none", effectText(s,f)])),
    };
    const filtered = [...s.facts].reverse().filter(f=>
      (!this.nur || this.nur.ids.includes(f.id)) &&
      (!this.filters.material || f.exp.steps.some(st=>st.material === this.filters.material)) &&
      (!this.filters.vessel || f.exp.vessel === this.filters.vessel) &&
      (!this.filters.phase || f.exp.cond.phase === this.filters.phase) &&
      (!this.filters.effect || (f.obs.effectSign ?? "none") === this.filters.effect));
    const filters = h("div","form-grid filters");
    for (const [key,label] of [["material","Zutat"],["vessel","Gefäß"],["phase","Tageszeit"],["effect","Wirkung / Zeichen"]] as const) {
      filters.append(field(label,select(label,"filter-"+key,[["","Alle"],...opts[key]],this.filters[key],value=>{this.filters[key]=value; v.refresh();})));
    }
    const list = h("div","fact-list");
    for (const f of filtered) {
      const selected = this.selected.includes(f.id);
      const b = button("",()=>{this.selected=selected?this.selected.filter(id=>id!==f.id):[...this.selected,f.id].slice(-2);v.refresh();},{cls:"fact "+(selected?"sel":""),key:"fact-"+f.id});
      b.setAttribute("aria-pressed",String(selected));
      // What went in, what came out; when and in what stands small below
      b.append(h("span","fact-top",h("strong","recipe",stepText(s,f)),h("span","small dim",`${selected?"✓ ":""}Versuch ${s.facts.indexOf(f)+1}`)),h("span","observation",describeObservation(f.obs)));
      const abw = abweichungen(s,f); if (abw.length) b.append(abweichungsListe(abw));
      const an = anomalie(s,f), kw = kompassWert(s,f.exp);
      if (an) b.append(h("span",an.wert===null?"small danger":"small success",an.text));
      else if (kw !== null) b.append(h("span","small dim",kompassText(kw)));
      b.append(h("span","fact-fuss",h("span","small dim",`Tag ${f.day}, ${PHASE_LABEL[f.exp.cond.phase]} · ${vesselById(f.exp.vessel).name}${f.exp.heat==="none"?"":` · ${HEAT_LABEL[f.exp.heat]}`}${f.exp.probe?" · Probe":""}`),sinne(f.obs.readings)));
      list.append(b);
    }
    const marked = s.facts.find(f=>f.id===this.selected.at(-1)), an = Object.values(this.filters).filter(Boolean).length;
    const rebrew = marked && this.onRebrew ? button(`Versuch ${s.facts.indexOf(marked)+1} auf die Werkbank legen`,()=>this.onRebrew!(marked),{cls:"quiet small",key:"rebrew",title:"Gleiche Zutaten, Mengen, Reihenfolge, Gefäß und Flamme. Brauen musst du an der Werkbank."}) : null;
    const leiste = s.facts.length > 1 ? h("div","fact-leiste",
      rebrew ?? h("span","small dim","Zwei antippen, um sie zu vergleichen."),
      s.facts.length >= FILTER_AB ? button(an?`Filter (${an})`:"Filter",()=>{this.filtern=!this.filtern;v.refresh();},{cls:"quiet small"+(this.filtern||an?" on":""),key:"filtern"}) : null) : rebrew;
    return h("div","page-inner", h("h3","","Befunde ("+s.facts.length+")"), leiste, this.filtern && s.facts.length >= FILTER_AB ? filters : null,
      this.nur || an ? row(h("span","small",this.nur ? `Nur: ${this.nur.titel}` : `${filtered.length} von ${s.facts.length}`),button("Alle zeigen",()=>{this.nur=null;this.filters={material:"",vessel:"",phase:"",effect:""};v.refresh();},{cls:"quiet small",key:"nur-weg"})) : null,
      filtered.length ? list : empty(s.facts.length ? "Kein Befund passt dazu." : "Noch keine Befunde. Brau etwas."));
  }
  compare(s: RunState, v?: View) {
    const [a,b] = this.selected.map(id => s.facts.find(f=>f.id===id));
    if (!a || !b) return null;
    const entries: [string,string,string][] = [
      ["Zutaten",stepText(s,a),stepText(s,b)],["Gefäß",vesselById(a.exp.vessel).name,vesselById(b.exp.vessel).name],
      ["Tageszeit",PHASE_LABEL[a.exp.cond.phase],PHASE_LABEL[b.exp.cond.phase]],["Flamme",HEAT_LABEL[a.exp.heat],HEAT_LABEL[b.exp.heat]],
      ["Probe",a.exp.probe?"Ja":"Nein",b.exp.probe?"Ja":"Nein"],
      ["Form",a.obs.form,b.obs.form],["Zeichen",a.obs.effectSign??"–",b.obs.effectSign??"–"],["Wetter",WEATHER_LABEL[a.exp.cond.weather],WEATHER_LABEL[b.exp.cond.weather]],["Mond",MOON_LABEL[a.exp.cond.moon],MOON_LABEL[b.exp.cond.moon]]
    ];
    const chs = new Set([...a.obs.readings,...b.obs.readings].map(r=>r.channel));
    for (const ch of chs) entries.push([CHANNEL_LABEL[ch], readingText(a.obs.readings.find(r=>r.channel===ch)),readingText(b.obs.readings.find(r=>r.channel===ch))]);
    const leer = ([,l,r]: [string,string,string]) => l === "–" && r === "–";
    entries.push(["Weitere Zeichen",a.obs.signs.join(" · ")||"–",b.obs.signs.join(" · ")||"–"],["Warnung",a.obs.warning??"–",b.obs.warning??"–"],["Rückschlag",a.obs.backfire??"–",b.obs.backfire??"–"]);
    const table=h("table","comparison",h("thead","",h("tr","",h("th","","Merkmal"),h("th","","Versuch "+(s.facts.indexOf(a)+1)),h("th","","Versuch "+(s.facts.indexOf(b)+1)))));
    table.append(h("tbody","",...entries.filter(e=>!leer(e)).sort((x,y)=>Number(y[1]!==y[2])-Number(x[1]!==x[2])).map(([label,left,right])=>{
      const ch=[...chs].find(c=>CHANNEL_LABEL[c]===label), ra=ch&&a.obs.readings.find(r=>r.channel===ch), rb=ch&&b.obs.readings.find(r=>r.channel===ch);
      const cell=(text:string,r?:Reading|"")=>h("td","",r&&!r.masked&&r.sign!==0&&r.bin!==0?sinnBild(r):null,text);
      return h("tr",left!==right?"different":"",h("th","",label),cell(left,ra),cell(right,rb));
    })));
    const ideas = v ? ideasFrom(a, b, s.theories, (t) => theoryStatus(s, { ...t, id: -1 } as Theory).status !== "widerlegt",
      (id) => (s.world.materials.find((m) => m.id === id)?.tags ?? []).filter((t) => LAW_TAGS.includes(t) && !HIDDEN_TAGS.includes(t))) : [];
    const ideaBox = ideas.length ? h("div","compare-ideas",h("p","small","Nur eins ist anders. Daraus ließe sich vermuten:"),
      ...ideas.map(t=>button(theorieText(s,t),()=>{addTheory(s,t);this.page="theorien";v!.changed("Als Theorie angepinnt. Unter Theorien siehst du, ob die Befunde sie stützen.","info");},{cls:"quiet small",key:"idea-"+JSON.stringify(t)}))) : null;
    return h("div","compare-wrap",h("div","compare-kopf",h("h3","","Vergleich"),button("Schließen",()=>{this.selected=[];v?.refresh();},{cls:"quiet small",key:"vergleich-zu"})),ideaBox,table);
  }

  private theories(v: View) {
    const s = v.g.s;
    // What can be done something with comes first, what is settled last
    const alle = s.theories.map(t => ({ t, r: theoryStatus(s,t) }));
    const rang = ({ r }: typeof alle[number]) => r.status === "bewiesen" ? (r.lawId && !s.codex.includes(r.lawId) ? 0 : 2) : r.status === "widerlegt" ? 3 : 1;
    const items = alle.sort((x,y) => rang(x) - rang(y) || y.t.id - x.t.id).map(({t,r}) => {
      const offen = t.kind !== "note" && (r.status === "ungeprüft" || r.status === "gestützt");
      const probe = this.proben.get(t.id), p = probe && probe.facts === s.facts.length ? probe : null;
      return card(h("span","stamp status-"+r.status, r.status),h("p","theory-text "+(r.status==="widerlegt"?"struck":""),theorieText(s,t)),
        r.killer !== undefined ? h("p","danger small","Widerlegt durch Versuch "+(s.facts.findIndex(f=>f.id===r.killer)+1)) : null,
        r.lawId && s.codex.includes(r.lawId) ? h("p","success small","Steht im Kodex.") : r.note ? h("p","dim small",r.note) : null,
        offen && p ? h("div","pruefversuch", p.p ? h("p","",versuchText(s,p.p.exp)) : h("p","dim","Mit dem, was du gerade hast, lässt sich das nicht entscheiden. Ein anderes Gefäß, eine neue Zutat oder ein anderes Wetter könnte helfen."),
          p.p?.riskant ? h("p","danger small","Vorsicht: Stimmt die Theorie, könnte das Gefäß platzen.") : null,
          p.p && this.onPlan ? button("Auf die Werkbank legen",()=>this.onPlan!(p.p!.exp),{cls:"quiet small",key:"plan-"+t.id}) : null) : null,
        row(r.status==="bewiesen" && r.lawId && !s.codex.includes(r.lawId) ? button("In den Kodex schreiben",()=>{const result=insKodex(s,t);if(result.ok)this.page="kodex";v.changed(result.text,result.ok?"win":"info");},{key:"codex-"+t.id,cls:"primary"}) : null,
          offen && !p ? button("Wie prüfe ich das?",()=>{this.proben.set(t.id,{facts:s.facts.length,p:pruefversuch(s,t)});v.refresh();},{key:"probe-"+t.id,cls:"quiet small",title:"Sucht einen Versuch, der wahr und falsch unterscheiden kann. Was dabei herauskommt, siehst du erst beim Brauen."}) : null,
          button("Streichen",()=>{if(removeTheory(s,t.id))v.changed("Theorie gestrichen.","info");},{key:"strike-"+t.id,cls:"quiet small",title:"Aus dem Notizbuch streichen (der Kodex bleibt)"})));
    });
    return h("div","page-inner",h("h3","","Theorien ("+s.theories.length+")"), this.builder(v), this.gesagt(v), ...items, !items.length?empty("Noch keine Theorien. Schreib eine Vermutung auf."):null);
  }
  /** Laws somebody has told: true, but the codex wants proof. One tap makes a theory of them. */
  private gesagt(v: View) {
    const s = v.g.s, da = gehoert(s);
    return da.length ? h("section","gehoert",h("h4","","Gehört, nicht bewiesen"),h("p","small dim","Wer dir das gesagt hat, hat nicht gelogen. In den Kodex kommt es erst, wenn deine Versuche es zeigen."),
      ...da.map(x=>card(h("p","theory-text",`„${x.text}“`),h("p","small dim",x.von+"."),
        x.idee?row(button("Als Theorie anpinnen",()=>{addTheory(s,x.idee!);v.changed("Als Theorie angepinnt. Frag dort, wie du sie prüfst.","info");},{cls:"quiet small",key:"gehoert-"+x.law})):null))) : null;
  }
  private builder(v: View) {
    const s=v.g.s, d=this.draft;
    // Laws a time of day can switch on and off (only those the keeper has in the codex)
    const stundengesetze: Option[] = s.world.laws.filter(l=>s.codex.includes(l.id)&&["opposition","threshold","resonance"].includes(l.template)).map(l=>[l.id,gesetzZitat(s.world,l.id)]);
    const kinds: Option[] = [
      ["prop","Eine Zutat hat eine Eigenschaft"],["opposition","Zwei Sinne löschen sich"],["gate","Ein Sinn wirkt nur zu einer Tageszeit"],
      ["shift","Bei einer Tageszeit kommt etwas hinzu"],["threshold","Viel von einem Sinn verändert einen anderen"],
      ["vessel","Ein Gefäß verändert einen Sinn"],["catalyst","Ein Merkmal verstärkt einen Sinn"],
      ...GESETZFORMEN.filter(f=>f.ring<=s.ring&&(f.id!=="gesetzstunde"||stundengesetze.length)).map(f=>[f.id,f.name] as const),
      ["note","Freie Notiz"]
    ];
    const chs=channelOptions(s), mats=s.world.materials.filter(m=>m.ring<=s.ring).map(m=>[m.id,m.name] as const);
    // Nur sichtbare Kanäle/Texte, keine Weltgesetze als Vorschlag.
    const pick=(key:string,label:string,opts:readonly Option[])=>{
      if(!opts.some(([id])=>id===d[key])) d[key]=opts[0]?.[0]??"";
      return select(label,"th-"+key,opts,d[key]??"",value=>{d[key]=value;v.refresh();});
    };
    const ch=()=>pick("channel","Sinn",chs);
    const ch2=()=>pick("channel2","Zweiter Sinn",chs);
    const sign=(key:string,channelKey:string,zero=false)=>{
      const words=CHANNEL_WORDS[d[channelKey] as Channel];
      const opts:Option[]=[["1",words?.posWord??"positiv"],["-1",words?.negWord??"negativ"]];
      if(zero) opts.push(["0","keine Wirkung"]);
      return pick(key,"Richtung",opts);
    };
    const ph=()=>pick("phase","Tageszeit",phases);
    const sentence=h("div","sentence");
    const form = gesetzform(d.kind ?? "");
    /** One blank of a law form as a picker. Blanks keep their own draft slot per form and key. */
    const luecke=(key:string,l:Luecke)=>{
      const k=`${form!.id}-${key}`;
      switch(l.art){
        case "sinn": return pick(k,l.label,chs);
        case "richtung": return sign(k,`${form!.id}-${l.von}`);
        case "stunde": return pick(k,l.label,phases);
        case "wetter": return pick(k,l.label,Object.entries(WEATHER_LABEL).filter(([w])=>w!=="clear"));
        case "mond": return pick(k,l.label,Object.entries(MOON_LABEL));
        case "gefaess": return pick(k,l.label,vesselOptions(s));
        case "zubereitung": return pick(k,l.label,PROCESSES_BY_RING[Math.min(s.ring,PROCESSES_BY_RING.length-1)]!.filter(p=>p!=="none").map(p=>[p,PROCESS_LABEL[p]]));
        case "merkmal": return pick(k,l.label,LAW_TAGS.map(t=>[t,TAG_LABEL[t]]));
        case "flamme": return pick(k,l.label,[["low","der kleinen Flamme"],["high","der großen Flamme"]]);
        case "gesetz": return pick(k,l.label,stundengesetze);
        default: return pick(k,l.label,l.werte??[]);
      }
    };
    if(form) sentence.append(...form.satz.map(x=>x.startsWith("@")?luecke(x.slice(1),form.luecken[x.slice(1)]!):x));
    else switch(d.kind) {
      case "prop": sentence.append(pick("material","Zutat",mats)," macht ",ch()," ",sign("sign","channel",true),"."); break;
      case "opposition": sentence.append(ch()," und ",ch2()," löschen einander aus."); break;
      case "gate": sentence.append("Nur bei ",ph()," wirkt ",ch(),"."); break;
      case "shift": sentence.append("Bei ",ph()," kommt ",ch()," ",sign("sign","channel")," hinzu.");break;
      case "threshold": sentence.append("Viel ",ch()," ",sign("sign","channel")," bringt ",ch2()," ",sign("sign2","channel2")," mit sich.");break;
      case "vessel": sentence.append("Im Gefäß ",pick("vessel","Gefäß",vesselOptions(s))," wird ",ch()," ",pick("mode","Veränderung",[["stronger","stärker"],["silent","still"]]),".");break;
      case "catalyst": sentence.append("Ein wenig ",pick("tag","Merkmal",LAW_TAGS.map(t=>[t,TAG_LABEL[t]]))," verdoppelt ",ch(),".");break;
      case "note": {const input=h("textarea");input.value=d.text??"";input.rows=3;input.placeholder="Was ist dir aufgefallen?";input.setAttribute("aria-label","Freie Notiz");input.dataset.control="th-text";input.addEventListener("input",()=>{d.text=input.value;});sentence.append(input);break;}
    }
    const pin=()=>{
      const c=d.channel as Channel,b=d.channel2 as Channel,sign=Number(d.sign) as -1|0|1;
      let t: TheoryInput | null=null;
      if(form){
        const slots=Object.fromEntries(Object.keys(form.luecken).map(k=>[k,d[`${form.id}-${k}`]??""]));
        if(ausgefuellt(form,slots))t={kind:"gesetz",form:form.id,slots};
      } else switch(d.kind){
        case "prop": if (d.material && c) t={kind:"prop",material:d.material,channel:c,sign};break;
        case "opposition":if(c&&b&&c!==b)t={kind:"opposition",a:c,b};break;
        case "gate": if(c)t={kind:"gate",channel:c,phase:d.phase as Phase};break;
        case "shift": if(c)t={kind:"shift",channel:c,phase:d.phase as Phase,sign:sign===-1?-1:1};break;
        case "threshold":if(c&&b&&c!==b)t={kind:"threshold",channel:c,target:b,sign:sign===-1?-1:1,tsign:Number(d.sign2)===-1?-1:1};break;
        case "vessel":if(c&&d.vessel)t={kind:"vessel",channel:c,vessel:d.vessel,mode:d.mode as "stronger"|"silent"};break;
        case "catalyst":if(c&&d.tag)t={kind:"catalyst",channel:c,tag:d.tag};break;
        case "note":if(d.text?.trim())t={kind:"note",text:d.text.trim()};break;
      }
      if(!t){v.notify("Die Theorie ergibt so keinen Sinn.","danger");return;}
      if(t.kind!=="note"&&angepinnt(s.theories,t as TheoryIdea)){v.notify("Diese Theorie steht schon da.","info");return;}
      addTheory(s,t); d.text="";v.changed();
    };
    return h("div","theory-builder",field("Neue Theorie",pick("kind","Satzbau",kinds)),sentence,button("Anpinnen",pin,{cls:"primary",key:"pin"}));
  }
  private codex(s: RunState) {
    const ringe = [0,1,2,3].filter(r => r <= s.ring && gesetzeImRing(s,r).length);
    const gesetze = s.codex.map(id=>s.world.laws.find(l=>l.id===id)).filter(l=>l!==undefined);
    // The names of the hidden forces: a law in the codex uses them, so say which sense shows which
    const achsen = new Set(gesetze.flatMap(l=>["axis","a","b","from","to","target"].map(k=>l.params[k]).filter((x): x is number=>typeof x==="number"&&x>=0)));
    return h("div","page-inner",h("h3","","Kodex ("+s.codex.length+")"),
      ...ringe.map(r => {
        const da = gesetzeImRing(s,r), hab = gesetze.filter(l=>l.ring===r);
        const marken = h("span","gesetz-marken",...da.map((_,i)=>h("i",i<hab.length?"voll":"")));
        return h("section","kodex-ring"+(hab.length===da.length?" ganz":""),h("h4","",`Ring ${r}: ${hab.length} von ${da.length} Gesetzen`),marken,
          ...hab.map(l=>h("article","law",h("p","",gesetzText(l,s.world)))));
      }),
      achsen.size ? h("h4","","Die Namen dahinter") : null,
      achsen.size ? h("ul","overview-list",...[...achsen].map(i=>s.world.axes[i]!).filter(a=>a.channel).map(a=>h("li","",h("strong","",a.poles[1]),` ist ${CHANNEL_WORDS[a.channel!].posWord}, `,h("strong","",a.poles[0]),` ist ${CHANNEL_WORDS[a.channel!].negWord} `,h("span","small dim",`(${CHANNEL_LABEL[a.channel!]})`)))) : null,
      s.codex.length?null:empty("Noch kein Gesetz bewiesen. Schreib eine Theorie auf und beweise sie mit Versuchen."));
  }
}
export type { Theory };
