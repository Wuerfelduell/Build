// Boot: loads content, makes or restores a run, ticks real time, wires the panel UI and the world view.
import { generateCheckedWorld } from "./magic/solver/identify.ts";
import { loadBrowserContent } from "./game/content-browser.ts";
import { advance, newRun, type RunState } from "./game/run.ts";
import { clearRun, loadRun, saveRun } from "./game/save.ts";
import { award, loadKnown, saveKnown } from "./game/knowledge-general.ts";
import { App, lostScreen, type Game } from "./ui/app.ts";
import { startWorld, type WorldView } from "./world/index.ts";

const loader = document.getElementById("laden")!;
const toastBox = document.getElementById("toast")!;

function toast(text: string) {
  const d = document.createElement("div");
  d.textContent = text;
  toastBox.appendChild(d);
  setTimeout(() => d.remove(), 4500);
}

function freshSeed(): string {
  const url = new URLSearchParams(location.search).get("seed");
  if (url) return url;
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < 4; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return `${s}-${Math.floor(Math.random() * 9000 + 1000)}`;
}

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 30));

async function makeRun(content: ReturnType<typeof loadBrowserContent>): Promise<RunState> {
  loader.hidden = false;
  loader.textContent = "Die Welt wird gewürfelt und geprüft …";
  await nextFrame();
  const seed = freshSeed();
  const { world } = generateCheckedWorld(seed);
  loader.hidden = true;
  return newRun(seed, content, { world });
}

async function boot() {
  const content = loadBrowserContent();
  if (content.issues.length) console.warn("Inhaltsfehler", content.issues);
  const fresh = new URLSearchParams(location.search).has("neu");
  const saved = fresh ? null : loadRun();
  const s = saved ?? (await makeRun(content));
  loader.hidden = true;

  let view: WorldView | null = null;
  let lostShown = false;
  const g: Game = {
    s,
    c: content,
    known: loadKnown(),
    where: "werkstatt",
    paused: false,
    save: () => saveRun(g.s),
    toast,
    onJourney: (id) => view?.startJourney(id),
    newRun: async () => {
      clearRun();
      g.s = await makeRun(content);
      lostShown = false;
      g.save();
      view?.reset();
      app.renderHud();
      toast(`Neue Welt: ${g.s.seed}`);
    },
  };
  const app = new App(g);
  view = startWorld(document.getElementById("spiel")!, g, app);
  app.renderHud();
  toast(saved ? `Weiter in Welt ${s.seed}, Tag ${Math.floor(s.time / 600) + 1}.` : `Welt ${s.seed}. Die Leute von Letzthof warten.`);

  // General Knowledge: each achievement may add one page to the Lehrbuch, kept across runs.
  const harvestAchievements = () => {
    while (g.s.achievements.length) {
      const a = g.s.achievements.shift()!;
      const e = award(g.known, a);
      if (e) { g.known = [...g.known, e.id]; saveKnown(g.known); toast(`Lehrbuch: ${e.text}`); }
    }
  };

  let last = performance.now();
  let saveTimer = 0;
  let renderTimer = 0;
  const tick = (now: number) => {
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    if (!g.paused && !g.s.lost && !view?.blocking()) {
      const logBefore = g.s.log.length;
      advance(g.s, dt, content);
      for (const e of g.s.log.slice(logBefore)) if (e.kind !== "info") toast(e.text);
      if (g.s.log.length !== logBefore) app.render();
    }
    harvestAchievements();
    renderTimer += dt;
    if (renderTimer > 1) { renderTimer = 0; app.renderHud(); }
    saveTimer += dt;
    if (saveTimer > 10) { saveTimer = 0; g.save(); }
    if (g.s.lost && !lostShown) { lostShown = true; g.save(); lostScreen(g); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.addEventListener("beforeunload", () => g.save());
  (window as unknown as { spiel: Game }).spiel = g; // for debugging and Playwright checks
}

boot().catch((e) => {
  loader.hidden = false;
  loader.textContent = `Fehler beim Start: ${e instanceof Error ? e.message : e}`;
  console.error(e);
});
