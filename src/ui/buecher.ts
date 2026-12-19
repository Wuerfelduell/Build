import { CHANNEL_LABEL, CHANNEL_WORDS, TUNING, VESSELS } from "../magic/index.ts";
import { BALANCE } from "../game/balance.ts";
import { GK_POOL } from "../game/knowledge-general.ts";
import { INSTRUMENT_FOR, askMore, askState, buyInstrument, buyVessel, day, deliver, gather, harvest, lampTest, lightLamp, matName, plant, villagerOf, type ActiveRequest } from "../game/run.ts";
import { button, card, details, empty, field, h, heading, row, select } from "./dom.ts";
import { icon, art } from "./icons.ts";
import { channels, potionOptions, potionReading, vesselOptions, type View } from "./views.ts";

export class Books {
  private choices = new Map<string,string>();
  private selection(key:string,label:string,opts:readonly (readonly [string,string])[],refresh?:()=>void) {
    const sel=select(label,key,opts,this.choices.get(key)??"",value=>{this.choices.set(key,value);refresh?.();});
    this.choices.set(key,sel.value);
    return sel;
  }
  requests(v: View) {
    const {g}=v,s=g.s,c=g.c;
    const requestCard=(ar:ActiveRequest,active:boolean)=>{
      const person=villagerOf(c,ar.villager),req=c.requests.find(r=>r.id===ar.request);
      const left=ar.deadline===null?null:ar.deadline-day(s), status={open:"Offen",done:"Erledigt",failed:"Gescheitert",expired:"Verfallen"}[ar.status];
      const sign=active ? icon("hand") : art(ar.status==="done"?"req:done":"req:failed","hand");
      const node=card(h("div","person-head",sign,h("div","",h("h3","",person?.name??"Unbekannt"),h("span","dim",person?.trade??"")),h("span",left!==null&&left<=1&&active?"danger small":"small dim",active ? left===null?"Ohne Frist":left<=0?"Frist: heute Nacht":`Noch ${left} ${left===1?"Tag":"Tage"}`:status)),
        h("p","symptom",ar.symptom),h("div","speech",...ar.lines.map(line=>h("blockquote","","„"+line+"“"))));
      if(active){
        const choice=this.selection("delivery-"+ar.id,"Fläschchen für "+(person?.name??"Anliegen"),potionOptions(s));
        node.append(row((()=>{const st=askState(s,c,ar);return button(st==="empty"?"Weiß nichts Neues":st==="tired"?"Morgen wieder fragen":"Nachfragen",()=>{const r=askMore(s,c,ar);v.changed(r.ok?undefined:r.text,r.ok?undefined:"info");},{disabled:st!=="new",key:"ask-"+ar.id});})(),req?.journey?button(ar.journeyDone?"Weg gegangen":"Aufbrechen "+req.journey.nameTo,()=>{v.close();g.onJourney(ar.id);g.save();},{disabled:!!ar.journeyDone,key:"journey-"+ar.id}):null),
          h("div","form-grid",field("Fläschchen",choice),button("Übergeben",()=>{const r=deliver(s,c,ar.id,Number(choice.value));v.changed(r.text,r.ok?"win":"danger");},{disabled:!s.potions.length,cls:"primary",key:"deliver-"+ar.id})));
      }
      return node;
    };
    const open=s.requests.filter(r=>r.status==="open");
    const root=h("section","requests",heading("Anliegen"),...open.map(ar=>requestCard(ar,true)),open.length?null:empty("Gerade bittet dich niemand um etwas. Morgen früh kommt wer."));
    for(const [status,label] of [["done","Erledigt"],["failed","Gescheitert"],["expired","Verfallen"]] as const){
      const list=s.requests.filter(r=>r.status===status).reverse();
      const archive=details(`${label} (${list.length})`,list.length?list.map(ar=>requestCard(ar,false)):[empty("Noch nichts.")]); archive.dataset.control="archive-"+status;
      root.append(archive);
    }
    return root;
  }
  stores(v:View) {
    const {g}=v,s=g.s, outside=g.where!=="werkstatt";
    const stock=h("div","stock-list",...Object.entries(s.stock).filter(([,n])=>n>0).map(([m,n])=>h("span","chip",art("mat:"+m,"flask"),matName(s,m)+" ×"+n)));
    const sources=Object.entries(s.sources).map(([m,n])=>card(h("div","item-head",art("mat:"+m,"flask"),h("div","",h("strong","",matName(s,m)),h("span","dim small",n+" bereit"))),button("Sammeln",()=>{if(g.where==="werkstatt")return;const count=gather(s,m);v.changed(count?`${count}× ${matName(s,m)} gesammelt.`:"Hier ist nichts mehr.");},{disabled:!outside||!n,key:"gather-"+m})));
    const plants=s.world.materials.filter(m=>m.plant&&(s.stock[m.id]??0)>0).map(m=>[m.id,m.name] as const);
    const beds=s.beds.map((b,i)=>{
      const plantIcon=b.material ? art("mat:"+b.material,"sprout") : icon("sprout");
      const node=card(h("div","item-head",plantIcon,h("strong","","Beet "+(i+1))));
      if(b.material){
        const left=Math.max(0,BALANCE.growDays-(day(s)-b.planted));
        node.append(h("p","",matName(s,b.material)),left?h("p","dim",`Wächst · noch ${left} ${left===1?"Tag":"Tage"}`):h("p","success","Reif"),
          button("Ernten",()=>{const n=harvest(s,i);v.changed(n?`${n} geerntet.`:"Noch nicht reif.");},{disabled:!!left,key:"harvest-"+i}));
      }else{
        const sel=this.selection("bed-"+i,"Saatgut für Beet "+(i+1),plants);
        node.append(h("p","dim","Das Beet liegt leer."),field("Saatgut",sel),button("Pflanzen",()=>{const ok=plant(s,i,sel.value);v.changed(ok?"Gesät.":"Das lässt sich nicht säen.",ok?"info":"danger");},{disabled:!plants.length,key:"plant-"+i}));
      }return node;
    });
    const buy=(name:string,description:string,price:number,owned:boolean,action:()=>void,key:string,pic:Element)=>card(h("div","item-head",pic,h("div","",h("strong","",name),h("span","dim",owned?"✓ Gekauft":price+" Münzen"))),h("p","small dim",description),!owned?button("Kaufen",action,{disabled:s.coins<price,key}):null);
    const instruments=channels(s).map(ch=>buy(INSTRUMENT_FOR[ch].name,"Zeigt "+CHANNEL_LABEL[ch]+" genau.",INSTRUMENT_FOR[ch].price,s.instruments.includes(ch),()=>{if(buyInstrument(s,ch))v.changed("Neues Instrument: "+INSTRUMENT_FOR[ch].name+".","win");},"instrument-"+ch,art("ins:"+ch,"eye")));
    const vessels=VESSELS.filter(x=>x.ring<=s.ring&&s.world.vessels.includes(x.id)).map(x=>buy(x.name,"Gefäß für die Werkbank",x.price,s.vessels.includes(x.id),()=>{if(buyVessel(s,x.id))v.changed("Neues Gefäß: "+x.name+".","win");},"buy-"+x.id,art("ves:"+x.id,"flask")));
    return h("section","stores",heading("Vorrat & Garten"),h("h3","","Vorrat"),stock.childNodes.length?stock:empty("Der Vorrat ist leer."),h("h3","","Wegrand und Brunnen"),outside?null:h("p","notice","Sammeln geht nur draußen im Dorf."),h("div","item-grid",...sources),h("h3","","Beete"),h("div","item-grid beds",...beds),h("h3","","Krämer · "+s.coins+" Münzen"),h("h4","","Instrumente"),h("div","item-grid",...instruments),h("h4","","Gefäße"),h("div","item-grid",...vessels));
  }
  lamps(v:View) {
    const s=v.g.s;
    const front=(s.world.fog.fronts[s.ring]??[]).flatMap((n,i)=>{
      if(!n)return [];
      const axis=s.world.axes[i],ch=axis?.channel;
      if(!ch||axis.hidden)return [h("li","dim","Etwas, das du nicht wahrnehmen kannst.")];
      const words=CHANNEL_WORDS[ch],strong=Math.abs(n)>TUNING.faintMax;
      return [h("li","",h("strong","",CHANNEL_LABEL[ch]+": "),`${strong?"stark":"schwach"} · ${n>0?words.posWord:words.negWord}${s.instruments.includes(ch)?` (${n>0?"+":""}${n})`:""}`)];
    });
    const count=BALANCE.lampsToOpenRing;
    const working=s.lamps.filter(l=>l.lastNight===true).length;
    const lamps=[...s.lamps].sort((a,b)=>Number(b.lastNight===true)-Number(a.lastNight===true));
    const progress=h("div","lamp-progress",...Array.from({length:count},(_,i)=>{
      const lamp=lamps[i];
      const burning=lamp && lamp.nightsLeft>0 && lamp.lastNight!==false;
      const slot=h("span",burning ? lamp.lastNight===true?"lit":"kindled" : "unlit",icon("lantern"));
      slot.title=!lamp?"Nicht entzündet":lamp.lastNight===true?"Hielt letzte Nacht":lamp.lastNight===false?"Flackerte letzte Nacht":"Noch nicht erprobt";
      return slot;
    }));
    progress.setAttribute("role","img");
    progress.setAttribute("aria-label",`${lamps.length} entzündet, ${working} hielten letzte Nacht. Ziel: ${count}`);
    const fuel=this.selection("lamp-fuel","Brennstoff",potionOptions(s),v.refresh);
    const frame=this.selection("lamp-frame","Rahmen",vesselOptions(s),v.refresh);
    const potion=s.potions.find(p=>String(p.id)===fuel.value);
    const frameName=(id:string)=>VESSELS.find(x=>x.id===id)?.name??id;
    const frameLine=(id:string)=>h("div","item-head",art("ves:"+id,"flask"),h("strong","",frameName(id)+" als Rahmen"));
    const filling=(name:string)=>h("p","lamp-detail",icon("flask"),name);
    const burned=s.lampNights.filter(n=>n.burnedOut).slice(-5).reverse();
    return h("section","lamps",heading("Nebellaternen"),card(h("h3","","Der Nebel an diesem Ring"),front.length?h("ul","front",...front):empty("Still.")),
      card(progress,h("p","","3 brennende Laternen öffnen den nächsten Ring."),h("p","small dim",`${lamps.length} entzündet · ${working} hielten letzte Nacht. Sie müssen in derselben Nacht halten.`)),
      h("h3","","Brennende Laternen"),
      ...s.lamps.map(l=>card(frameLine(l.frame),filling(l.fuel.name+" · "+potionReading(s,l.fuel)),
        h("p","dim",`Ring ${l.ring} · noch ${l.nightsLeft} ${l.nightsLeft===1?"Nacht":"Nächte"}`),
        h("p",l.lastNight===true?"success":l.lastNight===false?"danger":"dim","Letzte Nacht: "+(l.lastNight===null?"noch nicht erprobt":l.lastNight?"hielt":"flackerte")))),
      s.lamps.length?null:empty("Keine Laterne brennt."),
      burned.length?h("h3","","Heruntergebrannt"):null,
      ...burned.map(n=>card(frameLine(n.frame),filling(n.fuelName),
        h("p",n.held?"success":"danger",`Letzte Nacht (Tag ${n.day}): ${n.held?"hielt":"flackerte"}, dann erloschen.`))),
      card(h("h3","","Laterne anzünden"),
        h("div","lamp-choice",icon("flask"),field("Fläschchen",fuel)),
        h("div","lamp-choice",art("ves:"+frame.value,"flask"),field("Rahmen",frame)),
      potion&&frame.value?h("p","notice",lampTest(s,potion,frame.value)?"Es könnte halten.":"Es wird nicht halten."):empty("Du brauchst Brennstoff."),button("Anzünden",()=>{const r=lightLamp(s,Number(fuel.value),frame.value);v.changed(r.text,r.ok?"win":"fog");},{disabled:!potion||!frame.value,cls:"primary",key:"light"})));
  }
  textbook(v:View) {
    const {g}=v;
    const names:Record<string,string>={quest:"Anliegen",lamp:"Laterne",codex:"Kodex",ring:"Ring",fight:"Kampf",journey:"Weg"};
    return h("section","textbook",heading("Lehrbuch","Was in jeder Welt gilt. Es bleibt, wenn alles andere vergessen ist."),h("p","dim",`${GK_POOL.filter(x=>g.known.includes(x.id)).length} von ${GK_POOL.length} Seiten beschrieben`),h("div","lehr-pages",...GK_POOL.map((e,i)=>{
      const known=g.known.includes(e.id);
      return h("article","lehr-page "+(known?"written":"locked"),h("span","small dim",`Seite ${i+1}`),known?h("p","",e.text):h("div","locked-message",icon("lock"),h("span","","Verschlossene Seite"),h("span","small dim",[...new Set(e.from.map(x=>names[x.split(":")[0]!]??"") )].join(" · "))));
    })),h("p","dim small","Saat: "+g.s.seed),button("Neue Welt",()=>{if(confirm("Diese Welt aufgeben und eine neue beginnen? Das Lehrbuch bleibt.")){v.close();g.newRun();}},{key:"newrun"}));
  }
  log(v:View) {
    const groups=new Map<number,typeof v.g.s.log>();
    for(const e of [...v.g.s.log].reverse()){const list=groups.get(e.day)??[];list.push(e);groups.set(e.day,list);}
    return h("section","log",heading("Protokoll"),...Array.from(groups,([d,items])=>h("section","log-day",h("h3","","Tag "+d),...items.map(l=>h("div","log-line "+l.kind,h("time","",l.time),h("span","",l.text))))),groups.size?null:empty("Noch nichts geschehen."));
  }
}
