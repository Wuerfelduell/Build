// When the game cannot go on: it broke while starting, or the same run was opened in a second window. Both need a page
// with a way out instead of a dead screen.
import { legeBeiseite, morgenDa, nichtMehrSpeichern } from "../game/save.ts";
import type { Game } from "./app.ts";
import { button, h } from "./dom.ts";

const neuLaden = () => (window.top ?? window).location.reload();

/** The start failed. The save is never thrown away: a new world puts it aside. */
export function startFehler(el: HTMLElement, e: unknown): void {
  const danach = (morgen: boolean) => () => { try { legeBeiseite(morgen); } catch { /* blocked storage: the reload is all there is */ } neuLaden(); };
  let morgen = false;
  nichtMehrSpeichern();
  try { morgen = morgenDa(); } catch { /* blocked storage */ }
  el.hidden = false;
  el.replaceChildren(h("div", "startfehler",
    h("p", "", "Die Werkstatt lässt sich nicht öffnen."),
    h("p", "small dim", e instanceof Error ? e.message : String(e)),
    button("Noch einmal versuchen", neuLaden, { key: "start-neu", cls: "primary" }),
    morgen ? button("Zurück zum letzten Morgen", danach(true), { key: "start-morgen" }) : null,
    button("Neue Welt beginnen", danach(false), { key: "start-welt" }),
    h("p", "small dim", "Dein jetziger Spielstand wird dabei beiseitegelegt, nicht gelöscht.")));
}

/** The run goes on in another window: this one stands still and no longer saves. */
export function andereswo(g: Game): void {
  if (document.querySelector(".andereswo")) return;
  g.halte++;
  nichtMehrSpeichern();
  const root = h("div", "seite andereswo", h("section", "seite-page",
    h("h2", "", "Das Spiel läuft in einem anderen Fenster"),
    h("p", "", "Damit sich beide nicht gegenseitig überschreiben, steht es hier still. Dort geht nichts verloren."),
    button("Hier weiterspielen", neuLaden, { cls: "primary", key: "fenster-hier" })));
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Das Spiel läuft in einem anderen Fenster");
  document.body.append(root);
  root.querySelector("button")!.focus();
}

// ---------- One window at a time ----------

const FENSTER = "letzte-werkstatt:fenster", GEHT = "letzte-werkstatt:fenster-geht";
/**
 * Two windows with the same run would save over each other. The newest one goes on: call this before loading. In the
 * older ones `weg` is called (save once more, then stand still); if there may be one, this waits for its answer, not for long.
 */
export async function nurEinFenster(weg: () => void): Promise<void> {
  const ich = `${Date.now()}-${Math.random()}`;
  try {
    const andere = !!localStorage.getItem(FENSTER);
    localStorage.setItem(FENSTER, ich);
    window.addEventListener("storage", (e) => { if (e.key === FENSTER && e.newValue && e.newValue !== ich) { weg(); localStorage.setItem(GEHT, e.newValue); } });
    window.addEventListener("pagehide", () => { if (localStorage.getItem(FENSTER) === ich) localStorage.removeItem(FENSTER); });
    // Brought back by the browser's back button: it slept meanwhile and may be behind
    window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
    if (andere) await new Promise<void>((r) => { window.addEventListener("storage", (e) => { if (e.key === GEHT && e.newValue === ich) r(); }); setTimeout(r, 500); });
  } catch { /* blocked storage: nothing to share, nothing to overwrite */ }
}
