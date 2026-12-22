import { createRequire } from 'module'; const require=createRequire('/usr/lib/node_modules/');
let pw; try{pw=require('playwright')}catch{pw=createRequire(process.execPath.replace('/bin/node','/lib/node_modules/'))('playwright')}
export const chromium=pw.chromium;
export async function start(url='http://localhost:5199/?ohnetitel&seed=JAGD-1&neu',opt={}){
  const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1280,height:720},...opt});
  const p=await ctx.newPage(); p.fehler=[]; p.on('pageerror',e=>p.fehler.push('PE '+e.message+' '+(e.stack||'').split('\n').slice(1,4).join('|'))); p.on('console',m=>{if(m.type()==='error')p.fehler.push('CE '+m.text())});
  await p.addInitScript(()=>{if(!window.__nw){localStorage.setItem('lw-willkommen','1');localStorage.setItem('lw-erster-kampf','1')}});
  const t=Date.now(); await p.goto(url); await p.waitForFunction(()=>window.spiel&&(!window.szene||window.szene.players.length),null,{timeout:90000}).catch(e=>{throw e}); p.t=Date.now()-t; return {b,ctx,p};
}
import { readFileSync } from 'fs';
export async function mit(datei,mutate='s=>s',opt={},q='?ohnetitel'){
  const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1280,height:720},...opt}); const p=await ctx.newPage();
  p.fehler=[]; p.on('pageerror',e=>p.fehler.push('PE '+e.message+' '+(e.stack||'').split('\n').slice(1,4).join('|'))); p.on('console',m=>{if(m.type()==='error')p.fehler.push('CE '+m.text())});
  await p.goto('http://localhost:5199/AGENTS.md').catch(()=>{});
  await p.goto('http://localhost:5199/ui/grimoire/').catch(()=>{});
  const s=eval(mutate)(JSON.parse(readFileSync(datei,'utf8')));
  await p.route('**/leer',r=>r.fulfill({body:'<html></html>',contentType:'text/html'})); await p.goto('http://localhost:5199/leer');
  await p.evaluate(s=>{localStorage.setItem('letzte-werkstatt:spielstand',JSON.stringify(s));localStorage.setItem('lw-willkommen','1');localStorage.setItem('lw-erster-kampf','1')},s);
  p.fehler.length=0; await p.goto('http://localhost:5199/'+q); await da(p); return {b,ctx,p};
}
export const da=p=>p.waitForFunction(()=>window.spiel&&window.szene&&window.szene.players.length,null,{timeout:60000});
export const info=p=>p.evaluate(()=>({t:spiel.s.time,paused:spiel.paused,where:spiel.where,mode:szene.mode,journey:spiel.s.journey,lost:spiel.s.lost,seite:document.querySelectorAll('.seite').length,kampf:!!document.querySelector('.kampf'),panel:!document.getElementById('panel').hidden&&app.tab,seed:spiel.s.seed,day:Math.floor(spiel.s.time/600)+1}));
