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
