import {koop} from './koop1.mjs';
const [,,saat='1',dat='st-r3.json',sek='45']=process.argv;
const {b,p}=await koop(dat);await p.keyboard.press('e');await p.keyboard.press('Enter');await p.waitForTimeout(500);
const out=await p.evaluate(async([saat,sek])=>{
 let x=saat*7919;const r=()=>{x=(x*1103515245+12345)&0x7fffffff;return x/0x7fffffff},w=a=>a[Math.floor(r()*a.length)];
 const warte=ms=>new Promise(z=>setTimeout(z,ms)),spur=[],raus=[],gesehen=new Set();let n=0,kaempfe=0,reisen=0,zuzweit=0,steht=0,tVor=0;
 const K={1:['KeyW','KeyA','KeyS','KeyD','KeyE','KeyE','KeyF','Escape','KeyN','KeyQ','KeyL','KeyM','KeyI','KeyP','KeyH'],2:['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Enter','Backspace','Period','Comma']};
 const ev=(t,c)=>window.dispatchEvent(new KeyboardEvent(t,{code:c,key:c.startsWith('Key')?c[3].toLowerCase():c,bubbles:true,cancelable:true}));
 S[1].g.speed=4;const ende=performance.now()+sek*1000;let letzt=performance.now();
 while(performance.now()<ende){n++;const h=r()<.5?1:2,win=F(h),d=win.document,z=S[h].szene(),g=S[h].g;const a=r();let was='';const kampf=d.querySelector('.kampf');const blatt=document.querySelector('.koop-blatt');
  if(!blatt.hidden){was='weiter';[...blatt.querySelectorAll('button')][0].click()}
  else if(kampf){was='kampf';if(r()<.06)[...kampf.querySelectorAll('button:not(:disabled)')].at(-1)?.click();else{const c=h===1?w(['KeyE','KeyF']):'Enter';ev('keydown',c);await warte(20);ev('keyup',c)}}
  else if(a<.5){const c=w(K[h]);was='taste '+c;ev('keydown',c);await warte(r()*200);ev('keyup',c)}
  else if(a<.78){const oben=[...d.querySelectorAll('.seite')].at(-1)||d.querySelector('body>.lost')||d;const B=[...oben.querySelectorAll('button:not(:disabled),summary')].filter(e=>e.getClientRects().length&&!e.closest('[inert]')&&!(e.closest('.hud-knoepfe')&&r()<.9));const e=w(B);was='knopf '+(e?.dataset.control||e?.textContent||'-').slice(0,30);e?.click()}
  else if(a<.92){was='ort ';if(!z.hooks.blocking()&&!d.querySelector('.lost')&&z.players[0]){const s=w(z.karte.spots),q=z.players[0];q.sprite.setPosition((s.x+.5)*16,(s.y+.9)*16);z.useNearby(1);was+=s.kind}}
  else if(a<.94){was='zeit';if(![1,2].some(i=>S[i].kaempft()||S[i].szene().hooks.blocking())&&!g.s.lost)g.debugAdvance(r()*150)}
  else if(z.mode==='pfad'&&!z.hooks.blocking()){was='nebel';z.hooks.onFogStep({x:1+Math.floor(r()*28),y:1+Math.floor(r()*20)},1)}
  spur.push(h+' '+was);await warte(n%3?0:16);
  const s=g.s,o=[];const seiten=[1,2].reduce((c,i)=>c+F(i).document.querySelectorAll('.seite').length,0);
  if(S[1].g.halte!==seiten)o.push('halte '+S[1].g.halte+' seiten '+seiten);
  if(kampf)kaempfe++;const pf=[1,2].filter(i=>S[i].szene().mode==='pfad').length;if(pf)reisen++;if(pf===2)zuzweit++;
  for(const i of [1,2]){const D=F(i).document;if(D.querySelectorAll('body>.lost').length>1||D.querySelectorAll('.kampf').length>1)o.push('doppelt');if(!D.querySelector('.kampf,.lost'))for(const e of ['hud','panel','spiel'])if(D.getElementById(e).inert)o.push('inert '+e);
   const m=/.{0,40}(undefined|NaN|\[object|\{[A-Z]\w+\}|\bnull\b).{0,30}/.exec(D.body.textContent);if(m)o.push('text '+m[0]);if(D.documentElement.scrollWidth>F(i).innerWidth+1)o.push('breit')}
  for(const [k,v] of Object.entries({...s.stock,...s.processed,...s.sources}))if(!(v>=0)||!Number.isInteger(v))o.push('vorrat '+k+' '+v);
  if(!pf&&s.journey&&!s.lost)o.push('reise ohne wanderer');
  // time must run when nothing holds it
  const frei=!g.paused&&!seiten&&!s.lost&&!F(1).document.querySelector('.kampf,.lost')&&!F(2).document.querySelector('.kampf,.lost');const jetzt=performance.now();
  if(!frei||s.time!==tVor){letzt=jetzt;tVor=s.time}else if(jetzt-letzt>2500){steht++;o.push('zeit steht')}
  for(const y of o){const k=y.replace(/\d+/g,'#');if(!gesehen.has(k)){gesehen.add(k);raus.push('REGEL '+y+' | '+spur.slice(-6).join(' ; '))}}
 }
 return {n,kaempfe,reisen,zuzweit,tag:Math.floor(S[1].g.s.time/600)+1,raus};
},[+saat,+sek]);
const {raus,...k}=out;console.log(saat,dat,JSON.stringify(k));for(const z of [...raus,...p.fehler.slice(0,6)])console.log('  ',z);await b.close();
