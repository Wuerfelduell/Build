import { zettelAktiv, zettelHinweis } from "../game/einstieg.ts";
import { fundstueckListe } from "./begegnung.ts";
import { CHANNEL_LABEL, CHANNEL_WORDS, EFFECTS, MOON_LABEL, POTENCY_LABEL, PROCESS_LABEL, TUNING, VESSELS, WEATHER_LABEL, type EffectId } from "../magic/index.ts";
import { station, type StationId } from "../game/stationen.ts";
import { moonOf } from "../game/clock.ts";
import { processMaterial, unkey } from "../game/verarbeiten.ts";
import { BALANCE } from "../game/balance.ts";
import { GK_POOL } from "../game/knowledge-general.ts";
import { AUSBAU, gatherMinutesOf, hatAusbau, kaufeAusbau, priceOf } from "../game/ausbau.ts";
import { laternenBlatt } from "../game/geschichte.ts";
import { blattGefunden } from "./geschichte.ts";
import { lohnAnliegen } from "../game/folgen.ts";
import { INSTRUMENT_FOR, rewardText, wetterMorgen, conditions, sellPotions, sellPrice, seedsForSale, seedPrice, buySeed, askMore, askState, buyInstrument, buyVessel, vesselKauf, day, deliver, gather, harvest, lampTest, lightLamp, matName, plant, requestOf, villagerOf, type ActiveRequest, type Potion } from "../game/run.ts";
import { istNeu, nebensachen } from "../game/einfuehrung.ts";
import { button, card, details, empty, field, h, heading, row, select } from "./dom.ts";
import { bildnis } from "./gesicht.ts";
import { ereignisKarte, ereignisSeite } from "./ereignis.ts";
import { icon, art, letzthofKey } from "./icons.ts";
/** A seed's picture: its own seed drawing (Codex order 01: samen_<id>) where there is one, else the plant itself. */
const samenBild=(id:string)=>art(letzthofKey("samen:"+id)?"samen:"+id:"mat:"+id,"sprout");
import { forRecipes } from "./rezeptbuch.ts";
import { nebelOrtTeile } from "./nebel-ort.ts";
import { hilftSicher } from "../game/leitfaden.ts";
import { bannErkannt, frontFor, kompassText, lampGrund, lampenNoetig, lampenRing, naechteNoetig, nebelOf, ringNaechte, ringName } from "../game/nebel.ts";
import { NEBEL } from "../game/nebel-werte.ts";
import { channels, potionLabel, potionOptions, potionReading, vesselOptions, type View } from "./views.ts";

export class Books {
  private choices = new Map<string,string>();
  private selection(key:string,label:string,opts:readonly (readonly [string,string])[],refresh?:()=>void) {
    const sel=select(label,key,opts,this.choices.get(key)??"",value=>{this.choices.set(key,value);refresh?.();});
    this.choices.set(key,sel.value);
    return sel;
  }
  /** `antwort`: within a talk, what the person says to the bottle goes there instead of a passing note. */
  requests(v: View, focus: string|null = null, only = false, antwort?: (zeilen: string[], ok: boolean) => void) {
    const {g}=v,s=g.s,c=g.c;
    const requestCard=(ar:ActiveRequest,active:boolean)=>{
      const person=villagerOf(c,ar.villager),req=c.requests.find(r=>r.id===ar.request);
      const left=ar.deadline===null?null:ar.deadline-day(s), status={open:"Offen",done:"Erledigt",failed:"Gescheitert",expired:"Verfallen"}[ar.status];
      const node=card(h("div","person-head",person?bildnis(person.id,person as {sex?:string;age?:number}):icon("hand"),h("div","",h("h3","",person?.name??"Unbekannt"),h("span","dim",person?.trade??"")),h("span",left!==null&&left<=1&&active?"danger small":"small dim",active ? left===null?"Ohne Frist":left<=0?"Frist: heute Nacht":`Noch ${left} ${left===1?"Tag":"Tage"}`:status)),
        ...(ar.lines.some(line=>line.includes(ar.symptom.trim()))?[]:[h("p","symptom",ar.symptom)]),h("div","speech",...ar.lines.map(line=>h("blockquote","","„"+line+"“"))));
      const need=requestOf(c,ar)?.needs;
      // Story steps (reveals / chains): a hint that there is more behind it (gespraech.ts, Leute book)
      if(req&&(req.reveals?.length||req.after?.length))node.append(h("p","small spur-hinweis",ar.status==="done"&&req.reveals?.length?"Dahinter steckte mehr. Steht jetzt im Buch Leute (L).":"Das hängt mit etwas zusammen, das hier keiner ausspricht."));
      if(active&&need){
        // What could help, in plain words: the effects (not their signs: which sign is which stays the puzzle)
        const names=need.anyOf.map(e=>EFFECTS[e as EffectId]?.name??e);
        const list=names.length>1?names.slice(0,-1).join(", ")+" oder "+names.at(-1):names[0];
        node.append(h("p","small hilft","Helfen könnte: "+list+(need.minPotency>=2?" (mindestens "+POTENCY_LABEL[need.minPotency]+")":"")+"."));
        const rq=requestOf(c,ar); if(rq) node.append(h("p","small dim lohn","Lohn: "+rewardText(lohnAnliegen(s,ar,rq))+"."));
      }
      if(active){
        const fits=(p:Potion)=>!p.effect||!s.knownEffects.includes(p.effect)||!need?"":need.anyOf.includes(p.effect as never)&&p.potency>=need.minPotency?"✓ ":"✗ ";
        const choice=this.selection("delivery-"+ar.id,"Fläschchen für "+(person?.name??"Anliegen"),s.potions.map(p=>[String(p.id),fits(p)+potionLabel(s,p)] as const));
        const fragen=row((()=>{const st=askState(s,c,ar);return st==="gone"?null:button(st==="refused"?"Morgen wieder fragen":"Nachfragen",()=>{const r=askMore(s,c,ar);v.changed(r.ok?undefined:r.text,r.ok?undefined:"voice");},{disabled:st==="refused",key:"ask-"+ar.id});})(),req?.journey?button(ar.journeyDone?"Weg gegangen":"Aufbrechen "+req.journey.nameTo,()=>{v.close();g.onJourney(ar.id);g.save();},{disabled:!!ar.journeyDone,key:"journey-"+ar.id}):null);
        const weg=req?.journey&&!ar.journeyDone?h("p","small "+(s.potions.length?"dim":"danger"),s.potions.length?`Im Nebel hast du nur, was du trägst: ${s.potions.length} ${s.potions.length===1?"Fläschchen":"Fläschchen"}. Wer den Pfad verlässt oder am Ziel auf etwas trifft, kämpft damit.`:"Du trägst kein Fläschchen. Im Nebel wärst du fast wehrlos: brau vorher etwas, das sich werfen, trinken oder auftragen lässt."):"";
        const geben=!s.potions.length?h("p","small dim","Du trägst kein Fläschchen. Brau eins an der Werkbank."):h("div","form-grid",field("Fläschchen",choice),button("Übergeben",()=>{const r=deliver(s,c,ar.id,Number(choice.value));if(antwort&&r.zeilen){antwort(r.zeilen,r.ok);v.changed();}else v.changed(r.text,r.ok?"win":"danger");},{disabled:!s.potions.length,cls:"primary",key:"deliver-"+ar.id}));
        // The right bottle at hand: handing it over comes first
        node.append(...(s.potions.some(p=>hilftSicher(s,c,ar,p))?[geben,fragen,weg]:[fragen,weg,geben]));
      }
      if(active&&focus===ar.villager)node.classList.add("focus");
      return node;
    };
    const open=s.requests.filter(r=>r.status==="open").sort((a,b)=>Number(b.villager===focus)-Number(a.villager===focus)||(a.deadline??1e9)-(b.deadline??1e9));
    if(only){const mine=open.filter(r=>r.villager===focus);return h("section","requests",h("h3","",mine.length?"Anliegen":"Kein Anliegen"),...mine.map(ar=>requestCard(ar,true)),mine.length?null:h("p","small dim",(villagerOf(c,focus!)?.name.split(" ")[0]??"")+" will gerade nichts von dir. Rede trotzdem: Vertrauen wächst auch so."));}
    const root=h("section","requests",heading("Anliegen"),focus&&!open.some(r=>r.villager===focus)?h("p","notice",(villagerOf(c,focus)?.name??"Diese Person")+" hat gerade kein Anliegen an dich."):null,ereignisKarte(g,()=>{v.close();ereignisSeite(g);}),...open.map(ar=>requestCard(ar,true)),open.length?null:empty("Gerade bittet dich niemand um etwas. Morgen früh kommt wer."));
    for(const [status,label] of [["done","Erledigt"],["failed","Gescheitert"],["expired","Verfallen"]] as const){
      const list=s.requests.filter(r=>r.status===status).reverse();
      if(!list.length&&istNeu(s))continue;
      const archive=details(`${label} (${list.length})`,list.length?list.map(ar=>requestCard(ar,false)):[empty("Noch nichts.")]); archive.dataset.control="archive-"+status;
      root.append(archive);
    }
    return root;
  }
  /** Inventory: what the keeper carries (ingredients, potions, vessels, instruments, coins). A book: open anywhere. */
  inventory(v:View) {
    const {g}=v,s=g.s;
    const stock=Object.entries(s.stock).filter(([,n])=>n>0);
    const seeds=s.world.materials.filter(m=>m.plant&&(s.stock[m.id]??0)>0);
    return h("section","stores",heading("Inventar"),
      h("p","dim",s.coins+" Münzen"),
      h("h3","","Zutaten"),stock.length?h("div","stock-list",...stock.map(([m,n])=>h("span","chip",art("mat:"+m,"flask"),matName(s,m)+" ×"+n))):empty("Keine Zutaten dabei."),
      ...(()=>{const pr=Object.entries(s.processed).filter(([,n])=>n>0);return pr.length?[h("h3","","Verarbeitet"),h("div","stock-list",...pr.map(([k,n])=>{const u=unkey(k);return h("span","chip",art("mat:"+u.material,"flask"),matName(s,u.material)+", "+PROCESS_LABEL[u.process]+" ×"+n);}))]:[];})(),
      h("h3","","Fläschchen ("+s.potions.length+")"),s.potions.length?h("div","stock-list",...s.potions.map(p=>h("span","chip",icon("flask"),p.name))):empty("Kein Fläschchen abgefüllt."),
      ...fundstueckListe(g),
      h("h3","","Saatgut"),seeds.length?h("div","stock-list",...seeds.map(m=>h("span","chip",samenBild(m.id),m.name))):empty("Kein Saatgut."),
      h("h3","","Gefäße"),h("div","stock-list",...s.vessels.map(id=>h("span","chip",art("ves:"+id,"flask"),VESSELS.find(x=>x.id===id)?.name??id))),
      h("h3","","Instrumente"),s.instruments.length?h("div","stock-list",...s.instruments.map(ch=>h("span","chip",art("ins:"+ch,"eye"),INSTRUMENT_FOR[ch].name))):empty("Noch keine Instrumente."));
  }
  /** One garden bed, only at that bed. */
  bed(v:View, i:number) {
    const s=v.g.s, b=s.beds[i];
    if(!b)return h("section","stores",heading("Beet"),empty("Hier ist kein Beet."));
    const plants=s.world.materials.filter(m=>m.plant&&(s.stock[m.id]??0)>0).map(m=>[m.id,m.name] as const);
    const node=card(h("div","item-head",b.material?art("mat:"+b.material,"sprout"):icon("sprout"),h("strong","","Beet "+(i+1))));
    if(b.material){
      const left=Math.max(0,BALANCE.growDays-(day(s)-b.planted));
      node.append(h("p","",matName(s,b.material)),left?h("p","dim",`Wächst · noch ${left} ${left===1?"Tag":"Tage"}`):h("p","success","Reif"),
        button("Ernten",()=>{const n=harvest(s,i);v.changed(n?`${n} geerntet.`:"Noch nicht reif.");},{disabled:!!left,key:"harvest-"+i}));
    }else{
      if(!plants.length)node.append(h("p","dim","Das Beet liegt leer."),empty("Du trägst nichts bei dir, das sich säen lässt."));
      else{const sel=this.selection("bed-"+i,"Saatgut für Beet "+(i+1),plants);
      node.append(h("p","dim","Das Beet liegt leer."),field("Saatgut",sel),button("Pflanzen",()=>{const ok=plant(s,i,sel.value);v.changed(ok?"Gesät.":"Das lässt sich nicht säen.",ok?"info":"danger");},{key:"plant-"+i}));}
    }
    const n=nebelOrtTeile(v,"beet:"+i);
    return h("section","stores",heading("Beet "+(i+1)),n.oben,beetBild(s,b),node,n.unten);
  }
  /** Well and wayside: gathering, only there. */
  gather(v:View) {
    const s=v.g.s;
    const sources=Object.entries(s.sources).map(([m,n])=>card(h("div","item-head",art("mat:"+m,"flask"),h("strong","",matName(s,m)),h("span","dim small",n+" bereit")),button("Sammeln",()=>{const count=gather(s,m);v.changed(count?`${count}× ${matName(s,m)} gesammelt.`:"Hier ist nichts mehr.");},{disabled:!n,key:"gather-"+m})));
    const n=nebelOrtTeile(v,"brunnen");
    const ready=Object.entries(s.sources).filter(([,k])=>k>0);
    const all=ready.length>1?button(`Alles sammeln (${ready.length} Sorten, etwa ${Math.max(1,Math.round(ready.length*gatherMinutesOf(s)/60))} Std.)`,()=>{
      const got=ready.map(([m])=>[m,gather(s,m)] as const).filter(([,k])=>k>0);
      v.changed(got.length?"Gesammelt: "+got.map(([m,k])=>`${k}× ${matName(s,m)}`).join(", ")+".":"Hier ist nichts mehr.");
    },{cls:"primary",key:"gather-all"}):null;
    return h("section","stores",heading("Brunnen und Wegrand"),n.oben,all,sources.length?h("div","item-grid",...sources):empty("Hier wächst gerade nichts."),n.unten);
  }
  /** The shopkeeper's stall: buying, only there. */
  shop(v:View) {
    const s=v.g.s;
    const buy=(name:string,description:string,price:number,owned:boolean,action:()=>void,key:string,pic?:Element,kredit=false)=>card(h("div","item-head",pic??null,h("strong","",name),h("span","dim",owned?"✓ Gekauft":price+" Münzen")),h("p","small dim",description),!owned?button(kredit?`Anschreiben lassen (${price-s.coins} Schulden)`:"Kaufen",action,{disabled:s.coins<price&&!kredit,key}):null);
    const instruments=channels(s).map(ch=>buy(INSTRUMENT_FOR[ch].name,"Zeigt "+CHANNEL_LABEL[ch]+" genau.",INSTRUMENT_FOR[ch].price,s.instruments.includes(ch),()=>{if(buyInstrument(s,ch))v.changed("Neues Instrument: "+INSTRUMENT_FOR[ch].name+". Es steht jetzt auf dem Messtisch.","win");},"instrument-"+ch,art("ins:"+ch,"eye")));
    const vessels=VESSELS.filter(x=>x.ring<=s.ring&&s.world.vessels.includes(x.id)).map(x=>buy(x.name,"Gefäß für die Werkbank",x.price,s.vessels.includes(x.id),()=>{if(buyVessel(s,x.id))v.changed("Neues Gefäß: "+x.name+"."+(s.coins<0?` Der Krämer schreibt ${-s.coins} an. Was du verdienst, geht zuerst dorthin.`:""),"win");},"buy-"+x.id,art("ves:"+x.id,"flask"),vesselKauf(s,x.id)==="kredit"));
    const seeds=seedsForSale(s).map(m=>{const pr=seedPrice(s,m.id);return card(h("div","item-head",samenBild(m.id),h("strong","",m.name),h("span","dim",pr+" Münzen")),h("p","small dim",`Hast du: ${s.stock[m.id]??0}. Säen im Garten.`),button("Ein Korn kaufen",()=>{if(buySeed(s,m.id))v.changed(`Saatgut: ${m.name}. Säen kannst du im Garten.`,"info");},{disabled:s.coins<pr,key:"seed-"+m.id}));});
    const n=nebelOrtTeile(v,"kraemer");
    // Selling: the Krämer takes bottles off the shelf. Träge ones (no sign) first, all of them in one go.
    const plain=s.potions.filter(p=>!p.sign);
    const sell=(ids:number[],what:string)=>{const coins=sellPotions(s,ids);v.changed(coins?`${what} verkauft: +${coins} ${coins===1?"Münze":"Münzen"}.`:"Der Krämer winkt ab.",coins?"info":"danger");};
    const sales=s.potions.length?h("div","",
      plain.length?row(button(`Alle ohne Zeichen verkaufen (${plain.length}× · +${plain.length*BALANCE.sellPlain})`,()=>sell(plain.map(p=>p.id),plain.length===1?"Ein Fläschchen":plain.length+" Fläschchen"),{key:"sell-plain"})):null,
      h("details","sell-list",h("summary","small","Einzeln verkaufen ("+s.potions.length+")"),
        h("div","item-grid",...s.potions.map(p=>card(h("div","item-head",art("ves:"+p.exp.vessel,"flask"),h("strong","",p.name),h("span","dim small",p.sign?"„"+p.sign+"“":"ohne Zeichen")),button(`Verkaufen · +${sellPrice(p)}`,()=>sell([p.id],p.name),{cls:"quiet small",key:"sell-"+p.id}))))))
      :empty("Du trägst keine Fläschchen, die du verkaufen könntest.");
    const ausbau=AUSBAU.filter(a=>a.fromRing<=s.ring).map(a=>buy(a.name,a.text,priceOf(a.id),hatAusbau(s,a.id),()=>{if(kaufeAusbau(s,a.id))v.changed(`Für die Werkstatt: ${a.name}. ${a.text}`,"win");},"ausbau-"+a.id,art("ui:bench","hand")));
    return h("section","stores",heading("Krämerstand · "+s.coins+" Münzen"),n.oben,h("h3","","Instrumente"),h("div","item-grid",...instruments),h("h3","","Gefäße"),h("div","item-grid",...vessels),h("h3","","Saatgut"),seeds.length?h("div","item-grid",...seeds):empty("Noch kein Saatgut."),h("h3","","Ausbau der Werkstatt"),h("div","item-grid",...ausbau),h("h3","","Fläschchen verkaufen"),sales,n.unten);
  }
  /** A processing station: turn raw ingredients into processed ones (verarbeiten.ts). Only at that station. */
  processing(v:View, id:StationId) {
    const s=v.g.s, st=station(id), proc=st.process!;
    // What the note asks for in this form comes first, and says so
    const zettel=zettelAktiv(s), braucht=(m:string)=>!!zettel?.materials.some((x,j)=>x===m&&zettel.processes?.[j]===proc);
    const raw=Object.entries(s.stock).filter(([,n])=>n>0).sort((a,b)=>Number(braucht(b[0]))-Number(braucht(a[0])));
    const done=Object.entries(s.processed).filter(([k,n])=>n>0&&unkey(k).process===proc);
    const run=(m:string,n:number)=>{const r=processMaterial(s,m,proc,n);v.changed(r.text,r.ok?"info":"danger");};
    const cards=raw.map(([m,n])=>card(h("div","item-head",art("mat:"+m,"flask"),h("strong","",matName(s,m)),h("span","dim small",n+" roh")),braucht(m)?h("p","small hilft","Das will der Zettel an der Werkbank."):null,
      row(button("1×",()=>run(m,1),{disabled:n<1,cls:braucht(m)?"primary":"",key:"proc1-"+m}),button("3×",()=>run(m,3),{disabled:n<3,key:"proc3-"+m}))));
    const pending=proc==="bury"?s.pending.map(p=>h("span","chip",art("mat:"+p.material,"flask"),`${p.n}× ${matName(s,p.material)} (morgen früh)`)):[];
    return h("section","stores",heading(st.name),h("p","dim",st.hint[0]!.toUpperCase()+st.hint.slice(1)+". Das Ergebnis kommt ins Inventar, die Werkbank nimmt es als eigenen Schritt."),
      h("h3","","Fertig ("+PROCESS_LABEL[proc]+")"),done.length||pending.length?h("div","stock-list",...done.map(([k,n])=>h("span","chip",art("mat:"+unkey(k).material,"flask"),matName(s,unkey(k).material)+" ×"+n)),...pending):empty("Noch nichts."),
      forRecipes(v,proc),
      h("h3","","Roh im Vorrat"),cards.length?h("div","item-grid",...cards):empty("Keine rohen Zutaten."));
  }
  /** Measuring table: the instruments you own and what they show. */
  measure(v:View) {
    const s=v.g.s;
    const list=s.instruments.map(ch=>card(h("div","item-head",art("ins:"+ch,"eye"),h("strong","",INSTRUMENT_FOR[ch].name)),h("p","small dim","Zeigt "+CHANNEL_LABEL[ch]+" als genaue Zahl. Wirkt bei jedem Gebräu an der Werkbank.")));
    return h("section","stores",heading("Messtisch"),list.length?h("div","item-grid",...list):empty("Der Tisch ist leer. Instrumente gibt es beim Krämer."));
  }
  lamps(v:View) {
    const s=v.g.s;
    const target=lampenRing(s);
    const front=frontFor(s,target).flatMap((n,i)=>{
      if(!n)return [];
      const axis=s.world.axes[i],ch=axis?.channel;
      if(axis?.hidden&&nebelOf(s).grenze==="kompass")return [h("li","",h("strong","","Nebelkompass: "),kompassText(n))];
      if(!ch||axis.hidden)return [h("li","dim","Etwas, das du nicht wahrnehmen kannst.")];
      const words=CHANNEL_WORDS[ch],strong=Math.abs(n)>TUNING.faintMax;
      return [h("li","",h("strong","",CHANNEL_LABEL[ch]+": "),`${strong?"stark":"schwach"} · ${n>0?words.posWord:words.negWord}${s.instruments.includes(ch)?` (${n>0?"+":""}${n})`:""}`)];
    });
    const count=lampenNoetig(target);
    const working=s.lamps.filter(l=>l.lastNight===true&&l.ring===target).length;
    const lamps=[...s.lamps].filter(l=>l.ring===target).sort((a,b)=>Number(b.lastNight===true)-Number(a.lastNight===true));
    const progress=h("div","lamp-progress",...Array.from({length:count},(_,i)=>{
      const lamp=lamps[i];
      const slot=h("span",lamp?.lastNight===true?"lit":lamp?"kindled":"unlit",icon("lantern"));
      slot.title=!lamp?"Nicht entzündet":lamp.lastNight===true?"Hielt letzte Nacht":lamp.lastNight===false?"Flackerte letzte Nacht":"Noch nicht erprobt";
      return slot;
    }));
    progress.setAttribute("role","img");
    progress.setAttribute("aria-label",`${lamps.length} entzündet, ${working} hielten letzte Nacht. Ziel: ${count}`);
    const lampCard=(l:typeof s.lamps[number])=>card(h("div","item-head",icon("lantern"),h("strong","","Laterne im "+VESSELS.find(x=>x.id===l.frame)?.name+"-Gestell")),h("p","",l.fuel.name+" · "+potionReading(s,l.fuel)),h("p","dim",`Ring ${l.ring} · noch ${l.nightsLeft} ${l.nightsLeft===1?"Nacht":"Nächte"}`),h("p",l.lastNight===true?"success":l.lastNight===false?"danger":"dim","Letzte Nacht: "+(l.lastNight===null?"noch nicht erprobt":l.lastNight?"hielt":"flackerte")));
    const naechte=target<4?naechteNoetig(target):1,folge=naechte>1?`, ${naechte} Nächte in Folge (bisher ${ringNaechte(s)}),`:"";
    const grenzNaechte=target>=4?h("p","small "+(nebelOf(s).grenzeNaechte?"success":"dim"),`Nächte in Folge gehalten: ${nebelOf(s).grenzeNaechte} von ${NEBEL.grenzeNaechte}`):null;
    const wahl=this.lampChoices(v,target);
    return h("section","lamps",heading("Nebellaternen"),nebelOrtTeile(v,"laterne").oben,card(h("h3","",`Der Nebel an diesem Ring · ${ringName(target)}`),front.length?h("ul","front",...front):empty("Still.")),
      // What the keeper came for stands on top: which bottle holds tonight
      s.potions.length?wahl:null,
      card(progress,h("p","",target>=4?`${count} Laternen an der Grenze, ${NEBEL.grenzeNaechte} Nächte in Folge: dann gibt der Nebel zurück, was er genommen hat.`:target===3?`${count} Laternen hier${folge} zeigen den Weg zur Nebelgrenze.`:`${count} Laternen${folge} öffnen den nächsten Ring.`),h("p","small dim",`${lamps.length} ${lamps.length===1?"brennt":"brennen"} · ${working} ${working===1?"hielt":"hielten"} letzte Nacht. Sie müssen in derselben Nacht halten.`),grenzNaechte),
      h("h3","","Brennende Laternen"),...s.lamps.filter(l=>l.ring===target).map(lampCard),
      s.lamps.some(l=>l.ring!==target)?details(`Laternen früherer Ringe (${s.lamps.filter(l=>l.ring!==target).length}) · drücken den Nebel zurück, öffnen aber nichts mehr`,s.lamps.filter(l=>l.ring!==target).map(lampCard)):null,
      s.lamps.some(l=>l.ring===target)?null:empty("An dieser Front brennt keine Laterne."),
      ...(()=>{const out=s.lampNights.filter(n=>n.burnedOut).slice(-5).reverse();return out.length?[h("h3","","Heruntergebrannt"),...out.map(n=>card(h("div","item-head",icon("lantern"),h("strong","",`${n.fuelName} im ${VESSELS.find(x=>x.id===n.frame)?.name??n.frame}-Gestell`)),h("p",n.held?"success":"danger",`Letzte Nacht (Tag ${n.day}): ${n.held?"hielt":"flackerte"}, dann erloschen.`)))]:[];})(),s.potions.length?null:wahl,nebelOrtTeile(v,"laterne").unten);
  }
  /** Every potion at once, with what the lamp would make of it tonight: the post is the keeper's test bench for wards. */
  private lampChoices(v:View,target:number){
    const s=v.g.s,cond=conditions(s);
    if(!s.potions.length)return card(h("h3","","Laterne anzünden"),empty("Du brauchst Brennstoff: ein Fläschchen von der Werkbank. Hier siehst du dann für jedes, ob es hält."));
    // Each potion in the best frame the keeper owns (holds > a ward that falls short > backfires > no ward)
    const rate=(p:typeof s.potions[number],frame:string)=>{const why=lampTest(s,p,frame)?null:lampGrund(s,target,p,frame,cond);return {p,frame,why,rank:why===null?0:why.startsWith("Das ist kein Bann")?3:why.startsWith("In diesem Gestell")?2:1};};
    const rated=s.potions.map(p=>s.vessels.map(f=>rate(p,f)).sort((a,b)=>a.rank-b.rank||(a.frame===p.exp.vessel?-1:b.frame===p.exp.vessel?1:0))[0]!).sort((a,b)=>a.rank-b.rank||a.p.id-b.p.id);
    // A lamp names a ward for what it is: from now on the bench and the books show its sign as "Bannen"
    const learnt=bannErkannt(s,rated.filter(r=>r.rank<=1).map(r=>r.p));
    if(learnt)queueMicrotask(()=>v.changed(learnt,"win"));
    const frameName=(id:string)=>VESSELS.find(x=>x.id===id)?.name??id;
    // Lamps burn several nights, and weather and moon change: say where a holding lamp would give way
    const weak=(p:typeof s.potions[number],frame:string)=>{
      const w=(Object.keys(WEATHER_LABEL) as (keyof typeof WEATHER_LABEL)[]).filter(x=>!lampTest(s,p,frame,{...cond,weather:x})).map(x=>WEATHER_LABEL[x]);
      const m=(Object.keys(MOON_LABEL) as (keyof typeof MOON_LABEL)[]).filter(x=>!lampTest(s,p,frame,{...cond,moon:x})).map(x=>MOON_LABEL[x]);
      const all=[...w.map(x=>x==="klar"?"klarem Himmel":x),...m.map(x=>x==="zunehmend"?"zunehmendem Mond":x==="abnehmend"?"abnehmendem Mond":x)];
      const morgen=wetterMorgen(s), mond=moonOf(day(s)+1), kipptMorgen=(morgen!==cond.weather||mond!==cond.moon)&&!lampTest(s,p,frame,{...cond,weather:morgen,moon:mond});
      const morgenText=[morgen!==cond.weather?(WEATHER_LABEL[morgen]==="klar"?"klarer Himmel":WEATHER_LABEL[morgen]):"",mond!==cond.moon?MOON_LABEL[mond].replace("zunehmend","zunehmender Mond").replace("abnehmend","abnehmender Mond"):""].filter(Boolean).join(" und ");
      return (all.length?`Bei ${all.join(", ")} hielte sie nicht.`:"Hält bei jedem Wetter und Mond.")+(kipptMorgen?` Morgen kommt ${morgenText}: Dann flackert sie.`:"");
    };
    const rows=rated.map(({p,frame,why,rank})=>h("li","lamp-fuel "+(rank===0?"holds":rank===1?"almost":"no"),
      h("div","lamp-fuel-text",h("strong","",p.name),h("span","dim small"," · "+potionReading(s,p)),h("p",rank===0?"success":rank===1?"notice":"dim small",rank===0?`✦ Hält heute Nacht (im ${frameName(frame)}-Gestell). ${weak(p,frame)}`:why!),rank===0?null:(()=>{const z=zettelHinweis(s,p.exp);return z?h("p","small zettel-hinweis",z):null;})()),
      button(rank===0?"Anzünden":"Trotzdem",()=>{const r=lightLamp(s,p.id,frame);v.changed(r.text,r.ok?"win":"fog");if(nebensachen(s))blattGefunden(v.g,laternenBlatt(s),"In den Pfahl geklemmt, wo der Draht der Laterne sitzt, steckt ein gefaltetes Blatt.");},{cls:rank===0?"primary":"",key:"light-"+p.id,title:`Im ${frameName(frame)}-Gestell anzünden`})));
    const holds=rated.filter(r=>r.rank===0).length;
    return card(h("h3","","Laterne anzünden"),
      h("p","small "+(holds?"success":"dim"),holds?`${holds===1?"Dieses Fläschchen hält":holds+" Fläschchen halten"} den Nebel heute Nacht.`:"Noch hält keins. Ein Bann muss sich gegen die Beschreibung des Nebels oben stemmen."),
      h("ul","lamp-fuels",...rows));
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

/** The bed as a picture: soil (Codex order 05) with the plant at its stage (order 01, pfl_<material>_01..05), as the village draws it. */
function beetBild(s: Parameters<typeof day>[0], b: { material?: string | null; planted: number }) {
  const base = `${import.meta.env.BASE_URL}art/`;
  const box = h("div", "beet-bild");
  const boden = b.material ? "beet_besaet" : "beet_gehackt";
  box.style.backgroundImage = `url(${base}kacheln/dorf/${boden}.png)`;
  if (b.material) {
    const heute = day(s);
    const alter = s.time / 600 + 1 - b.planted;
    const stufe = heute - b.planted >= BALANCE.growDays ? 5 : Math.max(1, Math.min(4, 1 + Math.floor((alter / BALANCE.growDays) * 4)));
    for (let k = 0; k < 3; k++) {
      const img = document.createElement("img");
      img.src = `${base}garten/pfl_${b.material}_0${stufe}.png`; img.alt = ""; img.className = "pflanze" + (stufe === 5 ? " reif" : "");
      img.onerror = () => img.remove();
      box.append(img);
    }
  }
  return box;
}
