import csv
import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ART, ROOT, config

area = sys.argv[1]
rows = (ART / 'listen' / (area + '.tsv')).read_text().splitlines()
names = [r[0] for r in csv.reader(rows, delimiter='\t') if r[0].endswith('.png')]
images = [Image.open(ROOT / config(area, n)['ziel'] / n) for n in names]
font = ImageFont.load_default()
cols = 8
width = max(4 * max(i.width for i in images) + 24, int(max(map(font.getlength, names))) + 14)
sheet = Image.new('RGB', (cols*width, sum(max(i.height for i in images[j:j+cols])*3+40
                                         for j in range(0,len(images),cols))), '#0c120e')
draw = ImageDraw.Draw(sheet)
y = 0
for j in range(0,len(images),cols):
    group = images[j:j+cols]
    y += 3*max(i.height for i in group)+12
    for col, im in enumerate(group):
        x = col*width + width//2
        w, h = im.size
        big = im.resize((3*w,3*h), Image.Resampling.NEAREST)
        sheet.paste(big, (x-2*w-5,y-3*h), big)
        sheet.paste(im, (x+w+5,y-h), im)
        label = names[j+col][:-4]
        draw.text((x-font.getlength(label)/2,y+5),label,font=font,fill='#d6e3d4')
    y += 28
dest = ROOT / 'docs/art' / f'bogen-{area}.png'
dest.parent.mkdir(parents=True,exist_ok=True)
sheet.save(dest)
