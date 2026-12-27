import { zettelAktiv, zettelHinweis } from "../game/einstieg.ts";
import { fundstueckListe } from "./begegnung.ts";
import { staettenListe } from "./staette.ts";
import { CHANNEL_LABEL, CHANNEL_WORDS, EFFECTS, MOON_LABEL, POTENCY_LABEL, PROCESS_LABEL, TUNING, VESSELS, WEATHER_LABEL, type EffectId } from "../magic/index.ts";
import { station, type StationId } from "../game/stationen.ts";
import { moonOf } from "../game/clock.ts";
import { processMaterial, unkey } from "../game/verarbeiten.ts";
import { BALANCE } from "../game/balance.ts";
import { GK_POOL } from "../game/knowledge-general.ts";
import { AUSBAU, angeboten, gatherMinutesOf, hatAusbau, priceOf } from "../game/ausbau.ts";
import { ausbauTeil, bestellungKarte, handgriffeTeil, samenBild } from "./garten.ts";
import { laternenBlatt } from "../game/geschichte.ts";
import { blattGefunden } from "./geschichte.ts";
import { lohnAnliegen } from "../game/folgen.ts";
import { themaText, themaVon } from "../game/gerede.ts";
import { nachschub, nachschubRest, buyNachschub, INSTRUMENT_FOR, rewardText, wetterMorgen, conditions, phase, sellPotions, sellPrice, seedsForSale, seedPrice, buySeed, askMore, askState, buyInstrument, buyVessel, vesselKauf, day, deliver, gather, harvest, lampTest, lightLamp, matName, plant, requestOf, villagerOf, type ActiveRequest, type Potion } from "../game/run.ts";
import { istNeu, nebensachen } from "../game/einfuehrung.ts";
import { button, card, details, ding, empty, kaufKnopf, mehrfach, field, h, heading, row, select } from "./dom.ts";
import { bildnis } from "./gesicht.ts";
import { ereignisKarte, ereignisSeite } from "./ereignis.ts";
import { icon, art, letzthofKey } from "./icons.ts";
import { forRecipes } from "./rezeptbuch.ts";
import { nebelOrtTeile } from "./nebel-ort.ts";
import { hilftSicher } from "../game/leitfaden.ts";
import { reifeStufe, seiteMit } from "../game/kunst.ts";
import { NACHSCHUB, plus } from "../game/umstand.ts";
import { chronikTeil } from "./neue-welt.ts";
import { bannErkannt, blockiert, frontFor, kompassText, lampGrund, lampenNoetig, lampenRing, naechteNoetig, nebelOf, ringNaechte, ringName } from "../game/nebel.ts";
import { NEBEL } from "../game/nebel-werte.ts";
import { channels, potionLabel, potionOptions, potionReading, stapel, vesselOptions, type View } from "./views.ts";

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
        // The village talks about just this: helping turns what they say (gerede.ts)
        const rede=req&&!istNeu(s)?s.gerede?.runden[themaVon(req.domain)]:undefined;
        if(rede&&req)node.append(h("p","small dim","Im Dorf redet man gerade darüber („"+themaText(themaVon(req.domain)).name+"“). Hilfst du, redet "+(person?.name.split(" ")[0]??"jemand")+" mit mehr Mut davon. Lässt du es liegen, mit mehr Angst."));
      }
      if(active){
        const fits=(flasche:Potion)=>{const p=(need&&seiteMit(flasche,need.anyOf,need.minPotency))??flasche;return !p.effect||!s.knownEffects.includes(p.effect)||!need?"":need.anyOf.includes(p.effect as never)&&p.potency>=need.minPotency?"✓ ":"✗ ";};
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
      h("h3","","Fläschchen ("+s.potions.length+")"),s.potions.length?h("div","stock-list",...s.potions.map(p=>h("span","chip",icon("flask"),p.name+(reifeStufe(p)||p.zweit?" · "+potionReading(s,p):"")))):empty("Kein Fläschchen abgefüllt."),
      ...fundstueckListe(g),
      ...staettenListe(g),
      h("h3","","Saatgut"),seeds.length?h("div","stock-list",...seeds.map(m=>h("span","chip",samenBild(m.id),m.name))):empty("Kein Saatgut."),
      h("h3","","Gefäße"),h("div","stock-list",...s.vessels.map(id=>h("span","chip",art("ves:"+id,"flask"),VESSELS.find(x=>x.id===id)?.name??id))),
      h("h3","","Instrumente"),s.instruments.length?h("div","stock-list",...s.instruments.map(ch=>h("span","chip",art("ins:"+ch,"eye"),INSTRUMENT_FOR[ch].name))):empty("Noch keine Instrumente."));
  }
  /** Well and wayside: gathering, only there. */
  gather(v:View) {
    const s=v.g.s, nebelDa=!!blockiert(s,"brunnen");
    // One tap on a thing gathers it; what is empty today stands at the end
    const sources=Object.entries(s.sources).sort((a,b)=>Number(b[1]>0)-Number(a[1]>0)).map(([m,n])=>{
      const b=button("",()=>{const count=gather(s,m);v.changed(count?`${count}× ${matName(s,m)} gesammelt.`:"Hier ist nichts mehr.");},{disabled:!n||nebelDa,cls:"saat",key:"gather-"+m});
      b.append(art("mat:"+m,"flask"),h("strong","",matName(s,m)),h("span","dim small",n?n+" bereit":"heute leer"));
      return b;
    });
    const n=nebelOrtTeile(v,"brunnen");
    const ready=Object.entries(s.sources).filter(([,k])=>k>0),minuten=Math.max(1,Math.round(gatherMinutesOf(s)));
    const all=ready.length>1?button(`Alles sammeln (${ready.length} Sorten, etwa ${Math.max(1,Math.round(ready.length*gatherMinutesOf(s)/60))} Std.)`,()=>{
      const got=ready.map(([m])=>[m,gather(s,m)] as const).filter(([,k])=>k>0);
      v.changed(got.length?"Gesammelt: "+got.map(([m,k])=>`${k}× ${matName(s,m)}`).join(", ")+".":"Hier ist nichts mehr.");
    },{cls:"primary",key:"gather-all"}):null;
    const kopf=ready.length&&!nebelDa?h("div","row sammel-kopf",all,h("span","small dim",`Oder tipp an, was du brauchst: je Sorte etwa ${minuten} Minuten.`)):null;
    return h("section","stores",heading("Brunnen und Wegrand"),n.oben,kopf,sources.length?h("div","saat-wahl",...sources):empty("Hier wächst gerade nichts."),n.unten);
  }
  /** The shopkeeper's stall: buying, only there. */
  shop(v:View) {
    const s=v.g.s, nebelDa=!!blockiert(s,"kraemer");
    const buy=(name:string,description:string,price:number,action:()=>void,key:string,pic:Element,kredit=false,zu=false)=>ding(pic,name,description+(kredit?` Der Krämer schreibt ${price-Math.max(0,s.coins)} an.`:""),kaufKnopf(s.coins,price,action,{key,kredit,zu:zu||nebelDa}));
    const instruments=channels(s).filter(ch=>!s.instruments.includes(ch)).map(ch=>buy(INSTRUMENT_FOR[ch].name,"Zeigt "+CHANNEL_LABEL[ch]+" genau.",INSTRUMENT_FOR[ch].price,()=>{if(buyInstrument(s,ch))v.changed("Neues Instrument: "+INSTRUMENT_FOR[ch].name+". Es steht jetzt auf dem Messtisch.","win");},"instrument-"+ch,art("ins:"+ch,"eye")));
    const vessels=VESSELS.filter(x=>x.ring<=s.ring&&s.world.vessels.includes(x.id)&&!s.vessels.includes(x.id)).map(x=>buy(x.name,"Für die Werkbank.",x.price,()=>{if(buyVessel(s,x.id))v.changed("Neues Gefäß: "+x.name+"."+(s.coins<0?` Der Krämer schreibt ${-s.coins} an. Was du verdienst, geht zuerst dorthin.`:""),"win");},"buy-"+x.id,art("ves:"+x.id,"flask"),vesselKauf(s,x.id)==="kredit"));
    const seeds=seedsForSale(s).map(m=>buy(m.name,`Du hast ${s.stock[m.id]??0}.`,seedPrice(s,m.id),()=>{if(buySeed(s,m.id))v.changed(`Ein Korn ${m.name} gekauft. Säen kannst du es im Garten.`,"info");},"seed-"+m.id,samenBild(m.id)));
    const rest=nachschubRest(s),theke=nachschub(s).map(m=>buy(m.name,`Du hast ${s.stock[m.id]??0}.`,NACHSCHUB.preis[m.rarity],()=>{if(buyNachschub(s,m.id))v.changed(`Gekauft: ${m.name}.`,"info");},"theke-"+m.id,art("mat:"+m.id,"flask"),false,rest<1));
    // What is bought once and for all is no ware any more: one line instead of a card each
    const schon=(namen:string[])=>namen.length?h("p","small dim","Hast du schon: "+namen.join(", ")+"."):null;
    const n=nebelOrtTeile(v,"kraemer");
    // Selling: the Krämer takes bottles off the shelf. Träge ones (no sign) first, all of them in one go.
    const plain=s.potions.filter(p=>!p.sign);
    const sell=(ids:number[],what:string)=>{const coins=sellPotions(s,ids);v.changed(coins?`${what} verkauft: +${coins} ${coins===1?"Münze":"Münzen"}.`:"Der Krämer winkt ab.",coins?"info":"danger");};
    const sales=s.potions.length?h("div","",
      plain.length?row(button(`Alle ohne Zeichen verkaufen (${plain.length}× · +${plain.reduce((n,p)=>n+sellPrice(p,s),0)})`,()=>sell(plain.map(p=>p.id),plain.length===1?"Ein Fläschchen":plain.length+" Fläschchen"),{key:"sell-plain",disabled:nebelDa})):null,
      h("div","ding-liste",...stapel(s.potions).map(({p,n})=>ding(art("ves:"+p.exp.vessel,"flask"),p.name+mehrfach(n),potionReading(s,p),button(`+${sellPrice(p,s)} Münzen`,()=>sell([p.id],p.name),{key:"sell-"+p.id,title:p.name+" verkaufen",aria:`${p.name} für ${sellPrice(p,s)} verkaufen`,disabled:nebelDa})))))
      :empty("Du trägst keine Fläschchen, die du verkaufen könntest.");
    const offen=this.choices.get("laden")??"waren", bauen=AUSBAU.filter(a=>!hatAusbau(s,a.id)&&angeboten(s,a)&&s.coins>=priceOf(a.id,s)).length;
    const reiter=h("nav","subtabs laden-reiter",...([["waren","Waren"],["ausbau","Ausbau"+(bauen?` (${bauen})`:"")],["verkaufen","Verkaufen"]] as const).map(([id,name])=>{const x=button(name,()=>{this.choices.set("laden",id);v.refresh();},{key:"laden-"+id});if(id===offen)x.classList.add("on");x.setAttribute("aria-pressed",String(id===offen));return x;}));
    const kopf=[heading("Krämer · "+s.coins+(s.coins===1?" Münze":" Münzen")),n.oben,reiter];
    if(offen==="ausbau")return h("section","stores",...kopf,...ausbauTeil(v));
    if(offen==="verkaufen")return h("section","stores",...kopf,h("h3","","Fläschchen verkaufen"),sales);
    return h("section","stores",...kopf,bestellungKarte(v),
      h("h3","","Saatgut"),seeds.length?h("div","ding-liste",...seeds):empty("Noch kein Saatgut."),
      h("h3","","Instrumente"),instruments.length?h("div","ding-liste",...instruments):null,schon(s.instruments.map(ch=>INSTRUMENT_FOR[ch].name)),
      h("h3","","Gefäße"),vessels.length?h("div","ding-liste",...vessels):null,schon(s.vessels.map(id=>VESSELS.find(x=>x.id===id)?.name??id)),
      ...(theke.length?[h("h3","","Unter der Theke"),h("p","small dim",rest>0?`Was sonst am Brunnen und am Wegrand liegt. Heute gibt er dir noch ${rest} von ${NACHSCHUB.proTag}.`:"Mehr gibt er dir heute nicht. Komm morgen wieder."),h("div","ding-liste",...theke)]:[]),n.unten);
  }
  /** A processing station: turn raw ingredients into processed ones (verarbeiten.ts). Only at that station. */
  processing(v:View, id:StationId) {
    const s=v.g.s, st=station(id), proc=st.process!;
    // What the note asks for in this form comes first, and says so
    const zettel=zettelAktiv(s), braucht=(m:string)=>!!zettel?.materials.some((x,j)=>x===m&&zettel.processes?.[j]===proc);
    const raw=Object.entries(s.stock).filter(([,n])=>n>0).sort((a,b)=>Number(braucht(b[0]))-Number(braucht(a[0])));
    const done=Object.entries(s.processed).filter(([k,n])=>n>0&&unkey(k).process===proc);
    const run=(m:string,n:number)=>{const r=processMaterial(s,m,proc,n);v.changed(r.text,r.ok?"info":"danger");};
    // Buried things rest until dawn, moonlight only shines at night: say so before the first click
    const zu=proc==="moonlight"&&phase(s)!=="night";
    const cards=raw.map(([m,n])=>ding(art("mat:"+m,"flask"),matName(s,m),braucht(m)?h("span","small hilft",`${n} da. Das will der Zettel an der Werkbank.`):`${n} da`,
      button("1×",()=>run(m,1),{disabled:zu||n<1,cls:braucht(m)?"primary":"",key:"proc1-"+m}),button("3×",()=>run(m,3),{disabled:zu||n<3,key:"proc3-"+m})));
    const pending=proc==="bury"?s.pending.map(p=>h("span","fertig",art("mat:"+p.material,"flask"),`${p.n}× ${matName(s,p.material)} (morgen früh)`)):[];
    const was:Record<string,string>={grind:"Mahlt",burn:"Verbrennt",steep:"Weicht ein",distil:"Destilliert",freeze:"Gefriert",bury:"Vergräbt",moonlight:"Legt ins Mondlicht"};
    return h("section","stores",heading(st.name),
      zu?h("p","notice","Mondlicht gibt es nur nachts. Komm nach der Dämmerung wieder."):h("p","dim",`${was[proc]}, was du antippst${proc==="bury"?". Morgen früh ist es fertig":""}. An der Werkbank liegt es dann als eigene Zutat.`),
      done.length||pending.length?h("div","fertig-zeile",h("span","small dim",`Schon ${PROCESS_LABEL[proc]}:`),...done.map(([k,n])=>h("span","fertig",art("mat:"+unkey(k).material,"flask"),matName(s,unkey(k).material)+" ×"+n)),...pending):null,
      forRecipes(v,proc),
      h("h3","","Zutaten"),cards.length?h("div","ding-liste",...cards):empty("Du hast keine rohen Zutaten."));
  }
  /** Measuring table: the instruments you own and what they show. */
  measure(v:View) {
    const s=v.g.s;
    const list=s.instruments.map(ch=>ding(art("ins:"+ch,"eye"),INSTRUMENT_FOR[ch].name,`Zeigt ${CHANNEL_LABEL[ch]} als genaue Zahl.`));
    return h("section","stores",heading("Messtisch"),h("p","dim",list.length?"Was hier steht, misst bei jedem Gebräu an der Werkbank von selbst mit.":"Der Tisch ist leer. Instrumente gibt es beim Krämer. Danach steht bei jedem Befund eine genaue Zahl."),list.length?h("div","ding-liste",...list):null);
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
    const count=lampenNoetig(target,s);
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
    const lampCard=(l:typeof s.lamps[number])=>ding(icon("lantern"),`${l.fuel.name} im ${VESSELS.find(x=>x.id===l.frame)?.name}-Gestell`,
      h("div","small",h("span","dim",`${potionReading(s,l.fuel)} · noch ${l.nightsLeft} ${l.nightsLeft===1?"Nacht":"Nächte"} · `),h("span",l.lastNight===true?"success":l.lastNight===false?"danger":"dim",l.lastNight===null?"brennt heute zum ersten Mal":l.lastNight?"hielt letzte Nacht":"flackerte letzte Nacht")));
    const naechte=target<4?naechteNoetig(target):1,folge=naechte>1?`, ${naechte} Nächte in Folge (bisher ${ringNaechte(s)}),`:"";
    const grenzNaechte=target>=4?h("p","small "+(nebelOf(s).grenzeNaechte?"success":"dim"),`Nächte in Folge gehalten: ${nebelOf(s).grenzeNaechte} von ${NEBEL.grenzeNaechte}`):null;
    const wahl=this.lampChoices(v,target);
    return h("section","lamps",heading("Nebellaternen"),nebelOrtTeile(v,"laterne").oben,card(h("h3","",`Der Nebel an diesem Ring · ${ringName(target)}`),front.length?h("ul","front",...front):empty("Still.")),
      // What the keeper came for stands on top: which bottle holds tonight
      s.potions.length?wahl:null,
      card(progress,h("p","",target>=4?`${count} Laternen an der Grenze, ${NEBEL.grenzeNaechte} Nächte in Folge: dann gibt der Nebel zurück, was er genommen hat.`:target===3?`${count} Laternen hier${folge} zeigen den Weg zur Nebelgrenze.`:`${count} Laternen${folge} öffnen den nächsten Ring.`),h("p","small dim",`${lamps.length} ${lamps.length===1?"brennt":"brennen"} · ${working} ${working===1?"hielt":"hielten"} letzte Nacht. Sie müssen in derselben Nacht halten.`),grenzNaechte),
      h("h3","","Brennende Laternen"),h("div","ding-liste",...s.lamps.filter(l=>l.ring===target).map(lampCard)),
      s.lamps.some(l=>l.ring!==target)?details(`Laternen früherer Ringe (${s.lamps.filter(l=>l.ring!==target).length}) · ${plus(s,"halbHinten")>0?"zählen gegen den Nebel nur halb und öffnen nichts mehr":"drücken den Nebel zurück, öffnen aber nichts mehr"}`,[h("div","ding-liste",...s.lamps.filter(l=>l.ring!==target).map(lampCard))]):null,
      s.lamps.some(l=>l.ring===target)?null:empty("An dieser Front brennt keine Laterne."),
      ...(()=>{const out=s.lampNights.filter(n=>n.burnedOut).slice(-5).reverse();return out.length?[h("h3","","Heruntergebrannt"),h("div","ding-liste",...out.map(n=>ding(icon("lantern"),`${n.fuelName} im ${VESSELS.find(x=>x.id===n.frame)?.name??n.frame}-Gestell`,h("span","small "+(n.held?"success":"danger"),`Letzte Nacht (Tag ${n.day}): ${n.held?"hielt":"flackerte"}, dann erloschen.`))))]:[];})(),s.potions.length?null:wahl,nebelOrtTeile(v,"laterne").unten);
  }
  /** Every potion at once, with what the lamp would make of it tonight: the post is the keeper's test bench for wards. */
  private lampChoices(v:View,target:number){
    const s=v.g.s,cond=conditions(s);
    if(!s.potions.length)return card(h("h3","","Laterne anzünden"),empty("Du brauchst Brennstoff: ein Fläschchen von der Werkbank. Hier siehst du dann für jedes, ob es hält."));
    // Each potion in the best frame the keeper owns (holds > a ward that falls short > backfires > no ward)
    const rate=(p:typeof s.potions[number],frame:string)=>{const why=lampTest(s,p,frame)?null:lampGrund(s,target,p,frame,cond);return {p,frame,why,rank:why===null?0:why.startsWith("Das ist kein Bann")?3:why.startsWith("In diesem Gestell")?2:1};};
    const rated=stapel(s.potions).map(({p,n})=>({n,...s.vessels.map(f=>rate(p,f)).sort((a,b)=>a.rank-b.rank||(a.frame===p.exp.vessel?-1:b.frame===p.exp.vessel?1:0))[0]!})).sort((a,b)=>a.rank-b.rank||a.p.id-b.p.id);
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
    const zeile=({p,n,frame,why,rank}:typeof rated[number])=>h("li","lamp-fuel "+(rank===0?"holds":rank===1?"almost":"no"),
      h("div","lamp-fuel-text",h("strong","",p.name+mehrfach(n)),h("span","dim small"," · "+potionReading(s,p)),h("p",rank===0?"success":rank===1?"notice":"dim small",rank===0?`✦ Hält heute Nacht (im ${frameName(frame)}-Gestell). ${weak(p,frame)}`:why!),rank===0?null:(()=>{const z=zettelHinweis(s,p.exp);return z?h("p","small zettel-hinweis",z):null;})()),
      button(rank===0?"Anzünden":"Trotzdem anzünden",()=>{const r=lightLamp(s,p.id,frame);v.changed(r.text,r.ok?"win":"fog");if(nebensachen(s))blattGefunden(v.g,laternenBlatt(s),"In den Pfahl geklemmt, wo der Draht der Laterne sitzt, steckt ein gefaltetes Blatt.");},{cls:rank===0?"primary":"",key:"light-"+p.id,title:`Im ${frameName(frame)}-Gestell anzünden`}));
    // What is no ward at all stays out of the way: a list to open, not a wall to scroll past
    const gut=rated.filter(r=>r.rank<=1),rest=rated.filter(r=>r.rank>1),zahl=rest.reduce((k,r)=>k+r.n,0);
    const weitere=rest.length>2?details(`${zahl} Fläschchen taugen heute nicht für eine Laterne`,[h("ul","lamp-fuels",...rest.map(zeile))]):null;
    if(weitere)weitere.dataset.control="lampen-rest";
    const holds=rated.filter(r=>r.rank===0).reduce((k,r)=>k+r.n,0);
    return card(h("h3","","Laterne anzünden"),
      h("p","small "+(holds?"success":"dim"),holds?`${holds===1?"Dieses Fläschchen hält":holds+" Fläschchen halten"} den Nebel heute Nacht.`:"Noch hält keins. Ein Bann muss sich gegen die Beschreibung des Nebels oben stemmen."),
      gut.length||!weitere?h("ul","lamp-fuels",...(weitere?gut:rated).map(zeile)):null,weitere);
  }
  /** The new world is asked for twice, on the page itself. */
  aufgeben=false;
  textbook(v:View) {
    const {g}=v;
    const names:Record<string,string>={quest:"Anliegen",lamp:"Laterne",codex:"Kodex",ring:"Ring",fight:"Kampf",journey:"Weg",garten:"Garten",bluete:"Nebelblüte",ausbau:"Ausbau",geheimnis:"Leute",vertrauen:"Leute",beichte:"Leute",geschichte:"Leute",boss:"Wächter"};
    const da=GK_POOL.filter(e=>g.known.includes(e.id)),zu=GK_POOL.filter(e=>!g.known.includes(e.id)),neuling=istNeu(g.s);
    const wahl=this.choices.get("lehrbuch")??"seiten",offen=neuling&&wahl==="chronik"?"seiten":wahl;
    const seiten:[string,string][]=[["seiten",`Seiten (${da.length})`],["handgriffe","Handgriffe"],...(neuling?[]:[["chronik","Chronik"] as [string,string]])];
    const reiter=h("nav","subtabs laden-reiter",...seiten.map(([id,name])=>{const x=button(name,()=>{this.choices.set("lehrbuch",id);this.aufgeben=false;v.refresh();},{key:"lehrbuch-"+id});if(id===offen)x.classList.add("on");x.setAttribute("aria-pressed",String(id===offen));return x;}));
    // Where the closed pages come from, said once instead of one empty page each
    const quellen=[...new Set(zu.flatMap(e=>e.from.map(x=>names[x.split(":")[0]!]??"")))].filter(Boolean);
    const inhalt=offen==="handgriffe"?handgriffeTeil():offen==="chronik"?chronikTeil(g,()=>v.changed()):[
      h("p","dim","Was in jeder Welt gilt. Es bleibt, wenn alles andere vergessen ist."),
      da.length?h("div","lehr-zeilen",...da.map(e=>h("article","lehr-zeile",h("span","small dim",`Seite ${GK_POOL.indexOf(e)+1}`),h("p","",e.text)))):empty("Noch steht nichts darin."),
      zu.length?h("p","small dim",`${zu.length} Seiten sind noch verschlossen. Neue gibt es für: ${quellen.join(", ")}.`):h("p","success","Alle Seiten sind beschrieben."),
    ];
    const ende=this.aufgeben
      ?h("div","notice",h("p","","Diese Welt aufgeben und eine neue beginnen? Das Lehrbuch bleibt, alles andere ist fort."),row(button("Welt aufgeben",()=>{this.aufgeben=false;v.close();g.newRun();},{key:"newrun-ja"}),button("Hierbleiben",()=>{this.aufgeben=false;v.refresh();},{key:"newrun-nein"})))
      :row(button("Neue Welt …",()=>{this.aufgeben=true;v.refresh();document.querySelector('[data-control="newrun-ja"]')?.scrollIntoView({block:"nearest"});},{cls:"quiet small",key:"newrun"}),h("span","small dim","Diese Welt: "+g.s.seed));
    return h("section","textbook",heading("Lehrbuch"),reiter,...inhalt,h("div","lehrbuch-ende",ende));
  }
  log(v:View) {
    const groups=new Map<number,typeof v.g.s.log>();
    for(const e of [...v.g.s.log].reverse()){const list=groups.get(e.day)??[];list.push(e);groups.set(e.day,list);}
    return h("section","log",heading("Protokoll"),...Array.from(groups,([d,items])=>h("section","log-day",h("h3","","Tag "+d),...items.map(l=>h("div","log-line "+l.kind,h("time","",l.time),h("span","",l.text))))),groups.size?null:empty("Noch nichts geschehen."));
  }
}
