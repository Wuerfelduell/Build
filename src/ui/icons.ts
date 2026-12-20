// Icons: the Codex pixel icons first (public/icons/letzthof, see icon-map-letzthof.ts), then Nebelakten's where one
// fits (public/icons/nebelakten, icon-map.ts), otherwise these single-colour SVG signs. Everything goes through icon()
// and art(), so swapping art is one place.
import { PIXEL_ICONS } from "./icon-map.ts";
import { LETZTHOF_ICONS } from "./icon-map-letzthof.ts";
const paths = {
  flask: "M9 3h6 M10 3v7l-6 10q0 1 2 1h12q2 0 2-1l-6-10V3 M7 15h10 M10 18h1",
  lantern: "M9 5V3h6v2 M7 8h10l2 3v9H5v-9l2-3 M7 8l2-3h6l2 3 M8 11v9 M16 11v9 M12 12c-3 3-2 5 0 5s3-2 0-5Z",
  book: "M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-4-1-7-2-10 1v15 M5 8l4 1 M15 9l4-1",
  eye: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  hand: "M6 13V7q0-2 2-2t2 2v5-8q0-2 2-2t2 2v8-6q0-2 2-2t2 2v7l1-2q2-2 3 0l-2 7-4 4H9l-5-7q-2-3 1-3l1 1Z",
  sprout: "M12 22V10 M12 16Q2 16 3 7q9 0 9 9 M12 11Q12 2 21 3q0 8-9 8 M5 22h14",
  lock: "M7 10V7a5 5 0 0 1 10 0v3 M5 10h14v11H5Z M12 14v3",
  log: "M4 3h16v18H4Z M8 7h8 M8 12h8 M8 17h5",
  moon: "M15 3a9 9 0 1 0 6 14A9 9 0 0 1 15 3Z",
  shield: "M12 2l9 4v7q-2 6-9 9-7-3-9-9V6Z",
} as const;
export type IconName = keyof typeof paths;
/** UI signs and the Codex icon that stands for them. */
const UI_LETZTHOF: Record<string, string> = {
  "ui:flask": "ves:glass", "ui:lantern": "lan:an", "ui:book": "book:lehrbuch", "ui:eye": "zeiger:untersuchen", "ui:hand": "zeiger:reden",
  "ui:sprout": "ui:garten", "ui:lock": "knopf:gesperrt", "ui:log": "ui:protokoll", "ui:moon": "mond:full", "ui:shield": "kampf:parade",
  "ui:coin": "coin:beutel", "ui:bench": "ui:werkbank", "req:failed": "req:gescheitert", "req:done": "req:erledigt",
};
/** The Codex key for a key, if there is a Codex picture for it. */
export function letzthofKey(key: string): string | null {
  const k = UI_LETZTHOF[key] ?? key;
  return LETZTHOF_ICONS.has(k) ? k : null;
}
const pixel = (key: string, label = "") => {
  const img = document.createElement("img");
  const own = letzthofKey(key);
  img.src = `${import.meta.env.BASE_URL}icons/${own ? "letzthof" : "nebelakten"}/${(own ?? key).replace(":", "_")}.png`;
  img.className = "icon pix";
  img.alt = label;
  if (!label) img.setAttribute("aria-hidden", "true");
  img.draggable = false;
  return img;
};

/** A thing's picture: mat:<material id>, ves:<vessel id>, ins:<channel>, req:<state>. Falls back to the SVG sign. */
export function art(key: string, fallback: IconName, label = ""): Element {
  return letzthofKey(key) || PIXEL_ICONS.has(key) ? pixel(key, label) : svgIcon(fallback);
}

/** UI sign: the Nebelakten picture for ui:<name> if there is one, else the SVG. */
export function icon(name: IconName): Element {
  return letzthofKey(`ui:${name}`) || PIXEL_ICONS.has(`ui:${name}`) ? pixel(`ui:${name}`) : svgIcon(name);
}

function svgIcon(name: IconName) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("class", "icon");
  const p = document.createElementNS(svg.namespaceURI, "path");
  p.setAttribute("d", paths[name]);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.5");
  p.setAttribute("stroke-linejoin", "round");
  p.setAttribute("stroke-linecap", "round");
  svg.append(p);
  return svg;
}
