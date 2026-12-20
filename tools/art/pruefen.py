"""Vergleicht Soll-Liste, Textquellen und erzeugte PNGs."""
import argparse
import csv
from pixel import ART, ROOT, PALETTE, settings, source, Image


def check(area, ascii_name):
    seen = {}
    errors = []
    found = False
    names = set()
    with (ART / "listen" / (area + ".tsv")).open(encoding="utf8") as file:
        for name, size, desc, *flags in csv.reader(file, delimiter="\t"):
            if name == "Datei":
                continue
            cfg = settings(area, name)
            path = ROOT / cfg["ziel"] / name
            issues = []
            if name in names:
                errors.append(name + " doppelt gelistet")
            names.add(name)
            try:
                im = Image.open(path)
                if im.mode != "RGBA" or im.format != "PNG":
                    issues.append("PNG RGBA erwartet")
                im = im.convert("RGBA")
                original = source(ART / "quellen" / area / (path.stem + ".txt"))
                if original.size != im.size or original.tobytes() != im.tobytes():
                    issues.append("Quelle abweichend")
            except (OSError, KeyError, ValueError) as exc:
                errors.append(f"{name} {exc}")
                continue
            w, h = im.size
            if (w, h) != tuple(map(int, size.replace("×", "x").split("x"))):
                issues.append("Größe")
            pixels = im.load()
            visible = {(x, y) for y in range(h) for x in range(w) if pixels[x, y][3]}
            if not visible:
                issues.append("leer")
            colors = {pixels[pos] for pos in visible}
            if cfg.get("alpha"):
                colors = {(*c[:3], 255) for c in colors}
            if colors - set(PALETTE.values()):
                issues.append("Palette")
            if len(colors) > cfg.get("farben", 5 if max(w, h) <= 16 else 8):
                issues.append(f"{len(colors)} Farben")
            key = (im.size, im.tobytes())
            if key in seen:
                issues.append("identisch mit " + seen[key])
            seen[key] = name
            if cfg.get("rand") and any(x in (0, w-1) or y in (0, h-1) for x, y in visible):
                issues.append("Rand")
            if cfg.get("umriss"):
                for x, y in visible:
                    if pixels[x, y] == PALETTE["k"] or (y >= h-3 and pixels[x, y] == PALETTE["n"]):
                        continue
                    if any(pos not in visible for pos in ((x-1,y),(x+1,y),(x,y-1),(x,y+1))):
                        issues.append(f"Umriss {x},{y}")
                        break
            if "nahtlos" in flags:
                if (len(visible) != w*h or sum(pixels[0,y] != pixels[w-1,y] for y in range(h)) > 3
                        or sum(pixels[x,0] != pixels[x,h-1] for x in range(w)) > 3):
                    issues.append("Naht")
            if ascii_name in (name, path.stem):
                found = True
                for y in range(h):
                    print("".join("#" if (x,y) in visible else "." for x in range(w)))
            if issues:
                errors.append(name + " " + ", ".join(issues))
    if ascii_name and not found:
        errors.append("Unbekanntes Bild")
    if errors or not names:
        raise SystemExit("\n".join(errors) or "Liste leer")
    print(len(names), "Bilder geprüft")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("bereich")
    parser.add_argument("--ascii")
    args = parser.parse_args()
    check(args.bereich, args.ascii)
