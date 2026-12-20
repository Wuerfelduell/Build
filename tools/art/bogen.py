"""Kontaktbogen in Listenreihenfolge mit 3×- und Originalansicht."""
import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ROOT, config
from pruefen import checklist


def sheet(area):
    rows = checklist(area)
    font = ImageFont.load_default()
    sizes = [tuple(map(int, r[1].replace('×', 'x').split('x'))) for r in rows]
    width = max(max(w for w, h in sizes)*4+24, int(max(font.getlength(r[0][:-4]) for r in rows))+12)
    height = max(h for w, h in sizes)*3+30
    cols = max(1, 1440 // width)
    board = Image.new('RGB', (cols*width, ((len(rows)+cols-1)//cols)*height), '#0c120e')
    pen = ImageDraw.Draw(board)
    for i, (name, *_) in enumerate(rows):
        im = Image.open(ROOT / config(area, name)['ziel'] / name)
        x = i % cols * width + width//2
        y = i // cols * height + height-23
        big = im.resize((im.width*3, im.height*3), Image.Resampling.NEAREST)
        board.paste(big, (x-im.width*2-4, y-big.height), big)
        board.paste(im, (x+im.width+4, y-im.height), im)
        pen.text((x-int(font.getlength(name[:-4]))//2, y+3), name[:-4], '#8aa89b', font)
    out = ROOT / 'docs/art' / f'bogen-{area}.png'
    out.parent.mkdir(parents=True, exist_ok=True)
    board.save(out)


if __name__ == '__main__':
    sheet(sys.argv[1])
