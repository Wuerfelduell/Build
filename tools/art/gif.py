"""Vier Ansichten gleichzeitig, sechs Bilder pro Sekunde im Mittel."""
from PIL import Image
from pixel import ROOT

frames = []
for step in range(1,5):
    frame = Image.new('RGB', (88,36), '#3c4a44')
    for index, direction in enumerate(('unten','links','oben','rechts')):
        sprite = Image.open(ROOT / 'public/art/figuren' / f'hueter_{direction}_geh_{step:02}.png')
        frame.paste(sprite, (3+22*index,2), sprite)
    frames.append(frame.resize((528,216), Image.Resampling.NEAREST))
# GIF speichert nur Hundertstel. Nach drei Zyklen sind genau 2 s vergangen.
frames *= 3
frames[0].save(ROOT / 'docs/art/figuren-gehen.gif', save_all=True,
               append_images=frames[1:], duration=[170,160,170]*4, loop=0)
