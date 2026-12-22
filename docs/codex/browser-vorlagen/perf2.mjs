import {mit} from './lib.mjs';
const [,,dat='st-r3.json',was='dorf',extra='s=>s']=process.argv;
const {b,p,ctx}=await mit(dat,extra,{viewport:{width:1920,height:1080}},'?ohnetitel&grafik=voll');
await p.waitForTimeout(800);
if(was==='pfad')await p.evaluate(()=>szene.showPfad('x:1',3,'witness','bog'));
const c=await ctx.newCDPSession(p);await c.send('Profiler.enable');await c.send('Profiler.setSamplingInterval',{interval:500});
await p.waitForTimeout(500);await c.send('Profiler.start');
let d;
if(was==='dawn'){d=await p.evaluate(()=>{const o=[];for(let i=0;i<3;i++){spiel.s.time=spiel.s.time-spiel.s.time%600+598;const a=performance.now();spiel.debugAdvance(4);o.push(performance.now()-a);document.querySelectorAll('.seite button').forEach(x=>x.click())}return o})}
else d=await p.evaluate(async()=>{const S=szene.sys;const o=S.sceneUpdate;let sum=0,n=0,mx=0;S.sceneUpdate=function(...a){const t=performance.now();o.apply(this,a);const x=performance.now()-t;sum+=x;n++;mx=Math.max(mx,x)};const m=[];let l=performance.now();let run=true;const f=t=>{m.push(t-l);l=t;if(run)requestAnimationFrame(f)};requestAnimationFrame(f);await new Promise(r=>setTimeout(r,6000));run=false;S.sceneUpdate=o;return {updMs:sum/n,updMax:mx,frames:n,fps:n/6,kinder:szene.children.length,lichter:szene.lighting.lights.length}});
const {profile}=await c.send('Profiler.stop');
const self=new Map();const dt=profile.timeDeltas;const id=new Map(profile.nodes.map(n=>[n.id,n]));const par=new Map();for(const n of profile.nodes)for(const k of n.children||[])par.set(k,n.id);
const tot=new Map();profile.samples.forEach((s,i)=>{const n=id.get(s);const k=n.callFrame.functionName+' '+n.callFrame.url.split('/').pop().split('?')[0]+':'+n.callFrame.lineNumber;self.set(k,(self.get(k)||0)+dt[i]);const seen=new Set();let x=s;while(x){const m=id.get(x).callFrame;const q=m.functionName+' '+m.url.split('/').pop().split('?')[0]+':'+m.lineNumber;if(!seen.has(q)){seen.add(q);tot.set(q,(tot.get(q)||0)+dt[i])}x=par.get(x)}});
const N=was==='dawn'?1:(d.frames||1);console.log(was,JSON.stringify(d));
const top=(m,n,f=()=>true)=>[...m].filter(([k])=>f(k)).sort((a,b)=>b[1]-a[1]).slice(0,n).map(([k,v])=>(v/1000/N).toFixed(3)+' '+k).join('\n  ');
console.log(' SELF\n  '+top(self,12));console.log(' TOTAL src\n  '+top(tot,22,k=>/\.ts:/.test(k)));console.log(p.fehler);await b.close();
