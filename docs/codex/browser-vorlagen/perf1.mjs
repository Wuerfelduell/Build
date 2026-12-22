import {start} from './lib.mjs';
const prod=process.argv[2]==='prod'; const u=prod?'http://localhost:5198/Build/?ohnetitel&seed=JAGD-1&neu':undefined;
const reqs=[];const {b,p}=await start(u); console.log('start->spiel ms',p.t);
await p.waitForTimeout(1500);
console.log(await p.evaluate(()=>{const e=performance.getEntriesByType('resource');const by={};for(const x of e){const k=x.name.split('.').pop().split('?')[0];by[k]??=[0,0];by[k][0]++;by[k][1]+=x.decodedBodySize||x.transferSize}return JSON.stringify({n:e.length,by,save:JSON.stringify(spiel.s).length,world:JSON.stringify(spiel.s.world).length})}));
console.log('tasks',await p.evaluate(()=>{const a=performance.now();for(let i=0;i<20;i++)spiel.save();const x=(performance.now()-a)/20;const c=performance.now();for(let i=0;i<20;i++)app.renderHud();return {save:x,hud:(performance.now()-c)/20}}));
if(!prod){
 // Szenen-Update-Kosten
 const m=await p.evaluate(async()=>{const S=szene;const o=S.update;let sum=0,n=0,mx=0;S.update=function(...a){const t=performance.now();o.apply(this,a);const d=performance.now()-t;sum+=d;n++;mx=Math.max(mx,d)};await new Promise(r=>setTimeout(r,5000));const dorf={avg:sum/n,mx,n};delete S.update;return dorf});console.log('dorf update',m);
 const t=await p.evaluate(()=>{const r={};let a=performance.now();szene.showDorf();r.dorf=performance.now()-a;a=performance.now();szene.showWerkstatt();r.werk=performance.now()-a;a=performance.now();szene.showPfad('x:1',1,'witness','bog');r.pfad=performance.now()-a;const k0=szene.textures.getTextureKeys().length;for(let i=0;i<10;i++){szene.showDorf();szene.showWerkstatt()}r.leak=szene.textures.getTextureKeys().length-k0;r.boden=szene.textures.getTextureKeys().filter(k=>k.startsWith('boden')).map(k=>{const s=szene.textures.get(k).getSourceImage();return s.width+'x'+s.height});r.lichter=szene.lighting.lights?.length;return r});console.log(JSON.stringify(t));
}
console.log(p.fehler);await b.close();
