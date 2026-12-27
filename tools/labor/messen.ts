import { createHash, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { availableParallelism } from "node:os";
import type { World } from "../../src/magic/types.ts";
import { spieler, type Fall, type Gruppe, type Lauf, type Spieler, type Werte } from "./typen.ts";
import { felder } from "./stellen.ts";

export const standard: Record<Spieler, number> = {
  kenner: 0, forscher: 0.06, probierer: 0.22, helfer: 0.12, kaempfer: 0.15,
};
export const seeds = (n: number, ab = 0) => Array.from({ length: n }, (_, i) => "PRUEF-" + (i + ab));
export const cache = resolve("tools/.cache/labor");
export const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
export const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
export const atomar = (datei: string, text: string) => {
  const tmp = datei + "." + randomUUID() + ".tmp";
  writeFileSync(tmp, text);
  renameSync(tmp, datei);
};
export class Zeitlimit extends Error {
  constructor() { super("Zeitbudget erreicht. Derselbe Befehl setzt mit den gespeicherten Läufen fort."); }
}

type Ergebnis = { lauf: Lauf; tagebuch: string[]; ms: number };
type Job = { seed: string; spieler: Spieler; patzer: number; werte: Werte; fall?: Fall };
type Optionen = { bis?: number; parallel?: number; patzer?: number; ordner?: string; root?: string; warm?: boolean };
const basiswerte = felder();
/** Gleiche Läufe bekommen denselben Schlüssel, egal wie der Fall geschrieben ist. Der gewöhnliche Lauf bleibt leer. */
export const ordne = (f: Fall = {}): Fall => ({
  ...(f.umstaende?.length && { umstaende: [...f.umstaende].sort() }), ...(f.stufe && { stufe: f.stufe }),
  ...(f.ohne?.length && { ohne: [...f.ohne].sort() }), ...(f.zuzweit && { zuzweit: true }),
});
export function schluessel(inhalt: string, job: Job) {
  const einstellungen = Object.entries(job.werte).filter(([pfad, v]) => basiswerte.get(pfad)?.wert !== v)
    .sort(([a], [b]) => a.localeCompare(b));
  return hash([inhalt, job.seed, job.spieler, job.patzer, einstellungen, ordne(job.fall)]);
}

const flags = ["--experimental-transform-types", "--no-warnings"];
function kind<T>(root: string, args: string[], input: unknown, bis: number): Promise<T> {
  const rest = bis - Date.now();
  if (rest <= 0) throw new Zeitlimit();
  return new Promise((ok, fehler) => {
    const proc = spawn(process.execPath, [...flags, ...args], {
      cwd: root, env: { ...process.env, ...(args.includes("--build-snapshot") && { NODE_USE_ENV_PROXY: "0" }), NODE_COMPILE_CACHE: resolve(cache, "node") },
    });
    let aus = "", err = "";
    const timer = rest < 2147483647 ? setTimeout(() => proc.kill(), rest) : undefined;
    proc.stdout.setEncoding("utf8").on("data", s => aus += s);
    proc.stderr.setEncoding("utf8").on("data", s => err += s);
    proc.on("error", fehler);
    proc.stdin.on("error", e => { if ((e as NodeJS.ErrnoException).code !== "EPIPE") fehler(e); });
    proc.on("close", (code, signal) => {
      clearTimeout(timer);
      if (signal && Date.now() >= bis - 10) return fehler(new Zeitlimit());
      if (code !== 0) return fehler(new Error(`Prozess ${signal ?? code}: ${err}`));
      try { ok(JSON.parse(aus)); } catch (e) { fehler(e); }
    });
    proc.stdin.end(JSON.stringify(input));
  });
}

export class Labor {
  readonly inhalt: string;
  readonly root: string;
  readonly commit: string;
  readonly ordner: string;
  readonly parallel: number;
  readonly bis: number;
  readonly patzer?: number;
  private warm: boolean;
  private gebuendelt?: Promise<string>;
  private bilder = new Map<string, Promise<{ blob: string; frueh: string[] }>>();
  private welten = new Map<string, Promise<World>>();
  private zeiten = new Map<string, number>();
  neu = 0;

  constructor(commit: string, opt: Optionen = {}) {
    this.root = opt.root ?? process.cwd();
    this.commit = commit;
    this.warm = !!opt.warm;
    this.bis = opt.bis ?? Infinity;
    this.parallel = opt.parallel ?? Math.max(1, availableParallelism() - 1);
    this.patzer = opt.patzer;
    this.ordner = opt.ordner ?? cache;
    mkdirSync(this.ordner, { recursive: true });
    const dateien = ["spieler", "sicht", "stellen", "kenner", "verlauf", "probe", "abbild", "frueh", "start", "sicht-spaet", "spieler-spaet"];
    this.inhalt = hash([commit, process.version, process.platform, process.arch, Intl.DateTimeFormat().resolvedOptions().locale,
      ...dateien.map(x => readFileSync(resolve(this.root, "tools/labor/" + x + ".ts"), "utf8"))]);
  }
  get sekunden() { return Math.round([...this.zeiten.values()].reduce((a, b) => a + b, 0) / 1000); }
  get anzahl() { return this.zeiten.size; }

  protected welt(seed: string) {
    if (!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]{0,119}$/u.test(seed)) throw new Error("Unzulässiger Seed für den Prüfstand-Cache.");
    if (!this.welten.has(seed)) {
      // Auch die erstmalige Prüfung läuft unter dem Zeitlimit, unabhängig von
      // den Stellwerten des einzelnen Versuchs.
      const code = 'import { welten } from "./tools/pruefstand/welten.ts"; const w=welten(process.argv[1]); if(w.some(x=>!x.report.ok)) throw Error("Welt nicht freigegeben"); console.log(JSON.stringify(w[3].world))';
      this.welten.set(seed, kind<World>(this.root, ["--input-type=module", "-e", code, "--", seed], null, this.bis));
    }
    return this.welten.get(seed)!;
  }

  // V8 kann eine frisch geladene Umgebung mitsamt den öffentlichen
  // Spiel-Caches als Startpunkt eines *neuen* Node-Prozesses speichern.
  private async abbild(world: World) {
    this.gebuendelt ??= (async () => {
      const { build } = await import("esbuild");
      const outfile = resolve(this.root, "labor.cjs");
      await build({
        absWorkingDir: this.root, entryPoints: ["tools/labor/abbild.ts"], platform: "node",
        bundle: true, target: "node22", format: "cjs", outfile,
        define: { "import.meta.url": JSON.stringify(pathToFileURL(resolve(this.root, "src/dorf/load.ts")).href) },
      });
      return outfile;
    })();
    const datei = await this.gebuendelt;
    const blob = resolve(this.root, hash(world) + ".blob");
    const frueh = await kind<string[]>(this.root, ["--snapshot-blob=" + blob, "--build-snapshot", datei], world, this.bis);
    if (!frueh.includes("balance.daySeconds")) throw new Error("Frühe Lesezugriffe nicht erfasst");
    return { blob, frueh };
  }

  private async prozess(world: World, job: Job) {
    if (this.warm && job.spieler !== "kenner") {
      if (!this.bilder.has(world.seed)) this.bilder.set(world.seed, this.abbild(world));
      const { blob, frueh } = await this.bilder.get(world.seed)!;
      if (!Object.keys(job.werte).some(p => frueh.includes(p))) return ["--snapshot-blob=" + blob];
    }
    return ["tools/labor/probe.ts"];
  }

  async lauf(seed: string, wer: Spieler, werte: Werte = {}, fall: Fall = {}): Promise<Ergebnis> {
    const job: Job = { seed, spieler: wer, patzer: this.patzer ?? standard[wer], werte, fall: ordne(fall) };
    const id = schluessel(this.inhalt, job);
    const datei = resolve(this.ordner, id + ".json");
    try {
      const eintrag = JSON.parse(readFileSync(datei, "utf8"));
      if (eintrag.id === id && eintrag.lauf?.seed === seed && eintrag.lauf.spieler === wer) {
        this.zeiten.set(id, eintrag.ms);
        return eintrag;
      }
    } catch (e) {
      if (!(e instanceof SyntaxError) && (e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    try {
      const world = await this.welt(seed);
      const args = await this.prozess(world, job);
      const start = Date.now();
      const messung = await kind<Ergebnis>(this.root, args, { ...job, world }, this.bis);
      const ms = Date.now() - start;
      const eintrag = { ...messung, ms, id };
      atomar(datei, JSON.stringify(eintrag));
      this.neu++;
      this.zeiten.set(id, ms);
      return eintrag;
    } catch (e) {
      if (e instanceof Zeitlimit) throw e;
      throw new Error(`${seed} · ${wer} · ${JSON.stringify(werte)} · ${JSON.stringify(job.fall)} · ${e}`);
    }
  }

  /** Jede Variante sind andere Zahlen, ein anderer Fall oder beides. `fall` gilt für alle, die keinen eigenen nennen. */
  async gruppen(varianten: Werte[], welten: string[], typen: readonly Spieler[] = spieler, faelle: Fall | readonly Fall[] = {}): Promise<Gruppe[]> {
    const result = varianten.map((werte, i): Gruppe => {
      const fall = ordne(Array.isArray(faelle) ? faelle[i] : faelle as Fall);
      return { werte, ...(Object.keys(fall).length && { fall }), laeufe: [] as Lauf[] };
    });
    const jobs = result.flatMap(g => welten.flatMap(seed => typen.map(wer => ({ g, seed, wer }))));
    const dateien = new Set(readdirSync(this.ordner));
    const fehlt = jobs.filter(({ g, seed, wer }) => {
      const job = { seed, spieler: wer, patzer: this.patzer ?? standard[wer], werte: g.werte, fall: g.fall };
      return !dateien.has(schluessel(this.inhalt, job) + ".json");
    }).length;
    const proLauf = this.anzahl ? this.sekunden / this.anzahl : 9;
    console.error(`${jobs.length - fehlt} vorhanden · ${fehlt} offen · geschätzt ${Math.ceil(fehlt * proLauf / Math.max(1, Math.min(this.parallel, fehlt)))} s`);
    let pos = 0, fertig = 0;
    const vor = Date.now(), anfang = this.neu;
    const arbeite = async () => {
      while (pos < jobs.length) {
        const nr = pos++, { g, seed, wer } = jobs[nr]!;
        try {
          g.laeufe[nr % (welten.length * typen.length)] = (await this.lauf(seed, wer, g.werte, g.fall)).lauf;
        } catch (e) { pos = jobs.length; throw e; }
        fertig++;
        if (fertig % 100 === 0 || fertig === jobs.length) {
          const erledigt = this.neu - anfang;
          const rest = Math.max(0, Math.min(fehlt - erledigt, jobs.length - fertig));
          const zeit = erledigt ? Math.round((Date.now() - vor) / erledigt * rest / 1000) : Math.ceil(rest * proLauf / this.parallel);
          console.error(`${fertig}/${jobs.length} · noch etwa ${zeit} s · insgesamt ${this.neu} neu`);
        }
      }
    };
    // Bei Fehlern vor dem Aufräumen auch die bereits laufenden Kinder abwarten.
    const alle = await Promise.allSettled(Array.from({ length: Math.min(this.parallel, jobs.length) }, arbeite));
    for (const a of alle) if (a.status === "rejected") throw a.reason;
    return result;
  }
}
