import { statsListe } from "./nebel-ort.ts";
import { chronikEnde } from "./neue-welt.ts";
import type { StationId } from "../game/stationen.ts";
import { MOON_LABEL, PHASE_LABEL, WEATHER_LABEL } from "../magic/index.ts";
import { BALANCE } from "../game/balance.ts";
import { nebelOf } from "../game/nebel.ts";
import { GRENZE_ID } from "../game/journey.ts";
import { clockText, moonOf } from "../game/clock.ts";
import type { GameContent } from "../game/content.ts";
import { day, phase, type LogEntry, type RunState } from "../game/run.ts";
import { button, h } from "./dom.ts";
import type { Ort } from "../game/leitfaden.ts";
import { buecher, nachtWichtig } from "../game/einfuehrung.ts";
import { art, icon, type IconName } from "./icons.ts";
import { Bench } from "./werkbank.ts";
import { kettleScreen } from "./rezeptbuch.ts";
import { Notebook } from "./notizbuch.ts";
import { Books } from "./buecher.ts";
import { handgriffeEnde, beetSeite, bluetenSeite, kompostSeite, lehrlingSeite } from "./garten.ts";
import { reifeSeite, kelchSeite } from "./kunst.ts";
import { WorldControls } from "./weltbedienung.ts";
import type { View } from "./views.ts";
import { Gespraech } from "./gespraech.ts";
import { leuteBuch } from "./leute.ts";
import { blaetterBuch } from "./geschichte.ts";
import { holzschnitt } from "./holzschnitt.ts";
import { abschied, type Antwort } from "../game/gespraech.ts";
import { verlustGrund, waehleEnde } from "../game/geschichte.ts";
import { TASTE } from "../koop/partner.ts";

/** Books are carried and open anywhere; every other screen belongs to one station and opens only there. */
export type Book = "notizbuch" | "anliegen" | "leute" | "blaetter" | "inventar" | "protokoll";
export type StationScreen = "werkbank" | "kessel" | "verarbeiten" | "flamme" | "messen" | "beet" | "kompost" | "blueten" | "reifen" | "mischen" | "lehrling" | "sammeln" | "laden" | "laternen" | "lehrbuch" | "gespraech";
export type Tab = Book | StationScreen;
const TABS: readonly [Book,string,string,IconName][] = [
  ["notizbuch","Notizbuch","N","book"],["anliegen","Anliegen","Q","hand"],["leute","Leute","L","eye"],["blaetter","Blätter","M","book"],["inventar","Inventar","I","flask"],["protokoll","Protokoll","P","log"]
];
const STATION_SCREEN: Record<StationId, Tab> = {
  werkbank: "werkbank", feuer: "flamme", regal: "inventar", instrumente: "messen", beet: "beet", brunnen: "sammeln",
  kraemer: "laden", laterne: "laternen", lehrbuch: "lehrbuch", haus: "gespraech",
  reiferegal: "reifen", mischkelch: "mischen", trockengestell: "blueten", lehrlingspult: "lehrling", kompost: "kompost",
  braukessel: "kessel", moerser: "verarbeiten", feuerschale: "verarbeiten", bottich: "verarbeiten", destille: "verarbeiten", eiskiste: "verarbeiten", grabkiste: "verarbeiten", mondfenster: "verarbeiten",
};
/** The Codex picture of each book (public/icons/letzthof/book_*). */
const BOOK_ART: Record<Book,string> = { notizbuch:"book:notizbuch", anliegen:"ui:anliegen", leute:"stimmung:hope", blaetter:"frag:02", inventar:"book:inventar", protokoll:"book:protokoll" };
/** Title picture of each screen in the window's head. */
const SCREEN_ART: Partial<Record<Tab,string>> = { ...BOOK_ART, werkbank:"ui:werkbank", kessel:"ves:iron_voll", flamme:"heat:high", messen:"ins:HEAT", beet:"ui:garten", kompost:"ui:garten", blueten:"ui:garten", reifen:"ui:vorrat", mischen:"ves:iron_voll", lehrling:"ui:lehrbuch", sammeln:"ui:vorrat", laden:"coin:beutel", laternen:"lan:an", lehrbuch:"book:lehrbuch", verarbeiten:"proc:grind", gespraech:"zeiger:reden" };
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
  /** The keeper's life on a journey (it lasts from the gate and back), for the HUD. */
  leben?: { jetzt: number; max: number };
  /** Open pages (welcome, morning report, help, a found page, the title …) that hold the time and the keeper; a count, so they can lie on top of each other. */
  halte: number;
  /** Whether this keeper is out on the journey (in co-op the other one may have stayed at home). Set by the world. */
  aufPfad?(): boolean;
  /** Where the guide's next step happens, for the arrow in the world (leitfaden.ts writes it). */
  schrittOrt?: Ort;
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
  private uhr=h("div","hud-uhr");
  private nebel=h("div","hud-nebel");
  private rechts=h("div","hud-rechts");
  private hotbar=h("nav","hotbar");
  private body=h("div","body");
  private nav=h("nav","book-tabs");
  private titel=h("h2","fenster-titel");
  private titelBild=h("span","fenster-bild");
  private pauseButton:HTMLButtonElement;
  private speedButton:HTMLButtonElement;
  private waitButton:HTMLButtonElement;
  private lastContext="";
  private archiveOpen=new Set<string>();
  /** First run: which books are on the belt already (a new one glows until it is opened). */
  private gezeigt:ReadonlySet<Book>|null=null;
  private guertel(){
    const da=buecher(this.s),vorher=this.gezeigt;
    document.body.classList.toggle("noch-tag",!nachtWichtig(this.s));
    if(vorher&&vorher.size===da.size&&[...da].every(b=>vorher.has(b)))return;
    this.gezeigt=da;
    for(const b of [...this.hotbar.querySelectorAll<HTMLButtonElement>(".slot"),...this.nav.querySelectorAll<HTMLButtonElement>("button")]){
      const buch=b.dataset.tab as Book;
      if(vorher&&!vorher.has(buch)&&da.has(buch))b.classList.add("neu");
      b.hidden=!da.has(buch);
    }
  }
  private worldControls:WorldControls;

  constructor(private g:Game){
    this.wireRebrew();
    this.run=g.s;
    this.worldControls=new WorldControls({move:(dx,dy)=>g.move(dx,dy),use:()=>g.use()});
    this.pauseButton=button("",()=>this.pause(),{cls:"hud-knopf pause-button",title:"Pause (Umschalt+Leertaste)",key:"pause"});
    this.speedButton=button("1×",()=>this.faster(),{cls:"hud-knopf speed-button",title:"Zeit schneller (T)",key:"speed"});
    this.stats.tabIndex=0;this.stats.setAttribute("aria-label","Tagesdaten und Nebelstufe");
    this.waitButton=button("Bis zum Morgen",()=>this.untilDawn(),{cls:"hud-knopf wait-button",title:"Die Nacht abwarten (Z)",key:"wait"});
    this.stats.append(this.uhr,this.nebel,this.rechts);
    this.hud.append(this.stats);
    // The books sit in a bar at the bottom, one slot each with its key: always in reach, like tools on a belt.
    this.hotbar.setAttribute("aria-label","Bücher");
    for(const [tab,label,key,symbol] of TABS){
      const b=button("",()=>this.isOpen()&&this.tab===tab&&!this.station?this.close():this.open(tab),{cls:"slot",key:"hot-"+tab,title:label+" ("+key+")"});
      b.dataset.tab=tab;b.setAttribute("aria-label",label);b.setAttribute("aria-keyshortcuts",key);
      b.append(art(BOOK_ART[tab],symbol),h("span","slot-name",label),h("kbd","",key));
      this.hotbar.append(b);
    }
    document.body.append(this.hotbar);
    this.nav.setAttribute("aria-label","Bücher");
    for(const [tab,label,key,symbol] of TABS){
      const b=button("",()=>this.open(tab),{key:"tab-"+tab,title:label+" ("+key+")"});
      b.dataset.tab=tab;
      b.setAttribute("aria-label",label);
      b.setAttribute("aria-keyshortcuts",key);
      b.append(art(BOOK_ART[tab],symbol),h("span","tab-name",label),h("kbd","",key));
      this.nav.append(b);
    }
    const close=button("✕",()=>this.close(),{cls:"close-button",title:"Schließen (Esc)",key:"close"});
    close.setAttribute("aria-label","Schließen");
    const header=h("header","book-header",h("div","binding",this.titelBild,this.titel,h("kbd","esc-hinweis",TASTE.zurueck),close));
    this.panel.setAttribute("aria-label","Bücher der Werkstatt");
    this.panel.append(this.nav,header,this.body);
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
      const t=TABS.find(([, ,key])=>key.toLowerCase()===e.key.toLowerCase())??(e.key.toLowerCase()==="v"?TABS.find(([b])=>b==="inventar"):undefined);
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
  /** Waits for dawn (Z, or the bed in the workshop). False when it is not yet evening. */
  untilDawn():boolean{
    if(!this.canWait())return false;
    const left=BALANCE.daySeconds-(this.s.time%BALANCE.daySeconds)+1;
    this.close();
    this.g.debugAdvance(left);
    return true;
  }
  /** Notebook -> bench: lay a fact's recipe on the bench (the keeper still walks there and brews). */
  private wireRebrew(){
    this.notebook.onPlan=e=>{
      this.bench.steps=e.steps.map(st=>({...st}));this.bench.vessel=e.vessel;this.bench.heat=e.heat;this.bench.probe=e.probe;
      this.notify(`Der Prüfversuch liegt auf der Werkbank bereit. Brau ihn bei ${PHASE_LABEL[e.cond.phase]}.`,"info");
    };
    this.notebook.onRebrew=f=>{
      this.bench.steps=f.exp.steps.map(st=>({...st}));this.bench.vessel=f.exp.vessel;this.bench.heat=f.exp.heat;this.bench.probe=false;
      this.notify(`Versuch ${this.s.facts.indexOf(f)+1} liegt auf der Werkbank bereit. Geh hin und brau.`,"info");
    };
  }
  private faster(){const steps=[1,2,4];this.g.speed=steps[(steps.indexOf(this.g.speed)+1)%steps.length]!;this.renderHud();if(this.g.speed>1)this.notify(`Die Zeit läuft ${this.g.speed}× so schnell.`);}
  private syncRun(){
    if(this.run===this.s)return;
    this.run=this.s;this.gezeigt=null;this.bench=new Bench();this.notebook=new Notebook();this.wireRebrew();this.books=new Books();this.archiveOpen.clear();this.lastContext="";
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
    this.worldControls.releaseAll();this.tab=tab;this.panel.hidden=false;
    for(const b of document.querySelectorAll(`.hotbar .slot.neu[data-tab="${tab}"],.book-tabs .neu[data-tab="${tab}"]`))b.classList.remove("neu");
    this.panel.dataset.tab=tab;
    for(const b of this.hotbar.querySelectorAll<HTMLButtonElement>(".slot"))b.classList.toggle("on",!this.station&&b.dataset.tab===tab);
    this.render();
    if(switched&&this.station){this.body.scrollTop=0;this.hauptknopf()?.focus({preventScroll:true});}
    else if(switched){this.body.scrollTop=0;this.nav.querySelector<HTMLButtonElement>('[data-tab="'+tab+'"]')?.focus({preventScroll:true});}
  }
  /** At a station the main action (the red seal) has the focus: E opens the place, Enter does what one came for. */
  private hauptknopf(){return this.station?.id==="haus"?null:[...this.body.querySelectorAll<HTMLButtonElement>("button.primary:enabled")].find(b=>b.offsetParent)??null;}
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
    const wasOpen=this.isOpen();this.panel.hidden=true;
    for(const b of this.hotbar.querySelectorAll(".slot"))b.classList.remove("on");
    if(wasOpen&&document.activeElement instanceof HTMLElement&&(this.panel.contains(document.activeElement)||this.hotbar.contains(document.activeElement)))document.activeElement.blur();
  }
  notify(text:string,kind?:LogEntry["kind"]){this.g.toast(text,kind);}
  /** The journey this keeper is on: in co-op the other one may be out alone. */
  private get weg(){return this.g.aufPfad?.()===false?null:this.s.journey;}
  private context(){
    const s=this.s;
    return [day(s),phase(s),s.weather,s.ring,this.g.where,this.weg?.requestId??"",this.g.known.join(","),s.lost].join("|");
  }
  renderHud(){
    this.syncRun();this.guertel();
    this.worldControls.showExpedition(!!this.weg);
    const s=this.s,location=this.weg?(this.weg.requestId===GRENZE_ID?"Grenzpfad":"Pfad im Nebel"):{werkstatt:"Werkstatt",garten:"Garten",dorf:"Letzthof"}[this.g.where];
    const ph=phase(s),moon=moonOf(day(s));
    const tagAnteil=(s.time%BALANCE.daySeconds)/BALANCE.daySeconds;
    const bogen=h("div","hud-tagbogen",h("i",""));
    (bogen.firstElementChild as HTMLElement).style.left=(tagAnteil*100).toFixed(1)+"%";
    bogen.title=`${PHASE_LABEL[ph]} · ${clockText(s.time)}`;
    this.uhr.dataset.phase=ph;
    this.uhr.replaceChildren(
      h("div","hud-uhr-kopf",art("zeit:"+ph,"moon"),h("div","hud-uhr-text",h("strong","hud-tag","Tag "+day(s)),h("span","hud-zeit",clockText(s.time)),h("span","hud-phase",PHASE_LABEL[ph]))),
      bogen,
      h("div","hud-wetter",h("span","",art("wetter:"+s.weather,"moon"),WEATHER_LABEL[s.weather]),h("span","",art("mond:"+moon,"moon"),MOON_LABEL[moon])),
      h("div","hud-knoepfe",this.pauseButton,this.speedButton,this.waitButton),
    );
    // The fog as ten marks that fill up; the last three burn red. Nothing on screen matters more.
    const max=BALANCE.fogLossLevel,f=Math.max(0,Math.min(max,s.fog));
    const marks=h("div","nebel-marken",...Array.from({length:max},(_,i)=>h("i",(i<f?"voll":"")+(i>=max-3?" rand":""))));
    marks.setAttribute("role","meter");marks.setAttribute("aria-label","Nebelstufe");marks.setAttribute("aria-valuemin","0");marks.setAttribute("aria-valuemax",String(max));marks.setAttribute("aria-valuenow",String(f));
    // Out on a path the keeper's life stands where the ring is named at home (also fits a phone)
    const l=s.journey?this.g.leben:undefined,leben=l?h("strong","hud-leben"+(l.jetzt<=l.max*0.3?" schuld":""),`♥ ${l.jetzt}`):null;
    if(leben)leben.title=`Dein Leben auf diesem Weg: ${l!.jetzt} von ${l!.max}`;
    this.nebel.classList.toggle("hoch",s.fog>=max-3);
    this.nebel.replaceChildren(h("div","nebel-kopf",h("span","hud-label","Nebel"),h("strong","",f+" / "+max)),marks,h("div","nebel-fuss",leben??h("span","",nebelOf(s).grenze==="kompass"?"An der Grenze":"Ring "+s.ring)));
    const coins=h("span","hud-pill hud-muenzen",art("ui:coin","log"),h("strong","",s.coins));coins.title=s.coins<0?"Schulden beim Krämer":"Münzen";coins.classList.toggle("schuld",s.coins<0);
    const ort=h("span","hud-pill hud-ort",art(this.weg?"nebel:dense":this.g.where==="werkstatt"?"ui:werkbank":this.g.where==="garten"?"ui:garten":"ui:dorf","eye"),h("span","",location));ort.title="Ort";
    this.rechts.replaceChildren(coins,ort);
    this.pauseButton.replaceChildren(h("span","hud-knopf-zeichen",this.g.paused?"▶":"❚❚"));
    this.pauseButton.setAttribute("aria-label",this.g.paused?"Fortsetzen":"Pause");
    document.body.classList.toggle("pausiert",this.g.paused);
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
      g:this.g,refresh:()=>this.render(),notify:(text,kind)=>this.notify(text,kind),close:()=>this.close(),book:tab=>this.open(tab),
      changed:(text,kind)=>{this.g.save();if(text)this.notify(text,kind);this.render();this.renderHud();}
    };
    const screen=({werkbank:()=>this.bench.render(view),kessel:()=>kettleScreen(view),flamme:()=>this.bench.fire(view),notizbuch:()=>this.notebook.render(view),anliegen:()=>this.books.requests(view,this.focus),inventar:()=>this.books.inventory(view),
      beet:()=>beetSeite(view,this.station?.index??0),kompost:()=>kompostSeite(view),blueten:()=>bluetenSeite(view),reifen:()=>reifeSeite(view),mischen:()=>kelchSeite(view),lehrling:()=>lehrlingSeite(view),verarbeiten:()=>this.books.processing(view,this.station?.id??"moerser"),sammeln:()=>this.books.gather(view),laden:()=>this.books.shop(view),messen:()=>this.books.measure(view),
      laternen:()=>this.books.lamps(view),lehrbuch:()=>this.books.textbook(view),gespraech:()=>this.gespraech.render(view,(vw,f,antwort)=>this.books.requests(vw,f,true,antwort)),leute:()=>leuteBuch(view),blaetter:()=>blaetterBuch(view),protokoll:()=>this.books.log(view)} as Record<Tab,()=>HTMLElement>)[this.tab]();
    // The screen's own heading moves into the window's head: one big title, nothing repeated below it.
    const kopf=screen.querySelector<HTMLElement>(":scope > .section-head h2, :scope > h2");
    this.titel.textContent=kopf?.textContent??"";
    this.panel.setAttribute("aria-label",this.titel.textContent||"Bücher der Werkstatt");
    if(kopf){const sh=kopf.closest(".section-head");kopf.remove();if(sh&&!sh.textContent?.trim())sh.remove();}
    const proc:Record<string,string>={moerser:"proc:grind",feuerschale:"proc:burn",bottich:"proc:steep",destille:"proc:distil",eiskiste:"proc:freeze",grabkiste:"proc:bury",mondfenster:"proc:moonlight"};
    const bildKey=this.tab==="verarbeiten"?proc[this.station?.id??""]??"proc:grind":SCREEN_ART[this.tab];
    this.titelBild.replaceChildren(bildKey?art(bildKey,"book"):icon("book"));
    this.body.replaceChildren(screen);
    for(const el of this.body.querySelectorAll<HTMLDetailsElement>("details[data-control]"))el.open=this.archiveOpen.has(el.dataset.control!);
    this.body.scrollTop=top;
    if(oldFocus){
      const next=Array.from(this.body.querySelectorAll<HTMLElement>("[data-control]")).find(el=>el.dataset.control===oldFocus);
      if(next&&!(next instanceof HTMLButtonElement&&next.disabled)&&!(next instanceof HTMLSelectElement&&next.disabled)){
        next.focus({preventScroll:true});if(next instanceof HTMLTextAreaElement&&selection)next.setSelectionRange(...selection);
      }else (this.station?this.hauptknopf():this.nav.querySelector<HTMLButtonElement>(".on"))?.focus({preventScroll:true});
    }
  }
}

export function lostScreen(g:Game){
  if(document.querySelector(".lost"))return;
  // The ending that fits how this run was lost (content/geschichte/enden.json), else the plain line
  const ende=waehleEnde(g.s,g.c,"niederlage",verlustGrund(g.s));g.save();
  const root=h("div","lost",h("section","lost-page",h("h2","",ende?.titel??"Letzthof hat dich vergessen."),ende?holzschnitt(ende.id,"ende"):null,ende?h("p","ende-text",ende.text):null,h("p","dim",`Das Lehrbuch bleibt (${g.known.length} ${g.known.length===1?"Seite":"Seiten"}).`),chronikEnde(g),handgriffeEnde(),statsListe(g)));
  root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Letzthof hat dich vergessen");
  const background=["hud","panel","spiel"].map(id=>document.getElementById(id)!).filter(Boolean);
  for(const el of background)el.inert=true;
  const again=button("Neue Welt",()=>{root.remove();for(const el of background)el.inert=false;g.newRun();},{cls:"primary"});
  root.firstElementChild!.append(again);
  document.body.append(root);again.focus({preventScroll:true});
}
export type { Theory } from "../game/knowledge.ts";
