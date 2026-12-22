// Title picture at every start (Codex art: titel_letzthof + logo): fog drifts, the lantern flickers, any key or click
// goes on. The game is paused while it shows. Looks only.
import "./titel.css";
import type { Game } from "./app.ts";

const BASE = import.meta.env.BASE_URL;

export function titelbild(g: Game, zeile: string): Promise<void> {
  // Playwright and quick tests can skip it: ?ohnetitel
  if (new URLSearchParams(location.search).has("ohnetitel")) return Promise.resolve();
  return new Promise((done) => {
    const root = document.createElement("div");
    root.className = "titel";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "Die letzte Werkstatt");
    root.tabIndex = -1;
    root.innerHTML = `
      <div class="titel-buehne" style="--bild:url('${BASE}art/titel/titel_letzthof.png')">
        <div class="titel-laterne"></div>
        <div class="titel-nebel a"></div><div class="titel-nebel b"></div>
      </div>
      <div class="titel-mitte">
        <img class="titel-logo" src="${BASE}art/titel/titel_logo.png" alt="Die letzte Werkstatt" draggable="false">
        <p class="titel-zeile"></p>
        <p class="titel-taste">Drück eine Taste</p>
        <button type="button" class="titel-zweit">Zu zweit spielen (K)</button>
      </div>`;
    root.querySelector(".titel-zeile")!.textContent = zeile;
    const pausedBefore = g.paused;
    g.paused = true;
    document.body.append(root);
    root.focus({ preventScroll: true });
    let weg = false;
    const t0 = performance.now();
    // A game for two on this computer (docs/KOOP.md) goes on with the same run
    const zuZweit = () => { weg = true; g.save(); location.search = "?koop"; };
    const go = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!weg && (e instanceof KeyboardEvent ? e.code === "KeyK" : e.target instanceof Element && e.target.closest(".titel-zweit"))) { zuZweit(); return; }
      // A short beat before input counts, so the picture is seen (a key held from the last page does not skip it)
      if (weg || performance.now() - t0 < 300) return;
      weg = true;
      window.removeEventListener("keydown", go, true);
      root.classList.add("weg");
      g.paused = pausedBefore;
      setTimeout(() => { root.remove(); done(); }, 700);
    };
    window.addEventListener("keydown", go, true);
    root.addEventListener("pointerdown", go);
  });
}
