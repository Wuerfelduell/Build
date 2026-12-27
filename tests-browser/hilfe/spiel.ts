import { zaehlerOf as kampfstand } from "../../src/game/statistik.ts";
import { bühneDorf, hindernisse } from "../../src/world/kunst-wahl.ts";
import { rang } from "../../src/game/ausbau.ts";
import { QTE, WINDOW } from "../../src/combat/werte.ts";
import { findPath, fogDist, fogRadius, freieWege, makeLetzthof, makeWerkstatt, makePfad, TILE, tileAt, versperrt, type Karte } from "../../src/world/karte.ts";
import { station as daten, type StationId } from "../../src/game/stationen.ts";
import { test as basis, expect, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { App, Game } from "../../src/ui/app.ts";
import type { RunState } from "../../src/game/run.ts";
import type { Meldungen } from "../../src/ui/meldungen.ts";

export { expect };
type Punkt = { x: number; y: number };
declare global {
  interface Window { spiel: Game; app: App; meldungen: Meldungen; fuss?: Punkt }
}

export const meldungen = (p: Page) => p.locator("#toast > div");
/** Leert die Reihe am Rand vor einem Bild. Sie von selbst ablaufen zu lassen, kostet je Seite bis zu zehn Sekunden. */
export async function randLeeren(p: Page) {
  await p.evaluate(() => window.meldungen.leere());
  await expect(meldungen(p)).toHaveCount(0);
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
    // Neuladen mitten im Kampf bricht noch laufende Bildabrufe ab. Das ist der Browser, kein Fehler im Spiel;
    // fehlende Dateien meldet weiter der Statuscode oben.
    page.on("requestfailed", r => {
      const s = r.failure()?.errorText + " " + r.url();
      if (s.startsWith("net::ERR_ABORTED ")) log.push(s); else fund(s);
    });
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
  await ausloesen(panel(p).getByRole("button", { name: "Schließen", exact: true }));
  await expect(panel(p)).toBeHidden();
}

// Kurven erst in der Kachelmitte nehmen. Die Figur hat eine Kollisionsbox
// (8 × 4 px) und läuft mit 64 px/s, pro Bild höchstens 50 ms, siehe szene.ts.
// Jede neue Kachel synchronisiert die Wegmessung mit den echten Fußkoordinaten.
export async function gehen(p: Page, weg: Punkt[]) {
  await p.evaluate(async weg => {
    const bild = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
    const g = window.spiel;
    // WeltSzene.feet rundet die beiden Fußkoordinaten direkt vor
    // leftStation ab. Für enge Kurven die Nachkommastellen mitlesen.
    // So hängt der Wendepunkt weder von der Bildrate noch von der
    // Glättung des Zeitschritts durch Phaser ab.
    const floor = Math.floor, melde = window.app.leftStation;
    let vorletzter = NaN, letzter = NaN, x = NaN, y = NaN;
    Math.floor = wert => {
      vorletzter = letzter;
      letzter = wert;
      return floor(wert);
    };
    window.app.leftStation = tile => {
      x = vorletzter;
      y = letzter;
      melde(tile);
    };
    try {
      let zeit = await bild();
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
          while ((x - ziel.x - .5) * dx + (y - ziel.y - .5) * dy < -.05) {
            zeit = await bild();
            if (zeit - start > 10000) throw Error("Kachelmitte unerreichbar " + JSON.stringify({ziel, x, y}));
          }
          if (floor(x) !== ziel.x || floor(y) !== ziel.y)
            throw Error("Fußposition stimmt nicht mit Karte überein " + JSON.stringify({ziel, x, y}));
        }
      }
    } finally {
      Math.floor = floor;
      window.app.leftStation = melde;
      g.move(0, 0);
    }
  }, weg);
}

/** Büsche, Fässer und Gräber im Dorf stehen im Weg, siehe kunst-wahl.ts. */
async function imWeg(p: Page, k: Karte): Promise<Set<number>> {
  if (k.w === 17) return new Set();
  const s = await zustand(p);
  return hindernisse(k, bühneDorf(k, s.seed, s.ausbau, rang(s)).props);
}

async function karte(p: Page): Promise<Karte> {
  // Wie WeltSzene: gekaufte Ausbauten stehen als feste Kacheln und eigene Orte auf der Karte.
  const { seed, villagers, beds, ausbau, garten } = await zustand(p);
  return await p.evaluate(() => window.spiel.where === "werkstatt")
    ? makeWerkstatt(ausbau, Object.keys(garten?.geerntet ?? {}).length > 0)
    : makeLetzthof(seed, villagers.length, beds.length, undefined, ausbau);
}
async function route(p: Page, k: Karte, ziel: Punkt) {
  const von = await position(p), frei = freieWege(k), steht = await imWeg(p, k), nebel = fogRadius((await zustand(p)).fog);
  const weg = findPath(k, von, ziel, (t, x, y) => !versperrt(t) && !steht.has(y*k.w+x) && (k.w === 17 || frei.has(y*k.w+x) || fogDist(k,x+.5,y+.5) <= nebel));
  if (!weg.length && (von.x !== ziel.x || von.y !== ziel.y)) throw Error("Kein Weg nach " + JSON.stringify(ziel));
  await gehen(p, weg);
}

export async function bewegen(p: Page) {
  const von = await position(p);
  if ((await zustand(p)).journey) {
    await gehen(p, [{ x: von.x, y: von.y - 1 }]);
  } else {
    const k = await karte(p), steht = await imWeg(p, k);
    const ziel = [{x:von.x+1,y:von.y},{x:von.x-1,y:von.y},{x:von.x,y:von.y+1},{x:von.x,y:von.y-1}]
      .find(q => !versperrt(tileAt(k,q.x,q.y)) && !steht.has(q.y*k.w+q.x));
    if (!ziel) throw Error("Eingeschlossen bei " + JSON.stringify(von));
    await gehen(p, [ziel]);
  }
  expect(await position(p)).not.toEqual(von);
}

export async function benutzen(p: Page) {
  if (await touch(p) && await knopf(p, "Benutzen").isVisible()) await knopf(p, "Benutzen").tap();
  else await p.evaluate(() => window.spiel.use());
}

export async function wechseln(p: Page, hinein: boolean, mitPad = true) {
  const k = await karte(p);
  const tuer = k.spots.find(sp => sp.kind === (hinein ? "werkstatt" : "ausgang"))!;
  await route(p, k, tuer);
  if (mitPad) await benutzen(p);
  else await p.evaluate(() => window.spiel.use());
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

type Eintrag = { kennung: string; grund: string; datum: string; funde: string[]; ohneSilbentrennung?: string[] };
export function pruefen(fall: string, befunde: string[], trennt = true) {
  const bekannt: Eintrag[] = JSON.parse(readFileSync("tests-browser/bekannt.json", "utf8"));
  const alt = bekannt.find(e => e.kennung === fall);
  const erwartet = (!trennt && alt?.ohneSilbentrennung) || alt?.funde || [];
  const neu = befunde.filter(f => !erwartet.includes(f));
  const weg = erwartet.filter(f => !befunde.includes(f));
  if (alt && erwartet.length) test.info().annotations.push({type: "bekannt", description: fall + " · " + alt.grund});
  expect.soft(weg, fall + " behoben? Eintrag aus bekannt.json löschen").toEqual([]);
  expect.soft(neu, fall + " · neue Funde").toEqual([]);
}

export async function morgenbericht(p: Page) {
  await p.evaluate(() => window.spiel.debugAdvance(600));
  await expect(dialog(p)).toContainText("Morgen von Tag 2");
}

export async function kampffenster(p: Page) {
  // Die Kampfsaat hängt an der Spielsekunde. Die normale Pause lässt
  // die Figur laufen. So scheitert die erste Flucht reproduzierbar.
  await p.keyboard.press("Shift+Space");
  await p.evaluate(() => {
    const g = window.spiel;
    if (!g.paused || g.s.time > 652) throw Error("Falscher Zeitpunkt am Pfad");
    g.debugAdvance(652 - g.s.time);
  });
  await p.keyboard.down("a");
  try { await expect(p.getByRole("dialog", { name: "Kampf im Nebel" })).toBeVisible(); }
  finally { await p.keyboard.up("a"); }
  await expect(knopf(p, /^Zuschlagen/)).toBeVisible();
}

export async function zurueck(p: Page, zweiteRunde?: () => Promise<void>) {
  const weg = knopf(p, "Zurück auf den Pfad"), fertig = knopf(p,"Weiter");
  await effektbilder(p);
  // Das Gegnerbild kann auf die Knopfmitte ragen. Der Kontaktbogen
  // misst diese Verdeckung. Links lässt sich die Flucht trotzdem auslösen.
  const fliehen = async () => await touch(p) ? weg.tap({ position: { x: 14, y: 20 } }) : weg.click();
  await fliehen();
  await expect(kampf(p)).toContainText("Runde 2");
  await expect(weg).toBeVisible();
  await zweiteRunde?.();
  await fliehen();
  await expect(dialog(p)).toContainText("Du bist zurück auf dem Pfad.");
  await fertig.evaluate(async el => {
    await Promise.all(el.closest('[role="dialog"]')!.getAnimations({ subtree: true })
      .filter(a => Number(a.effect?.getComputedTiming().endTime) < 3000).map(a => a.finished.catch(() => {})));
  });
  await ausloesen(fertig);
  await expect(kampf(p)).toBeHidden();
}

export async function weiter(p: Page, name: string) {
  await ausloesen(dialog(p).getByRole("button", { name, exact:true }));
  await expect(dialog(p)).toBeHidden();
}

/** Wer schon gespielt hat, wählt vor einer neuen Welt den Umstand. Hier ohne: das Spiel, wie es ist. */
export async function neueWelt(p: Page) {
  await p.waitForFunction(() => !window.spiel.s.lost, null, { timeout: 60_000 });
  const seite = p.getByRole("dialog", { name: "Eine neue Welt" });
  await ausloesen(seite.getByRole("button", { name: /^Beginnen/ }));
  await expect(seite).toBeHidden();
}

export const kampf = (p: Page) => p.getByRole("dialog", { name: "Kampf im Nebel" });
export const heimweg = (p: Page) => p.getByText("E: Zurück nach Letzthof", { exact: true });
export const lehrbuch = (p: Page) => p.evaluate(() => window.spiel.known);

export function nebelAktionen(p: Page) {
  return {
    async aufbrechen() {
      await buch(p, "Anliegen");
      await knopf(p, /^Aufbrechen /).click();
      await expect(heimweg(p)).toBeVisible();
    },
    schlafen: () => knopf(p, "Bis zum Morgen").click(),
    ringOffen: () => expect(dialog(p)).toContainText("Ring 1 ist offen"),
    epilog: () => expect(dialog(p)).toContainText("In dieser Welt bleiben"),
    bleiben: () => weiter(p, "In dieser Welt bleiben"),
    async ruhig() {
      await expect(dialog(p)).toContainText("Der Nebel bleibt, wo er ist");
      await weiter(p, "Weiter");
    },
    verloren: () => expect(dialog(p)).toContainText("Das Lehrbuch bleibt"),
    neu: () => ausloesen(dialog(p).getByRole("button", { name: "Neue Welt", exact: true })),
    quittieren: () => knopf(p, "Weiter").click(),
    einlegen: () => weiter(p, "Einlegen"),
    leben: async () => Number(await kampf(p).getByRole("meter", { name: "Dein Leben" }).getAttribute("aria-valuenow")),
  };
}

export async function bossSuchen(p: Page) {
  // 1536 × 1280 zeigt den kompletten ersten Pfad samt den vier Randkacheln
  // der Kamera. Zweimal auf das Ziel klicken, da die Begegnung den Weg stoppt.
  const s = await zustand(p);
  const j = s.journey!;
  const id = s.requests.find(r => r.id === j.requestId)!.request;
  const task = await p.evaluate(id => window.spiel.c.requests.find(r => r.id === id)!.journey!.task, id);
  const k = makePfad(s.seed + ":" + j.requestId, j.ring, task);
  const hin = () => p.mouse.click((k.center.x + 4.5) * 2 * TILE, (k.center.y + 4.5) * 2 * TILE);
  await expect(heimweg(p)).toBeVisible();
  expect(await position(p)).toEqual(k.start);
  await hin();
  await expect(dialog(p)).toContainText("Nicht antworten", { timeout: 45_000 });
  await knopf(p, /Nicht antworten/).click();
  await weiter(p, "Weiter");
  await hin();
  await expect(kampf(p)).toContainText("Am Ziel", { timeout: 45_000 });
  expect((await zustand(p)).kampf?.art).toBe("ziel");
}

// Das Spiel legt beim ersten Kontakt Ort und Kampfsaat fest. F5 startet
// laut WEGE.md dieselbe erste Runde. Ein Duell darf so nicht übersprungen werden.
export async function kampfFortsetzen(p: Page) {
  const alt = await zustand(p);
  const kopf = kampf(p).getByRole("heading", { level: 2 }).first();
  const gegner = await kopf.innerText();
  await effektbilder(p);
  await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now()) + 5000));
  await bilderBereit(kampf(p));
  try {
    await p.keyboard.press("Space");
    await expect(knopf(p, "Jetzt!")).toBeVisible();
    await bilderBereit(kampf(p));
    await p.reload();
  } finally { await p.clock.resume(); }
  await bereit(p);
  await expect(kopf).toHaveText(gegner);
  await expect(knopf(p, /^Zuschlagen/)).toBeVisible();
  const neu = await zustand(p);
  expect(neu.kampf).toEqual(alt.kampf);
  expect(neu.journey).toEqual(alt.journey);
  expect(neu.unterwegs).toEqual(alt.unterwegs);
  expect(neu.stock).toEqual(alt.stock);
  expect(kampfstand(neu)).toEqual(kampfstand(alt));
}

/** Die Kreatur wechselt ihr Bild auch im Stand. Auf die wirkliche
 * Ladebestätigung des aktuellen Bildes warten, auch bei einem Motivwechsel. */
export async function bilderBereit(root: Locator) {
  await root.evaluate(async el => {
    await Promise.all([...el.querySelectorAll("img")].map(async img => {
      if (!img.complete) await new Promise<void>(resolve => {
        const ende = () => {
          img.removeEventListener("load", ende);
          img.removeEventListener("error", ende);
          resolve();
        };
        img.addEventListener("load", ende);
        img.addEventListener("error", ende);
      });
      if (!img.naturalWidth) throw Error("Bild fehlt oder unlesbar: " + img.src);
    }));
  });
}

// Zwischen zwei virtuellen Bildern können mehrere Animationstimer
// dasselbe img austauschen. Vor dem Zeitsprung die wechselnden Motive
// des sichtbaren Gegners wirklich aus dem Build laden und dekodieren.
async function effektbilder(p: Page) {
  await bilderBereit(kampf(p));
  await kampf(p).evaluate(async el => {
    const motive = ["01", "02", "03"].map(n => "/art/kampf/spritzer_" + n + ".png");
    const gegner = el.querySelector<HTMLImageElement>('img[src*="_lauern_"]');
    if (!gegner) throw Error("Kein Bild des Gegners am Rundenanfang");
    for (const pose of ["lauern_01","lauern_02","angriff_01","angriff_02","angriff_03","getroffen","zerfall_01","zerfall_02","zerfall_03"]) {
      motive.push(gegner.src.replace(/lauern_0[12]\.png$/, pose + ".png"));
    }
    await Promise.all(motive.map(src => {
      const bild = new Image();
      bild.src = src;
      return bild.decode();
    }));
  });
}

/** Mit virtueller Browserzeit die tatsächliche, zufällig platzierte Mitte
 * treffen. Die Uhr des Kampfs ignoriert Bildpausen über 400 ms. */
export async function duell(p: Page, gewinnen: boolean, verwunden = false) {
  await effektbilder(p);
  await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now()) + 5000));
  await bilderBereit(kampf(p));
  const fertig = knopf(p, "Weiter");
  try {
    for (let runde = 1; runde <= 30 && !await fertig.isVisible(); runde++) {
      const ausweichen = gewinnen && !(verwunden && runde === 1);
      await p.keyboard.press("Space");
      const ziel = await kampf(p).getByLabel(/^Timing-Balken/).evaluate(e => {
        const feld = e.querySelector<HTMLElement>(".perfect")!;
        return (parseFloat(feld.style.left) + parseFloat(feld.style.width) / 2) / 100;
      });
      if (gewinnen) {
        const t = Math.round(QTE.dur * ziel);
        for (let rest = t; rest > 0; rest -= 300) await p.clock.fastForward(Math.min(300, rest));
      } else await p.clock.fastForward(Math.ceil(QTE.dur * QTE.erst) + 20); // davor zählt ein Druck noch nicht
      await p.keyboard.press("Space");
      await expect(kampf(p)).toContainText(gewinnen ? "Meistertreffer!" : "Daneben");

      // Erst wenn der sichtbare Ring den Kern berührt, ausweichen. Ein
      // Zeitschritt bleibt immer innerhalb des echten Reaktionsfensters.
      for (let bild = 0; bild < 200; bild++) {
        // Kürzer als die 80 ms eines Effektbildes. Sonst würde die
        // beschleunigte Uhr laufende Bildanfragen selbst abbrechen.
        await p.clock.fastForward(WINDOW.dodge / 2);
        await bilderBereit(kampf(p));
        const phase = await kampf(p).evaluate(el => {
          const stage = el.querySelector('[aria-label="Kampfhandlung"]')!;
          if (stage.textContent?.includes("Dein Zug") || stage.textContent?.includes("Weiter")) return "bereit";
          // Seit der Überarbeitung gibt es zusätzlich einen festen Zielring.
          const ring = stage.querySelector<HTMLElement>(".ring:not(.ring-ziel)");
          if (ring?.style.opacity === "1" && new DOMMatrix(getComputedStyle(ring).transform).a < 1) return "jetzt";
        });
        if (phase === "bereit") break;
        if (ausweichen && phase === "jetzt") await p.keyboard.press("Space");
      }
    }
    await expect(kampf(p)).toContainText(gewinnen ? "Es ist fort." : "Der Nebel hat dich.");
    await p.clock.fastForward(400); // so lange nimmt das Ergebnis noch keinen Druck an
  } finally { await p.clock.resume(); }
}

/** Alle sichtbaren Bezeichnungen für die Spielzüge im Dorf. */
export function dorf(p: Page) {
  const fenster = panel(p);
  const taste = (name: string | RegExp) => fenster.getByRole("button", { name, exact: true });
  const karte = (text: string) => fenster.getByRole("article").filter({ hasText: text });
  const auswahl = (name: string, value: string) =>
    fenster.getByRole("combobox", { name, exact: true }).selectOption(value);
  return {
    async brauen(zutat: string) {
      await fenster.getByRole("button").filter({ has: p.getByText(zutat, { exact: true }) }).click();
      await taste("Brauen").click();
      await expect(fenster.getByText(/^Abgefüllt:/)).toBeVisible();
    },
    async befund(zutat: string) {
      await buch(p, "Notizbuch");
      const eintrag = fenster.locator("button[aria-pressed]").filter({ hasText: /Versuch 1(?!\d)/ });
      await expect(eintrag).toContainText(zutat);
      await eintrag.click();
      await expect(eintrag).toHaveAttribute("aria-pressed", "true");
    },
    async anhoeren(symptom: string) {
      await buch(p, "Anliegen");
      const bitte = karte(symptom);
      await expect(bitte).toBeVisible();
      return bitte;
    },
    async fragen(symptom: string) {
      const bitte = await this.anhoeren(symptom);
      await bitte.getByRole("button", { name: "Nachfragen" }).click();
    },
    async liefern(symptom: string, detail: string, id: number) {
      const bitte = await this.anhoeren(symptom);
      await expect(bitte).toContainText(detail);
      await bitte.getByRole("combobox").selectOption(String(id));
      await bitte.getByRole("button", { name: "Übergeben" }).click();
      await expect(fenster.getByText("Erledigt (1)", { exact: true })).toBeVisible();
    },
    async saeen(id: string) {
      const name = (await zustand(p)).world.materials.find(m => m.id === id)!.name;
      await fenster.getByRole("button").filter({ has: p.getByText(name, { exact: true }) }).click();
      await expect(fenster.getByText(/^noch \d+ Tage?$/)).toBeVisible();
    },
    async ernten() {
      await expect(fenster.getByText("Reif", { exact: true })).toBeVisible();
      await taste(/^Ernten/).click();
      await expect(fenster.getByRole("heading", { name: "Säen" })).toBeVisible();
    },
    async anzuenden() {
      await taste("Anzünden").click();
      await weiter(p, "Einlegen");
      await expect(fenster.getByText(/2 brennen/)).toBeVisible();
    },
    async nacht() {
      await knopf(p, "Bis zum Morgen").click();
      await expect(dialog(p)).toContainText("2 Laternen hielten");
    },
    async morgen(tag: number) {
      await expect(dialog(p)).toContainText("Morgen von Tag " + tag);
      await weiter(p, "Weiter");
    },
    kaufen: (name: string) => karte(name).getByRole("button", { name: "Ein Korn kaufen" }).click(),
    async verkaufen() {
      await taste("Verkaufen").click();
      await fenster.getByText(/^Einzeln verkaufen/).click();
      await taste(/^Verkaufen ·/).click();
      await expect(fenster.getByText(/^Du trägst keine Fläschchen/)).toBeVisible();
    },
    mahlen: (name: string) => karte(name).getByRole("button", { name: "1×", exact: true }).click(),
    async mahlgut() {
      await buch(p, "Inventar");
      await expect(fenster.locator(".chip").filter({ hasText: "Glockenseil, gemahlen" })).toContainText("×1");
    },
    async flaschennamen(namen: string[]) {
      await buch(p, "Inventar");
      const doppelt = [...new Set(namen.filter((n, i) => namen.indexOf(n) !== i))];
      for (const n of new Set(namen)) {
        await expect(fenster.getByText(n, { exact: true })).toHaveCount(namen.filter(x => x === n).length);
      }
      return doppelt.map(n => "Doppelter Name im Inventar: " + n);
    },
    async aufschreiben(name: string) {
      await taste("Ins Rezeptbuch").click();
      const feld = fenster.getByRole("textbox", { name: "Name des Rezepts" });
      await feld.fill(name);
      await feld.blur();
    },
    async kessel(name: string, anzahl: number) {
      await expect(fenster.getByRole("heading", { name })).toBeVisible();
      await fenster.getByRole("radiogroup", { name: "Portionen" }).getByRole("radio", { name: String(anzahl), exact: true }).click();
    },
    ansetzen: () => taste("Ansetzen").click(),
    async theorien() {
      await buch(p, "Notizbuch");
      // Im breiten Buch stehen alle Seiten nebeneinander.
      if (await taste("Theorien").isVisible()) await taste("Theorien").click();
      await expect(fenster.getByRole("heading", { name: /^Theorien / })).toBeVisible();
    },
    async anpinnen() {
      await this.theorien();
      await auswahl("Satzbau", "shift");
      await fenster.getByRole("combobox", { name: "Tageszeit", exact: true })
        .filter({ hasNot: p.locator("option", { hasText: /^Alle$/ }) }).selectOption("dawn");
      await auswahl("Sinn", "HEAT");
      await auswahl("Richtung", "-1");
      await taste("Anpinnen").click();
      await expect(fenster.getByText("bewiesen", { exact: true })).toBeVisible();
    },
    async kodex() {
      await this.theorien();
      await taste("In den Kodex schreiben").click();
      await expect(fenster.getByRole("heading", { name: "Kodex (1)" })).toBeVisible();
    },
  };
}

export const affenUi = {
  seite: ".seite", ende: "body > .lost", kampf: '[role="dialog"][aria-label="Kampf im Nebel"]',
  welt: "#spiel [data-ort]", hintergrund: ["#hud", "#panel", "#spiel"], uhr: "#hud",
  aktion: "button:enabled,summary", auswahl: "select:enabled", oben: '[role="dialog"]',
  offen: "#panel:not([hidden])", aufbruch: /^Aufbrechen /,
};
