// Kleine DOM-Bausteine: Texte werden nie als HTML interpretiert.
type Child = Node | string | number | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child instanceof Node ? child : String(child));
  return el;
}
export function button(text: string, action: () => void, opts: { disabled?: boolean; cls?: string; title?: string; key?: string } = {}) {
  const b = h("button", opts.cls ?? "", text);
  b.type = "button";
  b.disabled = !!opts.disabled;
  if (opts.title) b.title = opts.title;
  if (opts.key) b.dataset.control = opts.key;
  b.addEventListener("click", action);
  return b;
}
export type Option = readonly [string, string];
export function select(label: string, key: string, options: readonly Option[], value: string, change?: (v: string) => void) {
  const s = h("select");
  s.setAttribute("aria-label", label);
  s.dataset.control = key;
  for (const [v, text] of options) {
    const o = h("option", "", text);
    o.value = v;
    s.append(o);
  }
  if (options.some(([v]) => v === value)) s.value = value;
  s.disabled = !options.length;
  if (change) s.addEventListener("change", () => change(s.value));
  return s;
}
/** A few options side by side, chosen with one tap (a radio group). `inhalt` draws an option, e.g. a picture instead of its word. */
export function knopfwahl(label: string, key: string, options: readonly Option[], value: string, change: (v: string) => void, inhalt?: (v: string) => Node) {
  const el = h("div", "knopfwahl");
  el.setAttribute("role", "radiogroup");
  el.setAttribute("aria-label", label);
  for (const [v, text] of options) {
    const b = button(inhalt ? "" : text, () => { if (v !== value) change(v); }, { title: inhalt ? text : undefined, key: `${key}-${v}`, cls: v === value ? "an" : "" });
    if (inhalt) { b.append(inhalt(v)); b.setAttribute("aria-label", text); }
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(v === value));
    el.append(b);
  }
  return el;
}
export function field(label: string, el: HTMLElement) { return h("label", "field", h("span", "dim small", label), el); }
export const heading = (title: string, note?: string) => h("header", "section-head", h("h2", "", title), note ? h("p", "dim", note) : null);
export const empty = (text: string) => h("p", "empty", text);
export const card = (...children: Child[]) => h("article", "card", ...children);
/** One thing on one line: its picture, its name with a word below, and what can be done with it on the right. */
export const ding = (bild: Element, name: string, wort: string | HTMLElement, ...knoepfe: Child[]) =>
  h("article", "ding", bild, h("div", "ding-text", h("strong", "", name), typeof wort === "string" ? h("span", "small dim", wort) : wort), h("div", "ding-knoepfe", ...knoepfe));
export const row = (...children: Child[]) => h("div", "row", ...children);
export function details(title: string, children: Node[]) {
  return h("details", "archive", h("summary", "", title), ...children);
}
export function meter(value: number, max: number, cls: string, label: string) {
  const el = h("div", "meter " + cls);
  el.setAttribute("role", "meter");
  el.setAttribute("aria-label", label);
  el.setAttribute("aria-valuemin", "0");
  el.setAttribute("aria-valuemax", String(max));
  el.setAttribute("aria-valuenow", String(Math.max(0, Math.min(max, value))));
  const fill = h("div", "meter-fill");
  fill.style.width = `${Math.max(0, Math.min(100, value / max * 100))}%`;
  el.append(fill);
  return el;
}
