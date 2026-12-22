import type { Page } from "@playwright/test";
import { test, expect, laden, bewegen, benutzen, neuLaden, zustand, affenUi } from "./hilfe/spiel.ts";

// Regeln aus affe2.mjs. Im Build verrät der gezeichnete Bildrand, welche
// Karte tatsächlich dargestellt wird, unabhängig vom gespeicherten Auftrag.
async function blick(p: Page, n: number, wahl: number, uhr: boolean) {
  return p.evaluate(async ({ ui, n, wahl, uhr }) => {
    await new Promise(requestAnimationFrame); // Eingabe, Spieltakt und Kartenwechsel abgeschlossen
    const g = window.spiel, s = g.s;
    const alle = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
    const kampf = alle(ui.kampf), ende = alle(ui.ende), seiten = alle(ui.seite);
    const oben = alle(ui.oben).at(-1);
    const fehler: string[] = [];
    if (g.halte !== seiten.length) fehler.push("Halte " + g.halte + ", Seiten " + seiten.length);
    if (kampf.length > 1 || ende.length > 1) fehler.push("Doppelter Kampf oder Schluss");
    if (!kampf.length && !ende.length) {
      for (const id of ui.hintergrund) {
        if (document.querySelector<HTMLElement>(id)?.inert) fehler.push(id + " bleibt gesperrt");
      }
    }
    for (const bereich of ["stock", "processed", "sources"] as const) {
      for (const [k,v] of Object.entries(s[bereich])) {
        if (v < 0 || !Number.isInteger(v)) fehler.push(bereich + "." + k + " = " + v);
      }
    }
    for (const k of ["coins", "fog", "time", "ring"] as const) {
      if (!Number.isFinite(s[k])) fehler.push(k + " = " + s[k]);
    }
    const ort = document.querySelector<HTMLElement>(ui.welt)?.dataset.ort;
    if (!s.lost && !kampf.length && (!ort || (ort === "pfad") !== !!s.journey)) {
      fehler.push("Karte " + ort + ", Reise " + !!s.journey);
    }
    for (const v of s.villagers) {
      if (!Number.isFinite(v.trust) || Math.abs(v.trust) > 100) fehler.push(v.id + " Vertrauen " + v.trust);
    }
    const text = /.{0,40}(undefined|NaN|\[object|\{[A-Z]\w+\}|\bnull\b).{0,30}/.exec(document.body.textContent ?? "");
    if (text) fehler.push("Text " + text[0]);
    if (document.documentElement.scrollWidth > innerWidth + 1) fehler.push("Seite breiter als Bildschirm");
    if (n % 20 === 0) structuredClone(s);

    const root = oben ?? document.querySelector(ui.offen) ?? document;
    const sichtbar = (el: HTMLElement) => el.getClientRects().length && !el.closest("[inert]") && el.checkVisibility({checkVisibilityCSS:true});
    const ziele = [...root.querySelectorAll<HTMLElement>(ui.aktion)].filter(el => sichtbar(el) && (uhr || !el.closest(ui.uhr)));
    const knopf = ziele[Math.floor(wahl * ziele.length)];
    const auswahl = alle(ui.auswahl) as HTMLSelectElement[];
    const felder = auswahl.filter(el => root.contains(el) && sichtbar(el) && el.options.length);
    const feld = felder[Math.floor(wahl * felder.length)];
    knopf?.scrollIntoView({block: "nearest", inline: "nearest", behavior: "instant"});
    const rect = knopf?.getBoundingClientRect();
    const erreichbar = rect && knopf?.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    return {
      fehler, zeit: s.time, pause: g.paused, karte: ort, kampf: !!kampf.length,
      entscheidung: !!oben, offen: !!document.querySelector(ui.offen),
      ziel: knopf && rect && erreichbar && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2,
        name: (knopf.getAttribute("aria-label") || knopf.innerText).slice(0, 40) },
      feld: feld && { index: auswahl.indexOf(feld), n: feld.options.length, name: feld.getAttribute("aria-label") },
    };
  }, { ui: affenUi, n, wahl, uhr });
}

const sekunden = process.env.BROWSER_KURZ === "1" ? 30 : 300;
for (const [width, height, stand, saat] of [[1366, 768, "ring3", 25], [390, 844, "reise", 26]] as const) {
  const mobil = width === 390;
  test.describe("F · Affe " + width + "×" + height, () => {
    test.use({ viewport: { width, height }, hasTouch: mobil, isMobile: mobil });
    test(sekunden + " Spielsekunden, Saat " + saat, async ({ page, protokoll }, info) => {
      test.setTimeout(sekunden === 30 ? 90_000 : 360_000);
      let x = saat * 7919, n = 0, dauer = 0;
      const zufall = () => (x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff) / 0x80000000;
      const wahl = (liste: string[]) => liste[Math.floor(zufall() * liste.length)]!;
      const spur: string[] = [];
      const notiere = (eingabe: string) => {
        spur.push(++n + " · " + eingabe);
        if (spur.length > 50) spur.shift();
      };
      const taste = (k: string) => { notiere(k); return page.keyboard.press(k); };
      const zeigen = (x: number, y: number, name: string) => {
        x = Math.round(x); y = Math.round(y);
        notiere((mobil ? "Tipp " : "Klick ") + x + "," + y + " " + name);
        return mobil ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
      };
      const halten = async (k: string) => {
        const bilder = 3 + Math.floor(zufall() * 7);
        notiere("Halte " + k + " für " + bilder + " Bilder");
        await page.keyboard.down(k);
        try {
          await page.evaluate(async anzahl => {
            for (let i = 0; i < anzahl; i++) await new Promise(requestAnimationFrame);
          }, bilder);
        } finally { await page.keyboard.up(k); }
      };
      try {
        await laden(page, stand);
        const start = (await zustand(page)).time;
        while (true) {
          const b = await blick(page, n, zufall(), zufall() < .1);
          if (b.fehler.length || protokoll.length) throw Error([...b.fehler,...protokoll].join("\n"));
          dauer = b.zeit - start;
          if (dauer >= sekunden && n >= sekunden && !b.kampf && !b.entscheidung) break;
          const a = zufall(), ziel = b.ziel;
          if (b.kampf) {
            if (ziel && a < .46) await zeigen(ziel.x, ziel.y, ziel.name);
            else await taste(wahl(["Space","f"]));
          } else if (b.pause && !b.entscheidung) await taste("Shift+Space");
          else if (a < .20) await halten(wahl(["w","a","s","d"]));
          else if (a < .42) await taste(wahl(["e","e","e","Space","Enter","Escape","n","q","l","m","i","p","v","h","g","t","F1"]));
          else if (a < .80 && ziel) await zeigen(ziel.x, ziel.y, ziel.name);
          else if (a < .92 && !b.entscheidung && !b.offen) {
            // Im Build wie ein Spieler auf die Welt tippen, kein Versetzen des Sprites.
            await zeigen(width * (.15 + zufall() * .70), height * (.20 + zufall() * .55), b.karte!);
          } else if (a >= .92 && a < .94 && !b.entscheidung && dauer < sekunden) {
            const dt = Math.min(1 + Math.floor(zufall() * 150), Math.ceil(sekunden - dauer));
            notiere("Vorspulen " + dt + " s");
            await page.evaluate(dt => window.spiel.debugAdvance(dt), dt);
          } else if (a >= .94 && a < .96 && b.karte === "pfad") await halten(wahl(["a","s","d"]));
          else if (b.feld) {
            const i = Math.floor(zufall() * b.feld.n);
            notiere("Auswahl " + b.feld.name + " #" + i);
            await page.locator(affenUi.auswahl).nth(b.feld.index).selectOption({ index: i });
          } else await taste("Escape");
        }

        const alt = await zustand(page);
        notiere("F5");
        await neuLaden(page);
        const neu = await zustand(page);
        expect(neu.seed).toBe(alt.seed);
        expect(neu.time).toBeGreaterThanOrEqual(alt.time);
        expect(neu.stock).toEqual(alt.stock);
        expect(neu.journey).toEqual(alt.journey);
        if (neu.journey) {
          notiere("Am Tor zurück");
          await benutzen(page);
          await expect(page.locator(affenUi.welt)).toHaveAttribute("data-ort", "dorf");
        }
        notiere("Bewegung nach dem Laden");
        await bewegen(page);
        expect((await blick(page, n, 0, false)).fehler).toEqual([]);
        expect(protokoll).toEqual([]);
        console.log({ saat, stand, eingaben: n, spielsekunden: dauer });
      } catch (e) {
        console.error("Saat " + saat + " · " + stand + " · letzte 50 Eingaben\n" + spur.join("\n"));
        throw e;
      } finally {
        await info.attach("Eingaben", { body: spur.join("\n"), contentType: "text/plain" });
      }
    });
  });
}
