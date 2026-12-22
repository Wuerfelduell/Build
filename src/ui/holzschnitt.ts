// Woodcuts (Codex order 23: public/art/holzschnitte/holz_<id>.png) for the old master's pages, the dreams and the endings.
// The file name is the id of the text. Drawn in ink on nothing: the paper under it shows through.
import { h } from "./dom.ts";

export function holzschnitt(id: string, cls = ""): HTMLElement {
  const img = document.createElement("img"), rahmen = h("div", `holz ${cls}`, img);
  img.className = "pix";
  img.alt = "";
  img.src = `${import.meta.env.BASE_URL}art/holzschnitte/holz_${id}.png`;
  img.onerror = () => rahmen.remove();
  return rahmen;
}
