import { test as basis, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { App, Game } from "../../src/ui/app.ts";
import type { RunState } from "../../src/game/run.ts";

export { expect };
type Punkt = { x: number; y: number };
declare global {
  interface Window { spiel: Game; app: App; fuss?: Punkt }
}

export const panel = (p: Page) => p.locator("#panel");
export const dialog = (p: Page) => p.getByRole("dialog").last();
export const knopf = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: true });
export const zustand = (p: Page): Promise<RunState> => p.evaluate(() => window.spiel.s);

export const test = basis.extend<{ protokoll: string[] }>({
  protokoll: [async ({ page }, use, info) => {
    const log: string[] = [], fehler: string[] = [];
    function fund(s: string) { log.push(s); fehler.push(s); }
    page.on("pageerror", e => fund(e.stack ?? e.message));
    page.on("console", m => m.type() === "error" ? fund(m.text()) : log.push(m.type() + " " + m.text()));
    page.on("response", r => { if (r.status() >= 400) fund(r.status() + " " + r.url()); });
    page.on("requestfailed", r => fund(r.failure()?.errorText + " " + r.url()));
    await use(fehler);
    if (fehler.length || info.errors.length || info.status !== info.expectedStatus) {
      await info.attach("Konsole", { body: log.join("\n") || "Keine Meldungen", contentType: "text/plain" });
    }
    expect(fehler, "Konsole und Netzwerk").toEqual([]);
  }, { auto: true }],
});

export function stand(name: string): Record<string, string> {
  const daten = JSON.parse(readFileSync("tests-browser/.cache/staende.json", "utf8")).staende[name];
  if (!daten) throw new Error("Unbekannter Spielstand " + name);
  return daten;
}

// Nur beim ersten Aufruf einlegen. F5 und pagehide müssen den echten
// Speichervorgang durchlaufen, auch wenn dieser gar keine Daten ablegt.
export async function starten(p: Page, daten: Record<string, string>, url = "/?ohnetitel") {
  await p.addInitScript(daten => {
    if (sessionStorage.getItem("eingelegt")) return;
    sessionStorage.setItem("eingelegt", "1");
    for (const [k, v] of Object.entries(daten)) localStorage.setItem(k, v);
  }, daten);
  await p.goto(url);
  await bereit(p);
}

async function bereit(p: Page) {
  await p.waitForFunction(() => window.app && window.spiel || document.body.innerText.includes("Fehler beim Start"), null, { timeout: 60_000 });
  await p.evaluate(() => {
    if (!window.app) throw Error(document.body.innerText);
    // Die Szene übergibt die Fußkachel bei jedem Bild an die UI. Nur
    // beobachten, alle Aufrufe unverändert weiterreichen (auch bei F5).
    const original = window.app.leftStation.bind(window.app);
    window.app.leftStation = tile => { window.fuss = tile; original(tile); };
  });
  await p.waitForFunction(() => !!window.fuss);
}

export async function laden(p: Page, name: string) {
  await starten(p, { ...stand(name), "lw-willkommen": "1", "lw-erster-kampf": "1" });
  expect((await zustand(p)).seed).toBe(JSON.parse(stand(name)["letzte-werkstatt:spielstand"]!).seed);
}

export async function neuLaden(p: Page) {
  await p.reload();
  await bereit(p);
}

export async function titel(p: Page, text: RegExp) {
  const bild = p.getByRole("dialog", { name: "Die letzte Werkstatt" });
  await expect(bild).toContainText(text);
  await bild.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)).then(() => {}));
  return bild;
}

export async function position(p: Page): Promise<Punkt> {
  return p.evaluate(() => window.fuss!);
}

export async function ersterSchritt(p: Page) {
  const vorher = await position(p);
  await p.keyboard.down("d");
  try {
    await p.waitForFunction(x => window.fuss!.x > x, vorher.x, { timeout: 5000 });
  } finally { await p.keyboard.up("d"); }
  expect((await position(p)).x).toBeGreaterThan(vorher.x);
}

import type { Locator } from "@playwright/test";
import { findPath, fogDist, fogRadius, freieWege, makeLetzthof, makeWerkstatt, SOLID, tileAt, type Karte } from "../../src/world/karte.ts";
import { station as daten, type StationId } from "../../src/game/stationen.ts";

export const buecher = ["Notizbuch", "Anliegen", "Leute", "Blätter", "Inventar", "Protokoll"];
export const touch = (p: Page) => p.evaluate(() => navigator.maxTouchPoints > 0);
export async function ausloesen(el: Locator) {
  if (await touch(el.page())) await el.tap();
  else await el.click();
}
export async function buch(p: Page, name: string) {
  await ausloesen(knopf(p, name));
  await expect(panel(p)).toBeVisible();
  await expect(panel(p).getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
}
export async function schliessen(p: Page) {
  const x = panel(p).getByRole("button", { name: "Schließen", exact: true });
  if (await x.isVisible()) await ausloesen(x);
  else await p.keyboard.press("Escape"); // Gespräche ohne Kopfzeile
  await expect(panel(p)).toBeHidden();
}

// Kurven erst in der Kachelmitte nehmen. Die Figur hat eine Kollisionsbox
// (8 × 4 px) und läuft mit 64 px/s, pro Bild höchstens 50 ms, siehe szene.ts.
// Jede neue Kachel synchronisiert die Wegmessung mit den echten Fußkoordinaten.
export async function gehen(p: Page, weg: Punkt[]) {
  await p.evaluate(async weg => {
    const bild = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
    const g = window.spiel;
    // Phaser glättet das Delta, rAF-Zeitstempel allein reichen daher
    // für enge Ecken nicht. Während des Laufens ausschließlich die von
    // WeltSzene.update benutzte Schrittweite mitlesen (kein eigener Takt).
    const minimum = Math.min;
    let distanz = 0;
    Math.min = (...args) => {
      const wert = minimum(...args);
      if (args.length === 2 && args[0] === .05) distanz += 64 * wert;
      return wert;
    };
    let zeit = await bild();
    try {
      for (let i = 0; i < weg.length; i++) {
        const ziel = weg[i]!, next = weg[i + 1], von = window.fuss!;
        const dx = Math.sign(ziel.x - von.x) as -1|0|1, dy = Math.sign(ziel.y - von.y) as -1|0|1;
        if (!dx && !dy) continue;
        g.move(dx, dy);
        const start = zeit;
        while (window.fuss!.x !== ziel.x || window.fuss!.y !== ziel.y) {
          zeit = await bild();
          if (zeit - start > 8000) throw Error("Weg blockiert " + JSON.stringify({ von, ziel, bei: window.fuss }));
        }
        if (!next || next.x - ziel.x !== dx || next.y - ziel.y !== dy) {
          distanz = 0;
          while (distanz < 5.4) {
            zeit = await bild();
            if (zeit - start > 10000) throw Error("Keine Bildzeit beim Laufen");
          }
        }
      }
    } finally { Math.min = minimum; g.move(0, 0); }
  }, weg);
}

async function karte(p: Page): Promise<Karte> {
  const { seed, villagers, beds } = await zustand(p);
  return await p.evaluate(() => window.spiel.where === "werkstatt") ? makeWerkstatt() : makeLetzthof(seed, villagers.length, beds.length);
}
async function route(p: Page, k: Karte, ziel: Punkt) {
  const von = await position(p), frei = freieWege(k), nebel = fogRadius((await zustand(p)).fog);
  const weg = findPath(k, von, ziel, (t, x, y) => !SOLID.has(t) && (k.w === 17 || frei.has(y*k.w+x) || fogDist(k,x+.5,y+.5) <= nebel));
  if (!weg.length && (von.x !== ziel.x || von.y !== ziel.y)) throw Error("Kein Weg nach " + JSON.stringify(ziel));
  await gehen(p, weg);
}

export async function bewegen(p: Page) {
  const von = await position(p);
  if ((await zustand(p)).journey) {
    await gehen(p, [{ x: von.x, y: von.y - 1 }]);
  } else {
    const k = await karte(p);
    const ziel = [{x:von.x+1,y:von.y},{x:von.x-1,y:von.y},{x:von.x,y:von.y+1},{x:von.x,y:von.y-1}]
      .find(q => !SOLID.has(tileAt(k,q.x,q.y)));
    if (!ziel) throw Error("Eingeschlossen bei " + JSON.stringify(von));
    await gehen(p, [ziel]);
  }
  expect(await position(p)).not.toEqual(von);
}

export async function benutzen(p: Page) {
  if (await touch(p) && await knopf(p, "Benutzen").isVisible()) await knopf(p, "Benutzen").tap();
  else await p.evaluate(() => window.spiel.use());
}

export async function wechseln(p: Page, hinein: boolean) {
  const k = await karte(p);
  const tuer = k.spots.find(sp => sp.kind === (hinein ? "werkstatt" : "ausgang"))!;
  await route(p, k, tuer);
  await benutzen(p);
  await p.waitForFunction(h => (window.spiel.where === "werkstatt") === h, hinein, { timeout: 5000 });
  await p.waitForFunction(h => window.fuss?.x === (h ? 8 : 23), hinein);
}

export async function station(p: Page, id: StationId, index?: number) {
  const innen = daten(id).where === "werkstatt";
  if (innen !== await p.evaluate(() => window.spiel.where === "werkstatt")) {
    await wechseln(p, innen);
    if (await knopf(p, "Einlegen").isVisible()) await ausloesen(knopf(p, "Einlegen"));
  }
  const k = await karte(p);
  const ort = k.spots.find(sp => (sp.station ?? sp.kind) === (id === "lehrbuch" ? "kapelle" : id)
    && (index === undefined || index === sp.index));
  if (!ort) throw Error("Ort fehlt: " + id);
  await route(p, k, ort);
  await benutzen(p);
  await expect(panel(p)).toBeVisible();
  expect(await p.evaluate(() => window.app.station?.id)).toBe(id);
  if (index !== undefined) expect(await p.evaluate(() => window.app.station?.index)).toBe(index);
}

type Eintrag = { kennung: string; grund: string; datum: string; funde: string[] };
export function pruefen(fall: string, befunde: string[]) {
  const bekannt: Eintrag[] = JSON.parse(readFileSync("tests-browser/bekannt.json", "utf8"));
  const alt = bekannt.find(e => e.kennung === fall);
  const neu = befunde.filter(f => !alt?.funde.includes(f));
  const weg = alt?.funde.filter(f => !befunde.includes(f)) ?? [];
  if (alt) test.info().annotations.push({type: "bekannt", description: fall + " · " + alt.grund});
  expect.soft(weg, fall + " behoben? Eintrag aus bekannt.json löschen").toEqual([]);
  expect.soft(neu, fall + " · neue Funde").toEqual([]);
}

export async function morgenbericht(p: Page) {
  await p.evaluate(() => window.spiel.debugAdvance(600));
  await expect(dialog(p)).toContainText("Morgen von Tag 2");
}

export async function kampffenster(p: Page) {
  await p.keyboard.down("a");
  try { await expect(p.getByRole("dialog", { name: "Kampf im Nebel" })).toBeVisible(); }
  finally { await p.keyboard.up("a"); }
  await expect(knopf(p, /^Zuschlagen/)).toBeVisible();
}

export async function zurueck(p: Page) {
  const weg = knopf(p, "Zurück auf den Pfad"), fertig = knopf(p,"Weiter");
  await ausloesen(weg);
  await expect(weg.or(fertig)).toBeVisible();
  if (await weg.isVisible()) await ausloesen(weg);
  await expect(dialog(p)).toContainText("Du bist zurück auf dem Pfad.");
  await ausloesen(fertig);
}

export async function weiter(p: Page, name: string) {
  await ausloesen(dialog(p).getByRole("button", { name, exact:true }));
  await expect(dialog(p)).toBeHidden();
}
