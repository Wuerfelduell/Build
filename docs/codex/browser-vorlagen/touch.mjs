import {mit,info} from './lib.mjs';
const {b,p}=await mit('st-r3.json','s=>{s.time=s.time-s.time%600+200;return s}',{viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2});
await p.waitForTimeout(3000);
const pad=await p.evaluate(()=>{const q=document.querySelector('.world-right');const r=q.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width}});console.log('pad',pad);
const c=await p.context().newCDPSession(p);const pos=()=>p.evaluate(()=>[szene.players[0].sprite.x,szene.players[0].sprite.y]);
let a=await pos();await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pad]});await p.waitForTimeout(900);await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});let d=await pos();await p.waitForTimeout(500);console.log('pad bewegt',d[0]-a[0],'danach',(await pos())[0]-d[0]);
// Person antippen
const n=await p.evaluate(()=>{const cam=szene.cameras.main,v=cam.worldView,pl=szene.players[0].sprite;const L=szene.npcs.filter(n=>n.sprite.visible).sort((a,b)=>Math.hypot(a.sprite.x-pl.x,a.sprite.y-pl.y)-Math.hypot(b.sprite.x-pl.x,b.sprite.y-pl.y));const q=L[0];pl.setPosition(q.sprite.x+30,q.sprite.y);q.wait=99;q.path=[];return q.id});
await p.waitForTimeout(1500);const xy=await p.evaluate(id=>{const q=szene.npcs.find(n=>n.id===id);q.wait=99;q.path=[];const cam=szene.cameras.main,v=cam.worldView;return {x:(q.sprite.x-v.x)*cam.zoom,y:(q.sprite.y-6-v.y)*cam.zoom}},n);console.log(n,xy);
await p.touchscreen.tap(xy.x,xy.y);await p.waitForTimeout(2500);console.log(await info(p));await p.screenshot({path:'touch.png'});console.log(p.fehler);await b.close();
