import type { CDPSession } from "@playwright/test";
import { STATIONEN } from "../src/game/stationen.ts";
import { test, expect, laden, buecher, bewegen, buch, panel, station, knopf, dialog, benutzen, affenUi } from "./hilfe/spiel.ts";

// Eine Spur der Eingaben behalten. Hunderte komplette DOM-Kopien und
// Bildschirmaufnahmen würden die Speichermessung selbst verfälschen.
test.use({ trace: { mode: "retain-on-failure", snapshots: false, screenshots: false } });

type Messung = { fenster: string; n: number; heap: number; knoten: number; listener: number };
async function messen(cdp: CDPSession, fenster: string, n: number): Promise<Messung> {
  await cdp.send("HeapProfiler.collectGarbage");
  const { usedSize } = await cdp.send("Runtime.getHeapUsage");
  const { nodes, jsEventListeners } = await cdp.send("Memory.getDOMCounters");
  return { fenster, n, heap: usedSize, knoten: nodes, listener: jsEventListeners };
}

async function bericht(reihen: Messung[]) {
  const json = JSON.stringify(reihen, null, 2);
  await test.info().attach("Speicher nach GC", { body: json, contentType: "application/json" });
  for (const name of new Set(reihen.map(r => r.fenster))) {
    const werte = reihen.filter(r => r.fenster === name).map(r => r.heap);
    console.log(name, "MB", werte.map(w => (w / 1e6).toFixed(2)).join(" → "));
    // Warmgelaufene Caches dürfen bestehen bleiben. Alarm nur bei
    // anhaltendem Wachstum über alle Intervalle und mehr als 8 MiB.
    const steigt = werte.length >= 4 && werte.every((w, i) => !i || w > werte[i - 1]!);
    if (steigt) expect.soft(werte.at(-1)! - werte[0]!, "Heap wächst fortlaufend: " + name).toBeLessThanOrEqual(8 * 1024 ** 2);
  }
}

test("E @tempo · Erste Bewegung und Bildrate beim Weg über den Dorfplatz", async ({ page }, info) => {
  await laden(page, "ring3");
  const lauf = await page.evaluate(async () => {
    const bild = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
    const x = window.fuss!.x;
    const start = await bild();
    let t = start, erstesBild = 0, pause = 0, bilder = 0;
    try {
      // Auf der freien Reihe südlich der Tür hin und zurück. Die Fußkachel
      // bestimmt die Wende, auch auf sehr langsamen Rechnern.
      for (const ziel of [x + 5, x - 5, x + 5, x]) {
        const richtung = ziel > window.fuss!.x ? 1 : -1;
        window.spiel.move(richtung, 0);
        while ((ziel - window.fuss!.x) * richtung > 0) {
          const neu = await bild();
          pause = Math.max(pause, neu - t);
          t = neu;
          bilder++;
          if (!erstesBild && window.fuss!.x !== x) erstesBild = performance.now();
          if (t - start > 45_000) throw Error("Dorfplatz blockiert bei " + JSON.stringify(window.fuss));
        }
      }
    } finally { window.spiel.move(0, 0); }
    return { bisBewegungMs: erstesBild, fps: 1000 * bilder / (t - start), bilder, pauseMs: pause };
  });
  console.log("Dorfplatz", lauf);
  await info.attach("Laufen", { body: JSON.stringify(lauf), contentType: "application/json" });
  expect(lauf.bisBewegungMs).toBeGreaterThan(0);
  expect(lauf.pauseMs).toBeLessThanOrEqual(1000);
});

test("E @tempo · Jedes Buch und jede Station 40-mal öffnen und schließen", async ({ page }) => {
  test.setTimeout(600_000);
  await laden(page, "ring3");
  await page.keyboard.press("Shift+Space"); // Tageszeit und damit die Bewohner am selben Ort halten
  const cdp = await page.context().newCDPSession(page);
  const messungen: Messung[] = [];
  const fenster = panel(page);
  try {
    for (const ort of [...buecher, ...STATIONEN]) {
      const name = typeof ort === "string" ? ort : ort.name;
      await test.step(name, async () => {
        if (typeof ort === "string") await buch(page, ort);
        else await station(page, ort.id, ort.id === "haus" ? 2 : undefined);
        const erwartet = typeof ort === "string" ? await page.evaluate(() => window.app.tab) : ort.id;
        const taste = typeof ort === "string"
          ? await fenster.getByRole("button", { name, exact: true }).getAttribute("aria-keyshortcuts")
          : null;
        if (typeof ort === "string") expect(taste).toBeTruthy();
        // Das erste Öffnen gehört zur Messung. Die folgenden 39 erfolgen
        // direkt vor derselben Station. Jedes Öffnen und Schließen überprüfen.
        let von = 1;
        for (const bis of [1, 10, 20, 30, 40]) {
          // Ein echter Bildwechsel pro Öffnung. Innerhalb des Lasttests
          // die Tastenereignisse wie in affe2 direkt an das fokussierte
          // Element schicken, damit keine Prüfstand-Kopien im Heap bleiben.
          await fenster.evaluate(async (el, { von, bis, taste, erwartet }) => {
            const druck = (key: string) => {
              for (const typ of ["keydown", "keyup"]) {
                (document.activeElement ?? document.body).dispatchEvent(
                  new KeyboardEvent(typ, { key, bubbles: true, cancelable: true }),
                );
              }
            };
            for (let n = von; n <= bis; n++) {
              if (n > 1) {
                if (taste) druck(taste.toLowerCase());
                else window.spiel.use();
              }
              await new Promise(requestAnimationFrame);
              const tab = window.app.station?.id ?? window.app.tab;
              if (!el.checkVisibility() || tab !== erwartet) throw Error(erwartet + " fehlt beim Öffnen " + n);
              druck("Escape");
              if (el.checkVisibility()) throw Error(erwartet + " bleibt offen, Durchgang " + n);
            }
          }, { von, bis, taste, erwartet });
          messungen.push(await messen(cdp, name, bis));
          von = bis + 1;
        }
      });
    }
  } finally { await bericht(messungen); }
});

test("E @tempo · Speicher nach drei Wegen in den Nebel", async ({ page }) => {
  await laden(page, "reise");
  const cdp = await page.context().newCDPSession(page);
  const messungen = [await messen(cdp, "Nebel", 0)];
  try {
    for (let n = 1; n <= 3; n++) {
      await page.keyboard.press("q");
      await knopf(page, affenUi.aufbruch).first().click();
      await expect(page.locator(affenUi.welt)).toHaveAttribute("data-ort", "pfad");
      await bewegen(page);
      await benutzen(page);
      await expect(page.locator(affenUi.welt)).toHaveAttribute("data-ort", "dorf");
      await expect(dialog(page)).toBeHidden();
      messungen.push(await messen(cdp, "Nebel", n));
    }
  } finally { await bericht(messungen); }
});
