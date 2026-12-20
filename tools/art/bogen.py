"""Kontaktbogen in Listenreihenfolge mit zwei Maßstäben."""
import csv
import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ART, ROOT, settings


def render(area):
    with (ART / "listen" / (area + ".tsv")).open(encoding="utf8") as file:
        names = [row[0] for row in csv.reader(file, delimiter="\t") if row[0] != "Datei"]
    font = ImageFont.load_default()
    images = [Image.open(ROOT / settings(area, n)["ziel"] / n) for n in names]
    width = max(max(im.width*4 + 24 for im in images),
                max(int(font.getlength(n))+12 for n in names))
    cols = max(1, 1500 // width)
    rows = [images[i:i+cols] for i in range(0, len(images), cols)]
    heights = [max(im.height for im in row)*3 + 38 for row in rows]
    sheet = Image.new("RGB", (width*cols, sum(heights)), "#0c120e")
    draw = ImageDraw.Draw(sheet)
    y = 0
    for i, (row, height) in enumerate(zip(rows, heights)):
        y += height
        for j, im in enumerate(row):
            x = j*width + width//2
            large = im.resize((im.width*3, im.height*3), Image.Resampling.NEAREST)
            sheet.paste(large, (x-im.width*2-4, y-24-large.height), large)
            sheet.paste(im, (x+im.width+4, y-24-im.height), im)
            name = names[i*cols+j]
            draw.text((x-int(font.getlength(name))//2, y-18), name, "#8aa89b", font=font)
    dest = ROOT / "docs/art" / f"bogen-{area}.png"
    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest)


if __name__ == "__main__":
    render(sys.argv[1])
