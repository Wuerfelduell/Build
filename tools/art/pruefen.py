"""Prüft die gelieferten PNGs unabhängig von der Reihenfolge im Manifest."""
import argparse
import csv
from PIL import Image
from pixel import ART, ROOT, PALETTE, config, source


def check(image, cfg, seam):
    w, h = image.size
    data = image.get_flattened_data() if hasattr(image, "get_flattened_data") else image.getdata()
    colors = {p[:3] for p in data if p[3]}
    if not colors:
        yield "leer"
    if colors - {p[:3] for p in PALETTE.values() if p[3]}:
        yield "Fremdfarbe"
    if not cfg.get("alpha") and any(p[3] not in (0, 255) for p in data):
        yield "Teiltransparenz"
    if len(colors) > cfg.get("farben", 5 if max(w, h) <= 16 else 8):
        yield "zu viele Farben"
    if seam == "nahtlos":
        if (sum(image.getpixel((0, y)) != image.getpixel((w-1, y)) for y in range(h)) > 3
                or sum(image.getpixel((x, 0)) != image.getpixel((x, h-1)) for x in range(w)) > 3):
            yield "Naht"
    pixels = image.load()
    for y in range(h):
        for x in range(w):
            p = pixels[x, y]
            if not p[3]:
                continue
            if cfg.get("rand") and (x in (0, w-1) or y in (0, h-1)):
                yield "Rand belegt"
                return
            if not cfg.get("umriss") or p == PALETTE["k"] or (y >= h-3 and p == PALETTE["n"]):
                continue
            if any(not (0 <= i < w and 0 <= j < h and pixels[i, j][3])
                   for i in range(x-1, x+2) for j in range(y-1, y+2)):
                yield f"Umriss bei {x},{y}"
                return


def ui_seams(name, image):
    """Prüft die dehnbaren Abschnitte, ohne gegenüberliegende Kappen zu verwechseln."""
    w, h = image.size
    horizontal = (name.startswith(("rah_", "knp_")) or
                  name.startswith("balken_") and name.endswith(("_mitte.png", "_voll.png")) or
                  name.startswith(("regler_schiene", "faden_waagrecht",
                                   "timing_bahn", "timing_gut", "timing_perfekt")))
    vertical = name.startswith(("rah_", "rolle_schiene", "rolle_griff-mitte", "trenner_senkrecht"))
    r = 8 if name.startswith("rah_") else 4 if name.startswith("knp_") else 0
    px = image.load()
    if name == "trenner_waagrecht.png" and any(px[0, y] != px[w-1, y] for y in range(h)):
        yield "Anschluss am Mittelknoten"
    # Eine Zweierperiode lässt auch das Schachbrett von Nebel und Sperrfläche zu.
    if horizontal and any(px[x, y] != px[x+2, y]
                          for x in range(r, w-r-2) for y in range(h)):
        yield "waagrechte Naht"
    top = 12 if name == "rah_fenster-titel.png" else r
    if vertical and any(px[x, y] != px[x, y+2]
                        for y in range(top, h-r-2) for x in range(w)):
        yield "senkrechte Naht"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("area")
    parser.add_argument("--ascii")
    args = parser.parse_args()
    area = args.area
    rows = (ART / "listen" / (area + ".tsv")).read_text().splitlines()
    seen, errors = {}, []
    for name, size, description, *flags in csv.reader(rows, delimiter="\t"):
        if name == "Datei":
            continue
        cfg = config(area, name)
        path = ROOT / cfg["ziel"] / name
        try:
            with Image.open(path) as im:
                if im.mode != "RGBA" or im.format != "PNG" or im.size != tuple(map(int, size.split("x"))):
                    errors.append(f"{name}: Format oder Größe")
                img = im.convert("RGBA")
            if args.ascii in (name, path.stem):
                for y in range(img.height):
                    print("".join("#" if img.getpixel((x, y))[3] else "." for x in range(img.width)))
            key = img.size, img.tobytes()
            if key in seen:
                errors.append(f"{name}: identisch mit {seen[key]}")
            seen[key] = name
            errors.extend(f"{name}: {msg}" for msg in check(img, cfg, next(iter(flags), "")))
            if area == "ui-rahmen":
                errors.extend(f"{name}: {msg}" for msg in ui_seams(name, img))
            original = source(ART / "quellen" / area / (path.stem + ".txt"))
            if original.size != img.size or original.tobytes() != key[1]:
                errors.append(f"{name}: Quelle weicht ab")
        except (OSError, ValueError, KeyError) as exc:
            errors.append(f"{name}: {exc}")
    if errors or not seen:
        raise SystemExit("\n".join(errors) or "Liste leer")
    print(f"{area}: {len(seen)} Bilder OK")


if __name__ == "__main__":
    main()
