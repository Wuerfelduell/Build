"""Baut die Pixelquellen eines Bereichs und sein Manifest."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
CONFIG = json.loads((ART / "bereiche.json").read_text(encoding="utf8"))
PALETTE = {".": (0, 0, 0, 0)}
for line in (ART / "palette.txt").read_text(encoding="utf8").splitlines():
    key, color, *_ = line.split()
    if key != ".":
        PALETTE[key] = ImageColor.getcolor(color, "RGBA")


def settings(area, name):
    cfg = CONFIG[area].copy()
    for prefix, target in cfg.get("ziele", {}).items():
        if name.startswith(prefix):
            cfg["ziel"] = target
    for prefix, rules in cfg.get("praefixe", {}).items():
        if name.startswith(prefix):
            cfg.update(rules)
    return cfg


def manifest(area):
    return ROOT / "public/art/manifest" / f"{area}.json"


def source(path):
    header, *rows = path.read_text(encoding="utf8").splitlines()
    w, h = map(int, header.split()[-1].split("x"))
    if header != f"# {path.stem} {w}x{h}" or len(rows) != h or any(len(r) != w for r in rows):
        raise ValueError(f"{path}: Kopf oder Raster falsch")
    im = Image.new("RGBA", (w, h))
    im.putdata([PALETTE[c] for row in rows for c in row])
    return im


def build(area):
    entries = []
    for path in sorted((ART / "quellen" / area).glob("*.txt")):
        name = path.stem
        folder = settings(area, name)["ziel"]
        out = ROOT / folder / (name + ".png")
        out.parent.mkdir(parents=True, exist_ok=True)
        im = source(path)
        im.save(out)
        entries.append(dict(datei=out.name, schluessel=name.replace("_", ":", 1),
                            b=im.width, h=im.height, ordner=folder))
    if not entries:
        raise ValueError("Keine Quellen")
    dest = manifest(area)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    print(len(entries), "Bilder gebaut")


if __name__ == "__main__":
    build(sys.argv[1])
