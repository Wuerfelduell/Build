"""Textquellen im nativen Raster in RGBA umsetzen."""
import json
import sys
from fnmatch import fnmatchcase
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
PALETTE = {}
for line in (ART / "palette.txt").read_text().splitlines():
    key, color, _ = line.split(maxsplit=2)
    PALETTE[key] = (0, 0, 0, 0) if key == "." else ImageColor.getcolor(color, "RGBA")


def settings(area, name):
    config = json.loads((ART / "bereiche.json").read_text())[area]
    for prefix, target in config.get("ziele", {}).items():
        if name.startswith(prefix):
            config["ziel"] = target
    for prefix, overrides in config.get("regeln", {}).items():
        if fnmatchcase(name, prefix + "*"):
            config.update(overrides)
    return config


def build(area):
    entries = []
    for path in sorted((ART / "quellen" / area).glob("*.txt")):
        header, *rows = path.read_text().splitlines()
        name = path.stem
        w, h = len(rows[0]), len(rows)
        if header != f"# {name} {w}x{h}" or any(len(row) != w for row in rows):
            raise ValueError(f"{path}: Kopf oder Raster falsch")
        image = Image.new("RGBA", (w, h))
        image.putdata([PALETTE[c] for row in rows for c in row])
        folder = settings(area, name)["ziel"]
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
        image.save(ROOT / folder / (name + ".png"))
        entries.append(dict(datei=name + ".png", schluessel=name.replace("_", ":", 1),
                            b=w, h=h, ordner=folder))
    if not entries:
        raise ValueError(f"Keine Quellen für {area}")
    manifest = ROOT / "public/art/manifest"
    manifest.mkdir(parents=True, exist_ok=True)
    (manifest / (area + ".json")).write_text(json.dumps(entries, indent=2) + "\n")


if __name__ == "__main__":
    build(sys.argv[1])
