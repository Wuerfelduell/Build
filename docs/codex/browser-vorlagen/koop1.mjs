import { readFileSync } from 'fs'; import {chromium} from './lib.mjs';
const O='http://localhost:5197';
export async function koop(datei,mut='s=>s'){
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:720}});const p=await ctx.newPage();p.fehler=[];
 p.on('pageerror',e=>p.fehler.push('PE '+(e.stack||e.message).slice(0,500)));p.on('console',m=>{if(m.type()==='error')p.fehler.push('CE '+m.text().slice(0,500))});
 await p.route('**/leer',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto(O+'/leer');
 const s=eval(mut)(JSON.parse(readFileSync(datei,'utf8')));
 await p.evaluate(s=>{localStorage.setItem('letzte-werkstatt:spielstand',JSON.stringify(s));localStorage.setItem('lw-willkommen','1');localStorage.setItem('lw-erster-kampf','1')},s);
 p.fehler.length=0;await p.goto(O+'/?koop&grafik=einfach');
 await p.waitForFunction(()=>window.koopSchale?.seiten[1]&&koopSchale.seiten[2]&&[1,2].every(n=>koopSchale.seiten[n].szene()?.players.length),null,{timeout:80000});
 await p.evaluate(()=>{window.S=koopSchale.seiten;window.F=n=>document.querySelectorAll('iframe')[n-1].contentWindow;for(const n of [1,2])S[n].szene().game.renderer.render=()=>{}});
 return {b,p};
}
export const lage=p=>p.evaluate(()=>[1,2].map(n=>{const w=F(n),g=S[n].g,z=S[n].szene(),q=z.players[0].sprite;return{t:+g.s.time.toFixed(1),paused:g.paused,halte:g.halte,where:g.where,mode:z.mode,x:Math.round(q.x),y:Math.round(q.y),seite:w.document.querySelectorAll('.seite').length,kampf:!!w.document.querySelector('.kampf'),lost:w.document.querySelectorAll('.lost').length,reise:!!g.s.journey}}));
const T=(p,ms)=>p.waitForTimeout(ms);
if(process.argv[1].endsWith('koop1.mjs')){
 const {b,p}=await koop('st-r3.json');const z=async t=>console.log(t,JSON.stringify(await lage(p)));
 await z('bereit');await p.keyboard.press('e');await p.keyboard.press('Enter');await T(p,1500);await z('los');
 await p.keyboard.down('a');await p.keyboard.down('ArrowLeft');await T(p,900);await p.keyboard.up('a');await p.keyboard.up('ArrowLeft');await z('beide gehen');
 await p.keyboard.press('h');await T(p,300);await z('hilfe links auf');
 await p.keyboard.down('ArrowRight');await p.keyboard.down('d');await T(p,900);await p.keyboard.up('ArrowRight');await p.keyboard.up('d');await z('rechts geht, links steht');
 await p.keyboard.press('h');await T(p,300);await z('hilfe zu');
 await p.evaluate(()=>S[1].g.debugAdvance(600-(S[1].g.s.time%600)+5));await T(p,900);await z('morgen');
 await p.keyboard.press('e');await T(p,600);await z('links bestätigt');await p.keyboard.press('Enter');await T(p,900);await z('rechts bestätigt');
 await p.evaluate(()=>{const g=S[1].g,r=g.s.requests.find(x=>x.status==='open'&&!x.journeyDone&&g.c.requests.find(q=>q.id===x.request).journey);g.onJourney(r.id)});await T(p,900);await z('reise links');
 await p.evaluate(()=>S[1].g.save());
 await p.reload();await p.waitForFunction(()=>window.koopSchale?.seiten[2]?.szene()?.players.length,null,{timeout:60000});
 await p.evaluate(()=>{window.S=koopSchale.seiten;window.F=n=>document.querySelectorAll('iframe')[n-1].contentWindow});
 await p.keyboard.press('e');await p.keyboard.press('Enter');await T(p,1200);await z('neu geladen auf Reise');
 console.log(p.fehler);await b.close();
}
