import { statsListe } from "./nebel-ort.ts";
import type { StationId } from "../game/stationen.ts";
import { MOON_LABEL, PHASE_LABEL, WEATHER_LABEL } from "../magic/index.ts";
import { BALANCE } from "../game/balance.ts";
import { nebelOf } from "../game/nebel.ts";
import { GRENZE_ID } from "../game/journey.ts";
import { clockText, moonOf } from "../game/clock.ts";
import type { GameContent } from "../game/content.ts";
import { day, phase, type LogEntry, type RunState } from "../game/run.ts";
import { button, h, meter } from "./dom.ts";
import { art, icon, type IconName } from "./icons.ts";
import { Bench } from "./werkbank.ts";
import { kettleScreen } from "./rezeptbuch.ts";
import { Notebook } from "./notizbuch.ts";
import { Books } from "./buecher.ts";
import { WorldControls } from "./weltbedienung.ts";
import type { View } from "./views.ts";
import { Gespraech, chronikBuch } from "./gespraech.ts";
import { abschied, type Antwort } from "../game/gespraech.ts";

/** Books are carried and open anywhere; every other screen belongs to one station and opens only there. */
export type Book = "notizbuch" | "anliegen" | "leute" | "inventar" | "protokoll";
export type StationScreen = "werkbank" | "kessel" | "verarbeiten" | "flamme" | "messen" | "beet" | "sammeln" | "laden" | "laternen" | "lehrbuch" | "gespraech";
export type Tab = Book | StationScreen;
const TABS: readonly [Book,string,string,IconName][] = [
  ["notizbuch","Notizbuch","N","book"],["anliegen","Anliegen","Q","hand"],["leute","Leute","L","eye"],["inventar","Inventar","I","flask"],["protokoll","Protokoll","P","log"]
];
const STATION_SCREEN: Record<StationId, Tab> = {
  werkbank: "werkbank", feuer: "flamme", regal: "inventar", instrumente: "messen", beet: "beet", brunnen: "sammeln",
  kraemer: "laden", laterne: "laternen", lehrbuch: "lehrbuch", haus: "gespraech",
  braukessel: "kessel", moerser: "verarbeiten", feuerschale: "verarbeiten", bottich: "verarbeiten", destille: "verarbeiten", eiskiste: "verarbeiten", grabkiste: "verarbeiten", mondfenster: "verarbeiten",
};
const isBook = (t: Tab): t is Book => TABS.some(([b]) => b === t);
export type Game = {
  s: RunState;
  readonly c: GameContent;
  known: string[];
  where: "werkstatt"|"dorf"|"garten";
  save(): void;
  /** Shows a message; kind colours it like the log (info, danger, win, fog, voice). */
  toast(text: string, kind?: LogEntry["kind"]): void;
  onJourney(requestId: number): void;
  /** Walk player 1 (on-screen pad): -1, 0 or 1 per axis, same collision and fog rules as WASD. 0,0 stops. */
  move(dx: -1 | 0 | 1, dy: -1 | 0 | 1): void;
  /** Use the nearest place, like E. */
  use(): void;
  /** Testing only: let time pass with all phase events (nights resolve, beds grow). */
  debugAdvance(seconds: number): void;
  paused: boolean;
  /** Time speed (1, 2 or 4), T in the world. Real seconds times speed = game seconds. */
  speed: number;
  newRun(): void;
};

export class App {
  tab:Tab="notizbuch";
  /** The station whose screen is open (null: a book is open). Its place, to close the screen when the keeper walks away. */
  station: { id: StationId; index?: number; x: number; y: number } | null = null;
  private bench = new Bench();
  private notebook = new Notebook();
  private books = new Books();
  private run:RunState;
  private panel=document.getElementById("panel")!;
  private hud=document.getElementById("hud")!;
  private toastBox=document.getElementById("toast")!;
  private stats=h("div","hud-stats");
  private coin=art("ui:coin","log");
  private mobileFog=h("div","hud-mobile-fog");
  private body=h("div","body");
  private nav=h("nav","book-tabs");
  private booksButton:HTMLButtonElement;
  private pauseButton:HTMLButtonElement;
  private speedButton:HTMLButtonElement;
  private waitButton:HTMLButtonElement;
  private lastContext="";
  private archiveOpen=new Set<string>();
  private worldControls:WorldControls;

  constructor(private g:Game){
    this.wireRebrew();
    this.run=g.s;
    this.worldControls=new WorldControls({move:(dx,dy)=>g.move(dx,dy),use:()=>g.use()});
    this.booksButton=button("Bücher",()=>this.isOpen()?this.close():this.open(isBook(this.tab)?this.tab:"notizbuch"),{cls:"books-button",key:"books"});
    this.booksButton.prepend(icon("book"));
    this.booksButton.setAttribute("aria-controls","panel");
    this.booksButton.setAttribute("aria-expanded","false");
    this.pauseButton=button("Pause",()=>this.pause(),{cls:"pause-button",title:"Umschalt+Leertaste",key:"pause"});
    this.speedButton=button("1×",()=>this.faster(),{cls:"pause-button speed-button",title:"Zeit schneller (T)",key:"speed"});
    this.stats.tabIndex=0;this.stats.setAttribute("aria-label","Tagesdaten und Nebelstufe");
    this.waitButton=button("Bis zum Morgen",()=>this.untilDawn(),{cls:"pause-button wait-button",title:"Die Nacht abwarten (Z)",key:"wait"});
    this.hud.append(this.stats,this.mobileFog,this.waitButton,this.speedButton,this.pauseButton,this.booksButton);
    this.nav.setAttribute("aria-label","Bücher");
    for(const [tab,label,key,symbol] of TABS){
      const b=button("",()=>this.open(tab),{key:"tab-"+tab,title:label+" ("+key+")"});
      b.dataset.tab=tab;
      b.setAttribute("aria-label",label);
      b.setAttribute("aria-keyshortcuts",key);
      b.append(icon(symbol),h("span","tab-name",label),h("kbd","",key));
      this.nav.append(b);
    }
    const close=button("Schließen",()=>this.close(),{cls:"close-button",title:"Esc",key:"close"});
    close.append(h("kbd","","Esc"));
    const header=h("header","book-header",h("div","binding",art("ui:bench","flask"),h("span","","Die letzte Werkstatt"),close),this.nav);
    this.panel.setAttribute("aria-label","Bücher der Werkstatt");
    this.panel.append(header,this.body);
    this.toastBox.setAttribute("role","status");
    this.toastBox.setAttribute("aria-live","polite");
    this.toastBox.setAttribute("aria-relevant","additions text");
    // Every toast now carries its kind from the source; only the limit of three stays here.
    new MutationObserver(()=>{while(this.toastBox.childElementCount>3)this.toastBox.firstElementChild?.remove();}).observe(this.toastBox,{childList:true});
    new ResizeObserver(()=>document.documentElement.style.setProperty("--toast-height",this.toastBox.offsetHeight+"px")).observe(this.toastBox);
    window.addEventListener("keydown",e=>{
      if(document.querySelector(".kampf,.lost,.seite,.titel"))return;
      if(e.key==="Escape"&&this.isOpen()){e.preventDefault();this.close();return;}
      if(e.key===" "&&e.shiftKey&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();this.pause();return;}
      if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||(e.target instanceof HTMLElement && (e.target.closest("input,textarea,select,[contenteditable=true]"))))return;
      if(e.key.toLowerCase()==="t"){e.preventDefault();this.faster();return;}
      if(e.key.toLowerCase()==="z"){e.preventDefault();this.untilDawn();return;}
      const t=TABS.find(([, ,key])=>key.toLowerCase()===e.key.toLowerCase())??(e.key.toLowerCase()==="v"?TABS[2]:undefined);
      if(t){e.preventDefault();this.open(t[0]);}
    });
    // Bei Texteingaben erhalten native Felder die Zeichen, nicht die Welt.
    for(const name of ["keydown","keyup"] as const)this.panel.addEventListener(name,e=>{
      if(e.target instanceof HTMLElement && e.target.closest("input,textarea,select")){
        if(e.key==="Escape"&&name==="keydown"){e.preventDefault();this.close();}
        else if(e.key===" "&&e.shiftKey&&name==="keydown"&&!e.repeat){e.preventDefault();this.pause();}
        e.stopPropagation();
      }
    });
  }
  get s(){return this.g.s;}
  isOpen(){return !this.panel.hidden;}
  private pause(){this.g.paused=!this.g.paused;this.g.save();this.renderHud();}
  /** Dusk and night in the village: wait for dawn in one go (the night resolves as usual). Not on a path. */
  private canWait(){const ph=phase(this.s);return (ph==="dusk"||ph==="night")&&!this.s.journey&&!this.s.lost&&!document.querySelector(".kampf");}
  private untilDawn(){
    if(!this.canWait())return;
    const left=BALANCE.daySeconds-(this.s.time%BALANCE.daySeconds)+1;
    this.close();
    this.g.debugAdvance(left);
  }
  /** Notebook -> bench: lay a fact's recipe on the bench (the keeper still walks there and brews). */
  private wireRebrew(){
    this.notebook.onRebrew=f=>{
      this.bench.steps=f.exp.steps.map(st=>({...st}));this.bench.vessel=f.exp.vessel;this.bench.heat=f.exp.heat;this.bench.probe=false;
      this.notify(`Versuch ${this.s.facts.indexOf(f)+1} liegt auf der Werkbank bereit. Geh hin und brau.`,"info");
    };
  }
  private faster(){const steps=[1,2,4];this.g.speed=steps[(steps.indexOf(this.g.speed)+1)%steps.length]!;this.renderHud();if(this.g.speed>1)this.notify(`Die Zeit läuft ${this.g.speed}× so schnell.`);}
  private syncRun(){
    if(this.run===this.s)return;
    this.run=this.s;this.bench=new Bench();this.notebook=new Notebook();this.wireRebrew();this.books=new Books();this.archiveOpen.clear();this.lastContext="";
    this.close();this.tab="notizbuch";
  }
  /** Talking to someone: their requests on top, marked. */
  private focus:string|null=null;
  talkTo(villagerId:string, at:{x:number;y:number;index?:number}, auftakt:readonly Antwort[]=[]){
    this.focus=villagerId;
    this.gespraech.beginne(villagerId,auftakt);
    this.openStation("haus",at);
  }
  private gespraech=new Gespraech();
  /** Opens a book. Station screens cannot be opened this way: only by standing at the station (openStation). */
  open(tab:Tab){
    if(!isBook(tab))return;
    this.station=null;
    this.show(tab);
  }
  private show(tab:Tab){
    if(this.s.lost||document.querySelector(".kampf,.lost"))return;
    this.syncRun();
    this.panel.classList.toggle("at-station",!!this.station);
    const switched=this.tab!==tab||!this.isOpen();
    this.worldControls.releaseAll();this.tab=tab;this.panel.hidden=false;this.panel.dataset.tab=tab;
    this.booksButton.setAttribute("aria-expanded","true");
    this.render();
    if(switched){this.body.scrollTop=0;this.nav.querySelector<HTMLButtonElement>('[data-tab="'+tab+'"]')?.focus({preventScroll:true});}
  }
  /** A station in the world was used (docs/STATIONEN.md). The HTML UI still maps it to a tab; UI-2 gives each its own screen. */
  openStation(id:StationId, at:{x:number;y:number;index?:number}){
    this.station={id,index:at.index,x:at.x,y:at.y};
    this.show(STATION_SCREEN[id]);
  }
  /** Called every frame with the keeper's tile: walking away from the station closes its screen. */
  leftStation(tile:{x:number;y:number}){
    if(this.station&&this.isOpen()&&Math.hypot(tile.x-this.station.x,tile.y-this.station.y)>2.5){
      // Walking away from a talk: sometimes a goodbye follows you (voice bank farewell)
      const bye=this.station.id==="haus"&&this.gespraech.mit?abschied(this.s,this.g.c,this.gespraech.mit):null;
      this.close();
      if(bye)this.g.toast(bye,"voice");
    }
  }
  close(){
    this.station=null;this.focus=null;
    const wasOpen=this.isOpen();this.panel.hidden=true;this.booksButton.setAttribute("aria-expanded","false");
    if(wasOpen)this.booksButton.focus({preventScroll:true});
  }
  notify(text:string,kind?:LogEntry["kind"]){this.g.toast(text,kind);}
  private context(){
    const s=this.s;
    return [day(s),phase(s),s.weather,s.ring,this.g.where,s.journey?.requestId??"",this.g.known.join(","),s.lost].join("|");
  }
  renderHud(){
    this.syncRun();
    this.worldControls.showExpedition(!!this.s.journey);
    const s=this.s,location=s.journey?(s.journey.requestId===GRENZE_ID?"Grenzpfad":"Pfad im Nebel"):{werkstatt:"Werkstatt",garten:"Garten",dorf:"Letzthof"}[this.g.where];
    const fog=()=>meter(s.fog,BALANCE.fogLossLevel,s.fog>=7?"high-fog":"fog-meter","Nebelstufe");
    const stat=(label:string,value:string|number)=>h("span","hud-stat",h("span","hud-label",label),h("strong","",value));
    const coins=stat("Münzen",s.coins);
    coins.prepend(this.coin);
    this.stats.replaceChildren(
      h("div","hud-group hud-clock",stat("Tag",day(s)),stat(clockText(s.time),PHASE_LABEL[phase(s)])),
      h("div","hud-group",stat("Wetter",WEATHER_LABEL[s.weather]),stat("Mond",MOON_LABEL[moonOf(day(s))])),
      h("span","hud-stat fog-stat",h("span","hud-label","Nebel "+s.fog+"/"+BALANCE.fogLossLevel),fog()),
      h("div","hud-group",stat("Ring",nebelOf(s).grenze==="kompass"?"Grenze":s.ring),coins),
      h("div","hud-group",stat("Ort",location))
    );
    this.mobileFog.replaceChildren(h("span","hud-label","Nebel "+s.fog+"/"+BALANCE.fogLossLevel),fog());
    this.pauseButton.textContent=this.g.paused?"Fortsetzen":"Pause";
    this.waitButton.hidden=!this.canWait();
    this.speedButton.textContent=this.g.speed+"×";this.speedButton.classList.toggle("on",this.g.speed>1);
    this.pauseButton.setAttribute("aria-pressed",String(this.g.paused));
    if(this.isOpen() && this.lastContext!==this.context())this.render();
  }
  render(){
    this.syncRun();if(!this.isOpen())return;
    this.lastContext=this.context();
    const oldFocus=document.activeElement instanceof HTMLElement&&this.body.contains(document.activeElement)?document.activeElement.dataset.control:undefined;
    const selection=document.activeElement instanceof HTMLTextAreaElement?[document.activeElement.selectionStart,document.activeElement.selectionEnd] as const:null;
    const top=this.body.scrollTop;
    for(const el of this.body.querySelectorAll<HTMLDetailsElement>("details[data-control]")){
      if(el.open)this.archiveOpen.add(el.dataset.control!);else this.archiveOpen.delete(el.dataset.control!);
    }
    for(const b of this.nav.querySelectorAll("button")){const active=b.dataset.tab===this.tab;b.classList.toggle("on",active);b.setAttribute("aria-pressed",String(active));}
    const view:View={
      g:this.g,refresh:()=>this.render(),notify:(text,kind)=>this.notify(text,kind),close:()=>this.close(),
      changed:(text,kind)=>{this.g.save();if(text)this.notify(text,kind);this.render();this.renderHud();}
    };
    const screen=({werkbank:()=>this.bench.render(view),kessel:()=>kettleScreen(view),flamme:()=>this.bench.fire(view),notizbuch:()=>this.notebook.render(view),anliegen:()=>this.books.requests(view,this.focus),inventar:()=>this.books.inventory(view),
      beet:()=>this.books.bed(view,this.station?.index??0),verarbeiten:()=>this.books.processing(view,this.station?.id??"moerser"),sammeln:()=>this.books.gather(view),laden:()=>this.books.shop(view),messen:()=>this.books.measure(view),
      laternen:()=>this.books.lamps(view),lehrbuch:()=>this.books.textbook(view),gespraech:()=>this.gespraech.render(view,(vw,f)=>this.books.requests(vw,f,true)),leute:()=>chronikBuch(view),protokoll:()=>this.books.log(view)} as Record<Tab,()=>HTMLElement>)[this.tab]();
    this.body.replaceChildren(screen);
    for(const el of this.body.querySelectorAll<HTMLDetailsElement>("details[data-control]"))el.open=this.archiveOpen.has(el.dataset.control!);
    this.body.scrollTop=top;
    if(oldFocus){
      const next=Array.from(this.body.querySelectorAll<HTMLElement>("[data-control]")).find(el=>el.dataset.control===oldFocus);
      if(next&&!(next instanceof HTMLButtonElement&&next.disabled)&&!(next instanceof HTMLSelectElement&&next.disabled)){
        next.focus({preventScroll:true});if(next instanceof HTMLTextAreaElement&&selection)next.setSelectionRange(...selection);
      }else this.nav.querySelector<HTMLButtonElement>(".on")?.focus({preventScroll:true});
    }
  }
}

export function lostScreen(g:Game){
  if(document.querySelector(".lost"))return;
  const root=h("div","lost",h("section","lost-page",h("h2","","Letzthof hat dich vergessen."),h("p","dim",`Das Lehrbuch bleibt (${g.known.length} ${g.known.length===1?"Seite":"Seiten"}).`),statsListe(g)));
  root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Letzthof hat dich vergessen");
  const background=["hud","panel","spiel"].map(id=>document.getElementById(id)!).filter(Boolean);
  for(const el of background)el.inert=true;
  const again=button("Neue Welt",()=>{root.remove();for(const el of background)el.inert=false;g.newRun();},{cls:"primary"});
  root.firstElementChild!.append(again);
  document.body.append(root);again.focus();
}
export type { Theory } from "../game/knowledge.ts";
