"""Kontaktbogen in Listenreihenfolge, Pflanzen je fünf nebeneinander."""
import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ROOT, config
from pruefen import liste


def build(area):
    names = [row[0] for row in liste(area)]
    font = ImageFont.load_default()
    cols = 10
    width = max(100, max(int(font.getlength(n[:-4])) for n in names) + 10)
    positions = []
    index = 0
    for name in names:
        if name.startswith('pfl_') and name.endswith('_01.png'):
            index += -index % 5
        positions.append((width*(index % cols), index//cols))
        index += 1
    height = max(Image.open(ROOT / config(area,n)['ziel'] / n).height for n in names)*3 + 32
    sheet = Image.new('RGB', (cols*width, (positions[-1][1]+1)*height), '#0c120e')
    draw = ImageDraw.Draw(sheet)
    for name, (x, row) in zip(names, positions):
        with Image.open(ROOT / config(area,name)['ziel'] / name) as image:
            y = (row+1)*height - 24
            big = image.resize((3*image.width,3*image.height), Image.Resampling.NEAREST)
            left = x + (width-4*image.width-8)//2
            sheet.paste(big,(left,y-big.height),big)
            sheet.paste(image,(left+big.width+8,y-image.height),image)
            draw.text((x+(width-font.getlength(name[:-4]))//2,y+4),name[:-4],font=font,fill='#d6e3d4')
    target = ROOT / 'docs/art' / f'bogen-{area}.png'
    target.parent.mkdir(parents=True,exist_ok=True)
    sheet.save(target)


if __name__ == '__main__':
    build(sys.argv[1])
