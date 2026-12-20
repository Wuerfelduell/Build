"""Kontaktbogen mit echten Pixeln und dreifacher Vorschau."""
import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ROOT, ART, config


def sheet(area):
    font = ImageFont.load_default()
    layout = []
    x = y = height = 0
    for line in (ART/'listen'/(area+'.tsv')).read_text().splitlines():
        file = line.split('\t')[0]
        if file == 'Datei':
            continue
        im = Image.open(ROOT/config(area, file)['ziel']/file).convert('RGBA')
        width = max(190, im.width*4+32, int(font.getlength(file))+16)
        if x+width > 1330:
            x, y, height = 0, y+height, 0
        layout.append((x, y, file, im))
        height = max(height, im.height*3+39)
        x += width
    canvas = Image.new('RGB', (1330, y+height), '#0c120e')
    draw = ImageDraw.Draw(canvas)
    for x, y, file, im in layout:
        w, h = im.size
        large = im.resize((3*w, 3*h), Image.Resampling.NEAREST)
        canvas.paste(large, (x+10,y+10), large)
        canvas.paste(im, (x+22+3*w,y+10+2*h), im)
        draw.text((x+10,y+17+3*h), file, '#8aa89b', font=font)
    folder = ROOT/'docs/art'
    folder.mkdir(parents=True, exist_ok=True)
    canvas.save(folder/f'bogen-{area}.png')


if __name__ == '__main__':
    sheet(sys.argv[1])
