import { h } from "./dom.ts";

// On-screen pad for touch (and the mouse on expeditions). It drives the scene through Game.move/use, which use the
// same collision, fog and fight rules as WASD and E.
type Key = "up" | "left" | "down" | "right" | "use";
export type PadHooks = { move(dx: -1 | 0 | 1, dy: -1 | 0 | 1): void; use(): void };

export class WorldControls {
  readonly root=h("div","world-controls");
  private held=new Set<Key>();
  private timers=new Map<Key,number>();
  private started=new Map<Key,number>();
  constructor(private hooks: PadHooks){
    this.root.setAttribute("role","group");
    this.root.setAttribute("aria-label","Weltsteuerung");
    for(const [key,text,label] of [["up","↑","Nach oben"],["left","←","Nach links"],["use","E","Benutzen"],["right","→","Nach rechts"],["down","↓","Nach unten"]] as const){
      const b=h("button","world-"+key,text);
      b.type="button";b.setAttribute("aria-label",label);b.title=label;
      const up=()=>this.release(key);
      b.addEventListener("pointerdown",e=>{
        if(e.button!==0)return;
        e.preventDefault();b.setPointerCapture(e.pointerId);this.klickVerschlucken(b);this.press(key);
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
  /** The press may open a page under the finger. The click of the same tap would then hit that page (and close it, or
   * pick a choice): it is dropped unless it lands on the pad. The next press ends the watch. */
  private klickVerschlucken(b:HTMLElement){
    const ende=()=>{window.removeEventListener("click",klick,true);window.removeEventListener("pointerdown",ende,true);};
    const klick=(e:MouseEvent)=>{
      if(e.detail===0)return;
      ende();
      if(!b.contains(e.target as Node)){e.preventDefault();e.stopImmediatePropagation();}
    };
    window.addEventListener("click",klick,true);
    window.addEventListener("pointerdown",ende,true);
  }
  private press(key:Key){
    if(this.held.has(key)){const timer=this.timers.get(key);if(timer!==undefined)clearTimeout(timer);this.timers.delete(key);return;}
    if(document.querySelector(".kampf,.lost,#panel:not([hidden])"))return;
    this.held.add(key);this.started.set(key,performance.now());
    if(key==="use")this.hooks.use();else this.sync();
  }
  /** Direction from the held arrows. */
  private sync(){
    const d=(a:Key,b:Key)=>((this.held.has(b)?1:0)-(this.held.has(a)?1:0)) as -1|0|1;
    this.hooks.move(d("left","right"),d("up","down"));
  }
  private release(key:Key){
    const timer=this.timers.get(key);if(timer!==undefined)clearTimeout(timer);
    this.timers.delete(key);this.started.delete(key);
    if(this.held.delete(key)&&key!=="use")this.sync();
  }
  releaseAll(){for(const key of [...this.held])this.release(key);}
  showExpedition(active:boolean){this.root.classList.toggle("expedition",active);}
}
