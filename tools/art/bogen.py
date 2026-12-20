"""Kontaktbogen in Listenreihenfolge, mit Original neben Vergrößerung."""
import argparse
import math
from PIL import Image, ImageDraw, ImageFont
from pixel import ROOT, entries, options


def sheet(area):
    items = list(entries(area))
    font = ImageFont.load_default()
    width = max(max(4*s[0]+22, math.ceil(font.getlength(n[:-4]))+12) for n,s,_ in items)
    height = 3*max(s[1] for _,s,_ in items)+32
    cols = min(len(items), max(1, 1500//width))
    canvas = Image.new('RGB', (width*cols, height*math.ceil(len(items)/cols)), '#0c120e')
    pen = ImageDraw.Draw(canvas)
    for i, (name, (w,h), _) in enumerate(items):
        x, y = i%cols*width+width//2, (i//cols+1)*height-24
        with Image.open(ROOT / options(area,name)['ziel'] / name) as im:
            big = im.resize((w*3,h*3), Image.Resampling.NEAREST)
            canvas.paste(big, (x-2*w-4,y-h*3), big)
            canvas.paste(im, (x+w+4,y-h), im)
        pen.text((x-font.getlength(name[:-4])/2,y+5),name[:-4],font=font,fill='#8aa89b')
    out = ROOT/'docs/art'
    out.mkdir(parents=True,exist_ok=True)
    canvas.save(out/f'bogen-{area}.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('bereich')
    sheet(parser.parse_args().bereich)
