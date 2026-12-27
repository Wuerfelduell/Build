import { day, requestOf, type ActiveRequest, type RunState } from "../../src/game/run.ts";
import type { GameContent } from "../../src/game/content.ts";
import { nebelOf } from "../../src/game/nebel.ts";
import { redeStufe, THEMEN } from "../../src/game/gerede-werte.ts";
import { fertigeStuecke, uebung } from "../../src/game/kunst.ts";
import { zielStand } from "../../src/game/lauf.ts";
import { STATT_IDS, geloest } from "../../src/game/staetten.ts";
import { umstaendeOf } from "../../src/game/umstand.ts";
import { zaehlerOf } from "../../src/game/statistik.ts";
import type { Lauf, Spieler } from "./typen.ts";

// Der Schreiber gehört zum Labor, die Spieler erhalten keinen Zugriff darauf.
// So bleiben auch Spitzen erhalten, die noch im selben Zug wieder verschwinden.
function beobachte<T extends object, K extends keyof T>(obj: T, key: K, melde: (neu: T[K], alt: T[K]) => void) {
  let wert = obj[key];
  Object.defineProperty(obj, key, {
    enumerable: true, configurable: true, get: () => wert,
    set(neu: T[K]) { const alt = wert; wert = neu; if (neu !== alt) melde(neu, alt); },
  });
}

function zuwachs<T>(liste: T[], melde: (x: T) => void) {
  Object.defineProperty(liste, "push", { configurable: true, value(...neu: T[]) {
    const n = Array.prototype.push.apply(liste, neu);
    neu.forEach(melde);
    return n;
  } });
}

export function protokoll(s: RunState, c: GameContent, spieler: Spieler, patzer: number) {
  const ringe: Lauf["ringe"] = [1, null, null, null, null];
  const muenzen = [s.coins], aktiv = new Set<number>(), pfade: string[] = [], offen = new Set<string>();
  const tagebuch: string[] = [];
  const notiz = (text: string) => tagebuch.push(`Tag ${day(s)} · ${text}`);
  const n = nebelOf(s);
  let nebel = s.fog, ende = 0, nebelSumme = 0;
  const rede = { angst: 0, mut: 0 };
  // Ein CLI-Zug kann über Mitternacht hinweg noch ein Anliegen abgeben.
  // Der Epilog und Angebote nach der Entscheidung zählen nicht zur Partie.
  let abschluss: ReturnType<typeof auswerten> | undefined;
  function abschliessen() {
    if (abschluss) return;
    ende = day(s);
    abschluss = auswerten();
  }
  const neu = () => aktiv.add(day(s));
  beobachte(s, "fog", x => {
    nebel = Math.max(nebel, x);
    // Ein Ziel mit letztem Tag gilt, sobald es erreicht war (im Spiel merkt es sich chronik.ts)
    if (x === 0) for (const u of umstaendeOf(s)) if (u.ziel.art === "klar" && zielStand(s, u).fertig && !s.ziele?.includes(u.id)) (s.ziele ??= []).push(u.id);
  });
  beobachte(s, "time", () => {
    if (!ende && day(s) > 40) abschliessen();
    if (!ende && day(s) > muenzen.length) {
      notiz(`Morgens ${s.coins} Münzen, vor der Nacht Nebel ${s.fog}.`);
      muenzen.push(s.coins);
      nebelSumme += s.fog;
      for (const t of THEMEN) { const n = redeStufe(s, t); if (n < 0) rede.angst++; else if (n > 0) rede.mut++; }
    }
  });
  beobachte(s, "coins", x => { muenzen[day(s) - 1] = x; });
  beobachte(s, "ring", r => { ringe[r] = day(s); neu(); notiz(`Ring ${r} ist offen.`); });
  beobachte(s, "lost", x => { if (x) abschliessen(); });
  beobachte(n, "erinnert", x => { if (x) abschliessen(); });
  beobachte(n, "grenze", x => {
    if (x === "offen") { ringe[4] = day(s); neu(); offen.add("Nebelgrenze"); notiz("Der Grenzpfad ist frei."); }
    if (x === "kompass") { neu(); notiz("Der Kompass ist da."); }
  });

  function anliegen(a: ActiveRequest) {
    const ziel = requestOf(c, a)?.journey?.name;
    if (ziel) offen.add(ziel);
    beobachte(a, "status", status => {
      if (status === "done") { neu(); notiz(`Erledigt · ${a.request}.`); }
    });
  }
  s.requests.forEach(anliegen);
  zuwachs(s.requests, anliegen);
  beobachte(s, "journey", (j, alt) => {
    if (!j || j.requestId === alt?.requestId) return;
    const a = s.requests.find(x => x.id === j.requestId);
    pfade.push(a ? requestOf(c, a)?.journey?.name ?? a.request : "Nebelgrenze");
    neu();
  });
  const gesehen = new Set(s.facts.map(f => f.key));
  zuwachs(s.facts, f => {
    if (!gesehen.has(f.key)) { gesehen.add(f.key); aktiv.add(f.day); }
  });
  zuwachs(s.knownEffects, neu);
  zuwachs(s.codex, neu);
  zuwachs(s.log, eintrag => {
    if (eintrag.kind === "danger" || eintrag.text.startsWith("Die Laterne ")) notiz(eintrag.text);
  });
  function auswerten() {
    const tag = Math.min(40, ende || day(s));
    const leer: number[] = [];
    let durst = 0, serie = 0;
    // Ein Sieg bzw. Verlust fällt in die Morgendämmerung. Der angebrochene
    // letzte Tag zählt nicht als untätiger Tag.
    for (let d = 1; d <= (ende && ende <= 40 ? tag - 1 : Math.min(day(s) - 1, 40)); d++) {
      if (aktiv.has(d)) serie = 0;
      else { leer.push(d); durst = Math.max(durst, ++serie); }
    }
    const z = zaehlerOf(s);
    const mehr: Lauf["mehr"] = {
      nebelMittel: nebelSumme / Math.max(1, muenzen.length - 1), haeuser: s.housesLost,
      gereift: z.gereift ?? 0, zweiklaenge: z.zweiklaenge ?? 0, stuecke: fertigeStuecke(s).length, uebung: Math.max(0, ...s.recipes.map(x => uebung(s, x))),
      angst: rede.angst, mut: rede.mut, braeuche: s.gerede?.brauch.length ?? 0,
      orte: z.places ?? 0, orteGeloest: z.placesSolved ?? 0, verkauft: z.verkauft ?? 0, laternen: z.lampsLit ?? 0, zungen: z.tonguesDriven ?? 0,
      bosse: s.bossesBeaten?.length ?? 0, niederlagen: z.fightsLost ?? 0, falsch: z.failedDeliveries ?? 0, verstrichen: s.requests.filter(a => a.status === "expired").length,
      ziel: umstaendeOf(s).filter(u => zielStand(s, u).fertig).length,
    };
    for (const id of fertigeStuecke(s)) mehr["stueck." + id] = 1;
    for (const id of STATT_IDS) if (geloest(s, id)) mehr["ort." + id] = 1;
    const lauf: Lauf = {
      seed: s.seed, spieler, patzer, ergebnis: ende > 40 ? "Zeitlimit" : n.erinnert ? "Sieg" : s.lost ? "Verlust" : "Zeitlimit",
      tag, ringe: [...ringe], nebel, muenzen: muenzen.slice(0, tag), anliegen: s.requests.filter(a => a.status === "done").length,
      versuche: s.facts.length, gesetze: s.codex.length, kaempfe: (z.fightsWon ?? 0) + (z.fightsLost ?? 0) + (z.fightsFled ?? 0),
      wege: pfade.length, offen: [...offen], pfade: [...pfade], verloren: s.villagers.filter(v => v.lost).map(v => v.id), leer, durst, mehr,
    };
    return { lauf, tagebuch: [...tagebuch] };
  }
  return { notiz, ergebnis: () => abschluss ?? auswerten() };
}
