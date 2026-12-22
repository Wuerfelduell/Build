// Boot: loads content, makes or restores a run, ticks real time, wires the panel UI and the world view.
import { generateCheckedWorld } from "./magic/solver/identify.ts";
import { GENERATOR_VERSION } from "./magic/index.ts";
import { loadBrowserContent } from "./game/content-browser.ts";
import { advance, day, logSeit, newRun, vorwaermen, type LogEntry, type RunState } from "./game/run.ts";
import { clearRun, loadRun, saveRun } from "./game/save.ts";
import { award, loadKnown, saveKnown } from "./game/knowledge-general.ts";
import { HANDGRIFFE, ladeWerk, nachtragen, speichereWerk } from "./game/handgriffe.ts";
import { App, lostScreen, type Game } from "./ui/app.ts";
import { epilogScreen } from "./ui/nebel-ort.ts";
import { nebelOf } from "./game/nebel.ts";
import { startWorld, type WorldView } from "./world/index.ts";
import { ersterLauf, gelernt, Leitfaden, morgenBericht, willkommen } from "./ui/leitfaden.ts";
import { istNeu, nebensachen } from "./game/einfuehrung.ts";
import { pruefeSchritte } from "./game/einstieg.ts";
import { pruefeMeister } from "./game/meisterschritte.ts";
import { titelbild } from "./ui/titel.ts";
import "./ui/werkstatt-ui.css"; // layout of the skin, loaded after every module's own CSS
import "./ui/grimoire.css"; // the grimoire look on top (leather, paper, ink) on the shared pixel grid
import "./ui/entdeckung.css"; // expectation, deviations, puzzles, codex by ring
import "./ui/kampf-zuege.css"; // the fight stage: fixed panels, moves, creature rules
import "./ui/einfuehrung.css"; // first days: books one by one, the brew bar on phones
import "./ui/raster.ts";
import { pruefeEreignis } from "./game/ereignisse.ts";
import { ereignisSeite, ereignisWartet } from "./ui/ereignis.ts";
import { besuch, nachtRuf, nachtZeichen, pruefeFaeden, verlustStimme } from "./game/gespraech.ts";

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
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < 4; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return `${s}-${Math.floor(Math.random() * 9000 + 1000)}`;
}

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 30));

async function makeRun(content: ReturnType<typeof loadBrowserContent>, wunsch: string | null = null): Promise<RunState> {
  loader.hidden = false;
  loader.textContent = "Die Welt wird gewürfelt und geprüft …";
  await nextFrame();
  const seed = wunsch || freshSeed();
  const { world } = generateCheckedWorld(seed);
  loader.hidden = true;
  return newRun(seed, content, { world, neuling: ersterLauf(), handgriffe: ladeWerk().kann });
}

async function boot() {
  const content = loadBrowserContent();
  if (content.issues.length) console.warn("Inhaltsfehler", content.issues);
  const url = new URL(location.href), fresh = url.searchParams.has("neu"), wunsch = url.searchParams.get("seed");
  // ?neu and ?seed ask for one new world: a reload (F5) after that goes on with it, and a lost run gets a world of its own
  if (fresh || wunsch) {
    url.searchParams.delete("neu");
    url.searchParams.delete("seed");
    history.replaceState(null, "", url);
  }
  let saved = fresh ? null : loadRun();
  // A run from an older generator whose outer rings are not checked yet cannot be finished: its rings would be rolled
  // with a different grammar. Start a new world instead (fully checked old worlds keep going).
  const stale = !!saved && saved.world.version !== GENERATOR_VERSION && (saved.world.meta.checked ?? 0) < 3;
  if (stale) saved = null;
  // ?neuling: play the first run's introduction once more; whoever played before it existed does not get it
  if (url.searchParams.has("neuling")) { gelernt(false); url.searchParams.delete("neuling"); history.replaceState(null, "", url); }
  else if (!saved?.neuling) gelernt(true, true);
  const s = saved ?? (await makeRun(content, wunsch));
  loader.hidden = true;

  let view: WorldView | null = null;
  let lostShown = false;
  let speichert = true;
  let nachtGezeigt = s.nacht?.day ?? 0;
  const g: Game = {
    s,
    c: content,
    known: loadKnown(),
    where: "dorf",
    paused: false,
    halte: 0,
    speed: 1,
    save: () => {
      const ok = saveRun(g.s);
      if (!ok && speichert) toast("Der Browser lässt nichts mehr speichern (Speicher voll oder gesperrt). Das Spiel läuft weiter, aber dieser Stand geht beim Schließen verloren.", "danger");
      speichert = ok;
    },
    toast,
    onJourney: (id) => view?.startJourney(id),
    move: (dx, dy) => view?.setMove(dx, dy),
    use: () => view?.useNearby(),
    debugAdvance: (seconds) => {
      const letzter = g.s.log.at(-1), nacht = g.s.nacht?.day;
      advance(g.s, seconds, content);
      // A night that passed is told by the morning report, not by toasts (as in tick)
      if (g.s.nacht?.day === nacht || g.s.lost) for (const e of logSeit(g.s, letzter).slice(-3)) if (e.kind !== "info") toast(e.text, e.kind);
      g.save();
      app.renderHud();
      app.render();
    },
    newRun: async () => {
      clearRun();
      g.s = await makeRun(content);
      lostShown = false;
      nachtGezeigt = 0;
      g.where = "dorf";
      g.paused = false;
      g.save();
      view?.reset();
      app.renderHud();
      toast(`Neue Welt: ${g.s.seed}`);
    },
  };
  // The pixel type must be there before the world writes its first label (Phaser draws text once, into a texture)
  await Promise.race([document.fonts.load('16px "Pixelify Sans"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  const app = new App(g);
  const leitfaden = new Leitfaden(g);
  view = startWorld(document.getElementById("spiel")!, g, app);
  app.renderHud();
  leitfaden.render();
  // Title picture first; the welcome page (first start only) follows once it is gone
  void titelbild(g, saved ? `Weiter in Welt ${s.seed} · Tag ${Math.floor(s.time / 600) + 1}` : `Neue Welt ${s.seed}`).then(() => willkommen(g));
  if (stale) toast("Der Spielstand stammt aus einer älteren Fassung der Welt. Eine neue Welt beginnt.", "fog");
  toast(saved ? `Weiter in Welt ${s.seed}, Tag ${Math.floor(s.time / 600) + 1}.` : `Welt ${s.seed}. Die Leute von Letzthof warten.`);
  // A new world: say what the hands brought along from the last ones
  const mit = HANDGRIFFE.filter((x) => s.handgriffe?.includes(x.id)).map((x) => x.name);
  if (!saved && mit.length) toast(`Deine Hände wissen noch: ${mit.join(", ")}.`, "win");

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
      // Nothing left to check: give the worker's memory back
      if (!e.data.ok || e.data.ring >= 3) { worker?.terminate(); worker = null; }
    };
    // A worker that dies (memory, a blocked script) would leave the next ring closed for good: try again later
    worker.onerror = (e) => { console.warn("Ringprüfung abgebrochen", e.message); setTimeout(() => { if (g.s.seed === seed) checkOuterRings(); }, 60_000); };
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
      if (e) { g.known = [...g.known, e.id]; saveKnown(g.known); toast(istNeu(g.s) ? "Du hast etwas gelernt, das in jeder Welt gilt. Es steht im Lehrbuch und bleibt dir für immer." : `Lehrbuch: ${e.text}`, "win"); }
    }
  };

  // Handgriffe: what the keeper has done over all worlds (handgriffe.ts), looked at a few times a minute
  const werk = ladeWerk();
  let werkStand = "";
  const handgriffe = () => {
    const neu = nachtragen(werk, g.s), stand = JSON.stringify(werk);
    if (stand !== werkStand) { werkStand = stand; speichereWerk(werk); }
    for (const x of neu) toast(`Handgriff gelernt: ${x.name}. ${x.hilft}${x.ab === "naechste" ? " Ab der nächsten Welt." : ""}`, "win");
  };
  handgriffe();

  let last = performance.now();
  let neu = true;
  let saveTimer = 0;
  let renderTimer = 0;
  let ruhe = 0;
  let warm = "";
  const schritt = (now: number) => {
    // After a start and after a ring opened: the heavy sums for this ring now, behind the title or the morning report
    const stand = `${g.s.world.seed}:${g.s.world.meta.checked ?? 0}:${g.s.ring}`;
    if (stand !== warm && (g.halte > 0 || g.paused)) { warm = stand; setTimeout(() => vorwaermen(g.s), 50); }
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    if (!g.paused && !g.halte && !g.s.lost && !view?.blocking()) {
      const logVorher = g.s.log.at(-1), nachtVorher = g.s.nacht?.day;
      advance(g.s, dt * g.speed, content);
      besuch(g.s, content); // at dusk someone may knock at the workshop (gespraech.ts)
      nachtZeichen(g.s, content); // at night a sign points at a hidden secret
      verlustStimme(g.s, content); // the morning after a house is lost, someone speaks of them
      nachtRuf(g.s, content); // at high fog the forgotten may call a sleeper to the edge (wake them before dawn)
      pruefeFaeden(g.s, content); // story requests may complete a thread too
      // At dawn a dozen lines come at once and only three toasts fit: the morning report says them all instead
      const neu = logSeit(g.s, logVorher);
      const berichtet = g.s.nacht?.day !== nachtVorher && !g.s.lost;
      // The very first evening stays quiet: rumours and noises are in the log, the banner says that night falls
      const still = istNeu(g.s) && day(g.s) === 1;
      if (!berichtet) for (const e of neu) if (e.kind !== "info" && !(still && (e.kind === "voice" || e.kind === "fog"))) toast(e.text, e.kind);
      if (neu.length) app.render();
    }
    // Two steps at once (the first brew often carries a sign too) are one piece of news
    const schritte = pruefeSchritte(g.s);
    if (schritte.length) {
      toast(`✓ ${schritte.map((x) => x.schritt.text).join("\n✓ ")} (+${schritte.reduce((n, x) => n + x.lohn, 0)} Münzen)${schritte.some((x) => x.alle) ? " · Alle ersten Schritte geschafft!" : ""}`, "win");
      for (const x of schritte) leitfaden.markNeu(x.schritt.id);
      app.renderHud();
    }
    for (const x of pruefeMeister(g.s)) {
      toast(`✦ Meisterschritt: ${x.schritt.text} (+${x.lohn} Münzen)`, "win");
      leitfaden.markNeu(x.schritt.id);
      app.renderHud();
    }
    // Morning report once per night, when nothing else is on screen (not during a fight or journey)
    if (g.s.nacht && g.s.nacht.day !== nachtGezeigt && !g.s.lost && nebelOf(g.s).epilog !== "offen" && !view?.blocking() && !document.querySelector(".seite,.titel,.kampf,.lost")) {
      nachtGezeigt = g.s.nacht.day;
      morgenBericht(g, g.s.nacht);
    }
    // An event in the village (every two or three days): only at home with empty hands, after a few quiet seconds
    else if (!g.paused && !g.halte && !g.s.lost && !g.s.journey && !app.isOpen() && !view?.blocking() && !document.querySelector(".seite,.titel,.kampf,.lost")) {
      ruhe += dt;
      if (ruhe > 4) {
        ruhe = 0;
        if (nebensachen(g.s)) pruefeEreignis(g.s, content);
        if (ereignisWartet(g)) ereignisSeite(g, () => { app.renderHud(); app.render(); });
      }
    } else ruhe = 0;
    harvestAchievements();
    renderTimer += dt;
    if (renderTimer > 0.5) { renderTimer = 0; app.renderHud(); leitfaden.render(); handgriffe(); if (neu && g.s.neuling && (g.s.lost || !istNeu(g.s))) { neu = false; gelernt(true); } }
    saveTimer += dt;
    if (saveTimer > 10) { saveTimer = 0; g.save(); }
    if (g.s.lost && !lostShown) { lostShown = true; g.save(); lostScreen(g); }
    if (nebelOf(g.s).epilog === "offen" && !document.querySelector(".lost")) { g.save(); epilogScreen(g); }
  };
  // One failing frame must not stop the clock for good: the next frame is asked for first, each error is logged once
  const gemeldet = new Set<string>();
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    try { schritt(now); } catch (e) {
      const text = String(e);
      if (!gemeldet.has(text)) { gemeldet.add(text); console.error("Fehler im Spieltakt", e); }
    }
  };
  requestAnimationFrame(tick);
  window.addEventListener("beforeunload", () => g.save());
  // Phones close a page in the background without asking: save as soon as it is out of sight
  window.addEventListener("pagehide", () => g.save());
  document.addEventListener("visibilitychange", () => { if (document.hidden) g.save(); });
  (window as unknown as { spiel: Game }).spiel = g; // for debugging and Playwright checks
  (window as unknown as { app: App }).app = app; // talk screen checks (Playwright)
}

boot().catch((e) => {
  loader.hidden = false;
  loader.textContent = `Fehler beim Start: ${e instanceof Error ? e.message : e}`;
  console.error(e);
});
