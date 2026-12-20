"""Kontaktbogen in Listenreihenfolge mit 3:1 und 1:1 nebeneinander."""
import csv
import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ART, ROOT, config


def build(area):
    rows = csv.reader((ART / "listen" / f"{area}.tsv").read_text().splitlines(),
                      delimiter="\t")
    font = ImageFont.load_default()
    layout = []
    x = y = height = 0
    last = None
    width = 2160
    for name, size, *_ in rows:
        if name.lower() == "datei":
            continue
        w, h = map(int, size.split("x"))
        group = name.split("_")[1] if name.startswith("kre_") else size
        cell = max(216, w * 4 + 30, int(font.getlength(name)) + 12)
        if last != group or x + cell > width:
            x, y = 0, y + height
            height = 0
        layout.append((x, y, cell, name))
        last = group
        x += cell
        height = max(height, 3 * h + 40)
    sheet = Image.new("RGB", (width, y + height), "#0c120e")
    draw = ImageDraw.Draw(sheet)
    for x, y, cell, name in layout:
        im = Image.open(ROOT / config(area, name)["ziel"] / name)
        w, h = im.size
        left = x + (cell - 4 * w - 12) // 2
        large = im.resize((w * 3, h * 3), Image.Resampling.NEAREST)
        sheet.paste(large, (left, y + 8), large)
        sheet.paste(im, (left + 3 * w + 12, y + 8 + 2 * h), im)
        draw.text((x + cell // 2, y + h * 3 + 16), name, fill="#8aa89b",
                  font=font, anchor="mt")
    dest = ROOT / "docs/art" / f"bogen-{area}.png"
    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest)


if __name__ == "__main__":
    build(sys.argv[1])
