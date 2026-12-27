import type { Page } from "@playwright/test";
import { BALANCE } from "../src/game/balance.ts";
import { dayOf } from "../src/game/clock.ts";
import { test, expect, laden, neuLaden, station, zustand, schliessen, bewegen, pruefen, dorf } from "./hilfe/spiel.ts";

// Nur die laufende Uhr anhalten. Handwerk und Vorspulen verbrauchen weiter Spielzeit.
async function imDorf(p: Page, stand: string) {
  await laden(p, stand);
  await p.keyboard.press("Shift+Space");
  expect(await p.evaluate(() => window.spiel.paused)).toBe(true);
}

// Der Takt vergibt Meilensteine und Lehrbuchseiten erst im nächsten Bild.
// Vor F5 deren Buchung abwarten, damit eine zweite Gutschrift auffallen würde.
async function bilanz(p: Page, schritt?: string) {
  await p.waitForFunction(id => {
    const s = window.spiel.s;
    return !s.achievements.length && (!id || s.ersteSchritte?.includes(id));
  }, schritt);
  return p.evaluate(() => {
    const { s, known } = window.spiel;
    const { seed, ring, coins, fog, stock, processed, potions, recipes, beds, facts, theories, codex,
      requests, villagers, lamps, lampNights, nacht, ersteSchritte, knownEffects, geschichte } = s;
    return { seed, ring, coins, fog, stock, processed, potions, recipes, beds, facts, theories, codex,
      requests, villagers, lamps, lampNights, nacht, ersteSchritte, knownEffects, geschichte, known };
  });
}

async function zwischenstand(p: Page, schritt?: string) {
  const vorher = await bilanz(p, schritt);
  const zeit = (await zustand(p)).time;
  await test.step("D · Neuladen und Fortschritt, Vorrat und Lohn vergleichen", async () => {
    await neuLaden(p);
    await p.keyboard.press("Shift+Space");
    expect(await bilanz(p)).toEqual(vorher);
    const danach = await zustand(p);
    expect(danach.time).toBeGreaterThanOrEqual(zeit);
    expect(dayOf(danach.time)).toBe(dayOf(zeit));
    expect(danach.lost).toBe(false);
  });
  return vorher;
}

test.describe("C/D · Dorf", () => {
  test("Brauen und Befund im Notizbuch", async ({ page }) => {
    const ui = dorf(page);
    await imDorf(page, "start");
    const start = await zustand(page);
    await station(page, "werkbank");
    await ui.brauen("Talg");
    const s = await zwischenstand(page, "brau");
    expect(s.stock.talg).toBe(start.stock.talg! - 1);
    expect(s.potions).toHaveLength(1);
    expect(s.facts).toHaveLength(1);
    expect(s.facts[0]!.exp).toEqual(s.potions[0]!.exp);
    await ui.befund("Talg");
    await schliessen(page);
    await bewegen(page);
  });

  test("Anliegen anhören, nachfragen und einmal belohnt werden", async ({ page }) => {
    const ui = dorf(page);
    await imDorf(page, "talg");
    const start = await zustand(page);
    const bitte = start.requests.find(a => a.request === "der-kurze-wurf")!;
    await ui.fragen(bitte.symptom);
    const nachfrage = await zwischenstand(page, "nachfragen");
    const offen = nachfrage.requests.find(a => a.id === bitte.id)!;
    expect(offen.told).toBe(1);
    expect(offen.lines).toHaveLength(bitte.lines.length + 1);
    await ui.liefern(bitte.symptom, offen.lines.at(-1)!, start.potions[0]!.id);
    const s = await zwischenstand(page, "anliegen");
    expect(s.requests.find(a => a.id === bitte.id)?.status).toBe("done");
    expect(s.potions).toHaveLength(0);
    const menge = (stock: Record<string, number>) => Object.values(stock).reduce((a, b) => a + b, 0);
    // Der Lohn ist ein Gefallen: eine Münze, keine Zutaten. Dazu kommt der erste Schritt.
    expect(menge(s.stock)).toBe(menge(start.stock));
    expect(s.coins).toBe(nachfrage.coins + 1 + BALANCE.einstieg.lohn);
    await bewegen(page);
  });

  test("Beet säen, reifen lassen und ernten", async ({ page }) => {
    const ui = dorf(page);
    await imDorf(page, "start");
    const vorher = (await zustand(page)).stock.schierling!;
    await station(page, "beet", 0);
    await ui.saeen("schierling");
    const saat = await zwischenstand(page, "beet");
    expect(saat.beds[0]?.material).toBe("schierling");
    expect(saat.stock.schierling).toBe(vorher - 1);
    await page.evaluate(sek => window.spiel.debugAdvance(sek), BALANCE.daySeconds * BALANCE.growDays);
    await ui.morgen(1 + BALANCE.growDays);
    await station(page, "beet", 0);
    await ui.ernten();
    const ernte = await zwischenstand(page);
    expect(ernte.beds[0]?.material).toBeNull();
    expect(ernte.stock.schierling).toBe(vorher - 1 + BALANCE.harvest);
    await bewegen(page);
  });

  test("Laterne entzünden, Nacht und Morgenbericht", async ({ page }) => {
    const ui = dorf(page);
    await imDorf(page, "licht");
    await station(page, "laterne", 2);
    await ui.anzuenden();
    const abend = await zwischenstand(page, "laterne");
    expect(abend.potions).toHaveLength(0);
    expect(abend.lamps).toHaveLength(2);
    await page.evaluate(() => window.spiel.debugAdvance(400));
    await ui.nacht();
    await ui.morgen(2);
    const morgen = await zwischenstand(page, "halten");
    expect(morgen.nacht?.lampsHeld).toBe(2);
    expect(morgen.lampNights.map(l => l.lampId)).toEqual(abend.lamps.map(l => l.id));
    expect(morgen.fog).toBeLessThan(abend.fog);
    await bewegen(page);
  });

  test("Beim Krämer einkaufen und eine Flasche verkaufen", async ({ page }) => {
    const ui = dorf(page);
    await imDorf(page, "talg");
    const start = await zustand(page);
    await station(page, "kraemer");
    await ui.kaufen("Schierling");
    const kauf = await zwischenstand(page);
    expect(kauf.coins).toBe(start.coins - BALANCE.seedPrice.common);
    expect(kauf.stock.schierling).toBe(start.stock.schierling! + 1);
    await station(page, "kraemer");
    await ui.verkaufen();
    const verkauf = await zwischenstand(page);
    expect(verkauf.coins).toBe(kauf.coins + BALANCE.sellSigned);
    expect(verkauf.potions).toHaveLength(0);
    await bewegen(page);
  });

  test("Mörser verarbeitet genau eine Zutat", async ({ page }) => {
    const ui = dorf(page);
    await imDorf(page, "handwerk");
    const vorher = (await zustand(page)).stock.glockenseil!;
    await station(page, "moerser");
    await ui.mahlen("Glockenseil");
    const s = await zwischenstand(page);
    expect(s.stock.glockenseil).toBe(vorher - 1);
    expect(s.processed["glockenseil|grind"]).toBe(1);
    await ui.mahlgut();
    await schliessen(page);
    await bewegen(page);
  });

  test("Rezept speichern und drei Ansätze zu je zwei Portionen brauen", async ({ page }) => {
    const ui = dorf(page);
    await imDorf(page, "handwerk");
    await station(page, "werkbank");
    await ui.brauen("Glockenseil");
    const name = "Glockenseil für zwei";
    await ui.aufschreiben(name);
    const s = await zwischenstand(page, "rezept");
    expect(s.recipes).toHaveLength(1);
    expect(s.recipes[0]).toMatchObject({ name, steps: s.potions[0]!.exp.steps });
    await station(page, "braukessel");
    await ui.kessel(name, 2);
    for (let i = 1; i <= 3; i++) {
      await ui.ansetzen();
      const k = await zustand(page);
      expect(k.stock.glockenseil).toBe(s.stock.glockenseil! - 2 * i);
      expect(k.potions).toHaveLength(s.potions.length + 2 * i);
      expect(k.facts).toHaveLength(s.facts.length + i);
      for (const flasche of k.potions.slice(-2)) expect(flasche.exp.steps).toEqual(s.recipes[0]!.steps);
    }
    const fertig = await zwischenstand(page);
    expect(new Set(fertig.potions.map(p => p.id)).size).toBe(fertig.potions.length);
    pruefen("Kessel/Flaschennamen", await ui.flaschennamen(fertig.potions.map(p => p.name)));
    await schliessen(page);
    await bewegen(page);
  });

  test("Theorie anpinnen, beweisen und in den Kodex schreiben", async ({ page }) => {
    const ui = dorf(page);
    await imDorf(page, "talg");
    await ui.anpinnen();
    const theorie = await zwischenstand(page);
    expect(theorie.theories).toMatchObject([{ kind: "shift", phase: "dawn", channel: "HEAT", sign: -1 }]);
    expect(theorie.codex).toEqual([]);
    await ui.kodex();
    const gesetz = await zwischenstand(page);
    expect(gesetz.codex).toEqual(["L1"]);
    expect(gesetz.coins).toBe(theorie.coins + BALANCE.entdeckung.gesetzMuenzen);
    expect(gesetz.fog).toBe(theorie.fog - BALANCE.codexRelief);
    await bewegen(page);
  });
});
