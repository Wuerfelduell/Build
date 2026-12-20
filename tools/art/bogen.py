import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ROOT, config, liste


def bogen(area):
    font = ImageFont.load_default()
    items = []
    x = y = height = 0
    for file, (w,h), _ in liste(area):
        width = max(174, w*4+22, int(font.getlength(file[:-4]))+12)
        if x + width > 1440:
            x, y, height = 0, y + height, 0
        items.append((x, y, file))
        height = max(height, 3*h+32)
        x += width
    sheet = Image.new('RGB', (1440, y+height), '#0c120e')
    draw = ImageDraw.Draw(sheet)
    for x,y,file in items:
        im = Image.open(ROOT / config(area,file)['ziel'] / file)
        w,h = im.size
        big = im.resize((w*3,h*3), Image.Resampling.NEAREST)
        sheet.paste(big,(x+6,y+6),big)
        sheet.paste(im,(x+14+3*w,y+6+2*h),im)
        draw.text((x+6,y+10+3*h),file[:-4],font=font,fill='#8aa89b')
    path = ROOT / 'docs/art' / f'bogen-{area}.png'
    path.parent.mkdir(parents=True,exist_ok=True)
    sheet.save(path)


if __name__ == '__main__':
    bogen(sys.argv[1])
