// Placeholder fight screen (DOM overlay). Codex rebuilds it from docs/codex/UI.md against src/combat/fight.ts.
// Flow per round: choose (strike / potion / flee) → timing bar for strikes and throws (Space or click) →
// the creature's blows, each a shrinking ring: Space parries (narrow), Shift dodges (wide) → round ends.
import { EFFECTS } from "../magic/index.ts";
import { QTE } from "../combat/werte.ts";
import {
  canAct, endRound, enemyPlan, enemyResolve, judgeDefense, judgeTiming, makeZone, playerAct, potionAction, tells,
  type Action, type Fight, type PotionLike,
} from "../combat/fight.ts";

type PotionView = PotionLike & { readonly effect: string | null; readonly known: boolean };
const esc = (x: unknown) => String(x).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

export function runFightUi(f: Fight, potions: PotionView[], done: (f: Fight) => void) {
  const root = document.createElement("div");
  root.className = "kampf";
  document.body.appendChild(root);
  let busy = false;
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;
  const setKeys = (h: ((e: KeyboardEvent) => void) | null) => {
    if (keyHandler) window.removeEventListener("keydown", keyHandler, true);
    keyHandler = h;
    if (h) window.addEventListener("keydown", h, true);
  };

  const bar = (pct: number, cls: string) => `<div class="bar ${cls}"><div style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>`;
  const header = () => {
    const c = f.creature, k = f.keeper;
    return `<div class="kopf"><div><b>${esc(c.name.charAt(0).toUpperCase() + c.name.slice(1))}</b> ${bar((c.hp / c.hpMax) * 100, "foe")}<div class="small dim">${esc(tells(f.world, f.ring, c.C).join(", "))}</div></div>
      <div><b>Du</b> ${bar((k.hp / k.hpMax) * 100, "you")} <span class="small">${k.hp}/${k.hpMax} · Sammlung ${"●".repeat(k.ap)}${"○".repeat(Math.max(0, 6 - k.ap))}</span>
      <div class="small dim">${[f.salve ? `Stock gesalbt (${f.salve.strikes})` : "", f.smoke ? `Rauch (${f.smoke.turns})` : "", f.ward ? `Bann (${f.ward.turns})` : "", k.kTurns ? `Trank wirkt (${k.kTurns})` : ""].filter(Boolean).join(" · ")}</div></div></div>`;
  };
  const logHtml = () => `<div class="klog">${f.log.slice(-7).map((l) => `<div class="${l.kind}">${esc(l.text)}</div>`).join("")}</div>`;

  const choose = () => {
    if (f.outcome) return finish();
    setKeys((e) => { if (e.key === " ") { e.preventDefault(); act({ kind: "strike", grade: "miss" }); } });
    const usable = potions.filter((p) => !f.spent.includes(p.id));
    const potionBtns = usable.map((p) => {
      const kind = potionAction(p.form);
      const verb = kind === "throw" ? "werfen" : p.form === "Salbe" ? "auftragen" : p.form === "Bannding" ? "hinlegen" : "trinken";
      const a: Action = kind === "throw" ? { kind: "throw", potion: p, grade: "good" } : { kind: "use", potion: p };
      const why = canAct(f, a);
      return `<button data-p="${p.id}" ${why ? `disabled title="${esc(why)}"` : ""}>${esc(p.name)} ${verb}${p.known && p.effect ? ` <span class="dim small">${esc(EFFECTS[p.effect as keyof typeof EFFECTS]?.name ?? "")}</span>` : ""}</button>`;
    }).join("");
    root.innerHTML = `<div class="kbox">${header()}${logHtml()}
      <div class="row"><button data-a="strike">Zuschlagen (Leertaste)</button><button data-a="flee">Zurück auf den Pfad</button></div>
      <div class="row">${potionBtns || '<span class="dim small">Keine Fläschchen dabei.</span>'}</div></div>`;
    root.querySelector('[data-a="strike"]')!.addEventListener("click", () => act({ kind: "strike", grade: "miss" }));
    root.querySelector('[data-a="flee"]')!.addEventListener("click", () => act({ kind: "flee" }));
    root.querySelectorAll<HTMLButtonElement>("[data-p]").forEach((b) => b.addEventListener("click", () => {
      const p = potions.find((x) => x.id === Number(b.dataset.p))!;
      act(potionAction(p.form) === "throw" ? { kind: "throw", potion: p, grade: "good" } : { kind: "use", potion: p });
    }));
  };

  /** Timing bar (Nebelakten's QTE): a marker runs across; press inside the gold zone. */
  const timing = (then: (grade: "perfect" | "good" | "miss") => void) => {
    const zone = makeZone(Math.random);
    const t0 = performance.now();
    let stopped = false;
    root.innerHTML = `<div class="kbox">${header()}${logHtml()}<div class="qte"><div class="good" style="left:${(zone.center - zone.good) * 100}%;width:${zone.good * 200}%"></div>
      <div class="perfect" style="left:${(zone.center - zone.perfect) * 100}%;width:${zone.perfect * 200}%"></div><div class="mark"></div></div>
      <p class="small dim">Leertaste oder Klick, wenn die Marke im hellen Feld ist.</p></div>`;
    const mark = root.querySelector<HTMLElement>(".mark")!;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      const pos = (performance.now() - t0) / QTE.dur;
      setKeys(null);
      then(judgeTiming(pos <= 1 ? pos : null, zone));
    };
    setKeys((e) => { if (e.key === " ") { e.preventDefault(); stop(); } });
    root.querySelector(".qte")!.addEventListener("click", stop);
    const frame = () => {
      if (stopped) return;
      const pos = (performance.now() - t0) / QTE.dur;
      if (pos > 1) { stopped = true; setKeys(null); then("miss"); return; }
      mark.style.left = `${pos * 100}%`;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };

  /** The creature's blows: a ring closes in; Space parries, Shift dodges. */
  const defend = (attacks: ReturnType<typeof enemyPlan>, i: number) => {
    if (f.outcome || i >= attacks.length) { endRound(f); busy = false; return choose(); }
    const a = attacks[i]!;
    const typ = a.axis < 0 ? "Wucht" : f.world.axes[a.axis]!.poles[a.sign > 0 ? 1 : 0];
    const t0 = performance.now();
    let pressed: { kind: "parry" | "dodge"; at: number } | null = null;
    root.innerHTML = `<div class="kbox">${header()}${logHtml()}<div class="ring-wrap"><div class="ring"></div><div class="ring-core"></div><div class="ring-label">${esc(typ)}</div></div>
      <p class="small dim">Leertaste: parieren (knapp, gibt Sammlung). Umschalt: ausweichen (großzügig).</p>
      <div class="row"><button data-d="parry">Parieren</button><button data-d="dodge">Ausweichen</button></div></div>`;
    const ring = root.querySelector<HTMLElement>(".ring")!;
    const press = (kind: "parry" | "dodge") => { if (!pressed) pressed = { kind, at: performance.now() }; };
    setKeys((e) => {
      if (e.key === " ") { e.preventDefault(); press("parry"); }
      if (e.key === "Shift") { e.preventDefault(); press("dodge"); }
    });
    root.querySelectorAll<HTMLButtonElement>("[data-d]").forEach((b) => b.addEventListener("pointerdown", () => press(b.dataset.d as "parry" | "dodge")));
    const frame = () => {
      const t = performance.now() - t0;
      const k = Math.max(0, 1 - t / a.lead);
      ring.style.transform = `translate(-50%,-50%) scale(${0.25 + k * 2})`;
      const resolveAt = a.lead + 200;
      if (pressed && pressed.at - t0 < a.lead - 300) { /* pressed far too early: counts as a miss */ }
      if (t >= resolveAt || (pressed && t >= a.lead && pressed.at - t0 >= a.lead - 300)) {
        setKeys(null);
        const d = pressed ? judgeDefense(pressed.kind, pressed.at - t0 - a.lead) : "miss";
        enemyResolve(f, a, d);
        setTimeout(() => defend(attacks, i + 1), 250);
        return;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };

  const act = (a: Action) => {
    if (busy) return;
    busy = true;
    const go = (act2: Action) => {
      playerAct(f, act2);
      if (f.outcome) { busy = false; return finish(); }
      defend(enemyPlan(f), 0);
    };
    if (a.kind === "strike") timing((grade) => go({ kind: "strike", grade }));
    else if (a.kind === "throw") timing((grade) => go({ ...a, grade }));
    else go(a);
  };

  const finish = () => {
    setKeys((e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); close(); } });
    const title = f.outcome === "won" ? "Es ist fort." : f.outcome === "fled" ? "Du bist zurück auf dem Pfad." : "Der Nebel hat dich.";
    root.innerHTML = `<div class="kbox">${header()}${logHtml()}<h2>${title}</h2><button data-a="ok">Weiter (Leertaste)</button></div>`;
    root.querySelector('[data-a="ok"]')!.addEventListener("click", close);
  };
  const close = () => { setKeys(null); root.remove(); done(f); };

  choose();
}
