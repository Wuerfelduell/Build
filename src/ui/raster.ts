/**
 * The one pixel grid of the game: the world camera and the UI share an integer scale (2 to 4 screen pixels per
 * art pixel), so a pixel of a frame is the same size as a pixel of a house. CSS reads it as --u.
 */
export function raster(w = window.innerWidth, h = window.innerHeight): number {
  return Math.max(2, Math.min(4, Math.round(Math.min(w / 640, h / 360))));
}

export function rasterSetzen(): number {
  const u = raster();
  document.documentElement.style.setProperty("--u", u + "px");
  document.documentElement.style.setProperty("--t", Math.max(u, 2.6) + "px");
  document.documentElement.style.setProperty("--g", Math.round(u / 2) + "px"); // half grid, whole pixels: faces in lists
  document.documentElement.dataset.raster = String(u);
  return u;
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  rasterSetzen();
  window.addEventListener("resize", rasterSetzen);
}
