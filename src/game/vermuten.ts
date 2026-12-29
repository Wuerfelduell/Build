// What a careful keeper could suspect from two brews that differ in one thing only. Built from the two observations and
// the lone findings of the ingredient that was added, never from the world's laws, so a guess can be wrong; the notebook
// tests it like any other. Every kind of law has at least one comparison that brings it up (tests/ideen.test.ts).
import type { Channel, Experiment, Observation, Reading } from "../magic/index.ts";
import { gesetzform, type Slots } from "./gesetzformen.ts";
import { theoryKey, type Fact, type Theory, type TheoryIdea } from "./knowledge.ts";

export type Unterschied = "phase" | "vessel" | "heat" | "process" | "order" | "extra" | "dose" | "weather" | "moon" | "ring";

const sameSteps = (a: Fact, b: Fact, k: (st: Experiment["steps"][number]) => unknown) =>
  a.exp.steps.length === b.exp.steps.length && a.exp.steps.every((st, i) => JSON.stringify(k(st)) === JSON.stringify(k(b.exp.steps[i]!)));
const stepKey = (st: Experiment["steps"][number]) => `${st.material}|${st.dose}|${st.process}`;

/** The one thing two brews differ in, or null (nothing, or more than one thing: then nothing can be concluded). */
export function unterschied(a: Fact, b: Fact): Unterschied | null {
  if (a.exp.probe !== b.exp.probe) return null;
  const d: Unterschied[] = [];
  if (a.exp.cond.phase !== b.exp.cond.phase) d.push("phase");
  if (a.exp.vessel !== b.exp.vessel) d.push("vessel");
  if (a.exp.heat !== b.exp.heat) d.push("heat");
  if (!sameSteps(a, b, stepKey)) {
    const [s, l] = a.exp.steps.length <= b.exp.steps.length ? [a, b] : [b, a];
    const rest = l.exp.steps.map(stepKey);
    const all = s.exp.steps.map(stepKey).every((k) => { const i = rest.indexOf(k); if (i >= 0) rest.splice(i, 1); return i >= 0; });
    if (sameSteps(a, b, (st) => [st.material, st.dose])) d.push("process");
    else if (all && !rest.length) d.push("order");
    else if (all && rest.length === 1) d.push("extra");
    else if (sameSteps(a, b, (st) => [st.material, st.process]) && a.exp.steps.filter((st, i) => st.dose !== b.exp.steps[i]!.dose).length === 1) d.push("dose");
    else return null;
  }
  // The sky moves by itself, and so do the rings: they only count when nothing else was changed
  if (!d.length) {
    if (a.exp.cond.weather !== b.exp.cond.weather) d.push("weather");
    if (a.exp.cond.moon !== b.exp.cond.moon) d.push("moon");
    if (!d.length && a.ring !== undefined && b.ring !== undefined && a.ring !== b.ring) d.push("ring");
  }
  return d.length === 1 ? d[0]! : null;
}

/** What the notebook knows besides the two findings. All of it is on the page already. */
export type Kenntnis = {
  /** Visible traits of an ingredient that laws can hang on. */
  readonly merkmale?: (material: string) => readonly string[];
  /** What an ingredient showed when brewed raw and alone. */
  readonly allein?: (material: string) => readonly Reading[] | undefined;
  /** Laws in the codex that a time of day could switch on and off, with the senses they join. */
  readonly stundengesetze?: readonly { readonly id: string; readonly sinne: readonly Channel[] }[];
};

const laut = (r: Reading | undefined): r is Reading => !!r && !r.masked && r.bin > 0;
const signed = (r: Reading) => r.exact ?? r.bin * r.sign;
const zeichen = (n: number) => (n > 0 ? 1 : -1) as 1 | -1;
const NEBEL = "draußen bewegt sich der Nebel", FLUCH = "es riecht nach verbranntem Haar";
const HOECHSTENS = 5;

/**
 * Theories the comparison of two findings suggests, the likeliest first. Leaves out what is already pinned and what
 * keep() rejects (the notebook drops guesses the findings already refute).
 */
export function ideasFrom(a: Fact, b: Fact, pinned: readonly Theory[], keep: (t: TheoryIdea) => boolean = () => true, wissen: Kenntnis = {}): TheoryIdea[] {
  const d = unterschied(a, b);
  if (!d) return [];
  const { merkmale = () => [], allein = () => undefined, stundengesetze = [] } = wissen;
  const ring = Math.max(a.ring ?? 9, b.ring ?? 9);
  const out: { idee: TheoryIdea; w: number }[] = [];
  const rate = (w: number, idee: TheoryIdea) => out.push({ idee, w });
  const form = (w: number, f: string, slots: Slots) => { if (gesetzform(f)!.ring <= ring) rate(w, { kind: "gesetz", form: f, slots }); };
  const lies = (f: Fact, ch: Channel) => f.obs.readings.find((r) => r.channel === ch);
  const stark = (o: Observation) => o.readings.filter((r) => laut(r) && r.bin === 2);

  // A vessel that gives way: only what was added can be the reason
  if (a.obs.backfire || b.obs.backfire || [a, b].some((f) => f.obs.signs.includes(FLUCH))) {
    const voller = a.exp.steps.length === b.exp.steps.length ? (a.obs.backfire ? a : b) : a.exp.steps.length > b.exp.steps.length ? a : b;
    const anderer = voller === a ? b : a;
    // A bigger vessel holds more: that explains itself
    if (anderer.obs.backfire || d === "vessel" || d === "order") return [];
    const fluch = voller.obs.signs.includes(FLUCH) || !!voller.obs.backfire?.includes("niemals");
    if (fluch && d === "extra") {
      const neu = merkmale(zugabe(anderer, voller).material), alle = [...new Set(voller.exp.steps.flatMap((st) => merkmale(st.material)))];
      for (const x of neu) for (const y of alle) if (x !== y) form(10, "tabu", { t1: x, t2: y });
    }
    const da = voller.obs.readings.filter(laut);
    if (!fluch) da.forEach((x, i) => da.slice(i + 1).forEach((y) => { if (x.sign !== y.sign) form(x.bin + y.bin, "unruhe", { a: x.channel, b: y.channel }); }));
    return fertig();
  }

  const pairs = b.obs.readings.flatMap((rb) => { const ra = lies(a, rb.channel); return !ra || ra.masked || rb.masked ? [] : [[ra, rb] as const]; });
  const changed = pairs.filter(([ra, rb]) => ra.bin !== rb.bin || ra.sign !== rb.sign || ra.exact !== rb.exact);

  /** From one brew to the one with more in it: a sense moved although nothing added carries it. */
  const wechselwirkung = (s: Fact, l: Fact, vor: Reading, nach: Reading, dazu: readonly Reading[]) => {
    const c = vor.channel, um = zeichen(signed(nach) - signed(vor));
    const viel = stark(l.obs).filter((r) => r.channel !== c);
    for (const r of viel) rate(lies(s, r.channel)?.bin === 2 && lies(s, r.channel)?.sign === r.sign ? 3 : vor.bin === 0 ? 10 : 6, { kind: "threshold", channel: r.channel, sign: zeichen(r.sign), target: c, tsign: um });
    if (vor.bin > 0 && Math.abs(signed(nach)) < Math.abs(signed(vor))) {
      for (const r of dazu) if (r.channel !== c) rate(9, { kind: "opposition", a: c, b: r.channel });
      if (nach.bin === 0) {
        if (l.obs.readings.some((r) => laut(r) && r.channel !== c)) form(vor.bin === 1 ? 3 : 1, "vorherrschaft", {});
        const n = l.exp.steps.length;
        if (n > s.exp.steps.length && (n === 3 || n === 4)) form(4, "gedraenge", { n: String(n - 1) });
      }
    }
  };
  /** A sign over the brew that only the fuller one carries, though the senses look alike: something passed a line. */
  const neuesZeichen = (s: Fact, l: Fact) => {
    if (changed.some(([, r]) => out.some((x) => x.idee.kind === "threshold" && x.idee.target === r.channel))) return;
    if (!l.obs.signs.some((z) => z !== NEBEL && !s.obs.signs.includes(z))) return;
    for (const r of stark(l.obs)) for (const z of l.obs.readings) if (z.channel !== r.channel) for (const tsign of [1, -1] as const)
      rate(z.bin === 0 ? 2 : 1, { kind: "threshold", channel: r.channel, sign: zeichen(r.sign), target: z.channel, tsign });
  };
  const ruft = [a, b].filter((f) => f.obs.signs.includes(NEBEL));
  if (ruft.length === 1) for (const r of stark(ruft[0]!.obs)) form(12, "nebelruf", { a: r.channel, sign: String(r.sign), phase: ruft[0]!.exp.cond.phase });

  if (d === "process") {
    const i = a.exp.steps.findIndex((st, k) => st.process !== b.exp.steps[k]!.process);
    // From the plain brew to the processed one
    const back = b.exp.steps[i]!.process === "none", st = (back ? a : b).exp.steps[i]!;
    if ((back ? b : a).exp.steps[i]!.process !== "none") return [];
    const ch = changed.map(([x, y]) => (back ? [y, x] as const : [x, y] as const));
    const roh = (c: Channel) => laut(allein(st.material)?.find((r) => r.channel === c));
    for (const [vor, nach] of ch) if (vor.sign !== 0 && nach.sign === -vor.sign) form(9, "umkehr", { process: st.process, a: vor.channel });
      else if (a.exp.steps.length > 1 && roh(vor.channel)) form(4, "umkehr", { process: st.process, a: vor.channel });
    for (const [vor, nach] of ch) if (vor.bin > 0 && Math.abs(signed(nach)) < Math.abs(signed(vor))) for (const [v2] of ch) if (v2.channel !== vor.channel) form(nach.bin === 0 ? 7 : 4, "verschiebung", { process: st.process, a: vor.channel, b: v2.channel });
    if (ch.length && ch.every(([vor, nach]) => vor.sign === nach.sign && nach.bin >= vor.bin)) for (const tag of merkmale(st.material)) form(8, "staerkung", { process: st.process, tag });
  } else if (d === "order") {
    for (const [ra] of changed) form(8, "letztes", { a: ra.channel });
    if (!changed.length && a.obs.effectSign !== b.obs.effectSign) form(8, "erstes", {});
  } else if (d === "extra") {
    const [s, l] = a.exp.steps.length < b.exp.steps.length ? [a, b] : [b, a];
    const neu = zugabe(s, l), bringt = allein(neu.material), dazu = (bringt ?? []).filter(laut);
    for (const [ra] of changed) {
      const c = ra.channel, vor = lies(s, c)!, nach = lies(l, c)!, eigen = dazu.find((r) => r.channel === c);
      const um = zeichen(signed(nach) - signed(vor));
      if (eigen && eigen.sign < 0 && um > 0 && nach.sign > 0) form(8, "spiegel", { a: c });
      // Two that pull the same way when alone, and less of it together: one of them is really its opposite
      if (eigen && eigen.sign > 0 && vor.sign > 0 && um < 0) form(8, "spiegel", { a: c });
      // Plain adding up explains it: nothing to suspect
      if (eigen && neu.process === "none" && eigen.sign === um) continue;
      wechselwirkung(s, l, vor, nach, dazu);
      for (const tag of merkmale(neu.material)) {
        if (vor.bin > 0 && nach.bin === 0) {
          form(5, "hemmer", { tag, a: c });
          for (const [rx] of changed) if (rx.channel !== c) form(6, "umwandlung", { tag, a: c, b: rx.channel });
        } else if (ring > 0 && vor.sign === nach.sign && nach.bin > vor.bin) rate(7, { kind: "catalyst", tag, channel: c });
      }
      if (vor.sign === nach.sign && nach.bin > vor.bin) for (const r of dazu) if (r.channel !== c && r.sign === vor.sign) form(7, "resonanz", { a: c, b: r.channel });
      // What was last is now in the middle, and counts only half
      if (l.exp.steps.at(-1) === neu && vor.bin === 2 && nach.bin === 1 && nach.sign === vor.sign && !eigen) form(5, "letztes", { a: c });
    }
    // The other way round: what the added one shows alone, and what is left of it in this company
    const vorher = [...new Set(s.exp.steps.flatMap((st) => merkmale(st.material)))];
    if (neu.process === "none") for (const r of dazu) {
      const vor = lies(s, r.channel), nach = lies(l, r.channel);
      if (!vor || !nach || vor.masked || nach.masked || vor.bin > 0) continue;
      const begleitet = s.obs.readings.filter((x) => laut(x) && x.channel !== r.channel);
      if (nach.bin === 0) {
        for (const x of begleitet) rate(8, { kind: "opposition", a: r.channel, b: x.channel });
        for (const tag of vorher) form(5, "hemmer", { tag, a: r.channel });
      } else if (nach.sign === r.sign && nach.bin > r.bin && neu.dose === 1) {
        for (const tag of vorher) if (ring > 0) rate(7, { kind: "catalyst", tag, channel: r.channel });
        for (const x of begleitet) if (x.sign === r.sign) form(6, "resonanz", { a: r.channel, b: x.channel });
      }
    }
    neuesZeichen(s, l);
  } else if (d === "dose") {
    const i = a.exp.steps.findIndex((st, k) => st.dose !== b.exp.steps[k]!.dose);
    const [s, l] = a.exp.steps[i]!.dose < b.exp.steps[i]!.dose ? [a, b] : [b, a];
    const st = l.exp.steps[i]!, dazu = (allein(st.material) ?? (l.exp.steps.length === 1 ? s.obs.readings : [])).filter(laut);
    for (const [ra] of changed) {
      const vor = lies(s, ra.channel)!, nach = lies(l, ra.channel)!;
      if (dazu.some((r) => r.channel === ra.channel && r.sign === zeichen(signed(nach) - signed(vor)))) continue;
      wechselwirkung(s, l, vor, nach, dazu);
    }
    // Three spoons of something weak are strong. If they are not, the extra spoons did nothing
    if (!changed.length && st.dose === 3 && dazu.some((r) => lies(l, r.channel)?.bin === 1)) {
      for (const tag of merkmale(st.material)) for (const n of [2, 1]) if (n >= s.exp.steps[i]!.dose) form(8 + n, "hoechstmass", { n: String(n), tag });
    }
    neuesZeichen(s, l);
  } else if (d === "ring") {
    const [alt, neu] = a.ring! < b.ring! ? [a, b] : [b, a];
    for (const [ra] of changed) if (signed(lies(alt, ra.channel)!) < 0 && signed(lies(neu, ra.channel)!) > 0) form(9, "spiegel", { a: ra.channel });
  } else for (const [ra, rb] of changed) {
    // hi: the brew where the sense shows more
    const [lo, hi, fl, fh] = Math.abs(signed(rb)) > Math.abs(signed(ra)) ? [ra, rb, a, b] : [rb, ra, b, a];
    const ch = hi.channel, um = zeichen(signed(hi) - signed(lo));
    if (d === "phase") {
      if (lo.bin === 0) rate(8, { kind: "gate", channel: ch, phase: fh.exp.cond.phase });
      // Either hour can be the odd one: something comes in at the one, or goes against it at the other
      rate(7, { kind: "shift", channel: ch, phase: fh.exp.cond.phase, sign: um });
      rate(6, { kind: "shift", channel: ch, phase: fl.exp.cond.phase, sign: um === 1 ? -1 : 1 });
      for (const g of stundengesetze) if (g.sinne.includes(ch)) for (const f of [fl, fh]) form(5, "gesetzstunde", { gesetz: g.id, phase: f.exp.cond.phase });
    } else if (d === "vessel") {
      if (lo.bin === 0 && ring > 0) {
        rate(8, { kind: "vessel", channel: ch, vessel: fl.exp.vessel, mode: "silent" });
        if (fh.obs.readings.every((r) => !laut(r) || r.bin <= hi.bin)) form(7, "gefaess-staerkstes", { vessel: fl.exp.vessel });
      } else if (lo.bin > 0 && ring > 0) rate(8, { kind: "vessel", channel: ch, vessel: fh.exp.vessel, mode: "stronger" });
    } else if (d === "heat") {
      const [ohne, mit, f] = a.exp.heat === "none" ? [ra, rb, b] : [rb, ra, a];
      if ((a.exp.heat === "none") === (b.exp.heat === "none")) continue;
      if (ohne.sign !== 0 && mit.sign === -ohne.sign) form(8, "flamme", { heat: f.exp.heat, a: ch, art: "invert" });
      form(6, "flamme", { heat: f.exp.heat, a: ch, art: signed(mit) > signed(ohne) ? "plus" : "minus" });
    } else if (d === "weather") {
      const [ohne, mit, f] = b.exp.cond.weather === "clear" ? [rb, ra, a] : [ra, rb, b];
      form(6, "wetter", { weather: f.exp.cond.weather, a: ch, sign: signed(mit) > signed(ohne) ? "1" : "-1" });
    } else if (d === "moon") {
      form(6, "mond", { moon: fh.exp.cond.moon, a: ch, art: "double" });
      if (lo.bin === 0) form(7, "mond", { moon: fl.exp.cond.moon, a: ch, art: "silence" });
    }
  }
  return fertig();

  function fertig(): TheoryIdea[] {
    const da = new Set(pinned.map(theoryKey)), liste: TheoryIdea[] = [];
    // The filter costs time, so it only looks until the list is full
    for (const { idee } of out.map((x, i) => ({ ...x, i })).sort((x, y) => y.w - x.w || x.i - y.i)) {
      const k = theoryKey(idee);
      if (da.has(k)) continue;
      da.add(k);
      if (keep(idee)) liste.push(idee);
      if (liste.length === HOECHSTENS) break;
    }
    return liste;
  }
}

/** The step the longer brew has and the shorter lacks. */
function zugabe(s: Fact, l: Fact): Experiment["steps"][number] {
  const rest = [...l.exp.steps];
  for (const k of s.exp.steps.map(stepKey)) rest.splice(rest.findIndex((st) => stepKey(st) === k), 1);
  return rest[0]!;
}
