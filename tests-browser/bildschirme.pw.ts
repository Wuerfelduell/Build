import { STATIONEN } from "../src/game/stationen.ts";
import { test, expect, randLeeren, dialog, zustand, pruefen, starten, stand, titel, ausloesen, wechseln, morgenbericht, kampffenster, zurueck, weiter, neueWelt, knopf, laden, buecher, bewegen, buch, panel, schliessen, station } from "./hilfe/spiel.ts";
import { abbild } from "./hilfe/layout.ts";

for (const [width, height] of [[1366, 768], [390, 844], [844, 390], [1920, 1080]] as const) {
  const mobil = width < 900;
  test.describe("B · " + width + "×" + height, () => {
    test.use({ viewport: { width, height }, hasTouch: mobil, isMobile: mobil });
    for (const ort of ["Bücher", "werkstatt", "dorf"]) {
      test(ort, async ({page}) => {
        test.setTimeout(300_000);
        await laden(page, ort === "Bücher" ? "ring3" : "ausbau");
        await page.keyboard.press("Shift+Space");
        const liste = ort === "Bücher" ? buecher : STATIONEN.filter(s => s.where === ort);
        for (const eintrag of liste) {
          const name = typeof eintrag === "string" ? eintrag : eintrag.name;
          await test.step(name, async () => {
            if (typeof eintrag === "string") await buch(page, eintrag);
            else await station(page, eintrag.id, eintrag.id === "haus" ? 2 : undefined);
            await randLeeren(page);
            await abbild(page, name, panel(page));
            if (typeof eintrag !== "string" && eintrag.id === "kraemer") for (const reiter of [/^Ausbau/, "Verkaufen"]) {
              const el = panel(page).getByRole("button", { name: reiter, exact: true });
              await ausloesen(el);
              await abbild(page, name + " " + (reiter === "Verkaufen" ? reiter : "Ausbau"), panel(page));
            }
            if (typeof eintrag !== "string" && eintrag.id === "mischkelch") {
              await ausloesen(panel(page).getByRole("button", { name: "Vereinen", exact: true }).first());
              await abbild(page, name + " Vereinen", panel(page));
            }
            await schliessen(page);
            await bewegen(page);
          });
        }
      });
    }

    test("Titel und Begrüßung", async ({page}) => {
      await starten(page, stand("start"), "/");
      const el = await titel(page, /Weiter in Welt PROBE-1/);
      await abbild(page, "Titel", el);
      await ausloesen(el);
      await expect(dialog(page)).toContainText("Los geht");
      await abbild(page, "Begrüßung", dialog(page));
      await weiter(page, "Los geht's");
      await bewegen(page);
    });

    if (mobil) test("Blatt mit der Berührungstaste finden", async ({page}) => {
      await laden(page, "start");
      await wechseln(page, true);
      expect((await zustand(page)).geschichte?.seiten).toHaveLength(1);
      const offen = await dialog(page).isVisible();
      pruefen(width + "×" + height + "/Blatt per Touch", offen ? [] : ["Blatt sofort wieder geschlossen"]);
      if (offen) await weiter(page, "Einlegen");
      await bewegen(page);
    });

    test("Blatt und Morgenbericht", async ({page}) => {
      await laden(page, "start");
      await wechseln(page, true, false);
      await expect(dialog(page)).toContainText("Einlegen");
      await abbild(page, "Blatt gefunden", dialog(page));
      await weiter(page, "Einlegen");
      await bewegen(page);
      await morgenbericht(page);
      await abbild(page, "Morgenbericht", dialog(page));
      await weiter(page, "Weiter");
      await bewegen(page);
    });

    test("Kampf", async ({page}) => {
      await laden(page, "pfad");
      await kampffenster(page);
      await abbild(page, "Kampf", dialog(page));
      await zurueck(page, () => abbild(page, "Kampf zweite Runde", dialog(page)));
      await bewegen(page);
    });

    test("Gerede", async ({page}) => {
      await laden(page, "ring3");
      await page.keyboard.press("Shift+Space");
      const id = await page.evaluate(() => {
        const s = window.spiel.s, tag = Math.floor(s.time / 600) + 1, [a, b, c] = s.villagers.filter(v => !v.lost).map(v => v.id) as [string, string, string];
        s.gerede = { ab: tag, brauch: ["pfade"], reif: {}, bekannt: ["laternen", "pfade"], arten: [a], wort: { tag: 0, n: 0 }, vorher: {}, runden: { laternen: {
          seit: tag, anlass: "gehalten", quelle: a, satt: {}, gewusst: [a, b, c], glaube: { [a]: { w: 2, bis: tag + 5 }, [b]: { w: 3, bis: tag + 5, von: a }, [c]: { w: -2, bis: tag + 5, von: b } },
          worte: [{ tag, von: a, an: b, rein: 2, raus: 3, gesehen: true }, { tag, von: b, an: c, rein: 3, raus: -2, gesehen: true }],
        } } };
        return c;
      });
      await buch(page, "Leute");
      await ausloesen(panel(page).getByRole("button", { name: /^Gerede/ }));
      await expect(panel(page)).toContainText("Die Laternen");
      await ausloesen(panel(page).locator(`.gerede-netz [data-control="netz-${id}"]`));
      await abbild(page, "Gerede", panel(page));
      await schliessen(page);
      await bewegen(page);
    });

    for (const [name, aktion] of [["Sieg","In dieser Welt bleiben"], ["Verlust","Neue Welt"]] as const) {
      test(name, async ({page}) => {
        await laden(page, name.toLowerCase());
        await expect(dialog(page)).toContainText(aktion);
        await abbild(page, name, dialog(page));
        if (name === "Verlust") {
          await ausloesen(knopf(page, aktion));
          await page.waitForFunction(() => !window.spiel.s.lost, null, {timeout:60_000});
          await expect(dialog(page)).toContainText("Eine neue Welt");
          await abbild(page, "Neue Welt", dialog(page));
          await neueWelt(page);
        } else await weiter(page, aktion);
        await bewegen(page);
      });
    }
  });
}
