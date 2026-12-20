"""Baut die Pixelquellen eines Bereichs und sein Manifest."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
PALETTE = {
    key: (0, 0, 0, 0) if key == "." else ImageColor.getcolor(value, "RGBA")
    for key, value, *_ in map(str.split, (ART / "palette.txt").read_text().splitlines())
}


def config(area, name):
    settings = json.loads((ART / "bereiche.json").read_text())[area]
    for prefix, options in settings.copy().items():
        if isinstance(options, dict) and name.startswith(prefix) and prefix.endswith("_"):
            settings.update(options)
    for prefix, target in settings.get("ziele", {}).items():
        if name.startswith(prefix):
            settings["ziel"] = target
    return settings


def source(path):
    header, *rows = path.read_text().splitlines()
    width, height = map(int, header.split()[-1].split("x"))
    if (header != f"# {path.stem} {width}x{height}" or len(rows) != height
            or not all(len(row) == width for row in rows)):
        raise ValueError(f"{path}: Kopf oder Raster ungültig")
    image = Image.new("RGBA", (width, height))
    image.putdata([PALETTE[c] for row in rows for c in row])
    return image


def save_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def build(area):
    manifest, frames = [], {}
    for path in sorted((ART / "quellen" / area).glob("*.txt")):
        name = path.with_suffix(".png").name
        folder = config(area, name)["ziel"]
        image = source(path)
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
        image.save(ROOT / folder / name)
        manifest.append(dict(datei=name, schluessel=path.stem.replace("_", ":", 1),
                             b=image.width, h=image.height, ordner=folder))
        if area == "ui-rahmen" and name.startswith(("rah_", "knp_")):
            frames[name] = {"rand": 8 if name.startswith("rah_") else 4}
    if not manifest:
        raise ValueError("Keine Quellen für " + area)
    save_json(ROOT / "public/art/manifest" / (area + ".json"), manifest)
    if frames:
        save_json(ROOT / config(area, "")["ziel"] / "rahmen.json", frames)
    print(f"{len(manifest)} PNGs gebaut")


if __name__ == "__main__":
    build(sys.argv[1])
