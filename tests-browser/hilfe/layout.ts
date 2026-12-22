import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { pruefen, test } from "./spiel.ts";

export async function abbild(p: Page, name: string, root: Locator) {
  const { width, height } = p.viewportSize()!;
  const kennung = width + "×" + height + "/" + name;
  await root.evaluate(async el => {
    await document.fonts.ready;
    await Promise.all([...el.querySelectorAll("img")].map(img => img.decode()));
    await Promise.all(el.getAnimations({subtree:true}).filter(a =>
      a.effect && Number(a.effect.getComputedTiming().endTime) < 3000).map(a => a.finished.catch(() => {})));
  });
  const dir = "browser-bericht";
  mkdirSync(dir, {recursive:true});
  const bild = kennung.replace(/[^\p{L}\d]+/gu, "-") + ".jpg";
  await p.screenshot({path: dir + "/" + bild, quality: 85});
  // Manche Chromium-Pakete enthalten kein deutsches Trennwörterbuch.
  // Nur die Fähigkeit des Browsers messen, unabhängig vom CSS des Spiels.
  const trennt = await p.evaluate(() => {
    const probe = document.createElement("div");
    probe.lang = "de";
    probe.style.cssText = "all:initial;position:fixed;visibility:hidden;width:8ch;font:16px monospace;hyphens:auto";
    probe.textContent = "Silbentrennung";
    document.body.append(probe);
    const r = document.createRange();
    r.selectNodeContents(probe);
    const ja = r.getClientRects().length > 1;
    probe.remove();
    return ja;
  });
  const funde = await root.evaluate(async el => {
    const fehler: string[] = [];
    const kurz = (s: string) => s.trim().replace(/\s+/g," ").slice(0,55);
    const sichtbar = (e: Element) => e.getClientRects().length && e.checkVisibility({checkVisibilityCSS:true, checkOpacity:true});
    const offsets = [el,...el.querySelectorAll("*")].filter(e => e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth)
      .map(e => ({e, x:e.scrollLeft, y:e.scrollTop}));
    const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const r = document.createRange();
    for (let n = text.nextNode(); n; n = text.nextNode()) {
      const e = n.parentElement!;
      if (!n.textContent?.trim() || !sichtbar(e) || e.closest("select, textarea, .sr-only, [aria-hidden=true]")) continue;
      if (!e.checkVisibility({contentVisibilityAuto:true})) {
        e.scrollIntoView({block:"center", behavior:"instant"});
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      r.selectNodeContents(n);
      // Pro Zeile, auch in verschachtelten Spalten. Scrollbare Achsen
      // bis zum vollständigen Inhalt messen, overflow:hidden bleibt eine Kante.
      for (const rect of r.getClientRects()) {
        if (!rect.width || !rect.height) continue;
        let x = true, y = true;
        for (let box: HTMLElement|null = e; box && (x || y); box = box.parentElement) {
          const css = getComputedStyle(box);
          if (css.display === "inline" || css.display === "contents") continue;
          const b = box.getBoundingClientRect();
          const sx = /auto|scroll/.test(css.overflowX), sy = /auto|scroll/.test(css.overflowY);
          const links = b.left + box.clientLeft, oben = b.top + box.clientTop;
          // Ein Pixel für Rundung der ganzzahligen DOM-Maße. Bei Zeilen
          // zählt der Zeilenabstand, nicht der Überhang des Font-Rechtecks.
          const rand = Math.max(0, (rect.height - (parseFloat(getComputedStyle(e).lineHeight) || rect.height))/2);
          const breit = x && !sx && (rect.left < links-1 || rect.right > links+box.clientWidth+1);
          const hoch = y && !sy && (rect.top+rand < oben-1 || rect.bottom-rand > oben+box.clientHeight+1);
          if (breit || hoch) {
            fehler.push("Text " + (breit ? "horizontal" : "vertikal") + " in " + (box.classList[0] ?? box.localName) + ": " + kurz(n.textContent));
            break;
          }
          if (sx) x = false;
          if (sy) y = false;
          if (box === el || css.position === "absolute" || css.position === "fixed") break;
        }
      }
    }
    for (const b of el.querySelectorAll<HTMLElement>("button,[role=button],input[type=button],input[type=submit]")) {
      if (!sichtbar(b)) continue;
      if (!b.checkVisibility({contentVisibilityAuto:true})) {
        b.scrollIntoView({block:"center", behavior:"instant"});
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      const name = kurz(b.getAttribute("aria-label") || b.textContent || b.title || b.outerHTML);
      // Nur regulär scrollbar erreichbare Ziele in die Mitte holen.
      for (let a = b.parentElement; a; a = a.parentElement) {
        const css = getComputedStyle(a), v = a.getBoundingClientRect(), q = b.getBoundingClientRect();
        if (/auto|scroll/.test(css.overflowY)) a.scrollTop += q.top+q.height/2-v.top-v.height/2;
        if (/auto|scroll/.test(css.overflowX)) a.scrollLeft += q.left+q.width/2-v.left-v.width/2;
        if (a === el) break;
      }
      const q = b.getBoundingClientRect();
      if (navigator.maxTouchPoints && (q.width < 32 || q.height < 32))
        fehler.push("Touch " + q.width.toFixed(1) + "×" + q.height.toFixed(1) + ": " + name);
      if (q.left < 0 || q.right > innerWidth || q.top < 0 || q.bottom > innerHeight)
        fehler.push("Außerhalb: " + name);
      const oben = document.elementFromPoint(q.left+q.width/2, q.top+q.height/2);
      if (!oben || !b.contains(oben)) fehler.push("Verdeckt durch " + (oben?.classList[0] ?? oben?.localName ?? "Rand") + ": " + name);
    }
    for (const {e,x,y} of offsets) {e.scrollLeft = x; e.scrollTop = y;}
    return [...new Set(fehler)].sort();
  });
  const daten = { kennung, name, width, height, bild, funde, trennt };
  const pfad = dir + "/" + bild + ".json";
  writeFileSync(pfad + ".tmp", JSON.stringify(daten));
  renameSync(pfad + ".tmp", pfad);
  test.info().annotations.push({ type:"Bild", description: bild });
  pruefen(kennung, funde, trennt);
}
