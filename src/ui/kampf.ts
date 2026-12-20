import { EFFECTS, vesselById } from "../magic/index.ts";
import { KAMPF, QTE, WINDOW, type Grade } from "../combat/werte.ts";
import { canAct, endRound, enemyPlan, enemyResolve, fightTells, intentOf, judgeDefense, judgeTiming, makeZone, playerAct, potionAction, statusList, type Action, type Fight, type PotionLike } from "../combat/fight.ts";
import { button, empty, h, meter, row } from "./dom.ts";
import { art, icon } from "./icons.ts";
import "./kampf-juice.css";

type PotionView = PotionLike & {readonly effect:string|null;readonly known:boolean;readonly seen?:string};
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const gradeText:Record<Grade,string>={perfect:"Genau getroffen",good:"Gut getroffen",miss:"Daneben"};
const BASE=import.meta.env.BASE_URL;
/** Codex art (public/art/kampf): the stage behind the fight, by ring; the first boss stands at the well. */
const BUEHNE=["dorfrand","moor","kraehenwald","spiegelsee","nebelgrenze"];
export const buehneFuer=(c:{ring:number;id:string})=>c.id==="flutmutter"?"brunnen":BUEHNE[Math.max(0,Math.min(4,c.ring))]!;
/** The creature's picture: lurking (two frames), hit, or falling apart at 0 life. */
export const kreaturBild=(id:string,frame:number,hit:boolean,hp:number)=>`${BASE}art/kampf/kre_${id}_${hp<=0?"zerfall_03":hit?"getroffen":"lauern_0"+(frame%2+1)}.png`;
const pix=(src:string,alt:string)=>{const i=document.createElement("img");i.src=src;i.alt=alt;i.className="pix kampf-bild";i.draggable=false;return i;};

export function runFightUi(f:Fight,potions:PotionView[],done:(f:Fight)=>void){
  const root=h("div","kampf");
  root.style.setProperty("--buehne",`url("${BASE}art/kampf/buehne_${buehneFuer(f.creature)}.png")`);
  const foeImg=pix(kreaturBild(f.creature.id,0,false,f.creature.hp),f.creature.name);
  const keeperImg=pix(`${BASE}art/figuren/hueter_unten_stand.png`,"Du");
  let frame=0,lastHp=f.creature.hp,hitUntil=0,lastKeeperHp=f.keeper.hp;
  const blink=setInterval(()=>{frame++;foeImg.src=kreaturBild(f.creature.id,frame,Date.now()<hitUntil,f.creature.hp);},520);
  root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Kampf im Nebel");
  root.tabIndex=-1;
  const background=["hud","panel","spiel"].map(id=>document.getElementById(id)!).filter(Boolean);
  for(const el of background)el.inert=true;
  const box=h("div","kbox");
  const head=h("header","fight-head"),logs=h("ol","klog"),stage=h("section","fight-stage");
  stage.setAttribute("aria-label","Kampfhandlung");
  logs.setAttribute("aria-label","Letzte sieben Kampfereignisse");
  logs.setAttribute("aria-live","polite");
  box.append(head,stage,logs);root.append(box);document.body.append(root);
  let keys:((e:KeyboardEvent)=>void)|null=null;
  let closed=false;
  let busy=false;
  let raf=0;
  let delay:number|undefined;
  const keyHandler=(e:KeyboardEvent)=>{
    if(e.repeat){if(e.key===" "||e.key==="Shift")e.preventDefault();return;}
    keys?.(e);
  };
  window.addEventListener("keydown",keyHandler,true);
  const draw=()=>{
    const k=f.keeper,c=f.creature;
    if(c.hp<lastHp){hitUntil=Date.now()+450;foeImg.src=kreaturBild(c.id,frame,true,c.hp);ruck(foeImg,c.hp<=0?"zerfall":"zuck");zahl(foeImg,`−${lastHp-c.hp}`,"schaden");}
    if(k.hp<lastKeeperHp){ruck(keeperImg,"zuck");ruck(box,"wackeln");ruck(root,"rot");zahl(keeperImg,`−${lastKeeperHp-k.hp}`,"wunde");}
    else if(k.hp>lastKeeperHp)zahl(keeperImg,`+${k.hp-lastKeeperHp}`,"heil");
    lastHp=c.hp;lastKeeperHp=k.hp;
    const concentration=h("div","concentration",...Array.from({length:KAMPF.apMax},(_,i)=>h("span",i<k.ap?"filled":"")));
    concentration.setAttribute("aria-label",`Sammlung ${k.ap} von ${KAMPF.apMax}`);
    const st=statusList(f),intent=intentOf(f);
    const status=[f.salve?`Gesalbter Stock · ${f.salve.strikes} Schläge`:"",f.smoke?`Rauch · ${f.smoke.turns} Runden`:"",f.ward?`Bann · ${f.ward.turns} Runden`:"",k.kTurns?`Trankwirkung · ${k.kTurns} Runden`:"",...st.keeper].filter(Boolean);
    const plan=h("p","intent"+(intent?.behaviour==="schwer"?" danger":""),intent?`Als Nächstes: ${intent.short}`:"Du weißt nicht, was es vorhat.");
    head.replaceChildren(h("div","fight-round",h("span","dim small",c.boss?"Am Ziel":"Abseits des Pfads"),h("strong","","Runde "+f.round)),
      h("div","kopf",h("section","combatant foe"+(c.boss?" boss":""),h("h2","",cap(c.name)),h("div","creature-sign",foeImg),meter(c.hp,c.hpMax,"foe","Leben der Kreatur"),h("p","small dim",`${c.hp}/${c.hpMax} Leben`),plan,h("div","status-list",...st.creature.map(t=>h("span","chip",t))),h("ul","tells",...fightTells(f).map(t=>h("li","",cap(t))))),
      h("section","combatant you"+(k.hp>0&&k.hp<=k.hpMax*0.3?" schwach":""),h("h2","","Du"),h("div","keeper-sign",keeperImg),meter(k.hp,k.hpMax,"you","Dein Leben"),h("p","small dim",`${k.hp}/${k.hpMax} Leben`),h("span","small dim","Sammlung"),concentration,h("div","status-list",...status.map(t=>h("span","chip",t))))));
    logs.replaceChildren(...f.log.slice(-7).map(l=>h("li",l.kind,l.text)));
  };
  /** The keeper acts out a move (Codex art: hueter_schlagen_01..03 and friends), then stands again. */
  let poseTimer:number|undefined;
  function pose(name:string,n:number,ms=110){
    clearTimeout(poseTimer);
    let i=1;
    const step=()=>{
      if(closed)return;
      if(i>n){keeperImg.src=f.keeper.hp<=0?`${BASE}art/figuren/hueter_fallen_03.png`:`${BASE}art/figuren/hueter_unten_stand.png`;return;}
      keeperImg.src=`${BASE}art/figuren/hueter_${name}_0${i++}.png`;
      poseTimer=window.setTimeout(step,ms);
    };
    step();
  }
  /** Restarts a one-shot CSS animation class (kampf-juice.css). */
  function ruck(el:HTMLElement,cls:string){el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);el.addEventListener("animationend",()=>{if(cls!=="zerfall")el.classList.remove(cls);},{once:true});}
  /** A number that floats up from a picture: damage dealt, wounds taken, life back. */
  function zahl(at:HTMLElement,text:string,kind:string){
    requestAnimationFrame(()=>{
      const r=at.getBoundingClientRect();if(!r.width)return;
      const n=h("div","kampf-zahl "+kind,text);n.setAttribute("aria-hidden","true");
      n.style.left=`${r.left+r.width/2+(Math.random()*24-12)}px`;n.style.top=`${r.top+r.height*0.3}px`;
      root.append(n);n.addEventListener("animationend",()=>n.remove(),{once:true});
    });
  }
  const display=(...nodes:HTMLElement[])=>{stage.replaceChildren(...nodes);draw();};
  const focus=(el:HTMLElement)=>el.focus({preventScroll:true});
  const stopKey=(e:KeyboardEvent)=>{e.preventDefault();e.stopPropagation();};
  const close=()=>{
    if(closed)return;
    closed=true;keys=null;cancelAnimationFrame(raf);clearInterval(blink);if(delay!==undefined)clearTimeout(delay);
    window.removeEventListener("keydown",keyHandler,true);root.remove();for(const el of background)el.inert=false;
    done(f);
  };
  function finish(){
    busy=true;
    const title=f.outcome==="won"?"Es ist fort.":f.outcome==="fled"?"Du bist zurück auf dem Pfad.":"Der Nebel hat dich.";
    const next=button("Weiter",close,{cls:"primary"});
    display(h("div","fight-result "+(f.outcome??""),h("h2","",title),next));focus(next);
    keys=e=>{if(e.key===" "){stopKey(e);close();}};
  }
  function choose(){
    if(closed)return;
    if(f.outcome){finish();return;}
    busy=false;
    const strike=button("Zuschlagen",()=>act({kind:"strike",grade:"miss"}),{cls:"primary"});strike.append(h("kbd","","Leertaste"));
    const flee=button("Zurück auf den Pfad",()=>act({kind:"flee"}));
    const usable=potions.filter(p=>!f.spent.includes(p.id));
    const choices=h("div","fight-potions");
    for(const p of usable){
      const potion=p; // toCombatPotion already gives the German form name the fight rules use
      const verb=potionAction(potion.form)==="throw"?"werfen":potion.form==="Salbe"?"auftragen":potion.form==="Bannding"?"hinlegen":"trinken";
      const a:Action=potionAction(potion.form)==="throw"?{kind:"throw",potion,grade:"good"}:{kind:"use",potion};
      const why=canAct(f,a), cost=a.kind==="throw"?(potion.form==="Rauch"?KAMPF.smokeCost:KAMPF.throwCost):KAMPF.drinkCost;
      const b=button("",()=>act(a),{disabled:!!why,title:why??"",cls:"potion-action"});
      const vessel = potion.exp.vessel;
      const pair = h("span","potion-icons",icon("flask"),art("ves:"+vessel,"flask"));
      pair.title = "Gebraut in: "+vesselById(vessel).name;
      b.append(pair,h("strong","",p.name+" "+verb),h("span","sr-only",pair.title),h("span","small dim",`${cost} Sammlung${p.known&&p.effect?" · "+(EFFECTS[p.effect as keyof typeof EFFECTS]?.name??""):""}${why?" · "+why:""}`),...(p.seen?[h("span","small dim potion-seen",p.seen)]:[]));
      choices.append(b);
    }
    display(h("h3","","Dein Zug"),row(strike,flee),h("h4","","Fläschchen"),usable.length?choices:empty("Keine Fläschchen dabei."));
    focus(strike);
    keys=e=>{
      // Andere fokussierte Knöpfe behalten die native Leertasten-Aktivierung.
      if(e.key===" "&&(!(e.target instanceof HTMLButtonElement)||e.target===strike)){stopKey(e);act({kind:"strike",grade:"miss"});}
    };
  }
  function timing(then:(grade:Grade)=>void){
    const zone=makeZone(Math.random);
    const good=h("div","good"),perfect=h("div","perfect"),mark=h("div","mark");
    good.style.left=(zone.center-zone.good)*100+"%";good.style.width=zone.good*200+"%";
    perfect.style.left=(zone.center-zone.perfect)*100+"%";perfect.style.width=zone.perfect*200+"%";
    const qte=h("div","qte",good,perfect,mark);
    qte.setAttribute("aria-label","Timing-Balken: Hellgrün perfekt, Dunkelgrün gut");
    const hit=button("Jetzt!",()=>stop(),{cls:"primary timing-button"});
    let t0=0;
    let stopped=false;
    function stop(){
      if(stopped||closed)return;
      stopped=true;keys=null;cancelAnimationFrame(raf);
      const pos=(performance.now()-t0)/QTE.dur;
      const grade=judgeTiming(pos<=1?pos:null,zone);
      display(h("p","timing-result "+grade,gradeText[grade]));
      if(grade==="perfect")ruck(box,"genau");
      delay=window.setTimeout(()=>then(grade),180);
    }
    display(h("h3","","Triff die helle Mitte"),qte,h("p","small dim","Drück die Leertaste oder tipp auf den Balken, wenn die Marke das helle Feld erreicht."),hit);
    qte.addEventListener("pointerdown",e=>{e.preventDefault();stop();});
    focus(hit);t0=performance.now();
    keys=e=>{if(e.key===" "){stopKey(e);stop();}};
    const frame=()=>{
      if(stopped||closed)return;
      const pos=(performance.now()-t0)/QTE.dur;
      if(pos>=1){stop();return;}
      mark.style.left=pos*100+"%";raf=requestAnimationFrame(frame);
    };
    raf=requestAnimationFrame(frame);
  }
  function defend(attacks:ReturnType<typeof enemyPlan>,i:number){
    if(closed)return;
    if(f.outcome||i>=attacks.length){endRound(f);choose();return;}
    const attack=attacks[i]!;
    const typ=(attack.kind==="echo"?"Echo · ":attack.kind==="heavy"?"Schwer · ":"")+(attack.axis<0?"Wucht":f.world.axes[attack.axis]!.poles[attack.sign>0?1:0]);
    const ring=h("div","ring"),core=h("div","ring-core");
    const ringWrap=h("div","ring-wrap",h("div","ring-label",""+typ),ring,core);
    ringWrap.setAttribute("aria-label","Angriff: "+typ);
    ringWrap.classList.toggle("schwer",attack.kind==="heavy");ringWrap.classList.toggle("echo",attack.kind==="echo");
    let pressed:{kind:"parry"|"dodge";offset:number}|null=null;
    let resolved=false;
    const parry=button("Parieren",()=>press("parry"),{cls:"defense-button"});parry.append(h("kbd","","Leertaste"));
    const dodge=button("Ausweichen",()=>press("dodge"),{cls:"defense-button"});dodge.append(h("kbd","","Umschalt"));
    let t0=0;
    function press(kind:"parry"|"dodge"){
      if(pressed||resolved||closed)return;
      pressed={kind,offset:performance.now()-t0-attack.lead};
      parry.disabled=true;dodge.disabled=true;
      ringWrap.classList.add("attempted");
    }
    // Pointerdown statt click: die Zeit des Aufsetzens zählt. click bleibt für Tastaturbedienung.
    parry.addEventListener("pointerdown",e=>{e.preventDefault();press("parry");});
    dodge.addEventListener("pointerdown",e=>{e.preventDefault();press("dodge");});
    ruck(foeImg,attack.kind==="heavy"?"ansturm-schwer":"ansturm");
    display(h("h3","",`Abwehr · ${i+1}/${attacks.length}`),ringWrap,h("p","dim small",`Wenn der Ring den Kern berührt: parieren (±${WINDOW.parry} ms), ausweichen (±${WINDOW.dodge} ms).`),row(parry,dodge));
    focus(root);t0=performance.now();
    keys=e=>{if(e.key===" "){stopKey(e);press("parry");}else if(e.key==="Shift"){stopKey(e);press("dodge");}};
    const frame=()=>{
      if(resolved||closed)return;
      const elapsed=performance.now()-t0,offset=elapsed-attack.lead;
      // Ringdurchmesser trifft den Kern exakt am Einschlag.
      ring.style.transform=`translate(-50%,-50%) scale(${Math.max(.15,1-offset/attack.lead*4)})`;
      if(offset>=Math.max(WINDOW.dodge,WINDOW.parry)||(pressed&&offset>=0)){
        resolved=true;keys=null;
        const d=pressed?judgeDefense(pressed.kind,pressed.offset):judgeDefense(null,offset);
        enemyResolve(f,attack,d);
        if(d==="parry")pose("parade",2,140);else if(d==="dodge")pose("ausweichen",2,140);else if(f.keeper.hp<=0)pose("fallen",3,180);else pose("getroffen",2,150);
        if(d==="parry")ruck(box,"genau");
        display(h("p","defense-result "+(d==="miss"?"danger":"success"),d==="parry"?"Pariert":d==="dodge"?"Ausgewichen":"Nicht abgewehrt"));
        delay=window.setTimeout(()=>defend(attacks,i+1),220);
        return;
      }
      raf=requestAnimationFrame(frame);
    };
    raf=requestAnimationFrame(frame);
  }
  function act(a:Action){
    if(busy||closed||canAct(f,a))return;
    busy=true;keys=null;
    const go=(action:Action)=>{
      if(closed)return;
      playerAct(f,action);
      const drink=action.kind==="use"&&action.potion.form!=="Salbe"&&action.potion.form!=="Bannding";
      if(action.kind==="strike")pose("schlagen",3);else if(action.kind==="throw")pose("werfen",3);else if(drink)pose("trinken",3,150);
      if(f.outcome){finish();return;}
      defend(enemyPlan(f),0);
    };
    if(a.kind==="strike"||a.kind==="throw")timing(grade=>go({...a,grade}));
    else go(a);
  }
  choose();
}
