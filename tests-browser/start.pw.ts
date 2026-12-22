import { readFileSync } from "node:fs";
import { SAVE_VERSION } from "../src/game/run.ts";
import { test, expect, neuLaden, dialog, ersterSchritt, knopf, stand, starten, titel, zustand } from "./hilfe/spiel.ts";

test("A · Neue Welt bis zum ersten Schritt", async ({ page }) => {
  await starten(page, {}, "/?seed=PROBE-1&neu");
  await titel(page, /Neue Welt PROBE-1/);
  await page.keyboard.press("Enter");
  await knopf(page, "Los geht's").click();
  await expect(dialog(page)).toBeHidden();
  expect((await zustand(page)).seed).toBe("PROBE-1");
  await ersterSchritt(page);
});

test("A · Weiter am zweiten Tag", async ({ page }) => {
  await starten(page, { ...stand("morgen"), "lw-willkommen": "1" }, "/");
  await (await titel(page, /Weiter in Welt PROBE-1 · Tag 2/)).click();
  await expect(dialog(page)).toBeHidden();
  const s = await zustand(page);
  expect(s.time).toBeGreaterThanOrEqual(600);
  expect(s.time).toBeLessThan(1200);
  await ersterSchritt(page);
});

test("A · Echter Spielstand aus Version 3 erhält seine Vorräte", async ({ page }) => {
  const raw = readFileSync("tests/fixtures/spielstand-v3.json", "utf8");
  const alt = JSON.parse(raw);
  await starten(page, { "letzte-werkstatt:spielstand": raw, "lw-willkommen": "1" });
  expect(await zustand(page)).toMatchObject({
    seed: alt.seed, stock: alt.stock, facts: alt.facts, saveVersion: SAVE_VERSION, processed: {}, recipes: [], pending: [],
  });
  await ersterSchritt(page);
  await neuLaden(page);
  expect((await zustand(page)).stock).toEqual(alt.stock);
  await ersterSchritt(page);
});
