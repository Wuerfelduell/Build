import json
import sys
from PIL import Image, ImageDraw, ImageFont
from pixel import ROOT

area = sys.argv[1]
items = json.loads((ROOT / 'public/art/manifest' / (area+'.json')).read_text('utf8'))
font = ImageFont.load_default()
width = max(max(i['b']*4+24, int(font.getlength(i['datei'][:-4]))+16) for i in items)
height = max(i['h'] for i in items)*3+32
cols = max(1, 1500//width)
sheet = Image.new('RGB', (cols*width, ((len(items)+cols-1)//cols)*height), '#0c120e')
draw = ImageDraw.Draw(sheet)
for index, item in enumerate(items):
    img = Image.open(ROOT / item['ordner'] / item['datei'])
    x = index%cols*width + width//2
    y = (index//cols+1)*height-24
    for scale, left in [(3,x-2*img.width-4), (1,x+img.width+4)]:
        pic = img.resize((img.width*scale,img.height*scale), Image.Resampling.NEAREST)
        sheet.paste(pic, (left,y-pic.height), pic)
    label = item['datei'][:-4]
    draw.text((x-font.getlength(label)/2,y+5), label, '#8aa89b', font=font)
out = ROOT / 'docs/art' / f'bogen-{area}.png'
out.parent.mkdir(parents=True, exist_ok=True)
sheet.save(out)
