import type { Frame, Page } from "@playwright/test";
import { STATIONEN } from "../src/game/stationen.ts";
import type { WeltSzene } from "../src/world/szene.ts";
import type { Seite } from "../src/koop/partner.ts";
import { test, expect, stand } from "./hilfe/spiel.ts";
import { abbild } from "./hilfe/layout.ts";

// Zu zweit: zwei Hälften derselben Seite in einem Rahmen (docs/KOOP.md). Jedes Fenster muss auch halb so breit passen.
declare global { interface Window { koopSchale?: { seiten: Partial<Record<1 | 2, Seite>> } } }

async function zuZweit(p: Page, name: string): Promise<[Frame, Frame]> {
  await p.addInitScript(daten => {
    if (sessionStorage.getItem("eingelegt")) return;
    sessionStorage.setItem("eingelegt", "1");
    for (const [k, v] of Object.entries(daten)) localStorage.setItem(k, v);
  }, { ...stand(name), "lw-willkommen": "1", "lw-erster-kampf": "1" });
  await p.goto("/?koop");
  await p.waitForFunction(() => [1, 2].every(n => window.koopSchale?.seiten[n as 1 | 2]?.szene()?.players.length), null, { timeout: 60_000 });
  await p.keyboard.press("e");
  await p.keyboard.press("Enter");
  await expect(p.locator(".koop-blatt")).toBeHidden();
  const [gruen, rot] = p.frames().slice(1);
  return [gruen!, rot!];
}
const ruhig = (f: Frame) => f.evaluate(() => { window.spiel.paused = true; });
const wo = (p: Page) => p.evaluate(() => ([1, 2] as const).map(n => window.koopSchale!.seiten[n]!.szene()!.mode));
/** Den Ort dieser Art auf der eigenen Karte benutzen. */
const benutze = (p: Page, n: 1 | 2, art: string) => p.evaluate(([n, art]) => {
  const z = window.koopSchale!.seiten[n]!.szene()! as WeltSzene & { karte: { spots: { kind: string }[] }; hooks: { onSpot(sp: unknown): void } };
  z.hooks.onSpot(z.karte.spots.find(s => s.kind === art));
}, [n, art] as const);

for (const [i, haelfte] of ["Grün", "Rot"].entries()) test("K · Stationen in der Hälfte von " + haelfte, async ({ page }) => {
  test.setTimeout(180_000);
  const f = (await zuZweit(page, "ausbau"))[i]!;
  await ruhig(f);
  // Jede Hälfte misst die halbe Liste: beide sind gleich breit.
  for (const st of STATIONEN.filter((x, k) => x.id !== "haus" && k % 2 === i)) await test.step(st.name, async () => {
    await f.evaluate(id => {
      const g = window.koopSchale ?? (window.parent as Window).koopSchale!, s = g.seiten[document.documentElement.dataset.haelfte === "2" ? 2 : 1]!, q = s.szene()!.players[0]!.sprite;
      s.app.openStation(id, { x: Math.floor(q.x / 16), y: Math.floor((q.y - 3) / 16), index: 0 });
    }, st.id);
    await expect(f.locator("#panel")).toBeVisible();
    await abbild(page, "Zu zweit " + st.name, f.locator("#panel"));
  });
});

test("K · Fällt eine Person allein, geht der Weg der anderen weiter", async ({ page }) => {
  const [gruen] = await zuZweit(page, "ring3");
  await page.evaluate(() => {
    const g = window.koopSchale!.seiten[1]!.g, r = g.s.requests.find(x => x.status === "open" && !x.journeyDone && g.c.requests.find(y => y.id === x.request)?.journey)!;
    g.onJourney(r.id);
  });
  await benutze(page, 2, "tor");
  expect(await wo(page)).toEqual(["pfad", "pfad"]);
  // Grün schlägt nur zu und wehrt nichts ab
  await page.evaluate(() => {
    const z = window.koopSchale!.seiten[1]!.szene()! as WeltSzene & { hooks: { onFogStep(t: { x: number; y: number }, n: number): void } };
    z.hooks.onFogStep({ x: 3, y: 5 }, 1);
  });
  await expect(gruen.locator(".kampf")).toBeVisible();
  await gruen.evaluate(() => { const t = setInterval(() => {
    const k = document.querySelector(".kampf");
    if (!k) { clearInterval(t); return; }
    (k.querySelector<HTMLButtonElement>(".fight-result button") ?? k.querySelector<HTMLButtonElement>(".zuege button"))?.click();
  }, 50); });
  await expect(gruen.locator(".kampf")).toBeHidden({ timeout: 80_000 });
  expect(await wo(page)).toEqual(["dorf", "pfad"]);
  expect(await gruen.evaluate(() => !!window.spiel.s.journey)).toBe(true);
  await benutze(page, 2, "tor");
  expect(await wo(page)).toEqual(["dorf", "dorf"]);
  expect(await gruen.evaluate(() => window.spiel.s.journey)).toBeNull();
});
