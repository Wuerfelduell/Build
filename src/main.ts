// Boot: loads content, makes or restores a run, ticks real time, wires the panel UI and the world view.
import { generateCheckedWorld } from "./magic/solver/identify.ts";
import { GENERATOR_VERSION } from "./magic/index.ts";
import { loadBrowserContent } from "./game/content-browser.ts";
import { advance, newRun, type LogEntry, type RunState } from "./game/run.ts";
import { clearRun, loadRun, saveRun } from "./game/save.ts";
import { award, loadKnown, saveKnown } from "./game/knowledge-general.ts";
import { App, type Game } from "./ui/app.ts";
import { Ereignisse } from "./ui/ereignisse.ts";
import { startWorld, type WorldView } from "./world/index.ts";
import { Leitfaden, willkommen } from "./ui/leitfaden.ts";
import { pruefeSchritte } from "./game/einstieg.ts";
import { pruefeMeister } from "./game/meisterschritte.ts";
import { titelbild } from "./ui/titel.ts";
import "./ui/werkstatt-ui.css"; // layout of the skin, loaded after every module's own CSS
import "./ui/grimoire.css"; // the grimoire look on top (leather, paper, ink) on the shared pixel grid
import "./ui/raster.ts";
import { besuch, nachtRuf, nachtZeichen, pruefeFaeden, verlustStimme } from "./game/gespraech.ts";
import { HAELFTE, partner, schale } from "./koop/partner.ts";
import { haelfteStarten, haelfteVorbereiten } from "./koop/seite.ts";
import { spielTeilen } from "./koop/teilen.ts";
import { starteSchale } from "./koop/schale.ts";

const loader = document.getElementById("laden")!;
const toastBox = document.getElementById("toast")!;

function toast(text: string, kind: LogEntry["kind"] = "info") {
  const d = document.createElement("div");
  d.textContent = text;
  d.dataset.kind = kind;
  // Codex event signs (public/art/effekte/ereignis_*): what kind of news this is, four frames cycling in CSS
  const ereignis = ({ win: "erkenntnis", fog: "nebelstoss", danger: "verlust" } as Record<string, string>)[kind];
  if (ereignis) {
    const span = document.createElement("span");
    span.className = "ereignis-anim";
    for (let i = 1; i <= 4; i++) {
      const img = document.createElement("img");
      img.src = `${import.meta.env.BASE_URL}art/effekte/ereignis_${ereignis}_0${i}.png`;
      img.alt = "";
      span.append(img);
    }
    d.prepend(span);
  }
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

/** News of the run itself (not of one player's hand): in co-op both halves hear it. */
function melde(text: string, kind: LogEntry["kind"] = "info") {
  toast(text, kind);
  partner()?.g.toast(text, kind);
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
  let saved = fresh ? null : loadRun();
  // A run from an older generator whose outer rings are not checked yet cannot be finished: its rings would be rolled
  // with a different grammar. Start a new world instead (fully checked old worlds keep going).
  const stale = !!saved && saved.world.version !== GENERATOR_VERSION && (saved.world.meta.checked ?? 0) < 3;
  if (stale) saved = null;
  const s = saved ?? (await makeRun(content));
  loader.hidden = true;

  let view: WorldView | null = null;
  const g: Game = {
    s,
    c: content,
    known: loadKnown(),
    where: "dorf",
    paused: false,
    halte: 0,
    speed: 1,
    save: () => { saveRun(g.s); partner()?.nachziehen(); },
    toast,
    onJourney: (id) => view?.startJourney(id),
    move: (dx, dy) => view?.setMove(dx, dy),
    use: () => view?.useNearby(),
    debugAdvance: (seconds) => {
      const before = g.s.log.length;
      advance(g.s, seconds, content);
      for (const e of g.s.log.slice(before).slice(-3)) if (e.kind !== "info") melde(e.text, e.kind);
      g.save();
      app.renderHud();
      app.render();
    },
    newRun: async () => {
      clearRun();
      g.s = await makeRun(content);
      neueWelt();
      partner()?.neueWelt();
      g.save();
      melde(`Neue Welt: ${g.s.seed}`);
    },
  };
  // The pixel type must be there before the world writes its first label (Phaser draws text once, into a texture)
  await Promise.race([document.fonts.load('16px "Pixelify Sans"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  const app = new App(g);
  const leitfaden = new Leitfaden(g);
  view = startWorld(document.getElementById("spiel")!, g, app);
  const ereignisse = new Ereignisse(g, () => !!view?.blocking());
  const neueWelt = () => frisch(g, app, view!, ereignisse);
  app.renderHud();
  leitfaden.render();
  // Title picture first; the welcome page (first start only) follows once it is gone
  if (HAELFTE) { schale()!.bereit(haelfteStarten(g, app, view, neueWelt)); willkommen(g); }
  else void titelbild(g, saved ? `Weiter in Welt ${s.seed} · Tag ${Math.floor(s.time / 600) + 1}` : `Neue Welt ${s.seed}`).then(() => willkommen(g));
  if (stale) toast("Der Spielstand stammt aus einer älteren Fassung der Welt. Eine neue Welt beginnt.", "fog");
  toast(saved ? `Weiter in Welt ${s.seed}, Tag ${Math.floor(s.time / 600) + 1}.` : `Welt ${s.seed}. Die Leute von Letzthof warten.`);

  // Rings 1-3 are checked in the background; the next ring opens only once it has passed (src/magic/worker.ts)
  let worker: Worker | null = null;
  const checkOuterRings = () => {
    worker?.terminate();
    worker = null;
    if ((g.s.world.meta.checked ?? 0) >= 3 || g.s.world.version !== GENERATOR_VERSION) return;
    worker = new Worker(new URL("./magic/worker.ts", import.meta.url), { type: "module" });
    const seed = g.s.seed;
    worker.onmessage = (e: MessageEvent<{ world: RunState["world"]; ring: number; ok: boolean; reasons: string[] }>) => {
      if (g.s.seed !== seed) return;
      // Earlier rings are identical, so the run keeps every fact; only the unseen rings are replaced
      g.s.world = e.data.world;
      g.save();
      if (!e.data.ok) console.warn(`Ring ${e.data.ring} ohne bestandene Prüfung`, e.data.reasons);
    };
    worker.postMessage({ world: g.s.world });
  };
  checkOuterRings();
  const baseNewRun = g.newRun;
  g.newRun = async () => { await baseNewRun(); checkOuterRings(); };

  // General Knowledge: each achievement may add one page to the Lehrbuch, kept across runs.
  const harvestAchievements = () => {
    while (g.s.achievements.length) {
      const a = g.s.achievements.shift()!;
      const e = award(g.known, a);
      if (e) { g.known = [...g.known, e.id]; saveKnown(g.known); melde(`Lehrbuch: ${e.text}`, "win"); }
    }
  };

  let last = performance.now();
  let saveTimer = 0;
  let renderTimer = 0;
  const tick = (now: number) => {
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    if (!g.paused && !g.halte && !g.s.lost && !view?.blocking() && !partner()?.kaempft()) {
      const logBefore = g.s.log.length;
      advance(g.s, dt * g.speed, content);
      besuch(g.s, content); // at dusk someone may knock at the workshop (gespraech.ts)
      nachtZeichen(g.s, content); // at night a sign points at a hidden secret
      verlustStimme(g.s, content); // the morning after a house is lost, someone speaks of them
      nachtRuf(g.s, content); // at high fog the forgotten may call a sleeper to the edge (wake them before dawn)
      pruefeFaeden(g.s, content); // story requests may complete a thread too
      for (const e of g.s.log.slice(logBefore)) if (e.kind !== "info") melde(e.text, e.kind);
      if (g.s.log.length !== logBefore) { app.render(); partner()?.nachziehen(); }
    }
    for (const x of pruefeSchritte(g.s)) {
      melde(`✓ ${x.schritt.text} (+${x.lohn} Münzen)${x.alle ? " · Alle ersten Schritte geschafft!" : ""}`, "win");
      leitfaden.markNeu(x.schritt.id);
      app.renderHud();
    }
    for (const x of pruefeMeister(g.s)) {
      melde(`✦ Meisterschritt: ${x.schritt.text} (+${x.lohn} Münzen)`, "win");
      leitfaden.markNeu(x.schritt.id);
      app.renderHud();
    }
    ereignisse.morgen();
    harvestAchievements();
    renderTimer += dt;
    if (renderTimer > 0.5) { renderTimer = 0; app.renderHud(); leitfaden.render(); }
    saveTimer += dt;
    if (saveTimer > 10) { saveTimer = 0; g.save(); }
    ereignisse.ende();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.addEventListener("beforeunload", () => g.save());
  (window as unknown as { spiel: Game }).spiel = g; // for debugging and Playwright checks
  (window as unknown as { app: App }).app = app; // talk screen checks (Playwright)
}

/** A new world: the screens of the old one go, the keeper stands in the new village. */
function frisch(g: Game, app: App, view: WorldView, ereignisse: Ereignisse) {
  for (const el of document.querySelectorAll(".lost")) el.remove();
  for (const id of ["hud", "panel", "spiel"]) document.getElementById(id)!.inert = false;
  ereignisse.neueWelt();
  g.where = "dorf";
  view.reset();
  app.renderHud();
}

/** The right half of a game for two: the same run as the left half, with its own keeper, windows and notes. Time,
 * nights, saving and achievements stay with the left half (boot above). */
async function zweiteHaelfte() {
  const host = partner()!;
  loader.hidden = true;
  await Promise.race([document.fonts.load('16px "Pixelify Sans"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  let view: WorldView | null = null;
  const g = spielTeilen(host.g, {
    toast,
    onJourney: (id) => view?.startJourney(id),
    move: (dx, dy) => view?.setMove(dx, dy),
    use: () => view?.useNearby(),
  });
  const app = new App(g);
  const leitfaden = new Leitfaden(g);
  view = startWorld(document.getElementById("spiel")!, g, app);
  const ereignisse = new Ereignisse(g, () => !!view?.blocking());
  app.renderHud();
  leitfaden.render();
  schale()!.bereit(haelfteStarten(g, app, view, () => frisch(g, app, view!, ereignisse)));
  let seit = 0;
  const tick = (now: number) => {
    ereignisse.morgen();
    ereignisse.ende();
    if (now - seit > 500) { seit = now; app.renderHud(); leitfaden.render(); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  (window as unknown as { spiel: Game }).spiel = g; // Playwright checks, as in boot
  (window as unknown as { app: App }).app = app;
}

haelfteVorbereiten();
const start = !HAELFTE && new URLSearchParams(location.search).has("koop") ? async () => starteSchale() : HAELFTE === 2 ? zweiteHaelfte : boot;
start().catch((e) => {
  loader.hidden = false;
  loader.textContent = `Fehler beim Start: ${e instanceof Error ? e.message : e}`;
  console.error(e);
});
