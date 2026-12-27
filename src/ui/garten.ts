// Screens of the garden and of the growing workshop: a bed, the compost heap, the drying rack with the fog blossoms, the
// apprentices' desk, the Krämer's order, the upgrades, and the Handgriffe in the Lehrbuch. Rules: src/game/garten.ts,
// ausbau.ts, handgriffe.ts.
import { AUSBAU, RANG, angeboten, hatAusbau, kaufeAusbau, naechsterRang, priceOf, rang, type AusbauDef, type AusbauOrt } from "../game/ausbau.ts";
import { BALANCE } from "../game/balance.ts";
import {
  BODEN_NAME, KNOSPE_TEXT, LEHRLING, blueteText, bluehHinweis, bodenFehlt, bodenStufe, durstig, erdeEinarbeiten, ernte, ertragVon, gartenOf, giesse, knospe,
  BLUETEN_JE, BLUETE_ART, bluetenVon, bluetenZahl, kompostiere, lehrlingAufgabe, liefereBestellung, nass, pflanzen, reif, tageBisReif, wuchsStufe,
} from "../game/garten.ts";
import { HANDGRIFFE, gesamt, ladeWerk, zielVon } from "../game/handgriffe.ts";
import { blockiert } from "../game/nebel.ts";
import { day, matName, plant, type Bed, type RunState } from "../game/run.ts";
import { bluetenBild } from "../world/bluete.ts";
import { button, card, ding, empty, h, kaufKnopf, heading, meter, row } from "./dom.ts";
import { art, letzthofKey } from "./icons.ts";
import { nebelOrtTeile } from "./nebel-ort.ts";
import type { View } from "./views.ts";
import "./garten.css";

/** A seed's picture: its own seed drawing (Codex order 01: samen_<id>) where there is one, else the plant itself. */
export const samenBild = (id: string) => art(letzthofKey("samen:" + id) ? "samen:" + id : "mat:" + id, "sprout");
const basis = `${import.meta.env.BASE_URL}art/`;
/** An upgrade's picture: the same drawing that will stand in the world. */
function bauBild(a: AusbauDef): HTMLElement {
  const [wo, f] = a.bild.split(":") as [string, string];
  const img = document.createElement("img");
  img.src = `${basis}${wo === "dorf" ? "kacheln/dorf" : "stationen"}/${f}.png`; img.alt = ""; img.draggable = false;
  return h("span", "bau-bild", img);
}

// ---------- A bed ----------

export function beetSeite(v: View, i: number): HTMLElement {
  const s = v.g.s, b = s.beds[i];
  if (!b) return h("section", "stores", heading("Beet"), empty("Hier ist kein Beet."));
  const name = i < 3 ? `Beet ${i + 1}` : ["Beet am Brunnen", "Beet am Krämerstand", "Beet am Hang"][i - 3]!;
  const n = nebelOrtTeile(v, `beet:${i}`), zu = !!blockiert(s, `beet:${i}`);
  return h("section", "stores garten-seite", heading(name), n.oben, beetBild(s, b), b.material ? wachsend(v, i, b, zu) : leer(v, i, zu), erde(v, i, b, zu), n.unten);
}

function wachsend(v: View, i: number, b: Bed, zu: boolean) {
  const s = v.g.s, m = b.material!, left = tageBisReif(s, b)!, e = ertragVon(s, b), guss = Math.min(BALANCE.garten.guesse, b.guss ?? 0);
  const tropfen = h("span", "tropfen", ...Array.from({ length: BALANCE.garten.guesse }, (_, k) => h("i", k < guss ? "voll" : "")));
  tropfen.setAttribute("role", "img"); tropfen.setAttribute("aria-label", `${guss} von ${BALANCE.garten.guesse} Mal gegossen`);
  const node = card(h("div", "item-head", art("mat:" + m, "sprout"), h("strong", "", matName(s, m)), h("span", left ? "dim" : "success", left ? `noch ${left} ${left === 1 ? "Tag" : "Tage"}` : "Reif")));
  if (left) {
    const durst = durstig(s), alle = hatAusbau(s, "regentonne") && durst.length > 1;
    node.append(h("p", "small", tropfen, guss >= BALANCE.garten.guesse ? ` Genug gegossen: +${BALANCE.garten.gussPlus} bei der Ernte.` : nass(s, b) ? " Für heute ist die Erde nass." : ` ${BALANCE.garten.guesse} Mal gegossen, bis sie reif ist, bringt +${BALANCE.garten.gussPlus}.`),
      button(alle ? `Alle Beete gießen (${durst.length})` : "Gießen", () => { const k = giesse(s, i); v.changed(k > 1 ? `${k} Beete gegossen.` : k ? "Gegossen." : "Das braucht jetzt kein Wasser.", "info"); }, { disabled: zu || !durst.includes(i), key: "guss-" + i }));
  } else {
    const kn = knospe(s, m), hin = bluehHinweis(s, m);
    const satz = kn === "gezogen" || kn === "offen" ? null : hin.stunde ? `Du weißt: Sie öffnet sich ${[hin.stunde, hin.rest].filter(Boolean).join(", ")}${hin.ganz ? "" : ", und noch etwas muss stimmen"}.` : null;
    const ernten = (neu: boolean) => {
      const r = ernte(s, i);
      if (!r) { v.changed("Noch nicht reif."); return; }
      const wieder = neu && plant(s, i, r.material);
      const text = `${r.n}× ${matName(s, r.material)} geerntet${wieder ? " und eins neu gesät" : ""}.${r.stufe ? ` Das Beet hat jetzt ${BODEN_NAME[bodenStufe(b)]}.` : ""}`;
      v.changed(text, r.stufe ? "win" : "info");
      if (r.bluete) v.notify(`Nebelblüte: ${blueteText(r.material).name}${BLUETE_ART[bluetenVon(s, r.material) - 1]}! Sie hängt jetzt am Trockengestell in der Werkstatt.`, "win");
    };
    node.append(h("p", "small knospe " + (kn === "offen" ? "success" : "dim"), bluetenBild(m, kn === "offen" || kn === "gezogen"), h("span", "", KNOSPE_TEXT[kn] + (satz ? " " + satz : ""))),
 row(button(kn === "offen" ? "Ernten und die Blüte pflücken" : `Ernten (${e.n})`, () => ernten(false), { disabled: zu, cls: "primary", key: "harvest-" + i }),
      button("Ernten und neu säen", () => ernten(true), { disabled: zu, key: "harvest-neu-" + i, title: `Ein Korn ${matName(s, m)} kommt gleich wieder in die Erde` })));
  }
  if (e.teile.length > 1) node.append(h("p", "small dim", `Ernte: ${e.n} (${e.teile.map((x, k) => (k ? `+${x.n} ${x.text}` : `${x.n}`)).join(", ")})`));
  return node;
}

function leer(v: View, i: number, zu: boolean) {
  const s = v.g.s, plants = s.world.materials.filter((m) => m.plant && (s.stock[m.id] ?? 0) > 0);
  if (!plants.length) return card(empty("Das Beet liegt leer. Du trägst nichts bei dir, das sich säen lässt."));
  const wunsch = gartenOf(s).bestellung?.material;
  return h("div", "", h("h3", "", "Säen"), h("div", "saat-wahl", ...plants.map((m) => {
    const x = button("", () => { const ok = plant(s, i, m.id); v.changed(ok ? `${m.name} gesät.` : "Das lässt sich hier nicht säen.", ok ? "info" : "danger"); }, { disabled: zu, key: `plant-${i}-${m.id}`, cls: "saat" });
    const da = bluetenVon(s, m.id) > 0;
    x.append(samenBild(m.id), h("strong", "", m.name), h("span", "small dim", `×${s.stock[m.id]}`), ...(da ? [bluetenBild(m.id)] : []), ...(wunsch === m.id ? [h("span", "small success", "bestellt")] : []));
    return x;
  })));
}

const gross = (t: string) => t[0]!.toUpperCase() + t.slice(1);

function erde(v: View, i: number, b: Bed, zu: boolean) {
  const s = v.g.s, st = bodenStufe(b), fehlt = bodenFehlt(b), ab = BALANCE.garten.bodenAb, g = gartenOf(s), haben = b.boden ?? 0;
  const von = st ? ab[st - 1]! : 0, bis = ab[st] ?? von;
  return card(h("div", "item-head", h("strong", "", gross(BODEN_NAME[st]!)), h("span", "dim small", st ? `+${BALANCE.garten.bodenPlus[st - 1]} je Ernte` : "")),
    fehlt === null ? h("p", "small success", "Besser wird Erde nicht.") : meter(haben - von, bis - von, "erde", `Bis zu besserer Erde: ${haben - von} von ${bis - von}`),
    fehlt === null ? null : h("p", "small dim", `Noch ${fehlt} bis ${BODEN_NAME[st + 1]}. Jede Ernte zählt${hatAusbau(s, "kompost") ? ", und jeder Eimer vom Kompost." : "."}`),
    hatAusbau(s, "kompost") && fehlt !== null && g.erde > 0 ? button(`Dunkle Erde einarbeiten (${g.erde})`, () => { const vor = bodenStufe(b); if (erdeEinarbeiten(s, i)) v.changed(bodenStufe(b) > vor ? `Das Beet hat jetzt ${BODEN_NAME[bodenStufe(b)]}.` : "Eingearbeitet. Die Erde riecht nach Regen.", bodenStufe(b) > vor ? "win" : "info"); }, { disabled: zu, key: "erde-" + i }) : null);
}

/** The bed as a picture: soil (Codex order 05) with the plant at its stage (order 01, pfl_<material>_01..05), as the village draws it. */
function beetBild(s: RunState, b: Bed) {
  const box = h("div", `beet-bild boden-${bodenStufe(b)}${nass(s, b) ? " nass" : ""}`);
  box.style.backgroundImage = `url(${basis}kacheln/dorf/${b.material ? "beet_besaet" : "beet_gehackt"}.png)`;
  if (b.material) {
    const stufe = wuchsStufe(s, b), kn = stufe === 5 ? knospe(s, b.material) : null;
    for (let k = 0; k < 3; k++) {
      const img = document.createElement("img");
      img.src = `${basis}garten/pfl_${b.material}_0${stufe}.png`; img.alt = ""; img.className = "pflanze" + (stufe === 5 ? " reif" : "");
      img.onerror = () => img.remove();
      box.append(h("span", `pflanze-platz${kn ? " " + kn.replace(" ", "-") : ""}`, img, kn ? bluetenBild(b.material, kn === "offen" || kn === "gezogen") : null));
    }
  }
  return box;
}

// ---------- Compost ----------

export function kompostSeite(v: View): HTMLElement {
  const s = v.g.s, g = gartenOf(s), je = BALANCE.garten.kompostJeErde;
  const da = s.world.materials.filter((m) => (s.stock[m.id] ?? 0) > 0);
  const wirf = (id: string, n: number) => { if (kompostiere(s, id, n)) v.changed(`${n}× ${matName(s, id)} auf den Haufen geworfen.`, "info"); };
  return h("section", "stores", heading("Komposthaufen"),
    h("p", "", g.erde ? `${g.erde} Eimer dunkle Erde stehen bereit. Einarbeiten kannst du sie am Beet.` : "Noch keine dunkle Erde fertig."),
    h("p", "small dim", `Auf dem Haufen: ${g.haufen}. Aus je ${je} Dingen wird über Nacht ein Eimer Erde.`),
    h("h3", "", "Hinaufwerfen"), da.length ? h("div", "ding-liste", ...da.map((m) => { const n = s.stock[m.id]!, k = Math.min(n, je); return ding(art("mat:" + m.id, "flask"), m.name, `${n} da`,
      button(`${k}×`, () => wirf(m.id, k), { key: "k1-" + m.id }), button("bis auf 3", () => wirf(m.id, n - 3), { disabled: n <= 3, key: "k3-" + m.id, title: "Alles hinauf, drei bleiben dir" })); })) : empty("Du hast nichts übrig."));
}

// ---------- Fog blossoms ----------

export function bluetenSeite(v: View): HTMLElement {
  const s = v.g.s, g = gartenOf(s), alle = pflanzen(s), n = bluetenZahl(s), max = alle.length * BLUETEN_JE, je = BALANCE.garten.blueteNebelJe;
  const rest = n >= max ? null : Math.min(je - (n % je), max - n);
  return h("section", "stores", heading("Trockengestell"),
    h("p", "dim", "Jede Pflanze hat eine Stunde, in der sie anders blüht. Lass sie reif stehen und sieh zu verschiedenen Zeiten nach. Die zweite Blüte wartet auf ihren Mond, die dritte auf ihr Wetter. Eine Pflanze, die geblüht hat, trägt mehr" + (s.ring >= 1 ? ", und was du aus ihr braust, reift schneller." : ".")),
    h("p", "", h("strong", "", `${n} von ${max} Nebelblüten`), rest === null ? " · Alle. Der Nebel riecht sie bis an die Grenze." : ` · Noch ${rest}, dann weicht der Nebel um eine Stufe.`),
    h("div", "blueten-tafel", ...alle.map((m) => {
      const da = bluetenVon(s, m.id), b = blueteText(m.id), hin = bluehHinweis(s, m.id), ernten = g.geerntet[m.id] ?? 0;
      if (m.ring > s.ring) return h("article", "card bluete fremd", h("strong", "", "Unbekannt"), h("p", "small dim", `Wächst ab Ring ${m.ring}.`));
      const fehlt = BALANCE.garten.hinweisNach[0]! - ernten;
      const zeit = da >= BLUETEN_JE ? "Sie hat dir alles gezeigt."
        : hin.stunde ? `${da ? "Die nächste öffnet" : "Öffnet"} sich ${[hin.stunde, hin.rest].filter(Boolean).join(", ")}${hin.ganz ? "." : da === 1 ? ", aber nur bei einem bestimmten Mond." : ", aber nur bei einem bestimmten Wetter."}`
        : ernten ? `Noch ${fehlt === 1 ? "eine Ernte" : `${fehlt} Ernten`}, dann kennst du ihre Stunde.` : "Noch nie geerntet.";
      const reihe = h("div", "blueten-reihe", ...Array.from({ length: BLUETEN_JE }, (_, k) => { const x = bluetenBild(m.id, k < da); if (k >= da) x.classList.add("fehlt"); return x; }));
      return h("article", "card bluete" + (da ? " da" : ""), h("div", "item-head", art("mat:" + m.id, "sprout"), h("strong", "", m.name)), reihe, da ? h("p", "", b.name + ".") : null, da ? h("p", "small erzaehlt", b.text) : null, da && s.ring >= 1 ? h("p", "small success", vorgereift(da) >= BALANCE.kunst.reifAb[0]! ? "Fläschchen mit dieser Pflanze sind schon gereift, wenn du sie abfüllst." : "Fläschchen mit dieser Pflanze sind schon halb gereift, wenn du sie abfüllst.") : null, h("p", "small dim", zeit));
    })));
}

const vorgereift = (blueten: number) => Math.min(BALANCE.kunst.blueteReifeMax, blueten * BALANCE.kunst.blueteReife);

// ---------- Apprentices ----------

export function lehrlingSeite(v: View): HTMLElement {
  const s = v.g.s, was = lehrlingAufgabe(s);
  return h("section", "stores", heading("Lehrlingspult"), h("p", "dim", "Jeden Morgen sitzt jemand anderes hier, der Neugier halber oder weil es warm ist. Schreib hin, was zu tun ist."),
    h("div", "item-grid", ...LEHRLING.map((a) => { const x = card(h("strong", "", a.name), h("p", "small", a.text), button(a.id === was ? "✓ Steht da" : "Hinschreiben", () => { gartenOf(s).lehrling = a.id; v.changed(`Auf dem Pult steht jetzt: ${a.name}.`, "info"); }, { disabled: a.id === was, key: "lehrling-" + a.id })); if (a.id === was) x.classList.add("focus"); return x; })));
}

// ---------- At the Krämer's ----------

export function bestellungKarte(v: View): HTMLElement | null {
  const s = v.g.s, b = gartenOf(s).bestellung;
  if (!b) return null;
  const habe = s.stock[b.material] ?? 0, left = b.bis - day(s);
  const node = ding(art("mat:" + b.material, "sprout"), `${b.n}× ${matName(s, b.material)} für ${b.lohn} Münzen`,
    h("div", "", h("p", "erzaehlt", b.text), h("p", "small dim", `Du hast ${habe} von ${b.n}. ${left > 0 ? `Noch ${left} ${left === 1 ? "Tag" : "Tage"}.` : "Heute ist der letzte Tag."} Wer nicht liefert, verliert nichts.`)),
    button("Liefern", () => { const r = liefereBestellung(s); if (r) v.changed(`Der Krämer zählt nach und nickt: +${r.lohn} Münzen.`, "win"); }, { disabled: habe < b.n || !!blockiert(s, "kraemer"), cls: "primary", key: "bestellung" }));
  node.classList.add("bestellung");
  return h("div", "", h("h3", "", "Bestellung"), node);
}

export function ausbauTeil(v: View): (HTMLElement | null)[] {
  const s = v.g.s, habe = (s.ausbau ?? []).length, r = rang(s), ziel = naechsterRang(s);
  const karte = (a: AusbauDef) => {
    const preis = priceOf(a.id, s);
    return ding(bauBild(a), a.name, a.text, kaufKnopf(s.coins, preis, () => {
      const vor = rang(s);
      if (!kaufeAusbau(s, a.id)) return;
      v.changed(`${a.name}: ${wo(a)}`, "win");
      if (rang(s) > vor) v.notify(`Rang der Werkstatt: ${RANG[rang(s)]}. Der Nebel weicht ein Stück.`, "win");
    }, { wort: "Bauen", zu: !!blockiert(s, "kraemer"), key: "ausbau-" + a.id }));
  };
  const gruppe = (ort: AusbauOrt, titel: string) => {
    const list = AUSBAU.filter((a) => a.ort === ort && !hatAusbau(s, a.id) && angeboten(s, a));
    return list.length ? [h("h3", "", titel), h("div", "ding-liste bau-liste", ...list.map(karte))] : [];
  };
  const spaeter = AUSBAU.filter((a) => !hatAusbau(s, a.id) && !angeboten(s, a)).length;
  const stehen = AUSBAU.filter((a) => hatAusbau(s, a.id)).map((a) => a.name);
  return [h("p", "", h("strong", "", RANG[r]!), h("span", "small dim", ` · ${habe} von ${AUSBAU.length} gebaut. ${ziel === null ? "Mehr Werkstatt gibt es nicht." : `Noch ${ziel - habe} bis „${RANG[r + 1]}“, dann weicht der Nebel um eine Stufe.`}`)),
    ...gruppe("werkstatt", "In der Werkstatt"), ...gruppe("garten", "Im Garten"), ...gruppe("dorf", "Draußen"), stehen.length ? h("p", "small dim", `Steht schon: ${stehen.join(", ")}.`) : null, ...(spaeter ? [h("p", "small dim", `${spaeter} weitere kommen mit den Ringen oder bauen auf etwas auf.`)] : [])];
}
const wo = (a: AusbauDef) => (a.ort === "werkstatt" ? "steht jetzt in der Werkstatt." : a.ort === "garten" ? "der Garten ist gewachsen." : "steht jetzt draußen.");

// ---------- Handgriffe (Lehrbuch) ----------

export function handgriffeTeil(): HTMLElement[] {
  const w = ladeWerk(), n = w.kann.length;
  const list = [...HANDGRIFFE].sort((a, b) => Number(w.kann.includes(b.id)) - Number(w.kann.includes(a.id)) || Math.min(1, gesamt(w, b.zahl) / zielVon(b.id)) - Math.min(1, gesamt(w, a.zahl) / zielVon(a.id)));
  return [h("h3", "", `Handgriffe (${n} von ${HANDGRIFFE.length})`), h("p", "small dim", "Was du oft genug getan hast, vergisst du in keiner Welt. Gezählt wird über alle Welten."),
    h("div", "item-grid handgriffe", ...list.map((x) => {
      const da = w.kann.includes(x.id), z = Math.min(gesamt(w, x.zahl), zielVon(x.id));
      const k = card(h("div", "item-head", h("strong", "", x.name), h("span", "dim small", da ? "✓" : `${z} / ${zielVon(x.id)}`)), da ? h("p", "small erzaehlt", x.text) : meter(z, zielVon(x.id), "erde", `${x.was}: ${z} von ${zielVon(x.id)}`),
        h("p", "small dim", `${da ? "" : `${zielVon(x.id)} ${x.was}. `}${x.hilft}${!da && x.ab === "naechste" ? " Ab der nächsten Welt." : ""}`));
      if (da) k.classList.add("focus");
      return k;
    }))];
}

/** The end of a run, lost or won: what the hands keep, and what is close. A run is never for nothing. */
export function handgriffeEnde(): HTMLElement {
  const w = ladeWerk(), offen = HANDGRIFFE.filter((x) => !w.kann.includes(x.id)).map((x) => ({ x, z: gesamt(w, x.zahl), ziel: zielVon(x.id) }));
  offen.sort((a, b) => b.z / b.ziel - a.z / a.ziel);
  return h("section", "handgriffe-ende", h("h3", "", `Was deine Hände behalten (${w.kann.length} von ${HANDGRIFFE.length})`),
    w.kann.length ? h("p", "small", HANDGRIFFE.filter((x) => w.kann.includes(x.id)).map((x) => x.name).join(" · ")) : null,
    ...offen.slice(0, 3).map(({ x, z, ziel }) => h("div", "handgriff-nah", h("p", "small", `${x.name}: ${z} von ${ziel} ${x.was}`), meter(Math.min(z, ziel), ziel, "erde", `${x.name}: ${z} von ${ziel}`))));
}
