import { zeichenNicht } from "../game/einstieg.ts";
import { anomalie, kompassText, kompassWert } from "../game/nebel.ts";
import { CHANNEL_LABEL, CHANNEL_WORDS, EFFECTS, HEAT_LABEL, MOON_LABEL, PHASE_LABEL, PROCESS_LABEL, TAG_LABEL, WEATHER_LABEL, describeLaw, describeObservation, vesselById, type Channel, type Phase, type Reading } from "../magic/index.ts";
import { LAW_TAGS } from "../magic/grammar/tags.ts";
import { describeTheory, ideasFrom, type Fact, type Theory } from "../game/knowledge.ts";
import { addTheory, matName, theoryStatus, writeCodex, type RunState, type TheoryInput, removeTheory } from "../game/run.ts";
import { button, card, empty, field, h, heading, row, select, type Option } from "./dom.ts";
import { channelOptions, vesselOptions, type View } from "./views.ts";

const phases: Option[] = Object.entries(PHASE_LABEL);
const stepText = (s: RunState, f: Fact) => f.exp.steps.map(st => `${st.dose}× ${matName(s,st.material)} (${PROCESS_LABEL[st.process]})`).join(" → ");
const readingText = (r?: Reading) => !r ? "nicht erfasst" : r.masked ? "überdeckt" : r.exact !== undefined ? String(r.exact) : r.bin === 0 ? "still" : `${r.bin === 1 ? "schwach" : "stark"} ${r.sign > 0 ? CHANNEL_WORDS[r.channel].posWord : CHANNEL_WORDS[r.channel].negWord}`;
/** Sense marks (Codex order 12): one small picture per sense that answered, so a finding can be read at a glance. */
const sinnBild = (r: Reading) => { const img = document.createElement("img"); img.className = "sinn" + (r.bin === 2 ? " stark" : ""); img.src = `${import.meta.env.BASE_URL}art/notizbuch/sinn_${r.channel}_${r.sign > 0 ? "pos" : "neg"}.png`; img.alt = ""; img.title = `${CHANNEL_LABEL[r.channel]}: ${readingText(r)}`; return img; };
const sinne = (rs: readonly Reading[]) => { const laut = rs.filter(r => !r.masked && r.sign !== 0 && r.bin !== 0); return laut.length ? h("span", "sinne", ...laut.map(sinnBild)) : null; };
const effectText = (s: RunState, f: Fact) => {
  const sign = f.obs.effectSign;
  if (!sign) return "träge";
  const known = s.world.effects.find(x => x.signText === sign && s.knownEffects.includes(x.effect));
  return f.obs.effectName ?? (known ? EFFECTS[known.effect].name : sign);
};

export class Notebook {
  private selected: number[] = [];
  /** Set by the app: lays a fact's recipe onto the bench (same ingredients, doses, order, vessel, flame). */
  onRebrew: ((f: Fact) => void) | null = null;
  private page = "befunde";
  private filters = { material: "", vessel: "", phase: "", effect: "" };
  private draft: Record<string,string> = {kind: "prop", sign: "1", sign2: "1", mode: "stronger", phase: "dawn"};
  render(v: View) {
    const s = v.g.s;
    const sections = [
      ["befunde","Befunde", this.facts(v)],
      ["uebersicht","Übersicht",this.overview(s)],
      ["theorien","Theorien",this.theories(v)],
      ["kodex","Kodex",this.codex(s)]
    ] as const;
    const tabs = h("nav","subtabs");
    tabs.setAttribute("aria-label","Notizbuchseiten");
    for (const [id,label] of sections) {
      const b = button(label, () => {this.page=id; v.refresh();}, {cls:id===this.page?"on":"",key:"page-"+id});
      b.setAttribute("aria-pressed", String(id===this.page)); tabs.append(b);
    }
    const pages = h("div","notebook-pages", ...sections.map(([id,,node])=>h("section","notebook-page "+(id===this.page?"current":""),node)));
    const comparison=this.compare(s,v);
    return h("section","notebook",heading("Notizbuch"),tabs,comparison?h("section","notebook-comparison "+(this.page==="befunde"?"current":""),comparison):null,pages);
  }
  /** What the keeper has seen so far, gathered: every sign and what it means, every ingredient and how it behaved alone.
   * Only bookkeeping of the facts (nothing the keeper has not observed), so the deduction stays theirs. */
  private overview(s: RunState) {
    const signs = new Map<string, number>();
    for (const f of s.facts) if (f.obs.effectSign) signs.set(f.obs.effectSign, (signs.get(f.obs.effectSign) ?? 0) + 1);
    const signRows = [...signs].map(([sign, n]) => {
      const eff = s.world.effects.find((x) => x.signText === sign && s.knownEffects.includes(x.effect));
      return h("li", eff ? "known" : "", h("strong", "", `„${sign}“`), " · ", eff ? h("span", "success", EFFECTS[eff.effect].name) : h("span", "dim", (() => { const truth = s.world.effects.find((x) => x.signText === sign); const no = truth ? zeichenNicht(s, truth.effect) : []; return no.length ? `nicht: ${no.map((e) => EFFECTS[e].name).join(", ")}` : "Bedeutung noch unbekannt"; })()), h("span", "small dim", ` · ${n}× gesehen`));
    });
    const mats = [...new Set([...Object.keys(s.stock).filter((id) => (s.stock[id] ?? 0) > 0), ...s.facts.flatMap((f) => f.exp.steps.map((st) => st.material))])];
    const triesOf = (id: string) => s.facts.filter((f) => f.exp.steps.some((st) => st.material === id)).length;
    const matRows = mats.sort((a, b) => triesOf(b) - triesOf(a)).map((id) => {
      const tries = s.facts.filter((f) => f.exp.steps.some((st) => st.material === id));
      const alone = [...tries].reverse().find((f) => f.exp.steps.length === 1 && f.exp.steps[0]!.process === "none" && !f.obs.backfire);
      return h("li", "", h("strong", "", matName(s, id)), h("span", "small dim", ` · in ${tries.length} ${tries.length === 1 ? "Versuch" : "Versuchen"}`),
        h("p", alone ? "" : "dim small", alone ? `Allein (${alone.exp.steps[0]!.dose} Löffel, ${PHASE_LABEL[alone.exp.cond.phase]}): ${describeObservation(alone.obs)}` : "Noch nie allein gebraut. Ein Versuch mit nur dieser Zutat zeigt, was sie selbst mitbringt."));
    });
    return h("div", "overview",
      h("h3", "", "Zeichen"), signRows.length ? h("ul", "overview-list", ...signRows) : empty("Noch kein Gebräu trug ein Zeichen."),
      h("h3", "", "Zutaten"), matRows.length ? h("ul", "overview-list", ...matRows) : empty("Noch keine Zutaten."));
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
      b.append(h("span","fact-top",h("strong","","Versuch "+(s.facts.indexOf(f)+1)),h("span","small dim", selected ? "✓ Markiert" : "Vergleichen")),h("span","small dim",`Tag ${f.day} · ${PHASE_LABEL[f.exp.cond.phase]} · ${vesselById(f.exp.vessel).name}${f.exp.probe?" · Probe":""} · ${HEAT_LABEL[f.exp.heat]}`),h("span","recipe",stepText(s,f)),h("span","observation",describeObservation(f.obs)));
      const sn = sinne(f.obs.readings); if (sn) b.append(sn);
      const an = anomalie(s,f), kw = kompassWert(s,f.exp);
      if (an) b.append(h("span",an.wert===null?"small danger":"small success",an.text));
      else if (kw !== null) b.append(h("span","small dim",kompassText(kw)));
      list.append(b);
    }
    const marked = s.facts.find(f=>f.id===this.selected.at(-1));
    const rebrew = marked && this.onRebrew ? row(button(`Versuch ${s.facts.indexOf(marked)+1} auf die Werkbank legen`,()=>this.onRebrew!(marked),{cls:"quiet small",key:"rebrew",title:"Gleiche Zutaten, Mengen, Reihenfolge, Gefäß und Flamme. Brauen musst du an der Werkbank."})) : null;
    return h("div","page-inner", h("h3","","Befunde ("+s.facts.length+")"), s.facts.length ? filters : null, s.facts.length ? h("p","small dim",`Zwei Befunde markieren · ${this.selected.length}/2`) : null, rebrew,
      filtered.length ? list : empty(s.facts.length ? "Kein Befund passt zu diesen Filtern." : "Noch keine Befunde. Brau etwas."));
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
    entries.push(["Weitere Zeichen",a.obs.signs.join(" · ")||"–",b.obs.signs.join(" · ")||"–"],["Warnung",a.obs.warning??"–",b.obs.warning??"–"],["Rückschlag",a.obs.backfire??"–",b.obs.backfire??"–"]);
    const table=h("table","comparison",h("caption","","Vergleich"),h("thead","",h("tr","",h("th","","Merkmal"),h("th","","Versuch "+(s.facts.indexOf(a)+1)),h("th","","Versuch "+(s.facts.indexOf(b)+1)))));
    table.append(h("tbody","",...entries.map(([label,left,right])=>{
      const ch=[...chs].find(c=>CHANNEL_LABEL[c]===label), ra=ch&&a.obs.readings.find(r=>r.channel===ch), rb=ch&&b.obs.readings.find(r=>r.channel===ch);
      const cell=(text:string,r?:Reading|"")=>h("td","",r&&!r.masked&&r.sign!==0&&r.bin!==0?sinnBild(r):null,text);
      return h("tr",left!==right?"different":"",h("th","",label),cell(left,ra),cell(right,rb));
    })));
    const ideas = v ? ideasFrom(a, b, s.theories, (t) => theoryStatus(s, { ...t, id: -1 } as Theory).status !== "widerlegt") : [];
    const ideaBox = ideas.length ? h("div","compare-ideas",h("p","small","Nur eins ist anders. Daraus ließe sich vermuten:"),
      ...ideas.map(t=>button(describeTheory(t as Theory,s.world,ch=>CHANNEL_LABEL[ch],id=>matName(s,id)),()=>{addTheory(s,t);this.page="theorien";v!.changed("Als Theorie angepinnt. Unter Theorien siehst du, ob die Befunde sie stützen.","info");},{cls:"quiet small",key:"idea-"+JSON.stringify(t)}))) : null;
    return h("div","compare-wrap",table,h("p","small dim","Gold hinterlegt: unterschiedlich."),ideaBox);
  }

  private theories(v: View) {
    const s = v.g.s;
    const items = s.theories.map(t=>{
      const r=theoryStatus(s,t);
      return card(h("span","stamp status-"+r.status, r.status),h("p","theory-text "+(r.status==="widerlegt"?"struck":""),describeTheory(t,s.world,ch=>CHANNEL_LABEL[ch],id=>matName(s,id))),
        r.killer !== undefined ? h("p","danger small","Widerlegt durch Befund #"+r.killer) : null,
        r.note ? h("p","dim small",r.note) : null,
        r.status==="bewiesen" && r.lawId && !s.codex.includes(r.lawId) ? button("In den Kodex schreiben",()=>{const result=writeCodex(s,t);v.changed(result.text,result.ok?"win":"info");},{key:"codex-"+t.id,cls:"primary"}) : null,
        button("Streichen",()=>{if(removeTheory(s,t.id))v.changed("Theorie gestrichen.","info");},{key:"strike-"+t.id,cls:"quiet small",title:"Aus dem Notizbuch streichen (der Kodex bleibt)"}));
    });
    return h("div","page-inner",h("h3","","Theorien ("+s.theories.length+")"), ...items, !items.length?empty("Noch keine Theorien. Schreib eine Vermutung auf."):null,this.builder(v));
  }
  private builder(v: View) {
    const s=v.g.s, d=this.draft;
    const kinds: Option[] = [
      ["prop","Eine Zutat hat eine Eigenschaft"],["opposition","Zwei Sinne löschen sich"],["gate","Ein Sinn wirkt nur zu einer Tageszeit"],
      ["shift","Bei einer Tageszeit kommt etwas hinzu"],["threshold","Viel von einem Sinn verändert einen anderen"],
      ["vessel","Ein Gefäß verändert einen Sinn"],["catalyst","Ein Merkmal verstärkt einen Sinn"],["note","Freie Notiz"]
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
    switch(d.kind) {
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
      switch(d.kind){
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
      addTheory(s,t); d.text="";v.changed();
    };
    return h("div","theory-builder",h("h4","","Neue Theorie"),field("Satzbau",pick("kind","Satzbau",kinds)),sentence,button("Anpinnen",pin,{cls:"primary",key:"pin"}));
  }
  private codex(s: RunState) {
    return h("div","page-inner",h("h3","","Kodex ("+s.codex.length+")"), ...s.codex.map(id=>s.world.laws.find(l=>l.id===id)).filter(l=>l!==undefined).map(l=>h("article","law",h("span","stamp status-bewiesen","Bewiesen"),h("p","",describeLaw(l,s.world)))),s.codex.length?null:empty("Noch kein Gesetz bewiesen."));
  }
}
export type { Theory };
