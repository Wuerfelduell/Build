"""Palettenraster in RGBA-Bilder und Spielmanifest übersetzen."""
import json
import sys
from fnmatch import fnmatchcase
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
PALETTE = {key: ImageColor.getcolor(hexcode, "RGBA")
           for key, hexcode, _ in (line.split(maxsplit=2) for line in
                                   (ART / "palette.txt").read_text().splitlines())}


def config(area, name):
    settings = json.loads((ART / "bereiche.json").read_text())[area]
    for prefix, target in settings.get("ziele", {}).items():
        if name.startswith(prefix):
            settings["ziel"] = target
    for prefix, options in settings.get("praefixe", {}).items():
        if fnmatchcase(name, prefix + "*"):
            settings.update(options)
    return settings


def source(path):
    header, *rows = path.read_text().splitlines()
    size = tuple(map(int, header.split()[-1].split("x")))
    if (header != f"# {path.stem} {size[0]}x{size[1]}" or
            len(rows) != size[1] or any(len(row) != size[0] for row in rows)):
        raise ValueError(f"{path}: Kopf oder Raster falsch")
    image = Image.new("RGBA", size)
    image.putdata([PALETTE[c] for row in rows for c in row])
    return image


def manifest(area):
    return ROOT / "public/art/manifest" / f"{area}.json"


def build(area):
    entries = []
    for path in sorted((ART / "quellen" / area).glob("*.txt")):
        image = source(path)
        folder = config(area, path.stem)["ziel"]
        target = ROOT / folder / (path.stem + ".png")
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target)
        entries.append(dict(datei=target.name, schluessel=path.stem.replace("_", ":", 1),
                            b=image.width, h=image.height, ordner=folder))
    if not entries:
        sys.exit("Keine Quellen")
    dest = manifest(area)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + "\n")
    print(len(entries), "Bilder gebaut")


if __name__ == "__main__":
    build(sys.argv[1])
