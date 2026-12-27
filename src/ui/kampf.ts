import { EFFECTS, vesselById } from "../magic/index.ts";
import { KAMPF, QTE, WINDOW, type Grade } from "../combat/werte.ts";
import { RING_CURVES } from "../combat/werte.ts";
import { STIL, attackName, balken, blowPreview, wardHolds, drinkCost, eigenart, fensterMult, throwCost, blowType, isMirroring, canAct, endRound, enemyPlan, enemyResolve, fightTells, intentOf, strikeBonus, judgeDefense, judgeTiming, makeZone, playerAct, potionAction, statusList, zugHinweis, type Action, type Attack, type Fight, type PotionLike, type Telegraph, type Zeichen } from "../combat/fight.ts";
import { button, empty, h, meter, row } from "./dom.ts";
import { art, icon } from "./icons.ts";
import { durch, greife, handle, zeigt, type Runde } from "../combat/zuzweit.ts";
import { FIGUR, TASTE } from "../koop/partner.ts";
import "./kampf-juice.css";
import "./kampf-takt.css";

type PotionView = PotionLike & {readonly effect:string|null;readonly known:boolean;readonly seen?:string};
const runden=(n:number)=>`${n} ${n===1?"Runde":"Runden"}`;
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const gradeText:Record<Grade,string>={meister:"Meistertreffer!",perfect:"Genau getroffen",good:"Gut getroffen",miss:"Daneben"};
/** The announcement as Nebelakten shows it: the attack, one mark per blow with its damage and type, warnings. */
export function ansage(t:Telegraph):{titel:string;zahl:string;tags:string}{
  const n=t.blows.length,ruht=!n&&t.behaviour!=="sammeln"&&!t.verborgen;
  return {titel:n?t.attack:ruht?"nichts":t.behaviour==="sammeln"?"Holt aus":t.short,zahl:n?`${n} ${n===1?"Schlag":"Schläge"}`:"",tags:t.tags.join(" · ")};
}
const hieb=(b:Telegraph["blows"][number])=>{
  const e=h("span","hieb "+(b.note==="fängt"?"gefangen":b.note==="doppelt"?"doppelt":b.kind==="heavy"?"schwer":b.kind),h("i",""),h("b","",String(b.dmg))," "+(b.kind==="echo"?"Echo ":"")+b.type+(b.note==="fängt"?", dein Trank fängt es":b.note==="doppelt"?", dein Trank macht es schlimmer":""));
  return e;
};
const BASE=import.meta.env.BASE_URL;
/** Codex art (public/art/kampf): the stage behind the fight, by ring; the first boss stands at the well. */
const BUEHNE=["dorfrand","moor","kraehenwald","spiegelsee","nebelgrenze"];
export const buehneFuer=(c:{ring:number;id:string})=>c.id==="flutmutter"?"brunnen":BUEHNE[Math.max(0,Math.min(4,c.ring))]!;
/** Pictures of a form changing: some bosses have their own (the Nebelkern three). */
const WANDEL:Record<string,readonly string[]>={flutmutter:[""],stimmlose:[""],kraehenmutter:[""],spiegelmann:[""],nebelkern:["_01","_02","_03"]};
/** The creature's picture: lurking (two frames), hit, or falling apart at 0 life. */
/** A button where the moment counts: it acts when touched, not when let go, and the click that follows does not count again. */
const sofort=(b:HTMLElement,los:()=>void)=>{
  b.addEventListener("pointerdown",e=>{e.preventDefault();los();});
  b.addEventListener("click",e=>{if(!e.detail)los();}); // keyboard, or .click() from the co-op keys
};
export const kreaturBild=(id:string,frame:number,hit:boolean,hp:number)=>`${BASE}art/kampf/kre_${id}_${hp<=0?"zerfall_03":hit?"getroffen":"lauern_0"+(frame%2+1)}.png`;
const pix=(src:string,alt:string)=>{const i=document.createElement("img");i.src=src;i.alt=alt;i.className="pix kampf-bild";i.draggable=false;return i;};

/**
 * The fight window. done(f) runs when it closes; ende(f) runs once when the fight is decided and returns the lines the
 * result screen shows (spoils), so the caller books the outcome before the keeper sees it.
 * runde: a boss for two (combat/zuzweit.ts). Each keeper has a window like this one; the steps that both must finish go
 * through the Runde, and what the other one does arrives in hoere().
 */
export function runFightUi(f:Fight,potions:PotionView[],done:(f:Fight)=>void,ende?:(f:Fight)=>string[],runde?:Runde){
  const root=h("div","kampf");
  root.style.setProperty("--buehne",`url("${BASE}art/kampf/buehne_${buehneFuer(f.creature)}.png")`);
  const foeImg=pix(kreaturBild(f.creature.id,0,false,f.creature.hp),f.creature.name);
  const keeperImg=pix(`${BASE}art/figuren/${FIGUR}_unten_stand.png`,"Du");
  const kennt=!!localStorage.getItem("lw-kampf-zuege");
  f.lage.tasche=potions.map(p=>p.id);
  /** A picture that takes over from lurking for a moment (attack, change of form, healed). */
  let gestellt:{bild:string;bis:number}|null=null;
  const stelle=(bild:string,ms:number)=>{gestellt={bild,bis:Date.now()+ms};foeImg.src=`${BASE}art/kampf/kre_${f.creature.id}_${bild}.png`;};
  /** It falls apart: hit, then three pictures of less and less of it. */
  const zerfalle=()=>{gestellt=null;[1,2,3].forEach(i=>setTimeout(()=>{if(!closed)foeImg.src=`${BASE}art/kampf/kre_${f.creature.id}_zerfall_0${i}.png`;},i*190));};
  /** What a brew did to this creature so far, by brew (shown on its button). */
  const erfahren=new Map<string,{text:string;gestalt:number}>();
  const sud=(p:PotionLike)=>p.form+JSON.stringify(p.exp);
  let frame=0,lastAp=f.keeper.ap,lastHp=f.creature.hp,lastMax=f.creature.hpMax,hitUntil=0,lastKeeperHp=f.keeper.hp;
  const blink=setInterval(()=>{frame++;if(f.creature.hp<=0)return;if(gestellt&&Date.now()<gestellt.bis&&f.creature.hp>0)return;gestellt=null;foeImg.src=kreaturBild(f.creature.id,frame,Date.now()<hitUntil,f.creature.hp);},520);
  root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Kampf im Nebel");
  root.tabIndex=-1;
  const background=["hud","panel","spiel"].map(id=>document.getElementById(id)!).filter(Boolean);
  for(const el of background)el.inert=true;
  const box=h("div","kbox geht-auf");box.addEventListener("animationend",e=>{if(e.target===box)box.classList.remove("geht-auf");});
  const head=h("header","fight-head"),logs=h("ol","klog"),stage=h("section","fight-stage");
  stage.setAttribute("aria-label","Kampfhandlung");
  logs.setAttribute("aria-label","Letzte sieben Kampfereignisse");
  logs.setAttribute("aria-live","polite");
  if(f.creature.boss){const n=h("div","boss-name",cap(f.creature.name));n.setAttribute("aria-hidden","true");root.append(n);setTimeout(()=>n.remove(),1700);}
  foeImg.classList.add("tritt-vor");foeImg.addEventListener("animationend",()=>foeImg.classList.remove("tritt-vor"),{once:true});
  box.append(head,stage,logs);root.append(box);document.body.append(root);
  let keys:((e:KeyboardEvent)=>void)|null=null;
  let closed=false;
  let busy=false;
  /** For two: what this window is doing (choosing, carrying out the move, defending, waiting for the other one, over). */
  let stand:"wahl"|"zug"|"abwehr"|"wartet"|"ende"="wartet";
  let planGezeigt:Attack[]|undefined;
  /** For two: brings the buttons of the open choice up to date (a bottle the other one took). */
  let auffrischen:(()=>void)[]=[];
  let raf=0;
  let delay:number|undefined;
  const keyHandler=(e:KeyboardEvent)=>{
    if(e.repeat){if(e.key===" "||e.key==="Shift")e.preventDefault();return;}
    keys?.(e);
  };
  window.addEventListener("keydown",keyHandler,true);
  /**
   * The fight's own clock: it stands still while no frames come (another tab, a locked phone, a hiccup), so no blow lands
   * unseen. uhr() is asked every frame of a timing bar or an attack; `frisch` starts a new one.
   */
  let versatz=0,letztesBild=0;
  const uhr=(frisch=false)=>{
    const roh=performance.now();
    if(!frisch&&roh-letztesBild>400)versatz+=roh-letztesBild;
    letztesBild=roh;
    return roh-versatz;
  };
  /** What a wound just took stays on the bar for a moment, pale, and then goes. */
  const spur=(vor:number,jetzt:number,max:number)=>{
    if(vor<=jetzt)return null;
    const e=h("i","spur");e.style.left=`${jetzt/max*100}%`;e.style.width=`${(vor-jetzt)/max*100}%`;return e;
  };
  const draw=()=>{
    const k=f.keeper,c=f.creature;
    if(c.hpMax!==lastMax){lastMax=c.hpMax;lastHp=c.hp;} // it drew itself up for two: no wound healed
    if(c.hp<lastHp){hitUntil=Date.now()+450;foeImg.src=kreaturBild(c.id,frame,true,1);if(c.hp<=0)zerfalle();ruck(foeImg,c.hp<=0?"zerfall":"zuck");zahl(foeImg,`−${lastHp-c.hp}`,"schaden"+(lastHp-c.hp>=8?" wuchtig":""));}
    else if(c.hp>lastHp){stelle("geheilt",600);zahl(foeImg,`+${c.hp-lastHp}`,"heil");}
    zeigeZeichen(f.zeichen.splice(0));
    if(k.hp<lastKeeperHp){ruck(keeperImg,"zuck");ruck(box,"wackeln");ruck(root,"rot");zahl(keeperImg,`−${lastKeeperHp-k.hp}`,"wunde");}
    else if(k.hp>lastKeeperHp)zahl(keeperImg,`+${k.hp-lastKeeperHp}`,"heil");
    const spurFoe=spur(lastHp,c.hp,c.hpMax),spurDu=spur(lastKeeperHp,k.hp,k.hpMax),apVor=lastAp;
    lastHp=c.hp;lastKeeperHp=k.hp;lastAp=k.ap;
    const concentration=h("div","concentration",...Array.from({length:KAMPF.apMax},(_,i)=>h("span",i<k.ap?i>=apVor?"filled neu":"filled":i<apVor?"weg":"")));
    concentration.setAttribute("aria-label",`Sammlung ${k.ap} von ${KAMPF.apMax}`);
    const st=statusList(f),intent=intentOf(f);
    const status=[f.open?`Blöße · nächster Schlag +${KAMPF.bloesse}`:"",strikeBonus(f)-(f.open?KAMPF.bloesse:0)>0?`Stock +${strikeBonus(f)-(f.open?KAMPF.bloesse:0)}`:"",f.salve?`Gesalbter Stock · ${f.salve.strikes} Schläge`:"",f.smoke?`Rauch · ${runden(f.smoke.turns)}`:"",f.ward?`Bann · ${runden(f.ward.turns)}`:"",k.kTurns?`Trankwirkung · ${runden(k.kTurns)}`:"",...st.keeper].filter(Boolean);
    const an=intent?ansage(intent):null;
    const blick=f.outcome||!f.mit||f.gesehen===undefined?"":f.gesehen?"Es sieht dich an.":`Es sieht ${f.mit.wer} an.${intent?.behaviour==="schwer"?" Dich trifft nichts.":""}`;
    const plan=h("div","intent"+(intent?.behaviour==="schwer"||intent?.behaviour==="sammeln"?" danger":""),
      h("strong","",intent?.verborgen?`Du siehst nicht, was es vorhat: ${intent.tags[0]}`:an?`${stand==="abwehr"?"Jetzt":"Als Nächstes"}: ${an.titel}`:f.outcome?"":"Du weißt nicht, was es vorhat."),
      ...(an?.zahl?[h("span","intent-schlaege small",h("span","sr-only",an.zahl+": "),...intent!.blows.map(hieb))]:[]),
      ...(an?.tags&&!intent?.verborgen?[h("span","intent-tags small",an.tags)]:[]),
      ...(blick?[h("span","intent-blick small"+(f.gesehen?" dich":""),blick)]:[]));
    const eigen=eigenart(f),gestalt=c.phases.length>1?` · Gestalt ${c.phase+1}/${c.phases.length}`:"";
    const leben=meter(c.hp,c.hpMax,"foe","Leben der Kreatur"),meins=meter(k.hp,k.hpMax,"you","Dein Leben");
    if(spurFoe)leben.append(spurFoe);if(spurDu)meins.append(spurDu);
    // Notches where the next forms begin
    for(const p of c.phases.slice(1))if(p.at*c.hpMax<c.hp){const n=h("i","kerbe");n.style.left=`${p.at*100}%`;leben.append(n);}
    const echos=h("div","echos",...Array.from({length:c.echoes},()=>pix(kreaturBild(c.id,0,false,1),"Ein Echo")));
    head.replaceChildren(h("div","fight-round",h("span","dim small",c.boss?"Am Ziel":"Abseits des Pfads"),h("strong","","Runde "+f.round)),
      h("div","kopf",h("section","combatant foe"+(c.boss?" boss":""),h("div","creature-sign",echos,foeImg),h("div","foe-info",h("h2","",cap(c.name)),leben,h("p","small dim",`${c.hp}/${c.hpMax} Leben${gestalt}`),...(f.outcome?[]:[plan]),
        ...(eigen&&!f.outcome?[h("p","eigenart small",h("strong","",eigen.name+": "),eigen.text)]:[]),
        h("div","status-list",...(f.outcome?[]:st.creature.filter(t=>!t.startsWith("Gestalt "))).map(t=>h("span","chip",t))),...(f.outcome?[]:[h("ul","tells",...fightTells(f).map(t=>h("li","",cap(t))))]))),
      h("section","combatant you"+(k.hp>0&&k.hp<=k.hpMax*0.3?" schwach":""),h("h2","","Du"),h("div","keeper-sign",keeperImg),meins,h("p","small dim",`${k.hp}/${k.hpMax} Leben`),h("span","small dim","Sammlung"),concentration,h("div","status-list",...status.map(t=>h("span","chip",t))),...andere())));
    logs.replaceChildren(...(eigen&&!f.outcome&&f.round===1?[h("li","regel",h("strong","",eigen.name+": "),eigen.text)]:[]),...f.log.slice(-7).map(l=>h("li",l.kind,l.text)));
    logs.scrollTop=f.round===1&&innerHeight<=500?0:logs.scrollHeight; // sideways phones read the rule there first
  };
  /** For two: the other keeper beside you, how they stand and what they are doing. */
  function andere():HTMLElement[]{
    if(!runde)return [];
    const m=f.mit;
    if(!m)return f.outcome||!runde.dabei.includes(f)?[]:[h("p","mit-wartet small",`${f.wer==="Grün"?"Rot":"Grün"} ${runde.neu?"ist da und kämpft ab der nächsten Runde mit":"kann am Ziel dazukommen"}.`)];
    const liegt=m.keeper.hp<=0,fertig=runde.fertig.has(m);
    const tut=liegt?"liegt im Matsch":f.outcome?"":runde.phase==="wahl"?(fertig?"hat gewählt":"überlegt"):fertig?"ist durch":"wehrt ab";
    const bild=pix(`${BASE}art/figuren/${m.wer==="Rot"?"hueter2":"hueter"}_${liegt?"fallen_03":"unten_stand"}.png`,m.wer!);
    return [h("div","mit-hueter"+(liegt?" liegt":""),bild,h("div","",h("strong","",m.wer!),meter(m.keeper.hp,m.keeper.hpMax,"you",`Leben von ${m.wer}`),h("span","small",`${m.keeper.hp}/${m.keeper.hpMax}${tut?" · "+tut:""}`)))];
  }
  /** For two: the pictures of the move just made, shown before the round goes on. */
  let zugBild:(()=>void)|null=null;
  /** For two: something happened in the shared fight. */
  function hoere(){
    if(closed||stand==="ende")return;
    zugBild?.();zugBild=null;
    draw();
    if(f.outcome){
      // The last blow is seen before the result
      stand="ende";busy=true;keys=null;cancelAnimationFrame(raf);clearTimeout(delay);
      delay=window.setTimeout(()=>{for(const e of root.querySelectorAll(".kampf-wurf"))e.remove();finish();},600);
      return;
    }
    const plan=runde!.phase==="abwehr"?runde!.plan.get(f):undefined;
    if(plan&&plan!==planGezeigt){planGezeigt=plan;defend(plan);return;}
    if(stand==="wartet"){if(runde!.phase==="wahl"&&runde!.dabei.includes(f)&&!runde!.fertig.has(f))choose();else warte();}
    else if(stand==="wahl"){if(mitStand()!==mitZuletzt)choose();else for(const a of auffrischen)a();}
  }
  const mitStand=()=>(f.mit?f.mit.keeper.hp>0?"steht":"liegt":"");
  let mitZuletzt="";
  /** For two: nothing to do here until the other one is ready. */
  function warte(){
    stand="wartet";keys=null;
    const m=f.mit,liegt=f.keeper.hp<=0;
    display(h("div","kampf-wartet",h("h3","",liegt?"Du liegst im Matsch.":!runde!.dabei.includes(f)?"Gleich bist du dran.":runde!.phase==="wahl"?`${m?.wer??""} ist noch am Zug.`:!planGezeigt?.length?`Es hat nur Augen für ${m?.wer??"den Nebel"}.`:`${m?.wer??""} wehrt noch ab.`),
      h("p","dim small",liegt?`Du siehst nur Stiefel und Nebel. ${m?.wer} kann dir aufhelfen, das kostet einen Zug.`:"Danach geht es für euch beide weiter.")));
  }
  /** The keeper acts out a move (Codex art: hueter_schlagen_01..03 and friends), then stands again. */
  let poseTimer:number|undefined;
  function pose(name:string,n:number,ms=110){
    clearTimeout(poseTimer);
    let i=1;
    const step=()=>{
      if(closed)return;
      if(i>n){keeperImg.src=f.keeper.hp<=0?`${BASE}art/figuren/${FIGUR}_fallen_03.png`:`${BASE}art/figuren/${FIGUR}_unten_stand.png`;return;}
      keeperImg.src=`${BASE}art/figuren/${FIGUR}_${name}_0${i++}.png`;
      poseTimer=window.setTimeout(step,ms);
    };
    step();
  }
  /** What just happened, as pictures and words over the creature (fight.ts Zeichen). */
  function zeigeZeichen(zs:Zeichen[]){
    let n=0;
    const wort=(t:string,cls:string)=>zahl(foeImg,t,"wort "+cls,n++*26+30);
    for(const z of zs){
      const kanal=z.axis!==undefined&&z.axis>=0?f.world.axes[z.axis]?.channel:null;
      if(z.art==="gegenpol"){effekt(foeImg,kanal?[`treffer_${kanal}_01`,`treffer_${kanal}_02`]:["spritzer_01","spritzer_02","spritzer_03"]);wort("Gegenpol!","gegen");}
      else if(z.art==="treffer")effekt(foeImg,kanal?[`treffer_${kanal}_01`,`treffer_${kanal}_02`]:["spritzer_01","spritzer_02","spritzer_03"]);
      else if(z.art==="naehrt"){effekt(foeImg,["heilung_01","heilung_02","heilung_03"]);wort("Das nährt es!","schlecht");}
      else if(z.art==="wankt"){ruck(foeImg,"wankt");wort("Wankt!","gut");}
      else if(z.art==="benommen"){ruck(foeImg,"wankt");wort("Benommen!","gut");}
      else if(z.art==="echo")effekt(foeImg,["rauch_01","rauch_02","rauch_03"]);
      else if(z.art==="eigen"&&z.text){
        if(z.du)zahl(keeperImg,z.text,"wort schlecht",54);
        else wort(z.text,z.gut?"gut":"schlecht");
        if(z.text==="Gegenschlag!")pose("schlagen",3,90);
      }
      else if(z.art==="wandel"){
        const b=WANDEL[f.creature.id];
        if(b)b.forEach((x,i)=>setTimeout(()=>{if(!closed)stelle("wandel"+x,420);},i*320));
        else effekt(foeImg,["rauch_01","rauch_02","rauch_03"],160);
        ruck(root,"wandelt");wort(`Gestalt ${f.creature.phase+1}`,"wandel");
      }
    }
  }
  /** Plays a short picture sequence (public/art/kampf) over a figure. */
  function effekt(at:HTMLElement,bilder:string[],ms=110){
    requestAnimationFrame(()=>{
      const r=at.getBoundingClientRect();if(!r.width||closed)return;
      const e=pix(`${BASE}art/kampf/${bilder[0]}.png`,"");e.className="pix kampf-effekt";
      const g=Math.max(r.width,r.height);
      e.style.cssText=`left:${r.left+r.width/2-g/2}px;top:${r.top+r.height/2-g/2}px;width:${g}px;height:${g}px`;
      root.append(e);
      bilder.forEach((b,i)=>setTimeout(()=>{e.src=`${BASE}art/kampf/${b}.png`;},i*ms));
      setTimeout(()=>e.remove(),bilder.length*ms+40);
    });
  }
  /** The bottle flies from the keeper to the creature, then `an` runs. */
  function wurf(form:string,an:()=>void){
    const a=keeperImg.getBoundingClientRect(),b=foeImg.getBoundingClientRect();
    const e=pix(`${BASE}art/kampf/wurf_${form==="Rauch"?"rauch":"pulver"}.png`,"");e.className="pix kampf-wurf";
    e.style.left=`${a.right-8}px`;e.style.top=`${a.top+a.height*.3}px`;
    root.append(e);
    const dx=b.left+b.width/2-a.right,dy=b.top+b.height*.4-a.top-a.height*.3;
    e.animate([{transform:"none"},{transform:`translate(${dx/2}px,${dy/2-70}px) rotate(200deg)`,offset:.5},{transform:`translate(${dx}px,${dy}px) rotate(420deg)`}],{duration:300,easing:"linear"});
    delay=window.setTimeout(()=>{e.remove();if(!closed)an();},300);
  }
  const spuere=(ms:number|number[])=>{if(ms&&matchMedia("(pointer: coarse) and (prefers-reduced-motion: no-preference)").matches)navigator.vibrate?.(ms);};
  /** Restarts a one-shot CSS animation class (kampf-juice.css). */
  function ruck(el:HTMLElement,cls:string){el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);el.addEventListener("animationend",()=>{if(cls!=="zerfall")el.classList.remove(cls);},{once:true});}
  /** A number that floats up from a picture: damage dealt, wounds taken, life back. */
  function zahl(at:HTMLElement,text:string,kind:string,hoeher=0){
    requestAnimationFrame(()=>{
      const r=at.getBoundingClientRect();if(!r.width)return;
      const n=h("div","kampf-zahl "+kind,text);n.setAttribute("aria-hidden","true");
      n.style.left=`${r.left+r.width/2+(Math.random()*24-12)}px`;n.style.top=`${r.top+r.height*0.3-hoeher}px`;
      root.append(n);
      // Words near the edge of a phone stay whole
      const halb=n.offsetWidth/2+4,x=parseFloat(n.style.left);
      n.style.left=`${Math.max(halb,Math.min(innerWidth-halb,x))}px`;
      n.addEventListener("animationend",()=>n.remove(),{once:true});
    });
  }
  const display=(...nodes:HTMLElement[])=>{stage.replaceChildren(...nodes);draw();};
  const focus=(el:HTMLElement)=>el.focus({preventScroll:true});
  const stopKey=(e:KeyboardEvent)=>{e.preventDefault();e.stopPropagation();};
  const close=()=>{
    if(closed)return;
    if(f.round>2)localStorage.setItem("lw-kampf-zuege","1");
    closed=true;keys=null;cancelAnimationFrame(raf);clearInterval(blink);if(delay!==undefined)clearTimeout(delay);
    runde?.horcher.delete(hoere);window.removeEventListener("keydown",keyHandler,true);root.remove();for(const el of background)el.inert=false;
    done(f);
  };
  /** How the blows that landed were missed, for the result. */
  const verfehlt={frueh:0,spaet:0,ohne:0};
  let beute:string[]|null=null;
  /** A change of form gets a moment of its own: what you see, and what it means. Any press goes on. */
  let gestaltGezeigt=f.creature.phase;
  function wandeln(weiter:()=>void){
    const w=f.lage.wandel;
    if(runde||f.outcome||!w||f.creature.phase===gestaltGezeigt){weiter();return;}
    gestaltGezeigt=f.creature.phase;
    const seit=performance.now();let fort=false;
    const los=()=>{if(fort||closed)return;fort=true;clearTimeout(delay);keys=null;weiter();};
    const druck=()=>{if(performance.now()-seit>300)los();};
    const blatt=h("div","wandel-blatt",h("h3","",`Gestalt ${f.creature.phase+1} von ${f.creature.phases.length}`),h("p","wandel-text",w.text),...(w.folge?[h("p","wandel-folge",w.folge)]:[]));
    keys=e=>{if(e.key===" "||e.key==="Enter"){stopKey(e);druck();}};
    blatt.addEventListener("pointerdown",druck);
    display(blatt);
    delay=window.setTimeout(los,KAMPF.wandelPause);
  }
  /** The last blow is seen before the result: it falls apart, or you do. What it brought is booked at once. */
  function schluss(){
    busy=true;keys=null;cancelAnimationFrame(raf);
    beute??=ende?.(f)??[];
    draw();
    delay=window.setTimeout(()=>{if(!closed)finish();},f.outcome==="fled"?250:950);
  }
  function finish(){
    busy=true;
    beute??=ende?.(f)??[];
    // A press meant for the last blow must not close the page nobody has read yet
    const seit=performance.now(),zu=()=>{if(performance.now()-seit>350)close();};
    const title=f.outcome==="won"?"Es ist fort.":f.outcome==="fled"?f.mit?"Ihr seid zurück auf dem Pfad.":"Du bist zurück auf dem Pfad.":f.mit?"Der Nebel hat euch.":"Der Nebel hat dich.";
    const next=button("Weiter",zu,{cls:"primary"});
    const st=f.stats, sauber=f.outcome==="won"&&st.taken===0&&!f.mit?.stats.taken;
    const stil=st.finish??f.mit?.stats.finish;
    const zeilen=[runden(f.round),`${st.dealt} Schaden ausgeteilt`,`${st.taken} eingesteckt`,st.ripostes?`${st.ripostes}× Gegenschlag`:"",st.precise?`${st.precise} genaue Treffer`:""].filter(Boolean);
    const abwehr=[st.parries?`${st.parries} pariert`:"",st.dodges?`${st.dodges} ausgewichen`:"",verfehlt.frueh?`${verfehlt.frueh} zu früh`:"",verfehlt.spaet?`${verfehlt.spaet} zu spät`:"",verfehlt.ohne>0?`${verfehlt.ohne} nicht abgewehrt`:""].filter(Boolean);
    const regel=f.outcome==="lost"?eigenart(f):null;
    display(h("div","fight-result "+(f.outcome==="lost"?"niederlage":f.outcome??""), // not "lost": that is the page of a lost run
      h("h2","",title),
      ...(sauber?[h("p","sauber","Sauberer Sieg: nicht ein Kratzer. Mehr Beute.")]:[]),
      ...(f.outcome==="won"&&stil?[h("p","sauber",`${STIL[stil]}: mehr Beute.`)]:[]),
      h("p","small dim",zeilen.join(" · ")),
      ...(abwehr.length?[h("p","small dim","Schläge: "+abwehr.join(" · "))]:[]),
      ...(regel?[h("p","regel-rat small",h("strong","","Fürs nächste Mal: "),regel.text)]:[]),
      ...(beute.length?[h("h4","","Im Matsch liegt"),h("ul","beute",...beute.map(t=>h("li","",t)))]:[]),
      next));focus(next);
    keys=e=>{if(e.key===" "){stopKey(e);zu();}};
  }
  function choose(){
    if(closed)return;
    if(f.outcome){finish();return;}
    if(runde){
      mitZuletzt=mitStand();auffrischen=[];
      if(f.keeper.hp<=0||!runde.dabei.includes(f)){warte();return;}
    }
    stand="wahl";
    busy=false;
    /** The line under a move: what it brings, or what stands for or against it right now. */
    const tipp=(m:"strike"|"schwung",sonst:string,aus=false)=>{const w=aus?null:zugHinweis(f,m);return h("span",w?"small hinweis "+(w.gut?"gut":"schlecht"):"small dim",w?.text??sonst);};
    const strike=button("Zuschlagen",()=>act({kind:"strike",grade:"miss"}),{cls:"primary"});strike.append(h("kbd","",TASTE.schlag),tipp("strike",`+${KAMPF.apPerStrike} Sammlung, genau +${KAMPF.apPerPerfect}`));
    strike.title=`Ein Schlag im Takt. +${KAMPF.apPerStrike} Sammlung, +${KAMPF.apPerPerfect} bei genauem Treffer.`;
    // The very first fight stays plain: the two other moves join in round 3, marked as new
    const zuege=kennt||f.round>2;
    const schwungNein=canAct(f,{kind:"schwung",grade:"miss"});
    const schwung=button("Voller Schwung",()=>act({kind:"schwung",grade:"miss"}),{disabled:!!schwungNein,cls:"zug"});
    schwung.append(h("kbd","zahl","2"),tipp("schwung",schwungNein?`braucht ${KAMPF.schwung.cost} Sammlung`:`${KAMPF.schwung.cost} Sammlung · bringt es ins Wanken`,!!schwungNein));
    schwung.title=schwungNein??`Mit beiden Händen: ${KAMPF.schwung.dmg.good} Schaden, genau ${KAMPF.schwung.dmg.perfect}. Bricht Krusten, nimmt ihm gesammelte Kraft und einen Schlag. Die Marke läuft schneller.`;
    const wappnen=button("Wappnen",()=>act({kind:"wappnen"}),{cls:"zug"});
    wappnen.append(h("kbd","zahl","3"),h("span","small dim",`+${KAMPF.wappnen.ap} Sammlung · leichter abwehren`));
    wappnen.title="Kein Schlag von dir. Ausweichen und Parieren sind diese Runde leichter, und was trifft, trifft nur halb.";
    if(!kennt)for(const b of [schwung,wappnen])b.classList.add("neu");
    if(f.gesehen===false){
      wappnen.querySelector(".small")!.textContent=`+${KAMPF.wappnen.ap} Sammlung · zieht den Blick auf dich`;
      wappnen.title=`Du stellst dich vor ${f.mit!.wer}: Was kommt, kommt zu dir. Ausweichen und Parieren sind leichter, und was trifft, trifft nur halb.`;
    }
    const helfen=f.mit&&!canAct(f,{kind:"helfen"})?button(`${f.mit.wer} aufhelfen`,()=>act({kind:"helfen"}),{cls:"zug helfen"}):null;
    if(helfen){helfen.append(h("span","small dim","dein Zug · steht am Ende der Runde wieder"));helfen.title="Hältst du die Runde durch, kämpft ihr wieder zu zweit.";}
    const flee=button("Zurück auf den Pfad",()=>act({kind:"flee"}));
    // Known effects first, then bottles with a sign, the träge ones last
    const rank=(p:PotionView)=>p.known&&p.effect?0:p.effect?1:2;
    f.lage.tasche=potions.map(p=>p.id); // co-op: the other keeper may have brewed one since
    const usable=potions.filter(p=>!f.spent.includes(p.id)).sort((a,b)=>rank(a)-rank(b));
    const choices=h("div","fight-potions");
    // Equal bottles share one button
    const gruppen=new Map<string,PotionView[]>();
    for(const p of usable){const key=p.name+sud(p)+f.lage.pfand.includes(p.id);gruppen.set(key,[...(gruppen.get(key)??[]),p]);}
    const taste:(()=>void)[]=[];
    for(const gleiche of gruppen.values()){
      const p=gleiche[0]!;
      const potion=p; // toCombatPotion already gives the German form name the fight rules use
      const verb=potionAction(potion.form)==="throw"?"werfen":potion.form==="Salbe"?"auftragen":potion.form==="Bannding"?"hinlegen":"trinken";
      const a:Action=potionAction(potion.form)==="throw"?{kind:"throw",potion,grade:"good"}:{kind:"use",potion};
      const why=canAct(f,a), cost=a.kind==="throw"?throwCost(f,potion.form):drinkCost(f);
      const weiss=erfahren.get(sud(potion));
      const zurueck=a.kind==="throw"&&isMirroring(f.creature),w=a.kind==="throw"&&!why?zugHinweis(f,"throw",potion.form):null;
      const b=button("",()=>nimm(),{disabled:!!why,title:zurueck?"Es spiegelt: der Wurf fliegt zu dir zurück.":why??"",cls:"potion-action"+(zurueck?" gefahr":"")});
      const vessel = potion.exp.vessel;
      const pair = h("span","potion-icons",icon("flask"),art("ves:"+vessel,"flask"));
      pair.title = "Gebraut in: "+vesselById(vessel).name;
      // For two the bag is shared: take one the other keeper is not reaching for
      const frei=()=>gleiche.filter(x=>!runde?.vergeben.has(x.id));
      const nimm=()=>{const q=frei()[0];if(!why&&q)act({...a,potion:q} as Action);};
      taste.push(nimm);
      b.append(pair,h("strong","",p.name+" "+verb+(gleiche.length>1?` × ${gleiche.length}`:"")),h("span","sr-only",pair.title),h("span","small dim",`${why==="Zu wenig Sammlung."?"braucht ":""}${cost} Sammlung${p.known&&p.effect?" · "+(EFFECTS[p.effect as keyof typeof EFFECTS]?.name??""):""}${why&&why!=="Zu wenig Sammlung."?" · "+why:""}`),...(w?[h("span","small hinweis "+(w.gut?"gut":"schlecht"),w.text)]:[]),...(weiss?[h("span","small potion-weiss",(weiss.gestalt===f.creature.phase?"Eben: ":"In seiner vorigen Gestalt: ")+weiss.text)]:p.seen?[h("span","small dim potion-seen",p.seen)]:[]));
      if(taste.length<=6)b.append(h("kbd","potion-taste zahl",String(taste.length+3)));
      if(runde){
        const name=b.querySelector("strong")!;
        const neu=()=>{const n=frei().length;b.disabled=!!why||!n;name.textContent=p.name+" "+(n?verb+(n>1?` × ${n}`:""):`(hat ${f.mit?.wer})`);};
        auffrischen.push(neu);neu();
      }
      choices.append(b);
    }
    display(h("h3","","Dein Zug"),h("div","zuege",...(helfen?[helfen]:[]),strike,...(zuege?[schwung,wappnen]:[]),flee),h("h4","","Fläschchen"),usable.length?choices:empty("Keine Fläschchen dabei."));
    focus(strike);
    keys=e=>{
      // Andere fokussierte Knöpfe behalten die native Leertasten-Aktivierung.
      if(e.key===" "&&(!(e.target instanceof HTMLButtonElement)||e.target===strike)){stopKey(e);act({kind:"strike",grade:"miss"});}
      else if(e.key==="1"){stopKey(e);act({kind:"strike",grade:"miss"});}
      else if(e.key==="2"&&zuege){stopKey(e);act({kind:"schwung",grade:"miss"});}
      else if(e.key==="3"&&zuege){stopKey(e);act({kind:"wappnen"});}
      else if(e.key>="4"&&e.key<="9"&&e.key.length===1){stopKey(e);taste[Number(e.key)-4]?.();}
    };
  }
  function timing(art:"strike"|"schwung"|"throw",then:(grade:Grade)=>void){
    const zone=makeZone(Math.random),{dur,wandert}=balken(f,art);
    // Flattert: the whole field wanders around its place while the mark runs
    const mitte=(pos:number)=>zone.center+(wandert?0.09*Math.sin(pos*Math.PI*4):0);
    const good=h("div","good"),perfect=h("div","perfect"),meister=h("div","meister"),mark=h("div","mark");
    good.style.width=zone.good*200+"%";perfect.style.width=zone.perfect*200+"%";meister.style.width=zone.meister*200+"%";
    const setze=(c:number)=>{good.style.left=(c-zone.good)*100+"%";perfect.style.left=(c-zone.perfect)*100+"%";meister.style.left=(c-zone.meister)*100+"%";};
    setze(mitte(0));
    const qte=h("div","qte",good,perfect,meister,mark);
    qte.setAttribute("aria-label","Timing-Balken: Rot in der Mitte Meistertreffer, Hellgrün genau, Dunkelgrün gut");
    const hit=button("Jetzt!",()=>{},{cls:"primary timing-button"});sofort(hit,()=>stop());
    let t0=0;
    let stopped=false;
    function stop(){
      if(stopped||closed)return;
      const pos=(uhr()-t0)/dur;
      if(pos<QTE.erst)return; // the press that opened the bar, a second time: no strike yet
      stopped=true;keys=null;cancelAnimationFrame(raf);
      const c=mitte(Math.min(1,pos)),grade=judgeTiming(pos<=1?pos:null,{...zone,center:c});
      // The bar stands still with the mark where it was: you see how close it came
      mark.style.left=Math.min(1,pos)*100+"%";
      qte.classList.add("steht",grade);
      const wohin=grade==="perfect"||grade==="meister"?"":pos<c?"zu früh":"zu spät";
      hinweis.replaceWith(h("p","timing-result "+grade,gradeText[grade]+(wohin?grade==="good"?`, etwas ${wohin}`:`, ${wohin}`:"")));
      hit.classList.add("gedrueckt");
      // The stick is on its way while the bar still stands: the blow lands as the stage moves on
      if(art!=="throw"){pose("schlagen",3,95);ruck(keeperImg,"stoesst");}
      if(grade==="perfect"||grade==="meister")ruck(root,"gold");
      delay=window.setTimeout(()=>then(grade),QTE.halt);
    }
    const hinweis=h("p","small dim",`Drück ${TASTE.schlag==="Enter"?"Enter":"die Leertaste"} oder tipp auf den Balken, wenn die Marke das helle Feld erreicht.`);
    display(h("h3","",art==="schwung"?"Voller Schwung: triff die helle Mitte":dur<QTE.dur?"Der Stock rutscht: triff die helle Mitte":wandert?"Das Feld wandert: triff die helle Mitte":"Triff die helle Mitte"),qte,hinweis,hit);
    qte.addEventListener("pointerdown",e=>{e.preventDefault();stop();});
    focus(hit);t0=uhr(true);
    keys=e=>{if(e.key===" "){stopKey(e);stop();}};
    const frame=()=>{
      if(stopped||closed)return;
      const pos=(uhr()-t0)/dur;
      if(pos>=1){stop();return;}
      if(wandert)setze(mitte(pos));
      mark.style.left=pos*100+"%";raf=requestAnimationFrame(frame);
    };
    raf=requestAnimationFrame(frame);
  }
  /**
   * The creature's turn as one piece, like Nebelakten's: the announcement ("Name: Attacke (2 Schläge)", warnings), a
   * short pause, then one ring per blow, each closing at its own pace (ring curve) and in the attack's rhythm. A ring
   * appears only after the one before has struck. Leertaste dodges, F parries; presses too early don't count yet.
   */
  function defend(attacks:Attack[]){
    if(closed)return;
    if(runde){if(!attacks.length||f.keeper.hp<=0){warte();durch(runde,f);return;}}
    else if(f.outcome||!attacks.length){endRound(f);if(f.outcome)schluss();else wandeln(choose);return;}
    stand="abwehr";
    const c=f.creature;
    const titel=`${cap(c.name)}: ${attackName(c)}${attacks.length>1?` (${attacks.length} Schläge)`:""}`;
    const tags=[attacks.some(a=>a.unparryable)?"⚠ nicht parierbar, ausweichen!":"",attacks.some(a=>a.kind==="echo")?"die Echos schlagen mit":""].filter(Boolean).join(" · ");
    const ring=h("div","ring"),core=h("div","ring-core"),label=h("div","ring-label","");
    const ziel=h("div","ring ring-ziel");
    ring.style.opacity="0";
    const ringWrap=h("div","ring-wrap",label,ziel,ring,core);
    const fenster=fensterMult(f);
    if(fenster>1)ringWrap.classList.add("gewappnet");
    const pips=h("div","schlag-pips",...attacks.map(a=>h("span",a.unparryable?"schwer":a.kind==="echo"?"echo":"")));
    const parry=button("Parieren",()=>{},{cls:"defense-button"});parry.append(h("kbd","",TASTE.parade));
    const dodge=button("Ausweichen",()=>{},{cls:"defense-button"});dodge.append(h("kbd","",TASTE.schlag));
    sofort(parry,()=>press("parry"));sofort(dodge,()=>press("dodge"));
    // Before the first blow of the first fights, the line for the result says how to answer it
    const result=h("p","defense-result"+(kennt?"":" anleitung"),kennt?"":"Drück, wenn der rote Ring den Kreis berührt. Ausweichen geht leichter, Parieren gibt Sammlung und einen Konter.");
    display(h("h3","ansage",titel),...(tags?[h("p","ansage-tags",tags)]:[]),pips,ringWrap,result,row(dodge,parry));
    if(!kennt)result.style.minHeight=result.offsetHeight+"px"; // the buttons stay put when the word is shorter
    focus(root);
    // Timeline: each ring appears after the previous impact (gap), then closes over its lead
    const start=uhr(true)+KAMPF.telegraph[f.round>2?1:0];
    const plan:{appear:number;impact:number;done:boolean;frueh?:string}[]=[];
    let t=start;
    for(const [i,a] of attacks.entries()){
      const appear=i?t+KAMPF.ringGap+a.gap:t;
      plan.push({appear,impact:appear+a.lead,done:false});
      t=appear+a.lead;
    }
    let cur=0,shown=-1;
    /** When a blow landed without a press: a press just after it was meant for it, not for the next one. */
    let verpasst=-1e9,gedrueckt=-1e9;
    const resolve=(d:ReturnType<typeof judgeDefense>,warum="")=>{
      const a=attacks[cur]!;plan[cur]!.done=true;
      const hpBefore=f.keeper.hp,note=blowPreview(f,a).note,bann=wardHolds(f);
      const realD=d==="parry"&&a.unparryable?"miss":d;
      enemyResolve(f,a,d);
      if(realD==="parry")pose("parade",2,140);else if(realD==="dodge")pose("ausweichen",2,140);else if(f.keeper.hp<=0)pose("fallen",3,180);else pose("getroffen",2,150);
      if(realD==="parry"){ruck(root,"gold");effekt(keeperImg,["parade_01","parade_02","parade_03"],80);}
      else if(realD==="miss")effekt(keeperImg,["spritzer_01","spritzer_02","spritzer_03"],80);
      if(a.kind!=="echo"){stelle("angriff_03",240);foeImg.classList.remove("holt-aus","holt-weit-aus");ruck(foeImg,"stoesst");}
      // Phones feel it, too
      if(realD!=="dodge")spuere(realD==="parry"?18:a.unparryable?[90,40,90]:f.keeper.hp<hpBefore?55:0);
      result.className="defense-result "+(realD==="miss"?(f.keeper.hp<hpBefore?"danger":"dim"):"success");
      result.textContent=bann?"Der Bann hält":realD==="parry"?"Pariert":realD==="dodge"?"Ausgewichen":f.keeper.hp>=hpBefore&&note==="fängt"?"Dein Trank fängt es":d==="parry"?"Zu schwer zum Parieren":warum||"Nicht abgewehrt";
      if(result.textContent!=="Nicht abgewehrt")zahl(keeperImg,result.textContent!,"wort "+(realD==="miss"&&!bann&&note!=="fängt"?"schlecht":"gut"),30);
      if(realD==="miss"&&!bann){if(/früh/.test(warum))verfehlt.frueh++;else if(/spät/.test(warum))verfehlt.spaet++;else if(d!=="parry")verfehlt.ohne++;}
      pips.children[cur]?.classList.add(realD==="miss"?"getroffen":"abgewehrt");
      cur++;
      if(f.keeper.hp<=0)cur=attacks.length; // for two the fight may go on without you
      draw();
      if(runde){zeigt(runde);if(f.outcome)return;}
      if(f.outcome||cur>=attacks.length){
        cancelAnimationFrame(raf);
        if(f.outcome&&!runde){schluss();return;}
        delay=window.setTimeout(()=>{if(closed)return;if(runde){warte();durch(runde,f);return;}endRound(f);if(f.outcome)schluss();else wandeln(choose);},f.outcome?500:650);
      }
    };
    /** By how much a press missed its window: "Zu früh", or "Knapp zu früh" when it was close. */
    const daneben=(kind:"parry"|"dodge",offset:number)=>{
      const d=Math.abs(offset)-WINDOW[kind]*fenster,wie=offset<0?"zu früh":"zu spät";
      return cap(d<KAMPF.knapp?`knapp ${wie}`:wie);
    };
    function press(kind:"parry"|"dodge"){
      if(closed)return;
      const now=uhr();
      if(now-verpasst<KAMPF.nachDruck){verpasst=-1e9;result.className="defense-result danger";result.textContent="Zu spät";gedrueckt=now;verfehlt.ohne--;verfehlt.spaet++;return;}
      if(cur>=attacks.length)return;
      const p=plan[cur]!,offset=now-p.impact;
      if(p.frueh||now<p.appear||offset< -KAMPF.earlyLimit||now-gedrueckt<KAMPF.prellen)return; // zählt noch nicht
      gedrueckt=now;
      const d=judgeDefense(kind,offset,fenster);
      if(d!=="miss"){resolve(d);return;}
      ringWrap.classList.add("attempted");
      const warum=daneben(kind,offset);
      if(offset>0){resolve("miss",warum);return;}
      // Too early (Nebelakten): that was the press for this blow. The ring runs on, and the blow lands when it closes.
      p.frueh=warum;
      result.className="defense-result dim";result.textContent=warum;
    }
    keys=e=>{if(e.key===" "){stopKey(e);press("dodge");}else if(e.key==="f"||e.key==="F"){stopKey(e);press("parry");}};
    const frame=()=>{
      if(closed||cur>=attacks.length)return;
      const now=uhr(),p=plan[cur]!,a=attacks[cur]!;
      if(now<p.appear){ring.style.opacity="0";label.textContent=cur?"":"…";}
      else{
        if(shown!==cur){shown=cur;ringWrap.classList.toggle("schwer",a.unparryable);ringWrap.classList.toggle("echo",a.kind==="echo");ringWrap.classList.toggle("verkehrt",!!a.verkehrt);ringWrap.classList.remove("attempted");parry.classList.toggle("geht-nicht",a.unparryable);if(cur)result.classList.add("vorbei");if(a.kind!=="echo"){stelle("angriff_01",a.lead);setTimeout(()=>{if(!closed&&shown===cur&&!plan[cur]?.done)stelle("angriff_02",a.lead);},a.lead*.6);}if(a.kind!=="echo"){foeImg.style.setProperty("--dauer",a.lead+"ms");ruck(foeImg,a.unparryable?"holt-weit-aus":"holt-aus");}}
        const u=Math.min(1,(now-p.appear)/a.lead);
        const closedShare=(RING_CURVES[a.curve]??RING_CURVES.linear!)(u);
        const after=Math.max(0,now-p.impact)/a.lead;
        // Lichtfresserin: the light goes out half way. Spiegelmann: it grows from the core to the outer circle.
        ring.style.opacity=a.dunkel&&u>.5&&!after?String(Math.max(0,1-(u-.5)*8)):"1";
        ring.style.transform=`translate(-50%,-50%) scale(${a.verkehrt?.2+2.8*closedShare+after*3:Math.max(.3,1+4*(1-closedShare)-after*3)})`;
        label.textContent=(a.kind==="echo"?"Echo · ":a.unparryable?"Schwer · ":a.verkehrt?"Verkehrt · ":"")+blowType(f,a)+" "+blowPreview(f,a).dmg;
      }
      if(p.frueh?now>=p.impact:now-p.impact>WINDOW.dodge*fenster){if(!p.frueh)verpasst=now;resolve("miss",p.frueh);if(cur>=attacks.length||f.outcome)return;}
      raf=requestAnimationFrame(frame);
    };
    raf=requestAnimationFrame(frame);
  }
  function act(a:Action){
    if(busy||closed||canAct(f,a))return;
    if(runde&&"potion" in a&&!greife(runde,f,a.potion.id))return;
    busy=true;keys=null;stand="zug";
    const go=(action:Action)=>{
      if(closed)return;
      const fakten=f.facts.length,gestalt=f.creature.phase,spiegel=action.kind==="throw"&&isMirroring(f.creature);
      if(runde){stand="wartet";planGezeigt=undefined;}
      const danach=()=>{
      if(action.kind==="throw"&&f.facts.length>fakten){
        const r=f.facts[fakten]!.result,n=Math.round(r.damage-r.heal);
        erfahren.set(sud(action.potion),{gestalt,text:n<0||(!n&&r.heal)?"nährte es":r.perAxis.some(p=>p.kind==="oppose")?"traf seinen Gegenpol":n>0?"traf, ohne Gegenpol":"prallte ab"});
      }
      if(spiegel)effekt(keeperImg,["spritzer_01","spritzer_02","spritzer_03"]);
      const drink=action.kind==="use"&&action.potion.form!=="Salbe"&&action.potion.form!=="Bannding";
      if(action.kind==="wappnen")pose("parade",2,220);else if(drink)pose("trinken",3,150);
      };
      // For two the creature strikes when both have moved: hoere() takes it from there
      if(runde){zugBild=danach;handle(runde,f,action);return;}
      playerAct(f,action);
      danach();
      if(f.outcome){schluss();return;}
      wandeln(()=>defend(enemyPlan(f)));
    };
    if(a.kind==="throw")timing("throw",grade=>{pose("werfen",3);wurf(a.potion.form,()=>go({...a,grade}));});
    else if(a.kind==="strike"||a.kind==="schwung")timing(a.kind,grade=>go({...a,grade}));
    else go(a);
  }
  if(runde){runde.horcher.add(hoere);if(!runde.dabei.includes(f)){warte();return;}}
  choose();
}
