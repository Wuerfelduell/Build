"""Abnahme anhand der unabhängigen Soll-Liste."""
import argparse
from pathlib import Path
from PIL import Image
from pixel import ART, ROOT, PALETTE, settings


def check(area, ascii_file):
    seen, names, errors = {}, set(), []
    colors = {rgba[:3] for rgba in PALETTE.values() if rgba[3]}
    for line in (ART / "listen" / (area + ".tsv")).read_text().splitlines():
        if not line or line.startswith(("#", "Datei\t")):
            continue
        name, size, description, *flags = line.split("\t")
        rules = settings(area, name)
        path = ROOT / rules["ziel"] / name
        if name in names:
            errors.append(name + " doppelt gelistet")
        names.add(name)
        try:
            im = Image.open(path)
            im.load()
        except OSError as exc:
            errors.append(str(exc))
            continue
        w, h = im.size
        if im.mode != "RGBA" or (w, h) != tuple(map(int, size.replace("×", "x").split("x"))):
            errors.append(name + " Format/Größe")
            continue
        raw = (im.size, im.tobytes())
        if raw in seen:
            errors.append(name + " identisch mit " + seen[raw])
        seen[raw] = name
        pixels = {(x, y): im.getpixel((x, y)) for y in range(h) for x in range(w)
                  if im.getpixel((x, y))[3]}
        used = {p[:3] for p in pixels.values()}
        if not used or not used <= colors or len(used) > rules.get("farben", 5 if max(w,h) <= 16 else 8):
            errors.append(name + " Farben " + str(len(used)))
        if not rules.get("alpha") and any(p[3] != 255 for p in pixels.values()):
            errors.append(name + " Alpha")
        for (x, y), p in pixels.items():
            if rules.get("rand", True) and (x in (0, w-1) or y in (0, h-1)):
                errors.append(name + " Rand")
                break
            if rules.get("umriss", True) and p != PALETTE["k"] and not (y >= h-3 and p == PALETTE["n"]):
                if any(q not in pixels for q in ((x-1,y),(x+1,y),(x,y-1),(x,y+1))):
                    errors.append(f"{name} Umriss {x},{y}")
                    break
        if "nahtlos" in flags:
            if (sum(im.getpixel((0,y)) != im.getpixel((w-1,y)) for y in range(h)) > 3 or
                    sum(im.getpixel((x,0)) != im.getpixel((x,h-1)) for x in range(w)) > 3):
                errors.append(name + " Naht")
        if ascii_file and Path(ascii_file).stem == path.stem:
            for y in range(h):
                print("".join("#" if (x,y) in pixels else "." for x in range(w)))
    if errors or not names:
        raise SystemExit("\n".join(errors) or "Liste leer")
    print(f"{len(names)} Bilder geprüft")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("bereich")
    parser.add_argument("--ascii")
    args = parser.parse_args()
    check(args.bereich, args.ascii)
