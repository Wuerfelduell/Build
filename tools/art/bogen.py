"""Kontaktbogen in Listenfolge, dreifach und in Spielgröße."""
import csv
import sys
from math import ceil
from PIL import Image, ImageDraw, ImageFont
from pixel import ART, ROOT, PALETTE, config


def build(area):
    rows = (ART / "listen" / (area + ".tsv")).read_text().splitlines()
    names = [r[0] for r in csv.reader(rows, delimiter="\t") if r and r[0] != "Datei"]
    font = ImageFont.load_default()
    sizes = []
    for name in names:
        with Image.open(ROOT / config(area, name)["ziel"] / name) as image:
            sizes.append(image.size)
    width = max(max(w*4 + 30 for w, h in sizes), int(max(font.getlength(n) for n in names))+16)
    height = max(h*3 for w, h in sizes) + 32
    columns = max(1, 1600 // width)
    sheet = Image.new("RGB", (columns*width, ceil(len(names)/columns)*height), PALETTE["n"][:3])
    draw = ImageDraw.Draw(sheet)
    for i, name in enumerate(names):
        x, y = (i % columns)*width, (i // columns)*height
        with Image.open(ROOT / config(area, name)["ziel"] / name) as img:
            for scale, center in ((3, width*3//8), (1, width*7//8)):
                tile = img.resize((img.width*scale, img.height*scale), Image.Resampling.NEAREST)
                sheet.paste(tile, (x+center-tile.width//2, y+(height-20-tile.height)//2), tile)
        draw.text((x+8, y+height-18), name, font=font, fill=PALETTE["F"][:3])
    path = ROOT / "docs/art" / f"bogen-{area}.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path)


if __name__ == "__main__":
    build(sys.argv[1])
