import type { Page } from "@playwright/test";
import { GK_POOL } from "../src/game/knowledge-general.ts";
import { zaehlerOf } from "../src/game/statistik.ts";
import { nebelOf } from "../src/game/nebel.ts";
import { test, expect, bewegen, benutzen, kampffenster, laden, neuLaden, stand, starten, panel, pruefen, schliessen, station, zurueck, zustand, bossSuchen, duell, heimweg, kampf, kampfFortsetzen, lehrbuch, nebelAktionen, neueWelt } from "./hilfe/spiel.ts";

async function bilanz(p: Page) {
  await p.waitForFunction(() => window.spiel.s.achievements.length === 0);
  const s = await zustand(p);
  return {
    welt: s.seed, ring: s.ring, bestand: s.stock, quellen: s.sources, lampen: s.lamps,
    muenzen: s.coins, zaehler: zaehlerOf(s), nebel: s.fog, ende: s.geschichte?.ende,
    blaetter: s.geschichte?.seiten, bosse: s.bossesBeaten, reise: s.journey, unterwegs: s.unterwegs,
    lehrbuch: await lehrbuch(p),
  };
}
async function behalten(p: Page) {
  const vorher = await bilanz(p);
  await neuLaden(p);
  expect(await bilanz(p)).toEqual(vorher);
}

test("C/D · Auftrag annehmen, auf dem Pfad neu laden und durch das Tor heimkehren", async ({page}) => {
  await laden(page, "reise");
  await nebelAktionen(page).aufbrechen();
  expect((await zustand(page)).journey).toBeTruthy();
  await bewegen(page);
  await behalten(page);
  await expect(heimweg(page)).toBeVisible();
  await benutzen(page);
  await expect(heimweg(page)).toBeHidden();
  expect((await zustand(page)).journey).toBeNull();
  await behalten(page);
  await bewegen(page);
});

for (const ausgang of ["Gewinnen", "Verlieren", "Fliehen"]) {
  test("C/D · Schritt vom Pfad, F5 im Kampf und " + ausgang, async ({page}) => {
    await page.clock.install();
    await laden(page, "pfad");
    const start = await zustand(page);
    await kampffenster(page);
    expect((await zustand(page)).kampf?.art).toBe("nebel");
    await kampfFortsetzen(page);
    if (ausgang === "Fliehen") {
      await zurueck(page);
      expect(zaehlerOf(await zustand(page)).fightsFled).toBe(1);
    } else {
      const sieg = ausgang === "Gewinnen";
      await duell(page, sieg);
      await nebelAktionen(page).quittieren();
      if (sieg) {
        await nebelAktionen(page).einlegen();
        const s = await zustand(page);
        expect(zaehlerOf(s).fightsWon).toBe(1);
        expect(Object.keys(s.stock).some(m => s.stock[m]! > start.stock[m]!)).toBe(true);
        expect(s.geschichte?.seiten).toHaveLength(1);
      } else {
        const s = await zustand(page);
        expect(zaehlerOf(s).fightsLost).toBe(1);
        expect(s.journey).toBeNull();
        expect(s.fog).toBeGreaterThan(start.fog);
      }
    }
    await expect(kampf(page)).toBeHidden();
    expect((await zustand(page)).kampf).toBeUndefined();
    await behalten(page);
    await bewegen(page);
  });
}

test.describe("C/D · Ziel des ersten Pfades", () => {
  test.use({ viewport: { width: 1536, height: 1280 } });
  test("Begegnung, Boss, Beute und erledigter Weg", async ({page}) => {
    test.setTimeout(150_000);
    await page.clock.install();
    await laden(page, "pfad");
    await bossSuchen(page);
    const id = (await zustand(page)).journey!.requestId;
    await kampfFortsetzen(page);
    await duell(page, true);
    await nebelAktionen(page).quittieren();
    await nebelAktionen(page).einlegen();
    const s = await zustand(page);
    expect(s.bossesBeaten).toEqual([0]);
    expect(s.requests.find(r => r.id === id)?.journeyDone).toBe(true);
    expect(zaehlerOf(s)).toMatchObject({ journeys: 1, fightsWon: 1, encounters: 1 });
    await behalten(page);
    expect((await zustand(page)).requests.find(r => r.id === id)?.journeyDone).toBe(true);
    await benutzen(page);
    expect((await zustand(page)).journey).toBeNull();
    await bewegen(page);
  });
});

test("C/D · Die Lampen öffnen den ersten Ring genau einmal", async ({page}) => {
  await laden(page, "vorRing");
  const vorher = await zustand(page);
  expect(vorher.ring).toBe(0);
  await nebelAktionen(page).schlafen();
  await nebelAktionen(page).ringOffen();
  const neu = await zustand(page);
  expect(neu.ring).toBe(1);
  expect(neu.nacht?.ringOpened).toBe(1);
  expect(neu.villagers.length).toBeGreaterThan(vorher.villagers.length);
  await behalten(page);
  expect((await zustand(page)).villagers).toEqual(neu.villagers);
  await bewegen(page);
});

test("C/D · Sieg an der Grenze und Weiterspielen", async ({page}) => {
  await laden(page, "vorSieg");
  expect(nebelOf(await zustand(page)).erinnert).toBe(false);
  await nebelAktionen(page).schlafen();
  await nebelAktionen(page).epilog();
  const sieg = await zustand(page);
  expect(nebelOf(sieg)).toMatchObject({ erinnert: true, epilog: "offen" });
  await behalten(page);
  await nebelAktionen(page).bleiben();
  expect(nebelOf(await zustand(page)).epilog).toBe("weiter");
  await behalten(page);
  await bewegen(page);
  await page.evaluate(() => window.spiel.debugAdvance(600));
  await nebelAktionen(page).ruhig();
  const weitergespielt = await zustand(page);
  expect(weitergespielt.seed).toBe(sieg.seed);
  expect(weitergespielt.fog).toBe(0);
  expect(nebelOf(weitergespielt).epilog).toBe("weiter");
});

test("C/D · Verlust, neue Welt und unverändertes Lehrbuch", async ({page}) => {
  await laden(page, "vorVerlust");
  const seiten = await lehrbuch(page);
  expect(seiten.length).toBeGreaterThan(0);
  await nebelAktionen(page).schlafen();
  await nebelAktionen(page).verloren();
  const alt = await zustand(page);
  expect(alt.lost).toBe(true);
  await behalten(page);
  await nebelAktionen(page).neu();
  await neueWelt(page);
  const neu = await zustand(page);
  expect(neu.seed).not.toBe(alt.seed);
  expect(neu.ring).toBe(0);
  expect(neu.facts).toEqual([]);
  expect(await lehrbuch(page)).toEqual(seiten);
  await behalten(page);
  await station(page, "lehrbuch");
  for (const id of seiten) await expect(panel(page)).toContainText(GK_POOL.find(e => e.id === id)!.text);
  await schliessen(page);
  await bewegen(page);
});

test("D · Neuladen auf dem Kampfergebnis vor der Bestätigung", async ({page}) => {
  await page.clock.install();
  await laden(page, "pfad");
  await kampffenster(page);
  const anfang = await nebelAktionen(page).leben();
  await duell(page, true, true);
  const rest = await nebelAktionen(page).leben();
  expect(rest).toBeLessThan(anfang);
  const sieg = await zustand(page);
  expect(zaehlerOf(sieg).fightsWon).toBe(1);

  await neuLaden(page);
  if (await kampf(page).isVisible()) await nebelAktionen(page).quittieren();
  const danach = await zustand(page);
  expect(zaehlerOf(danach).fightsWon).toBe(1);
  expect(danach.stock).toEqual(sieg.stock);
  expect(danach.unterwegs).toBeDefined();
  const funde: string[] = [];
  if (danach.unterwegs!.leben === anfang) funde.push("Verletzung verschwunden");
  else expect(danach.unterwegs!.leben).toBe(rest);
  if (!danach.geschichte?.seiten.length) funde.push("Kampfblatt fehlt");
  else expect(danach.geschichte.seiten).toHaveLength(1);
  pruefen("D/Kampfergebnis", funde);
  if (danach.geschichte?.seiten.length) await page.keyboard.press("Escape");
  await bewegen(page);
});

test("D · Ort hinter dem Wegweiser: neu laden, zurück auf den Weg und noch einmal hin", async ({page}) => {
  const daten = stand("pfad"), key = "letzte-werkstatt:spielstand", s = JSON.parse(daten[key]!);
  const weg = String(s.journey.requestId);
  s.staetten = { wachhaus: { wege: [weg] } };
  s.wege = { ...s.wege, [weg]: { lage: "still", weg: [], nischen: [], lichter: [], luege: "gelb", erledigt: [], funde: [], ...s.wege?.[weg], statt: "wachhaus" } };
  s.unterwegs = { leben: 15, mut: 0, statt: "wachhaus" };
  await starten(page, { ...daten, [key]: JSON.stringify(s), "lw-willkommen": "1", "lw-erster-kampf": "1" });
  const raus = page.getByText("E: Zurück auf den Weg", { exact: true }), schild = page.getByText("E: Wegweiser", { exact: true });
  await expect(raus).toBeVisible();
  await behalten(page);
  await expect(raus).toBeVisible();
  await benutzen(page);
  await expect(schild).toBeVisible();
  expect((await zustand(page)).unterwegs).toEqual({ leben: 15, mut: 0 });
  await benutzen(page);
  await expect(raus).toBeVisible();
  expect((await zustand(page)).unterwegs?.statt).toBe("wachhaus");
  await behalten(page);
});
