// Eingabegrenze der vier Gäste. Nur die Bedienung kennt den Spielstand.
// Ergebnisse sind Momentaufnahmen, nie veränderliche Verweise auf den Lauf.
import { wesenLeben } from "../../src/game/umstand.ts";
import type { GameContent } from "../../src/game/content.ts";
import type { Heat, Process, Step } from "../../src/magic/types.ts";
import { TUNING } from "../../src/magic/grammar/invariants.ts";
import { HIDDEN_TAGS, LAW_TAGS } from "../../src/magic/grammar/tags.ts";
import { VESSELS } from "../../src/magic/grammar/vessels.ts";
import { stream } from "../../src/magic/rng.ts";
import { KAMPF, QTE } from "../../src/combat/werte.ts";
import { canAct, endRound, enemyPlan, enemyResolve, intentOf, judgeDefense, judgeTiming, makeZone, playerAct,
  potionAction, spawnBoss, spawnCreature, startFight, type Action, type Attack, type Creature, type Fight } from "../../src/combat/fight.ts";
import { dayFraction, moonOf, SECONDS_PER_MINUTE } from "../../src/game/clock.ts";
import { pruefeSchritte, zeichenNicht, zettelAktiv } from "../../src/game/einstieg.ts";
import { pruefeMeister } from "../../src/game/meisterschritte.ts";
import { nachtVorschau } from "../../src/game/leitfaden.ts";
import { ideasFrom } from "../../src/game/knowledge.ts";
import { schreibeGesetz } from "../../src/game/entdeckung.ts";
import { bannErkannt, bannen, blockiert, frontFor, kompassWert, lampGrund, lampenNoetig, lampenRing, merkmaleFuer, merkmalSehen, nebelOf,
  vertreiben, zungenHinweis } from "../../src/game/nebel.ts";
import { AUSBAU, hatAusbau, kaufeAusbau, priceOf } from "../../src/game/ausbau.ts";
import { have, processMaterial } from "../../src/game/verarbeiten.ts";
import { noteRecipe } from "../../src/game/rezepte.ts";
import { begegnung, besuch, gruss, nachtRuf, nachtZeichen, pruefeFaeden, reden, themen, verlustStimme } from "../../src/game/gespraech.ts";
import { grenzBlatt, kampfBlatt, laternenBlatt, traumDerNacht, werkstattBlatt, zielBlatt } from "../../src/game/geschichte.ts";
import { afterFight, arrive, bossAt, endJourney, find, startGrenze, startJourney } from "../../src/game/journey.ts";
import { WEGE } from "../../src/game/wege-werte.ts";
import { begegnungAn, beuteNehmen, gabe, lebenMax, preisText, waehle, wegOf, type Slot } from "../../src/game/wege.ts";
import * as R from "../../src/game/run.ts";
import { dazu, durch, handle, neueRunde, vereint } from "../../src/combat/zuzweit.ts";
import { besucheOrt, etikett, spaeteSicht, zufallFuerOrte } from "./sicht-spaet.ts";
import type { Fall } from "./typen.ts";

export type Mischung = { steps: Step[]; vessel: string; heat: Heat; probe?: boolean };
export type Sicht = ReturnType<typeof sicht>;

export type Reise = { umweg: boolean; patzer: number; /** Folgt dem Wegweiser zu einem Ort im Nebel. */ ort?: boolean; kaempft?: boolean; forscht?: boolean };

export function sicht(s: R.RunState, c: GameContent, fall: Fall = {}) {
  const nebel = nebelOf(s);
  const ende = () => s.lost || nebel.erinnert;
  const minuten = () => (1 - dayFraction(s.time)) * 1440;
  const tick = () => {
    if (ende()) return;
    besuch(s, c);
    nachtZeichen(s, c);
    verlustStimme(s, c);
    nachtRuf(s, c);
    pruefeFaeden(s, c);
    pruefeSchritte(s);
    pruefeMeister(s);
  };
  const gehen = (n: number) => {
    R.advance(s, n * SECONDS_PER_MINUTE, c);
    tick();
  };
  const kanal = () => s.world.axes.flatMap(a => !a.hidden && a.channel && a.wakesAtRing <= s.ring ? [a.channel] : []);
  const bestand = () => s.potions.map(p => {
    const bekannt = p.effect && s.knownEffects.includes(p.effect);
    return {
      id: p.id, form: p.form, zeichen: p.sign,
      wirkung: bekannt ? p.effect : null, staerke: bekannt ? p.potency : null,
      ...etikett(s, p),
      ausgeschlossen: !bekannt && p.effect ? [...zeichenNicht(s, p.effect)] : [],
      rezept: { steps: p.exp.steps.map(x => ({ ...x })), vessel: p.exp.vessel, heat: p.exp.heat },
    };
  });

  // Das Pfahlbild entspricht Books.lampChoices. Ausschließlich echte Flaschen
  // im Gepäck und eigene Gestelle. Keine frei wählbare Zeit oder Testmischung.
  function pfahl() {
    const ring = lampenRing(s), heute = R.conditions(s);
    const morgen = { ...heute, weather: R.wetterMorgen(s), moon: moonOf(R.day(s) + 1) };
    const tabelle = s.potions.map(p => {
      const bestes = s.vessels.map(frame => {
        const grund = lampGrund(s, ring, p, frame, heute);
        const rang = !grund ? 0 : grund.startsWith("Das ist kein Bann") ? 3 : grund.startsWith("In diesem Gestell") ? 2 : 1;
        return { frame, rang, grund };
      }).sort((a, b) => a.rang - b.rang || Number(b.frame === p.exp.vessel) - Number(a.frame === p.exp.vessel))[0]!;
      const { frame, rang, grund } = bestes;
      return { p, frame, rang, grund, morgen: !grund && !lampGrund(s, ring, p, frame, morgen) };
    }).sort((a, b) => a.rang - b.rang || a.p.id - b.p.id);
    bannErkannt(s, tabelle.filter(x => x.rang <= 1).map(x => x.p));
    return tabelle.map(({ p, frame, grund, morgen }) => ({ id: p.id, frame, grund, morgen }));
  }

  // Die Spieloberfläche verbindet die öffentlichen Reiseregeln und den
  // Kampf (src/world/index.ts). Der Gast wählt Umweg und Takt. Der Adapter
  // drückt Tasten zu einer geschätzten Zeit, er setzt keine Schadenswerte.
  let nummer = 0;
  function reisen(id: number, { umweg, patzer, ort, kaempft = false, forscht = false }: Reise) {
    const grenze = id === -1;
    const start = grenze ? startGrenze(s) : startJourney(s, c, id);
    if (!start.ok || !s.journey) return null;
    const ring = grenze ? 4 : Math.min(s.journey.ring, s.ring);
    const opts = { leben: wesenLeben(s), kompass: nebel.grenze === "kompass" };
    const kaempfe: string[] = [];
    let leben = lebenMax(s), mut = 0;
    let orte = "";
    function kampf(gegner: Creature) {
      // Wie in src/world/index.ts: Mantel, Hemd und Bett zählen zur Obergrenze
      const gaben = { leben: lebenMax(s) - KAMPF.keeperHp, sammlung: gabe(s, "sammlung") + mut, stock: gabe(s, "stock"), flucht: gabe(s, "flucht") > 0 };
      const f = startFight(s.world, gegner.ring, gegner, leben, s.seed + ":" + s.time, gaben);
      mut = 0;
      const zufall = stream(s.seed, "labor-takt-" + (++nummer));
      const traenke = bestand();
      const fehler = (breite: number) => (zufall.next() + zufall.next() - 1) * breite * (zufall.chance(patzer) ? 2.7 : 1);
      // Beide wählen aus derselben Tasche
      const zugVon = (f: Fight, vergeben: readonly number[] = []): Action => {
        const zone = makeZone(zufall.next);
        const grade = judgeTiming(Math.min(1, Math.max(0, zone.center + fehler(154) / QTE.dur)), zone);
        const ansage = intentOf(f)?.behaviour;
        const mittel = traenke.filter(p => !f.spent.includes(p.id) && !vergeben.includes(p.id));
        const trank = mittel.find(p => p.form === "tincture" && p.wirkung === "mend" && f.keeper.hp < f.keeper.hpMax / 2)
          ?? (ansage !== "spiegeln" && ansage !== "haut" && ansage !== "schwinden"
            ? mittel.find(p => ["powder", "smoke", "salve"].includes(p.form) && p.wirkung !== "mend" && !!p.zeichen) : null);
        let zug: Action = { kind: "strike", grade };
        if (trank && !zufall.chance(patzer)) {
          const potion = R.toCombatPotion(s, s.potions.find(x => x.id === trank.id)!);
          const aktion: Action = potionAction(potion.form) === "use" ? { kind: "use", potion } : { kind: "throw", potion, grade };
          if (!canAct(f, aktion)) zug = aktion;
        }
        return f.round > 35 ? { kind: "flee" } : zug;
      };
      const wehre = (f: Fight, a: Attack) => {
        const taste = a.unparryable || f.keeper.hp < 8 || zufall.chance(0.35) ? "dodge" : "parry";
        const offset = fehler(154 * Math.sqrt(600 / a.lead));
        enemyResolve(f, a, judgeDefense(offset < -KAMPF.earlyLimit ? null : taste, offset));
      };
      if (fall.zuzweit && gegner.boss) {
        // Die zweite Person kommt mit an und kämpft genauso gut. Regeln: src/combat/zuzweit.ts
        const r = neueRunde(f, "Grün");
        dazu(r, "Rot", lebenMax(s), { ...gaben, sammlung: gabe(s, "sammlung") });
        while (!f.outcome) {
          const vergeben: number[] = [];
          for (const x of [...r.dabei]) if (x.keeper.hp > 0 && !f.outcome) {
            const zug: Action = x.mit && x.mit.keeper.hp <= 0 ? { kind: "helfen" } : zugVon(x, vergeben);
            if ("potion" in zug) vergeben.push(zug.potion.id);
            handle(r, x, zug);
          }
          const n = Math.max(0, ...r.dabei.map(x => r.plan.get(x)?.length ?? 0));
          for (let i = 0; i < n; i++) for (const x of r.dabei) { const a = r.plan.get(x)?.[i]; if (a && x.keeper.hp > 0) wehre(x, a); }
          for (const x of [...r.dabei]) durch(r, x);
        }
        afterFight(s, vereint(r));
      } else {
        while (!f.outcome) {
          playerAct(f, zugVon(f));
          for (const a of enemyPlan(f)) wehre(f, a);
          endRound(f);
        }
        afterFight(s, f);
      }
      if (f.outcome === "won") kampfBlatt(s);
      kaempfe.push(gegner.name + " " + (f.outcome === "won" ? "besiegt" : f.outcome === "lost" ? "verloren" : "geflohen") + " in " + f.round + " Runden");
      leben = Math.max(1, f.keeper.hp);
      return f.outcome === "won";
    }
    // Wie auf der Begegnungsseite: Der letzte Knopf lässt einen
    // gefahrlos weitergehen. Auf einem Umweg die erste bezahlbare Wahl.
    function begegne(slot: Slot) {
      const b = begegnungAn(s, slot);
      if (!b) return true;
      const i = umweg ? b.wahl.findIndex(x => preisText(s, x.braucht).geht) : b.wahl.length - 1;
      const e = waehle(s, c, slot, i, () => bossAt(s) === null ? null : "Ein Wächter steht am Ziel.");
      if (!e) return true;
      leben = Math.max(Math.min(leben, WEGE.lebenMin), Math.min(lebenMax(s), leben + e.leben));
      mut += e.sammlung;
      if (!e.kampf) return true;
      if (!kampf(spawnCreature(s.world, ring, "begegnung:" + e.key, R.conditions(s), opts))) return false;
      beuteNehmen(s, e.kampf, e.key);
      return true;
    }
    const pfad = wegOf(s)!;
    const aussen = s.journey.ring;
    const unsicher = ["horchen", "schwaden"].includes(pfad.lage);
    gehen(unsicher ? 45 : 35);
    find(s, 0);
    for (const m of merkmaleFuer(s.seed + ":" + (grenze ? "grenze" : id), aussen)) merkmalSehen(s, aussen, m.index);
    const tritt = stream(s.seed, "labor-pfad-" + s.journey.weg);
    let weiter = !unsicher || !tritt.chance(patzer) || kampf(spawnCreature(s.world, ring, id + ":stolpern", R.conditions(s), opts));
    for (const index of pfad.weg.keys()) weiter &&= begegne({ art: "w", index });
    if (umweg) {
      gehen(15);
      for (const index of pfad.nischen.keys()) weiter &&= begegne({ art: "n", index });
    }
    if (weiter && ort) {
      const b = besucheOrt(s, c, { patzer, kaempft, forscht, wund: leben < lebenMax(s) * 0.6 }, zufallFuerOrte(s), gehen);
      if (b) {
        leben = b.heil ? lebenMax(s) : Math.max(Math.min(leben, WEGE.lebenMin), Math.min(lebenMax(s), leben + b.leben));
        mut += b.mut;
        orte = b.ort + (b.geloest ? " gelöst" : "");
      }
    }
    const r = weiter ? bossAt(s) : null;
    const boss = r === null ? null : spawnBoss(s.world, r, R.conditions(s), opts);
    const ziel = weiter && (!boss || kampf(boss));
    const text = ziel ? arrive(s, c) : "";
    if (ziel && s.journey) {
      if (grenze) grenzBlatt(s);
      else zielBlatt(s, c, s.journey.destination);
    }
    if (ziel && pfad.lage === "folgt" && tritt.chance(patzer)) {
      kampf(spawnCreature(s.world, ring, id + ":verfolgt", R.conditions(s), { leben: wesenLeben(s), kompass: nebel.grenze === "kompass" }));
    }
    endJourney(s);
    gehen(35);
    return { kaempfe, ziel, text, orte };
  }

  const eingetragen = new Set<number>();
  const grund = {
    get tag() { return R.day(s); },
    get phase() { return R.phase(s); },
    get rest() { return minuten(); },
    get ende() { return ende(); },
    get nebel() { return s.fog; },
    get muenzen() { return s.coins; },
    get ring() { return s.ring; },
    get grenze() { return nebel.grenze; },
    get zettel() { return structuredClone(zettelAktiv(s)); },
    get gefaesse() { return [...s.vessels]; },
    get flaschen() { return bestand(); },
    get vorrat() { return { ...s.stock }; },
    get quellen() { return { ...s.sources }; },
    get pflanzen() { return R.seedsForSale(s).map(m => m.id); },
    get beete() { return s.beds.map(b => b.material); },
    get ziel() { return lampenNoetig(lampenRing(s), s); },
    get lichter() {
      return s.lamps.filter(l => l.ring === lampenRing(s)).map(l => ({ naechte: l.nightsLeft, hielt: l.lastNight }));
    },
    get kompass() {
      if (nebel.grenze !== "kompass") return null;
      const front = frontFor(s, 4);
      return front[s.world.fog.axis] ?? 0; // am Pfahl in Kompassworten mit Zahl
    },
    get zungen() { return nebel.zungen.map(z => ({ id: z.id, ort: z.ort, hinweis: zungenHinweis(z.effect), staerke: z.potency })); },
    get ausbau() {
      return AUSBAU.filter(x => !hatAusbau(s, x.id) && x.fromRing <= s.ring)
        .map(x => ({ id: x.id, preis: priceOf(x.id) }));
    },
    get instrumente() { return kanal().filter(k => !s.instruments.includes(k)).map(k => ({ id: k, preis: R.INSTRUMENT_FOR[k].price })); },
    get angebot() { return VESSELS.filter(v => s.world.vessels.includes(v.id) && v.ring <= s.ring && R.vesselKauf(s, v.id))
      .map(v => ({ id: v.id, preis: v.price })); },
    get leute() { return s.villagers.filter(v => !v.lost).map(v => v.id); },
    get ruf() { return s.ruf?.villager; },
    get bitten() {
      // „Helfen könnte“ verrät die Wirkungsnamen und Mindeststärke.
      // Weder verborgene Bedingungen noch die Zuordnung Zeichen → Wirkung.
      return s.requests.filter(r => r.status === "open").map(ar => {
        const q = R.requestOf(c, ar)!;
        return { id: ar.id, wer: R.villagerOf(c, ar.villager)?.name, frist: ar.deadline, zeilen: [...ar.lines],
          weg: !ar.journeyDone && q.journey?.nameTo, hilft: [...q.needs.anyOf] as string[], mindestens: q.needs.minPotency };
      }).sort((a, b) => (a.frist ?? Infinity) - (b.frist ?? Infinity));
    },
    name: (id: string) => id in s.stock || id in s.sources ? R.matName(s, id) : id,
    vorschau: () => nachtVorschau(s).delta,
    pfahl, reisen,
    sammeln: (id: string) => R.gather(s, id),
    ernten: (i: number) => R.harvest(s, i),
    saeen: (i: number, id: string) => R.plant(s, i, id),
    saat: (id: string) => R.buySeed(s, id),
    kaufen: (id: string) => s.world.vessels.includes(id) && R.buyVessel(s, id),
    ausbauen: (id: typeof AUSBAU[number]["id"]) => !blockiert(s, "kraemer") && kaufeAusbau(s, id),
    messen: (id: ReturnType<typeof kanal>[number]) => kanal().includes(id) && R.buyInstrument(s, id),
    verkaufen: (ids: number[]) => R.sellPotions(s, ids),
    fragen: (id: number) => {
      const ar = s.requests.find(x => x.id === id && x.status === "open");
      return ar && R.askState(s, c, ar) === "new" && R.askMore(s, c, ar).ok;
    },
    reden(id: string) {
      gruss(s, c, id);
      begegnung(s, c, id, true);
      const offen = themen(s, c, id).filter(t => t.offen).map(t => t.id);
      if (offen.includes("befinden")) reden(s, c, id, "befinden");
      const thema = offen.find(x => /^(wecken|hilfe:|folge:|gesehen:|blatt)/.test(x)) ?? "tratsch";
      if (offen.includes(thema)) reden(s, c, id, thema);
      gehen(8);
    },
    liefern: (id: number, flasche: number) => R.deliver(s, c, id, flasche),
    vertreiben: (id: number, flasche: number) => vertreiben(s, id, flasche).ok,
    bann: (ort: string, flasche: number) => bannen(s, ort, flasche).ok,
    merken: (id: number) => noteRecipe(s, id).ok,
    anzuenden(id: number) {
      const wahl = pfahl().find(x => x.id === id);
      if (!wahl) return false;
      const ok = R.lightLamp(s, id, wahl.frame).ok;
      if (ok) laternenBlatt(s);
      tick();
      return ok;
    },
    haben: (m: string, p: Process) => have(s, m, p),
    verarbeiten: (m: string, p: Exclude<Process, "none">, n: number) => processMaterial(s, m, p, n).ok,
    brauen(m: Mischung) {
      if (m.steps.length > TUNING.maxSteps[s.ring]! || (s.ring === 0 && m.heat !== "none")
        || m.steps.some(st => ![1, 2, 3].includes(st.dose))) return null;
      werkstattBlatt(s);
      const r = R.doBrew(s, structuredClone(m));
      if (!r.ok) return null;
      tick();
      return { id: r.fact.id, flasche: r.potion?.id, befund: structuredClone(r.fact.obs), kompass: kompassWert(s, r.fact.exp) };
    },
    vergleichen(a: number, b: number) {
      const x = s.facts.find(f => f.id === a), y = s.facts.find(f => f.id === b);
      if (!x || !y) return;
      const ideen = ideasFrom(x, y, s.theories, t => R.theoryStatus(s, { ...t, id: -1 }).status !== "widerlegt",
        id => (s.world.materials.find(m => m.id === id)?.tags ?? []).filter(t => LAW_TAGS.includes(t) && !HIDDEN_TAGS.includes(t)));
      for (const i of ideen) R.addTheory(s, i);
      return ideen.length;
    },
    beweisen() {
      return s.theories.flatMap(t => {
        if (eingetragen.has(t.id) || R.theoryStatus(s, t).status !== "bewiesen") return [];
        eingetragen.add(t.id);
        const eintrag = schreibeGesetz(s, t);
        return eintrag.ok ? [eintrag.text] : [];
      });
    },
    warten(stunden: readonly string[]) {
      const heute = R.day(s);
      while (R.day(s) === heute && !ende() && !stunden.includes(R.phase(s))) gehen(Math.min(12, minuten() + .01));
    },
    schlafen() {
      const heute = R.day(s);
      while (R.day(s) === heute && !ende()) gehen(Math.min(30, minuten() + 0.01));
      if (!ende()) traumDerNacht(s, heute);
    },
  };
  // Kein Objekt-Spread: Das würde die Anzeigen einmal ablesen und dann einfrieren.
  const spaet = spaeteSicht(s, c, gehen);
  return Object.defineProperties(grund, Object.getOwnPropertyDescriptors(spaet)) as typeof grund & typeof spaet;
}
