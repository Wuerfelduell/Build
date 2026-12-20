"""Gehzyklen mit sechs Bildern pro Sekunde. Mit --leute die Bewohner zeigen."""
import sys
from PIL import Image
from pixel import ROOT


def bild(namen):
    frame = Image.new('RGB', (22 * len(namen), 36), '#3c4a44')
    for index, name in enumerate(namen):
        with Image.open(ROOT / 'public/art/figuren' / f'{name}.png') as sprite:
            frame.paste(sprite, (3 + 22 * index, 2), sprite)
    return frame.resize((frame.width * 6, frame.height * 6), Image.Resampling.NEAREST)


def hueter():
    return [bild([f'hueter_{richtung}_geh_{schritt:02}'
                  for richtung in ('unten', 'links', 'oben', 'rechts')])
            for schritt in range(1, 5)] * 3


def leute():
    typen = ('schmied', 'fischer', 'maedchen', 'junge', 'schaeferin', 'totengraeber')
    # Die Kinder stehen nebeneinander und gehen um einen Schritt versetzt.
    return [bild([f'leute_{typ}_{richtung}_geh_{1 + (t + i) % 2:02}'
                  for i, typ in enumerate(typen)])
            for richtung in ('rechts', 'unten') for t in range(6)]


if __name__ == '__main__':
    bewohner = '--leute' in sys.argv[1:]
    frames = leute() if bewohner else hueter()
    datei = 'leute-gehen.gif' if bewohner else 'figuren-gehen.gif'
    # GIF speichert nur Hundertstel. Die zwölf Bilder dauern zusammen genau 2 s.
    frames[0].save(ROOT / 'docs/art' / datei, save_all=True,
                   append_images=frames[1:], duration=[170, 160, 170] * 4, loop=0)
