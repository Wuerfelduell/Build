// The page before a new world (src/ui/neue-welt.ts): who has played before chooses what is different this time.
import { test, expect, dialog, knopf, neuLaden, starten, zustand } from "./hilfe/spiel.ts";

const gespielt = { "lw-willkommen": "1", "lw-erster-kampf": "1" };
const chronik = (siege: number, siegel: string[]) => JSON.stringify({ laeufe: siege, siege, hoechste: siege - 1, siegel, farbe: "gold", welten: [] });

test("G · Eine neue Welt mit Umstand und Prüfung", async ({ page }) => {
  await starten(page, { ...gespielt, "letzte-werkstatt:chronik": chronik(1, ["garten:sieg"]) }, "/?ohnetitel&seed=PROBE-1&neu");
  const seite = page.getByRole("dialog", { name: "Eine neue Welt" });
  await expect(seite).toBeVisible();
  const karten = seite.locator(".umstand");
  await expect(karten).toHaveCount(3);
  // One at a time: the second choice replaces the first. The keys do the same as the pointer.
  await karten.nth(0).click();
  await page.keyboard.press("2");
  await expect(karten.nth(0)).toHaveAttribute("aria-pressed", "false");
  await expect(karten.nth(1)).toHaveAttribute("aria-pressed", "true");
  // The choice is still open after a reload
  await neuLaden(page);
  await expect(karten).toHaveCount(3);
  const angebot = (await zustand(page)).lauf!.angebot!;
  await karten.nth(1).click();
  await knopf(page, /^Prüfung 1:/).click();
  await knopf(page, /^Beginnen/).click();
  await expect(seite).toBeHidden();
  const s = await zustand(page);
  expect(s.lauf).toEqual({ umstaende: [angebot[1]], stufe: 1 });
  expect(await page.evaluate(() => window.spiel.halte)).toBe(0);
  await expect(page.locator(".lf-lauf")).toHaveCount(2);
});

test("G · Die erste Welt fragt nichts", async ({ page }) => {
  await starten(page, {}, "/?ohnetitel&seed=PROBE-1&neu");
  await knopf(page, "Los geht's").click();
  await expect(dialog(page)).toBeHidden();
  expect((await zustand(page)).lauf).toBeUndefined();
});
