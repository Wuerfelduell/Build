// Boot: loads content, makes or restores a run, ticks real time, wires the panel UI and the world view.
import { generateCheckedWorld } from "./magic/solver/identify.ts";
import { GENERATOR_VERSION } from "./magic/index.ts";
import { loadBrowserContent } from "./game/content-browser.ts";
import { advance, day, logSeit, newRun, vorwaermen, type LogEntry, type RunState } from "./game/run.ts";
import { clearRun, loadRun, saveRun, sichereMorgen, unlesbarBeiseite } from "./game/save.ts";
import Pruefer from "./magic/worker.ts?worker&inline"; // inline: a window left open over a new version still finds it
import { award, loadKnown, saveKnown } from "./game/knowledge-general.ts";
import { App, type Game } from "./ui/app.ts";
import { Ereignisse } from "./ui/ereignisse.ts";
import { HANDGRIFFE, ladeWerk, nachtragen, speichereWerk } from "./game/handgriffe.ts";
import { ladeChronik, siegelName, siegelVon } from "./game/chronik.ts";
import { anbieten, wahlOffen } from "./game/lauf.ts";
import { chronikNachtragen } from "./ui/neue-welt.ts";
import { startWorld, type WorldView } from "./world/index.ts";
import { ersterLauf, gelernt, Leitfaden, willkommen } from "./ui/leitfaden.ts";
import { istNeu } from "./game/einfuehrung.ts";
import { pruefeSchritte } from "./game/einstieg.ts";
import { pruefeMeister } from "./game/meisterschritte.ts";
import { Meldungen } from "./ui/meldungen.ts";
import { nebelOf } from "./game/nebel.ts";
import { andereswo, nurEinFenster, startFehler } from "./ui/startfehler.ts";
import { titelbild } from "./ui/titel.ts";
import "./ui/werkstatt-ui.css"; // layout of the skin, loaded after every module's own CSS
import "./ui/grimoire.css"; // the grimoire look on top (leather, paper, ink) on the shared pixel grid
import "./ui/entdeckung.css"; // expectation, deviations, puzzles, codex by ring
import "./ui/kampf-zuege.css"; // the fight stage: fixed panels, moves, creature rules
import "./ui/einfuehrung.css"; // first days: books one by one, the brew bar on phones
import "./ui/stationen.css"; // station screens: one-tap options, compact lists
import "./ui/raster.ts";
import { besuch, nachtRuf, nachtZeichen, pruefeFaeden, verlustStimme } from "./game/gespraech.ts";
import { HAELFTE, partner, schale } from "./koop/partner.ts";
import { haelfteStarten, haelfteVorbereiten } from "./koop/seite.ts";
import { spielTeilen } from "./koop/teilen.ts";
import { starteSchale } from "./koop/schale.ts";

const loader = document.getElementById("laden")!;

const meldungen = new Meldungen(document.getElementById("toast")!);
const toast = (text: string, kind: LogEntry["kind"] = "info") => meldungen.zeige(text, kind);

function freshSeed(): string {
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

async function makeRun(content: ReturnType<typeof loadBrowserContent>, wunsch: string | null = null): Promise<RunState> {
  loader.hidden = false;
  loader.textContent = "Die Welt wird gewürfelt und geprüft …";
  await nextFrame();
  const seed = wunsch || freshSeed();
  const { world } = generateCheckedWorld(seed);
  loader.hidden = true;
  const neuling = ersterLauf(), s = newRun(seed, content, { world, neuling, handgriffe: ladeWerk().kann });
  // From the second run on the keeper chooses what is different this time (ui/neue-welt.ts); the first stays plain
  const c = ladeChronik();
  if (!neuling) wahlOffen(s, anbieten(seed, (id) => siegelVon(c, id), c.welten[0]?.umstaende));
  return s;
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
  // The same run in a second window: the older one saves, then stands still (before this one loads)
  let abgeloest = false, bereit: (() => void) | null = null;
  await nurEinFenster(() => { abgeloest = true; bereit?.(); });
  let saved = fresh ? null : loadRun();
  const unlesbar = !fresh && unlesbarBeiseite();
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
  let speichert = true;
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
      if (!ok && speichert) melde("Der Browser lässt nichts mehr speichern (Speicher voll oder gesperrt). Das Spiel läuft weiter, aber dieser Stand geht beim Schließen verloren.", "danger");
      speichert = ok;
      partner()?.nachziehen();
    },
    toast,
    onJourney: (id) => view?.startJourney(id),
    move: (dx, dy) => view?.setMove(dx, dy),
    use: () => view?.useNearby(),
    debugAdvance: (seconds) => {
      const letzter = g.s.log.at(-1), nacht = g.s.nacht?.day;
      advance(g.s, seconds, content);
      // A night that passed is told by the morning report, not by toasts (as in tick)
      if (g.s.nacht?.day === nacht || g.s.lost) for (const e of logSeit(g.s, letzter).slice(-3)) if (e.kind !== "info") melde(e.text, e.kind);
      g.save();
      app.renderHud();
      app.render();
    },
    newRun: async () => {
      clearRun();
      meldungen.leere();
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
  // The village is built a moment later, outside this function: a save that breaks it there must not end in a dark screen
  const kaputt = (e: ErrorEvent) => { if (!view?.szene()?.players.length) startFehler(loader, e.error ?? e.message); };
  window.addEventListener("error", kaputt);
  setTimeout(() => window.removeEventListener("error", kaputt), 20_000);
  view = startWorld(document.getElementById("spiel")!, g, app);
  const ereignisse = new Ereignisse(g, () => !!view?.blocking());
  const neueWelt = () => frisch(g, app, view!, ereignisse);
  app.renderHud();
  leitfaden.render();
  // Title picture first; the welcome page (first start only) follows once it is gone
  if (HAELFTE) { schale()!.bereit(haelfteStarten(g, app, view, neueWelt)); willkommen(g); }
  else void titelbild(g, saved ? `Weiter in Welt ${s.seed} · Tag ${Math.floor(s.time / 600) + 1}` : `Neue Welt ${s.seed}`).then(() => willkommen(g));
  if (unlesbar) toast(saved ? "Der letzte Spielstand war beschädigt. Es geht am Morgen davor weiter." : "Der Spielstand war nicht lesbar. Er liegt beiseite, eine neue Welt beginnt.", "danger");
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
    worker = new Pruefer();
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
      if (e) { g.known = [...g.known, e.id]; saveKnown(g.known); melde(istNeu(g.s) ? "Du hast etwas gelernt, das in jeder Welt gilt. Es steht im Lehrbuch und bleibt dir für immer." : `Lehrbuch: ${e.text}`, "win"); }
    }
  };

  // Handgriffe: what the keeper has done over all worlds (handgriffe.ts), looked at a few times a minute
  const werk = ladeWerk();
  let werkStand = "";
  const handgriffe = () => {
    const nr = g.s.werkNr, neu = nachtragen(werk, g.s), stand = JSON.stringify(werk);
    if (stand !== werkStand) { werkStand = stand; speichereWerk(werk); }
    if (nr !== g.s.werkNr) g.save(); // its number must be in the save before the numbers grow
    // Side goals and finished runs go into the Chronik; the end of a run says the rest on its own page
    const gezaehlt = g.s.gezaehlt, c = chronikNachtragen(g.s);
    if (gezaehlt !== g.s.gezaehlt) g.save();
    if (!g.s.lost && !nebelOf(g.s).erinnert) {
      for (const k of c.siegel) melde(`Siegel: ${siegelName(k)}`, "win");
      for (const x of c.offen) melde(`Neu offen: ${x}. Im Lehrbuch steht mehr.`, "win");
    }
    for (const x of neu) melde(`Handgriff gelernt: ${x.name}. ${x.hilft}${x.ab === "naechste" ? " Ab der nächsten Welt." : ""}`, "win");
  };
  handgriffe();

  let last = performance.now();
  let neu = true;
  let saveTimer = 0;
  let renderTimer = 0;
  let warm = "";
  const schritt = (now: number) => {
    // After a start and after a ring opened: the heavy sums for this ring now, behind the title or the morning report
    const stand = `${g.s.world.seed}:${g.s.world.meta.checked ?? 0}:${g.s.ring}`;
    if (stand !== warm && (g.halte > 0 || g.paused)) { warm = stand; setTimeout(() => vorwaermen(g.s), 50); }
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    if (!g.paused && !g.halte && !g.s.lost && !view?.blocking() && !partner()?.kaempft()) {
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
      if (berichtet) sichereMorgen(g.s);
      // The very first evening stays quiet: rumours and noises are in the log, the banner says that night falls
      const still = istNeu(g.s) && day(g.s) === 1;
      if (!berichtet) for (const e of neu) if (e.kind !== "info" && !(still && (e.kind === "voice" || e.kind === "fog"))) melde(e.text, e.kind);
      if (neu.length) { app.render(); partner()?.nachziehen(); }
    }
    // Two steps at once (the first brew often carries a sign too) are one piece of news
    const schritte = pruefeSchritte(g.s);
    if (schritte.length) {
      melde(`✓ ${schritte.map((x) => x.schritt.text).join("\n✓ ")} (+${schritte.reduce((n, x) => n + x.lohn, 0)} Münzen)${schritte.some((x) => x.alle) ? " · Alle ersten Schritte geschafft!" : ""}`, "win");
      for (const x of schritte) leitfaden.markNeu(x.schritt.id);
      app.renderHud();
    }
    for (const x of pruefeMeister(g.s)) {
      melde(`✦ Meisterschritt: ${x.schritt.text} (+${x.lohn} Münzen)`, "win");
      leitfaden.markNeu(x.schritt.id);
      app.renderHud();
    }
    ereignisse.wahl(app);
    if (!ereignisse.morgen()) ereignisse.dorf(dt, app);
    harvestAchievements();
    renderTimer += dt;
    if (renderTimer > 0.5) { renderTimer = 0; app.renderHud(); leitfaden.render(); handgriffe(); if (neu && g.s.neuling && (g.s.lost || !istNeu(g.s))) { neu = false; gelernt(true); } }
    saveTimer += dt;
    if (saveTimer > 10) { saveTimer = 0; g.save(); }
    ereignisse.ende();
  };
  takt(schritt);
  bereit = () => { g.save(); andereswo(g); };
  if (abgeloest) bereit();
  window.addEventListener("beforeunload", () => g.save());
  // Phones close a page in the background without asking: save as soon as it is out of sight
  window.addEventListener("pagehide", () => g.save());
  document.addEventListener("visibilitychange", () => { if (document.hidden) g.save(); });
  (window as unknown as { spiel: Game }).spiel = g; // for debugging and Playwright checks
  (window as unknown as { app: App }).app = app; // talk screen checks (Playwright)
  (window as unknown as { meldungen: Meldungen }).meldungen = meldungen; // clears the edge messages before a picture (Playwright)
}

/** A new world: the screens of the old one go, the keeper stands in the new village. */
function frisch(g: Game, app: App, view: WorldView, ereignisse: Ereignisse) {
  for (const el of document.querySelectorAll(".lost")) el.remove();
  for (const id of ["hud", "panel", "spiel"]) document.getElementById(id)!.inert = false;
  meldungen.leere();
  ereignisse.neueWelt();
  g.where = "dorf";
  g.paused = false;
  view.reset();
  app.renderHud();
}

/** The right half of a game for two: the same run as the left half, with its own keeper, windows and notes. Time,
 * nights, saving and achievements stay with the left half (boot above). */
/** Runs a step every frame. One failing frame must not stop the clock for good: the next is asked for first, each error is logged once. */
function takt(schritt: (now: number) => void) {
  const gemeldet = new Set<string>();
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    try { schritt(now); } catch (e) {
      const text = String(e);
      if (!gemeldet.has(text)) { gemeldet.add(text); console.error("Fehler im Spieltakt", e); }
    }
  };
  requestAnimationFrame(tick);
}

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
  let last = performance.now();
  takt((now) => {
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    ereignisse.wahl(app);
    if (!ereignisse.morgen()) ereignisse.dorf(dt, app);
    ereignisse.ende();
    if (now - seit > 500) { seit = now; app.renderHud(); leitfaden.render(); }
  });
  (window as unknown as { spiel: Game }).spiel = g; // Playwright checks, as in boot
  (window as unknown as { app: App }).app = app;
}

haelfteVorbereiten();
const start = !HAELFTE && new URLSearchParams(location.search).has("koop") ? async () => starteSchale() : HAELFTE === 2 ? zweiteHaelfte : boot;
start().catch((e) => {
  startFehler(loader, e);
  console.error(e);
});
