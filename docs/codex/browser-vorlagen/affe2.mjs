import {mit,start,info} from './lib.mjs';
const [,,saat='1',dat='st-r3.json',sek='45',handy='']=process.argv;
const opt=handy==='hoch'?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:handy?{viewport:{width:844,height:390},hasTouch:true,isMobile:true}:{viewport:{width:800,height:500}};
const {b,p}=dat==='neu'?await start('http://localhost:5199/?ohnetitel&grafik=einfach&neu&seed=AFFE-'+saat,opt):await mit(dat,'s=>s',opt,'?ohnetitel&grafik=einfach');
const out=await p.evaluate(async([saat,sek])=>{
 let x=saat*7919;const r=()=>{x=(x*1103515245+12345)&0x7fffffff;return x/0x7fffffff},w=a=>a[Math.floor(r()*a.length)];
 const KC={Enter:13,Escape:27,' ':32,F1:112};const ev=(t,k)=>{const e=new KeyboardEvent(t,{key:k,bubbles:true,cancelable:true,keyCode:KC[k]??k.toUpperCase().charCodeAt(0)});(document.activeElement||document.body).dispatchEvent(e)};
 const warte=ms=>new Promise(z=>setTimeout(z,ms));const spur=[],raus=[],gesehen=new Set();let n=0,neu=0,siege=0,kaempfe=0,tab={};spiel.speed=4;szene.game.renderer.render=()=>{};
 const E=console.error;console.error=(...a)=>{raus.push('CE '+a.map(y=>y?.stack||y).join(' ').slice(0,600)+' | '+spur.slice(-5).join(' ; '));E(...a)};
 addEventListener('error',e=>raus.push('PE '+(e.error?.stack||e.message).slice(0,600)+' | '+spur.slice(-5).join(' ; ')));
 const ende=performance.now()+sek*1000;
 while(performance.now()<ende){n++;const a=r();let was;const kampf=document.querySelector('.kampf');
  if(kampf){was='kampf';if(r()<.06)[...kampf.querySelectorAll('button:not(:disabled)')].at(-1)?.click();else if(r()<.4){const B=[...kampf.querySelectorAll('button:not(:disabled)')];w(B)?.click()}else ev('keydown',w([' ','f']));await warte(30)}
  else if(a<.2){const k=w(['w','a','s','d']);was='halt '+k;ev('keydown',k);await warte(60+r()*300);ev('keyup',k)}
  else if(a<.42){const k=w(['e','e','e',' ','Enter','Escape','n','q','l','m','i','p','v','h','g','t','F1']);was='taste '+k;ev('keydown',k);await warte(5);ev('keyup',k)}
  else if(a<.8){const oben=[...document.querySelectorAll('.seite')].at(-1)||document.querySelector('body>.lost')||document;const B=[...oben.querySelectorAll('button:not(:disabled),summary')].filter(e=>e.getClientRects().length&&!e.closest('[inert]')&&!(e.closest('.hud-knoepfe')&&r()<.9));const e=w(B);was='knopf '+(e?.dataset.control||e?.textContent||'-').slice(0,30);if(e){if(e.closest('.lost'))neu++;e.click()}}
  else if(a<.92){was='ort ';if(!szene.hooks.blocking()&&!document.querySelector('.lost')){const s=w(szene.karte.spots),q=szene.players[0];q.sprite.setPosition((s.x+.5)*16,(s.y+.9)*16);szene.useNearby(1);was+=s.kind}}
  else if(a<.94){was='zeit';if(!szene.hooks.blocking()&&!spiel.s.lost)spiel.debugAdvance(r()*150)}
  else if(a<.96&&szene.mode==='pfad'){was='nebel';szene.hooks.onFogStep({x:1+Math.floor(r()*28),y:1+Math.floor(r()*20)},1)}
  else {const S=[...document.querySelectorAll('select')];const e=w(S);was='auswahl '+e?.dataset.control;if(e&&e.options.length){e.selectedIndex=Math.floor(r()*e.options.length);e.dispatchEvent(new Event('change',{bubbles:true}))}}
  spur.push(was);await warte(n%3?0:16);
  const s=spiel.s,o=[];const seiten=document.querySelectorAll('.seite').length;tab[app.tab]=1;
  if(document.querySelector('.kampf')&&!kampf)kaempfe++;
  if(spiel.halte!==seiten)o.push('halte '+spiel.halte+' seiten '+seiten);
  if(document.querySelectorAll('body>.lost').length>1||document.querySelectorAll('.kampf').length>1)o.push('doppelt');
  if(!document.querySelector('.kampf,.lost'))for(const i of ['hud','panel','spiel'])if(document.getElementById(i).inert)o.push('inert '+i);
  
  for(const [k,v] of Object.entries({...s.stock,...s.processed,...s.sources}))if(!(v>=0)||!Number.isInteger(v))o.push('vorrat '+k+' '+v);
  for(const k of ['coins','fog','time','ring'])if(!Number.isFinite(s[k]))o.push(k+' '+s[k]);
  if((szene.mode==='pfad')!==!!s.journey&&!s.lost&&!szene.biss&&!document.querySelector('.kampf'))o.push('modus '+szene.mode+' reise '+!!s.journey);
  for(const v of s.villagers)if(!Number.isFinite(v.trust)||v.trust>100||v.trust<-100)o.push('vertrauen '+v.trust);
  const m=/.{0,40}(undefined|NaN|\[object|\{[A-Z]\w+\}|\bnull\b).{0,30}/.exec(document.body.textContent);if(m)o.push('text '+m[0]);
  if(document.documentElement.scrollWidth>innerWidth+1)o.push('breit '+document.documentElement.scrollWidth);
  try{if(n%20===0)structuredClone(s)}catch(e){o.push('klon '+e)}
  for(const y of o){const k=y.replace(/\d+/g,'#');if(!gesehen.has(k)){gesehen.add(k);raus.push('REGEL '+y+' | '+spur.slice(-6).join(' ; '))}}
 }
 return {n,neu,kaempfe,tag:Math.floor(spiel.s.time/600)+1,ring:spiel.s.ring,tabs:Object.keys(tab).length,raus:[...new Set(raus)].slice(0,14),tex:szene.textures.getTextureKeys().length,kinder:szene.children.length,dom:document.querySelectorAll('*').length,save:JSON.stringify(spiel.s).length};
},[Number(saat),Number(sek)]);
const {raus,...k}=out;console.log(saat,dat,handy,JSON.stringify(k));for(const z of raus)console.log('  ',z);await b.close();
