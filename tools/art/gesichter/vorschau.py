"""Vergleich im Papierfenster. Ohne Argument die beiden Tafeln für den PR bauen."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[3]
PAPIER = '#e9dbb8'
ORDNER = ROOT / 'public/art/gesichter'
AUSDRUCK = 'ruhig misstrauisch freundlich angst zorn ertappt'.split()
LEUTE = sorted(f.stem.split('_')[1] for f in ORDNER.glob('*_ruhig.png'))


def zeichne(ziel, leute, spalten, faktor, alle=False, umriss=False, namen=False):
    felder = [(s, a) for s in leute for a in (AUSDRUCK if alle else ['ruhig'])]
    breite = 46 * faktor
    hoehe = 52 * faktor + (26 if namen else 0)
    zeilen = (len(felder) + spalten - 1) // spalten
    papier = Image.new('RGB', (breite * spalten, hoehe * zeilen), PAPIER)
    if namen:
        font = ImageFont.load_default(size=16)
        stift = ImageDraw.Draw(papier)
    for n, (slug, ausdruck) in enumerate(felder):
        im = Image.open(ORDNER / f'gesicht_{slug}_{ausdruck}.png')
        maske = im.getchannel('A')
        if umriss:
            im = Image.new('RGB', im.size, 'black')
        x, y = n % spalten * breite, n // spalten * hoehe
        size = (40 * faktor, 48 * faktor)
        papier.paste(im.resize(size, Image.Resampling.NEAREST), (x + 3*faktor, y + 2*faktor),
                     maske.resize(size, Image.Resampling.NEAREST))
        if namen:
            person = ROOT / f'content/dorf/bewohner/{slug}.json'
            name = json.loads(person.read_text())['name']
            stift.text((x+breite//2, y+hoehe-17), name, font=font, anchor='mm', fill='#2b2119')
    papier.save(ziel)


if __name__ == '__main__':
    if len(sys.argv) > 1:
        zeichne(sys.argv[1], LEUTE, 6, 3, alle=True)
    else:
        zeichne(ROOT / 'docs/art/gesichter-uebersicht.png', LEUTE, 5, 4, namen=True)
        zeichne(ROOT / 'docs/art/gesichter-silhouetten.png', LEUTE, len(LEUTE), 2, umriss=True)
