"""Kontaktbogen in Listenfolge, dreifach und in Spielgröße."""
import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ART, ROOT, settings

area = sys.argv[1]
items = []
for line in (ART / "listen" / (area + ".tsv")).read_text().splitlines():
    if line and not line.startswith(("#", "Datei\t")):
        name = line.split("\t")[0]
        items.append(Image.open(ROOT / settings(area, name)["ziel"] / name))
font = ImageFont.load_default()
cols = 8
width = max(max(i.width * 4 + 24, int(font.getlength(i.filename.split("/")[-1][:-4])) + 14) for i in items)
rows = [items[i:i+cols] for i in range(0, len(items), cols)]
heights = [3 * max(i.height for i in row) + 35 for row in rows]
sheet = Image.new("RGB", (cols * width, sum(heights)), "#0c120e")
draw = ImageDraw.Draw(sheet)
top = 0
for row, height in zip(rows, heights):
    for j, im in enumerate(row):
        x, y = j * width + width // 2, top + height - 24
        large = im.resize((im.width*3, im.height*3), Image.Resampling.NEAREST)
        sheet.paste(large, (x-2*im.width-4, y-large.height), large)
        sheet.paste(im, (x+im.width+4, y-im.height), im)
        label = im.filename.split("/")[-1][:-4]
        draw.text((x-font.getlength(label)/2, y+4), label, "#8aa89b", font=font)
    top += height
out = ROOT / "docs/art"
out.mkdir(parents=True, exist_ok=True)
sheet.save(out / f"bogen-{area}.png")
