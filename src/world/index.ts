// Starts the Phaser world and connects it to the game: spots open panel tabs, the gate leads to expeditions, fog off the
// path starts a fight.
import { wesenLeben } from "../game/umstand.ts";
import Phaser from "phaser";
import { ersterKampfOffen, nebensachen } from "../game/einfuehrung.ts";
import { rollBoss, spawnBoss, spawnCreature, startFight, tells, type Creature, type Fight } from "../combat/fight.ts";
import { GRENZE_ID, afterFight, arrive, bossAt, endJourney, find, startGrenze, startJourney } from "../game/journey.ts";
import { merkmalSehen, nebelOf } from "../game/nebel.ts";
import { begegnungsSeite } from "../ui/begegnung.ts";
import { WEGE_TEXT, beuteNehmen, begegnungAn, gabe, lebenMax, type Folge, type Slot } from "../game/wege.ts";
import { WEGE } from "../game/wege-werte.ts";
import { ansicht, beruehre, biegeAb, dingName, stattJetzt, type Antwort, type StattId } from "../game/staetten.ts";
import { gabelungsSeite, stattSeite, waageSeite } from "../ui/staette.ts";
import { KAMPF } from "../combat/werte.ts";
import { conditions, speak, toCombatPotion, villagerOf, type KampfAnlass } from "../game/run.ts";
import { geredeSehen } from "../game/gerede.ts";
import { begegnung, gruss, nichtDaheim } from "../game/gespraech.ts";
import { station, usable } from "../game/stationen.ts";
import type { App, Game } from "../ui/app.ts";
import { runFightUi } from "../ui/kampf.ts";
import { blattGefunden } from "../ui/geschichte.ts";
import { grenzBlatt, kampfBlatt, werkstattBlatt, zielBlatt } from "../game/geschichte.ts";
import { dazu, neueRunde, vereint, type Runde } from "../combat/zuzweit.ts";
import { ersterKampf } from "../ui/leitfaden.ts";
import { HAELFTE, partner } from "../koop/partner.ts";
import { TILE, makeLetzthof, type Spot } from "./karte.ts";
import { WeltSzene } from "./szene.ts";

export type WorldView = {
  startJourney(requestId: number): void; reset(): void; blocking(): boolean;
  /** Pointer/pad movement for player 1 (UI wish 4): same rules as WASD. */
  setMove(dx: -1 | 0 | 1, dy: -1 | 0 | 1): void;
  useNearby(): void;
  /** Co-op: the scene, going home without walking, and bottles the other keeper brews while this one fights. */
  szene(): WeltSzene | null;
  heim(): void;
  nachschub(): void;
  amBoss(): boolean;
  /** Co-op: the boss fight this keeper leads, for the other one to step into. */
  bossRunde(): Runde | null;
};

export function startWorld(el: HTMLElement, g: Game, app: App): WorldView {
  let fighting = false;
  /** In co-op only the left keeper's fight and life are kept for a reload: it is the one who then goes on out there. */
  const merkt = HAELFTE !== 2;
  /** The keeper's life lasts for the whole journey, and what an encounter gave them for the next fight. */
  let keeperHp = (merkt && g.s.journey && g.s.unterwegs?.leben) || lebenMax(g.s), mut = (merkt && g.s.journey && g.s.unterwegs?.mut) || 0;
  /** The place behind a signpost the keeper is in (staetten.ts), also after a reload. */
  let statt: StattId | null = (merkt && g.s.journey && g.s.unterwegs?.statt) || null;
  const aufbruch = () => { statt = null; keeperHp = lebenMax(g.s); mut = 0; zeigeLeben(); };
  const zeigeLeben = () => {
    g.leben = g.s.journey ? { jetzt: keeperHp, max: lebenMax(g.s) } : undefined;
    if (!merkt) return;
    if (g.s.journey) g.s.unterwegs = { leben: keeperHp, mut, ...(statt ? { statt } : {}) }; else delete g.s.unterwegs;
  };
  /** The tile the keeper stands on. */
  const ort = () => { const p = scene!.players[0]!.sprite; return { x: Math.floor(p.x / TILE), y: Math.floor((p.y - 3) / TILE) }; };
  let scene: WeltSzene | null = null;
  let boss = false;
  let runde: Runde | null = null;
  let nachschub: (() => void) | null = null;
  const prompt = document.createElement("div");
  prompt.id = "prompt";
  prompt.hidden = true;
  document.body.appendChild(prompt);

  /** Back in the village, just inside the gate. */
  const zumTor = () => {
    const tor = makeLetzthof(g.s.seed, g.s.villagers.length, g.s.beds.length).spots.find((x) => x.kind === "tor");
    scene!.showDorf(tor ? { x: tor.x, y: tor.y - 1 } : undefined);
  };

  const goHome = () => {
    scene!.pfad?.heim();
    // In co-op the journey goes on while the other one is still out there
    if (partner()?.szene()?.mode !== "pfad") endJourney(g.s);
    aufbruch();
    g.leben = undefined;
    zumTor();
    g.where = "dorf";
    app.renderHud();
    g.save();
  };

  /** At a destination: a page of the old master, by the kind of place (the border has its own). */
  const zielFund = () => {
    const j = g.s.journey;
    if (!j) return;
    if (j.requestId === GRENZE_ID) blattGefunden(g, grenzBlatt(g.s), "Am Pfahl der Grenze, zwischen hunderten Strichen, klemmt ein Blatt. Die Schrift kennst du.");
    else blattGefunden(g, zielBlatt(g.s, g.c, j.destination), "Am Ziel, unter einem Stein, liegt ein Blatt. Die Schrift des alten Meisters, nass, aber lesbar.");
  };

  const onSpot = (sp: Spot) => {
    const s = g.s;
    switch (sp.kind) {
      case "werkstatt": if (!s.facts.length) g.toast("Du trittst in die Werkstatt. Es riecht nach Rauch und nassem Glas.", "info"); scene!.showWerkstatt(); if (nebensachen(s)) blattGefunden(g, werkstattBlatt(s), "In einer Schublade der Werkbank, unter Dielen oder hinter dem Kessel: ein Blatt in der engen Schrift des alten Meisters."); break;
      case "station": {
        const id = sp.station!;
        if (!usable(id, s.ring) && !(id === "reiferegal" && s.kunst?.regal.some(Boolean)) /* bottles put there before it was covered in ring 1 */) { g.toast(id === "feuer" ? "Die Feuerstelle ist kalt. Mit dem ersten Ring lernst du, eine Flamme zu halten." : `${station(id).name}: noch mit einem Tuch verhängt. Ab Ring ${station(id).fromRing}.`, "fog"); break; }
        app.openStation(id, sp);
        break;
      }
      case "moebel": {
        const id = sp.moebel!;
        if (id === "pinnwand") { app.open("anliegen"); break; }
        if (id === "bett") { if (!app.untilDawn()) g.toast("Noch ist es zu hell zum Schlafen. Ab der Dämmerung geht es.", "info"); break; }
        const n = s.lamps.length;
        g.toast(id === "schrein" ? `Im Kodex stehen ${s.codex.length} ${s.codex.length === 1 ? "Gesetz" : "Gesetze"}. ${s.codex.length ? "Die Tinte ist noch warm." : "Die Seiten warten."}`
          : id === "staender" ? (n ? `${n} ${n === 1 ? "Laterne brennt" : "Laternen brennen"} draußen am Rand. Für jede hängt hier ein Zwilling.` : "Kein Licht am Ständer. Draußen brennt keine Laterne.")
          : `In der Truhe liegen ${s.potions.length} Fläschchen, jedes in Stroh gewickelt.`, "info");
        break;
      }
      case "ausgang": {
        if (scene!.statt) { zurueckAufWeg(); break; }
        app.close();
        const door = makeLetzthof(s.seed, s.villagers.length, s.beds.length).spots.find((x) => x.kind === "werkstatt");
        scene!.showDorf(door ? { x: door.x, y: door.y } : undefined);
        g.where = "dorf";
        app.renderHud();
        break;
      }
      case "beet": g.where = "garten"; app.renderHud(); app.openStation("beet", sp); break;
      case "brunnen": g.where = "dorf"; app.openStation("brunnen", sp); break;
      case "kraemer": g.where = "dorf"; app.openStation("kraemer", sp); break;
      case "laterne": app.openStation("laterne", sp); break;
      case "kapelle": g.toast("In der Kapelle ist es kalt. Auf dem Pult liegt das Lehrbuch, das keiner geschrieben hat.", "fog"); app.openStation("lehrbuch", sp); break;
      case "haus": {
        const v = s.villagers.find((x) => x.house === sp.index);
        const def = v && villagerOf(g.c, v.id);
        if (!v || !def || v.lost) { g.toast("Die Tür ist zu. Dahinter ist es still.", "fog"); break; }
        const nah = !!scene!.nearNpc && scene!.nearNpc.id === v.id;
        // Knocking while they are out: nobody opens; the routine says where to find them (requests stay in the book, Q)
        if (!nah && scene!.draussen(v.id)) { g.toast(nichtDaheim(s, def), "info"); break; }
        const line = gruss(s, g.c, v.id);
        const auftakt = begegnung(s, g.c, v.id, nah);
        for (const text of geredeSehen(s, g.c, v.id)) g.toast(text, "win");
        app.talkTo(v.id, (nah && scene!.npcTile()) || sp, [...(line ? [{ zeilen: [`„${line}“`], kind: "voice" as const }] : []), ...auftakt]);
        g.save();
        break;
      }
      case "tor":
        if (scene!.mode === "pfad") { g.toast("Du gehst zurück nach Letzthof.", "info"); goHome(); break; }
        // (co-op: following the other one out, fresh)
        if (s.journey) { if (HAELFTE) aufbruch(); resume(); break; }
        if (nebelOf(s).grenze !== "zu") { const r = startGrenze(s); g.toast(r.text + (s.potions.length ? "" : " Du trägst kein einziges Fläschchen. Am Ende des Pfads wärst du wehrlos."), "fog"); aufbruch(); resume(); g.save(); break; }
        g.toast("Ohne Auftrag führt kein Pfad hinaus. Frag die Leute, was sie brauchen.", "fog");
        app.open("anliegen");
        break;
      case "ziel": {
        // The ring's boss guards the first destination of that ring (docs/KAMPF.md)
        const bossRing = s.journey && !s.requests.find((r) => r.id === s.journey!.requestId)?.journeyDone ? bossAt(s) : null;
        const wesen = bossRing !== null && !fighting ? spawnBoss(s.world, bossRing, conditions(s), { leben: wesenLeben(s), kompass: nebelOf(s).grenze === "kompass" }) : null;
        if (wesen) {
          if (partner()?.amBoss()) {
            // The other keeper is fighting it: step in beside them
            const r = partner()!.bossRunde();
            if (r && !r.dabei[0]!.outcome && r.dabei.length < 2 && !r.neu) dazukommen(r);
            else { g.toast(`${cap(wesen.name)} hat nur Augen für deine andere Hälfte. Warte einen Moment.`, "fog"); scene!.pushBack(1); }
            break;
          }
          boss = true;
          fight(wesen, { art: "ziel", ort: ort() }, (done) => {
            boss = false;
            if (done.outcome === "won") { const text = arrive(s, g.c); if (text) g.toast(text, "voice"); zielFund(); scene!.pfad?.rueckweg(); }
            else if (done.outcome === "fled") { g.toast(`Du weichst zurück. ${cap(wesen.name)} wartet am Ziel.`, "fog"); scene!.pushBack(1); }
          });
          break;
        }
        const text = arrive(s, g.c);
        if (text) g.toast(text, "voice");
        zielFund();
        scene!.pfad?.rueckweg();
        app.render();
        g.save();
        break;
      }
      case "begegnung": {
        const slot: Slot = { art: sp.art!, index: sp.index! }, b = begegnungAn(s, slot);
        if (!b) break;
        const [a, f] = b.bild.split(":") as ["fig", string];
        begegnungsSeite({
          g, slot, bild: scene!.bildLeinwand({ a, f }), kunde,
          folgt: (e) => { keeperHp = Math.max(Math.min(keeperHp, WEGE.lebenMin), Math.min(lebenMax(s), keeperHp + e.leben)); mut += e.sammlung; zeigeLeben(); if (e.kampf && merkt) s.kampf = { art: "begegnung", slot, key: e.key, folge: e.kampf, ort: ort() }; app.renderHud(); g.save(); },
          ende: (e) => {
            if (e.kampf) wegKampf(e.kampf, e.key, slot, sp);
            else { scene!.pfad?.erledigt(sp); if (e.zeilen.length) scene!.pfad?.funkeln(sp); app.renderHud(); g.save(); }
          },
        });
        break;
      }
      case "abzweig": {
        const da = stattJetzt(s);
        if (da) betrete(da);
        else gabelungsSeite(g, scene!.bildLeinwand({ a: "dorf", f: "schild_links" }), betrete);
        break;
      }
      case "ding": {
        const id = scene!.statt, d = sp.ding!;
        if (!id) break;
        const bild = () => { const b = scene!.dingBild(d); return b && scene!.bildLeinwand(b); };
        if (id === "zollhaus" && d === "waage") { waageSeite(g, bild(), folgtStatt); break; }
        const seite = ansicht(s, g.c, id, d);
        if (seite) { stattSeite(g, seite, bild(), (a) => { folgtStatt(a); if (a.zeilen.length) scene!.stattBild?.funkeln(d); }); break; }
        // While they ring over there nobody hears an answer
        if (scene!.stattBild?.laeutet) break;
        const a = beruehre(s, id, d);
        if (!a) break;
        if (a.ruf) scene!.stattBild?.laeute(a.ruf);
        folgtStatt(a);
        if (a.gross) { scene!.stattBild?.funkeln(d); stattSeite(g, { titel: dingName(s, id, d), text: "", liste: [], wahl: [] }, bild(), () => {}, a); }
        else if (a.text) g.toast(a.text, "voice");
        break;
      }
      case "merkmal": {
        const j = s.journey;
        const text = j ? merkmalSehen(s, j.ring, sp.index ?? 0) : "";
        if (text) g.toast(text, "voice");
        app.render();
        break;
      }
      case "fund": {
        const text = find(s, sp.index ?? 0);
        if (text) { g.toast(text, "win"); scene!.takeFund(sp.index ?? 0); }
        break;
      }
    }
  };

  /** Behind the signpost: the place this path leads to. */
  const betrete = (id: StattId) => {
    const r = biegeAb(g.s, id);
    if (!r) return;
    statt = id;
    zeigeLeben();
    scene!.showStatt(id);
    app.renderHud();
    g.toast(r.text, "voice");
    g.save();
  };
  const zurueckAufWeg = () => {
    statt = null;
    resume(true);
    const post = scene!.karte.spots.find((x) => x.kind === "abzweig");
    if (post && scene!.mode === "pfad") scene!.stelle(post);
    g.save();
  };
  /** What a place gives or takes, as with an encounter: never below WEGE.lebenMin. */
  const folgtStatt = (a: Antwort) => {
    const max = lebenMax(g.s);
    keeperHp = a.heil ? max : Math.max(Math.min(keeperHp, WEGE.lebenMin), Math.min(max, keeperHp + a.leben));
    mut += a.sammlung;
    zeigeLeben();
    app.renderHud();
    app.render();
    g.save();
  };

  /** What guards the destination, read from afar (an encounter tells), or null when nothing does. */
  const kunde = () => {
    const s = g.s, ring = s.requests.find((r) => r.id === s.journey?.requestId)?.journeyDone ? null : bossAt(s);
    const wer = ring === null ? null : rollBoss(s.world, ring, conditions(s), { leben: wesenLeben(s), kompass: nebelOf(s).grenze === "kompass" });
    return wer && WEGE_TEXT.kundeBoss.replace("{Wer}", wer.name).replace("{Zeichen}", cap(tells(s.world, wer.ring, wer.C).join(", ")) + ".");
  };

  /** Someone at the wayside attacks: the usual fight, and on a win what the encounter promised. */
  const wegKampf = (folge: Folge, key: string, slot: Slot, sp: Spot) => {
    const s = g.s, j = s.journey;
    if (!j) return;
    const ring = j.requestId === GRENZE_ID ? 4 : Math.min(j.ring, s.ring);
    fight(spawnCreature(s.world, ring, `begegnung:${key}`, conditions(s), { leben: wesenLeben(s), kompass: nebelOf(s).grenze === "kompass", erster: ersterKampfOffen(s) }), { art: "begegnung", slot, key, folge, ort: ort() }, () => scene!.pfad?.erledigt(sp), () => beuteNehmen(s, folge, key));
  };

  const resume = (zurueck = false) => {
    const j = g.s.journey;
    if (!j) return;
    if (statt && stattJetzt(g.s) !== statt) statt = null;
    zeigeLeben();
    if (statt) { scene!.showStatt(statt); g.where = "dorf"; app.renderHud(); return; }
    if (j.requestId === GRENZE_ID) { scene!.showPfad(`${g.s.seed}:grenze`, 4, "grenze", "shrine", zurueck); g.where = "dorf"; app.renderHud(); return; }
    const ar = g.s.requests.find((r) => r.id === j.requestId);
    const r = ar && g.c.requests.find((x) => x.id === ar.request);
    if (!ar || !r?.journey) { endJourney(g.s); return; }
    scene!.showPfad(`${g.s.seed}:${ar.id}`, j.ring, r.journey.task, r.journey.destination, zurueck);
    g.where = "dorf";
    app.renderHud();
  };

  /** Runs a fight against c; after() sees the result before the HUD redraws and the game saves. */
  const fight = (c: Creature, anlass: KampfAnlass, after: (done: Fight) => void, lohn?: () => string[]) => {
    if (fighting) return;
    fighting = true;
    if (merkt) g.s.kampf = { ...anlass, saat: g.s.kampf?.saat ?? `${g.s.seed}:${g.s.time}` };
    g.save();
    ersterKampf(g, () => kaempfe(c, after, lohn));
  };
  const ICH = HAELFTE === 2 ? "Rot" : "Grün", DU = HAELFTE === 2 ? "Grün" : "Rot";
  const gaben = () => ({ leben: lebenMax(g.s) - KAMPF.keeperHp, sammlung: gabe(g.s, "sammlung") + mut, stock: gabe(g.s, "stock"), flucht: gabe(g.s, "flucht") > 0 });
  /** Co-op: the other keeper stands before the boss already. What the win brings (the page, the arrival) comes to them. */
  const dazukommen = (r: Runde) => {
    if (fighting) return;
    fighting = true;
    if (merkt) g.s.kampf = { art: "ziel", ort: ort(), saat: `${g.s.seed}:${g.s.time}` };
    fuehre(dazu(r, ICH, keeperHp, gaben()), r, (done) => { if (done.outcome === "fled") scene!.pushBack(1); });
  };
  const kaempfe = (c: Creature, after: (done: Fight) => void, lohn?: () => string[]) => {
    const s = g.s;
    const f = startFight(s.world, c.ring, c, keeperHp, (merkt && s.kampf?.saat) || `${s.seed}:${s.time}`, gaben());
    if (HAELFTE && boss) runde = neueRunde(f, ICH);
    fuehre(f, runde, after, lohn);
  };
  /** Co-op: the other keeper is still out on the path and not in this fight, so losing it does not end the journey. */
  const draussen = (r: Runde | null) => (r?.dabei.length ?? 0) < 2 && partner()?.szene()?.mode === "pfad";
  /** Opens the fight window and books what comes of it. In a fight for two, both windows do this for their own keeper. */
  const fuehre = (f: Fight, r: Runde | null, after: (done: Fight) => void, lohn?: () => string[]) => {
    const s = g.s, fuehrt = !r || r.dabei[0] === f;
    mut = 0;
    const potions = s.potions.map((p) => toCombatPotion(s, p));
    // Co-op: what the other keeper brews (or gives away) during the fight is there from the next turn on
    nachschub = () => {
      for (const p of s.potions) if (!potions.some((x) => x.id === p.id)) { potions.push(toCombatPotion(s, p)); g.toast(`Neu in deiner Tasche: ${p.name}.`, "win"); }
      for (let i = potions.length - 1; i >= 0; i--) if (!s.potions.some((p) => p.id === potions[i]!.id)) potions.splice(i, 1);
    };
    let booked = false;
    let blatt: ReturnType<typeof kampfBlatt> = null;
    // Everything the fight changed is booked and saved while its result still shows: a reload there forgets no wound and no page
    const book = (done: Fight) => {
      if (booked) return [];
      booked = true;
      if (merkt) delete s.kampf;
      nachschub = null;
      const zeilen = r ? (r.ertrag ??= afterFight(s, vereint(r), draussen(r))) : [...afterFight(s, done, draussen(null)), ...(done.outcome === "won" ? lohn?.() ?? [] : [])];
      if (done.outcome === "won" && fuehrt) blatt = kampfBlatt(s);
      keeperHp = Math.max(1, done.keeper.hp);
      zeigeLeben();
      g.save();
      return zeilen;
    };
    runFightUi(f, potions, (done) => {
      fighting = false;
      if (fuehrt) runde = null;
      book(done);
      after(done);
      if (done.outcome === "won" && fuehrt) blattGefunden(g, blatt, "Wo das Wesen stand, liegt ein Blatt im Matsch, als hätte es das bei sich getragen.");
      if (done.outcome === "lost") {
        aufbruch();
        zumTor();
        g.leben = undefined;
        g.where = "dorf";
        if (s.journey && draussen(null)) {
          g.toast(`${DU} ist noch draußen. Durchs Tor kannst du nachkommen.`, "info");
          partner()!.g.toast(`${ICH} ist gefallen und liegt am Tor. Der Weg gehört jetzt dir allein.`, "danger");
        } else if (s.journey) endJourney(s); // both fell, each in a fight of their own
      }
      app.renderHud();
      app.render();
      g.save();
    }, book, r ?? undefined);
  };

  const onFogStep = (tile: { x: number; y: number }, n: 1 | 2) => {
    const s = g.s, j = s.journey;
    if (fighting || !j) return;
    // Creatures are as strong as what you can brew: never above the ring you have opened. Tonight shapes them.
    // On the path to the Nebelgrenze they carry the fog axis, veiled until the Nebelkompass (docs/KAMPF.md).
    const ring = j.requestId === GRENZE_ID ? 4 : Math.min(j.ring, s.ring);
    const c = spawnCreature(s.world, ring, `${j.requestId}:${tile.x},${tile.y}`, conditions(s), { leben: wesenLeben(s), kompass: nebelOf(s).grenze === "kompass", erster: ersterKampfOffen(s) });
    fight(c, { art: "nebel", x: tile.x, y: tile.y, ort: ort() }, (done) => {
      if (done.outcome === "won") scene!.clearFog(tile);
      if (done.outcome !== "lost") { scene!.pushBack(n); scene!.pfad?.nachKampf(tile, done.outcome === "won"); }
    });
  };
  /** The game was closed in the middle of a fight: it starts again where it began, once nothing lies over the world. */
  const kampfWeiter = () => {
    const s = g.s, k = s.kampf;
    if (!k) return;
    if (!s.journey || scene!.mode !== "pfad") { delete s.kampf; return; }
    scene!.stelle(k.ort);
    fighting = true;
    const los = () => {
      if (g.s !== s) { fighting = false; return; }
      if (g.halte > 0 || g.paused) { setTimeout(los, 100); return; }
      fighting = false;
      if (k.art === "nebel") onFogStep(k, 1);
      else {
        const sp = scene!.karte.spots.find((x) => (k.art === "ziel" ? x.kind === "ziel" : x.kind === "begegnung" && x.art === k.slot.art && x.index === k.slot.index));
        if (sp && k.art === "ziel") onSpot(sp);
        else if (sp && k.art === "begegnung") wegKampf(k.folge, k.key, k.slot, sp);
      }
      if (!fighting) delete s.kampf; // nothing left to fight there
    };
    los();
  };
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: el,
    backgroundColor: "#121614",
    pixelArt: true,
    scale: { mode: Phaser.Scale.RESIZE, width: el.clientWidth || 800, height: el.clientHeight || 600 },
    scene: [],
  });
  game.scene.add("welt", WeltSzene, true, {
    g, app,
    hooks: {
      onSpot, onFogStep,
      // In co-op the pages are counted together: only the one who has a page open stands still
      blocking: () => fighting || (g.halte > 0 && (!HAELFTE || !!document.querySelector(".seite"))),
    },
  });
  game.events.once("ready", () => {
    scene = game.scene.getScene("welt") as WeltSzene;
    // A save made out on the path goes on there (from its start), not in the village with a journey nobody walks
    // (in co-op the left keeper takes it up; the right one starts in the village and may follow through the gate)
    scene.events.once(Phaser.Scenes.Events.CREATE, () => { if (g.s.journey && !g.s.lost && HAELFTE !== 2) { resume(); kampfWeiter(); } });
    if (import.meta.env.DEV) (window as unknown as { szene: WeltSzene }).szene = scene; // Playwright checks
    // Dev only: ?pfadvorschau=<ring> shows a fog path right away, ?wetter=rain|storm|frost|mist sets today's weather, to look at the art (npm run dev)
    const vorschau = import.meta.env.DEV ? new URLSearchParams(location.search).get("pfadvorschau") : null;
    const wetter = import.meta.env.DEV ? new URLSearchParams(location.search).get("wetter") : null;
    if (wetter) g.s.weather = wetter as typeof g.s.weather;
    if (vorschau !== null) setTimeout(() => scene!.showPfad(`${g.s.seed}:vorschau`, Number(vorschau) || 1, "witness", "bog"), 200);
  });
  g.aufPfad = () => sceneNow()?.mode === "pfad";
  /** The scene once Phaser has created it (null for the first frames after start). */
  const sceneNow = () => (scene ??= (game.scene.getScene("welt") as WeltSzene | null) ?? null) as WeltSzene;

  return {
    startJourney(id) {
      sceneNow();
      const r = startJourney(g.s, g.c, id);
      g.toast(r.text, r.ok ? "fog" : "info");
      if (r.ok) { aufbruch(); resume(); g.save(); }
    },
    reset() { sceneNow(); aufbruch(); scene!.showDorf(); },
    blocking: () => fighting,
    setMove(dx, dy) { const sc = sceneNow(); if (sc?.players.length) sc.virtual = { dx, dy }; },
    szene: () => sceneNow(),
    heim: () => { if (scene?.mode === "pfad" && !fighting) goHome(); },
    nachschub: () => nachschub?.(),
    amBoss: () => boss,
    bossRunde: () => runde,
    useNearby() { const sc = sceneNow(); if (sc?.players.length) sc.useNearby(1); },
  };
}
