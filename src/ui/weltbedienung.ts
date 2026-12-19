import { h } from "./dom.ts";

// Die Szene besitzt die Bewegungs- und Benutzen-Logik. Solange sie keine
// Zeiger-Schnittstelle für kontinuierliche Bewegung anbietet, reichen diese
// Bildschirmknöpfe ausschließlich ihre vorhandenen P1-Tasten weiter.
const KEYS = {
  up:["w","KeyW",87], left:["a","KeyA",65], down:["s","KeyS",83], right:["d","KeyD",68], use:["e","KeyE",69]
} as const;
type Key = keyof typeof KEYS;
function forward(type:"keydown"|"keyup",key:Key){
  const [char,code,keyCode]=KEYS[key];
  window.dispatchEvent(new KeyboardEvent(type,{key:char,code,keyCode,bubbles:true,cancelable:true}));
}

export class WorldControls {
  readonly root=h("div","world-controls");
  private held=new Set<Key>();
  private timers=new Map<Key,number>();
  private started=new Map<Key,number>();
  constructor(){
    this.root.setAttribute("role","group");
    this.root.setAttribute("aria-label","Weltsteuerung");
    for(const [key,text,label] of [["up","↑","Nach oben"],["left","←","Nach links"],["use","E","Benutzen"],["right","→","Nach rechts"],["down","↓","Nach unten"]] as const){
      const b=h("button","world-"+key,text);
      b.type="button";b.setAttribute("aria-label",label);b.title=label;
      const up=()=>this.release(key);
      b.addEventListener("pointerdown",e=>{
        if(e.button!==0)return;
        e.preventDefault();b.setPointerCapture(e.pointerId);this.press(key);
      });
      b.addEventListener("pointerup",()=>{
        // Auch sehr kurze Taps müssen mindestens einen Szenen-Frame erreichen.
        const remaining=150-(performance.now()-(this.started.get(key)??0));
        if(this.held.has(key)&&remaining>0)this.timers.set(key,window.setTimeout(up,remaining));
        else up();
      });
      b.addEventListener("pointercancel",up);
      b.addEventListener("lostpointercapture",()=>{if(!this.timers.has(key))up();});
      b.addEventListener("click",e=>{
        // Aktivierung aus der Tastatur oder Assistenztechnik, nicht ein zweites Mal
        // nach einem gehaltenen Zeiger.
        if(e.detail!==0)return;
        this.press(key);this.timers.set(key,window.setTimeout(up,150));
      });
      this.root.append(b);
    }
    window.addEventListener("blur",()=>this.releaseAll());
    document.addEventListener("visibilitychange",()=>{if(document.hidden)this.releaseAll();});
    new MutationObserver(()=>{if(document.querySelector(".kampf,.lost"))this.releaseAll();}).observe(document.body,{childList:true});
    document.body.append(this.root);
  }
  private press(key:Key){
    if(this.held.has(key)){const timer=this.timers.get(key);if(timer!==undefined)clearTimeout(timer);this.timers.delete(key);return;}
    if(document.querySelector(".kampf,.lost,#panel:not([hidden])"))return;
    this.held.add(key);this.started.set(key,performance.now());forward("keydown",key);
  }
  private release(key:Key){
    const timer=this.timers.get(key);if(timer!==undefined)clearTimeout(timer);
    this.timers.delete(key);this.started.delete(key);
    if(this.held.delete(key))forward("keyup",key);
  }
  releaseAll(){for(const key of [...this.held])this.release(key);}
  showExpedition(active:boolean){this.root.classList.toggle("expedition",active);}
}
