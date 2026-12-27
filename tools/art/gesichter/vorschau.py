"""Ohne Argument die Übersicht bauen, mit Zielpfad alle Ausdrücke auf Papier (3×)."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[3]
PAPIER = '#e9dbb8'
ORDNER = ROOT / 'public/art/gesichter'
AUSDRUCK = 'ruhig misstrauisch freundlich angst zorn ertappt'.split()
BEWOHNER = sorted((ROOT / 'content/dorf/bewohner').glob('*.json'))


def bild(papier, person, ausdruck, x, y, faktor, silhouette=False):
    with Image.open(ORDNER / f'gesicht_{person.stem}_{ausdruck}.png') as quelle:
        gross = quelle.resize((40 * faktor, 48 * faktor), Image.Resampling.NEAREST)
    papier.paste('black' if silhouette else gross, (x, y, x + gross.width, y + gross.height),
                 gross.getchannel('A'))


def vergleich(ziel):
    papier = Image.new('RGB', (138 * len(AUSDRUCK), 156 * len(BEWOHNER)), PAPIER)
    for zeile, person in enumerate(BEWOHNER):
        for spalte, ausdruck in enumerate(AUSDRUCK):
            bild(papier, person, ausdruck, 138*spalte + 9, 156*zeile + 6, 3)
    papier.save(ziel)


def uebersicht():
    unten = 240 * ((len(BEWOHNER) + 4) // 5)
    papier = Image.new('RGB', (1000, unten + 88), PAPIER)
    stift = ImageDraw.Draw(papier)
    schrift = ImageFont.truetype(str(ROOT / 'public/fonts/pixelify-sans/pixelify-sans-latin-wght-normal.woff2'), 18)
    for n, person in enumerate(BEWOHNER):
        x, y = 200 * (n % 5), 240 * (n // 5)
        bild(papier, person, 'ruhig', x + 20, y + 10, 4)
        name = json.loads(person.read_text(encoding='utf-8'))['name']
        stift.text((x + 100, y + 220), name, font=schrift, anchor='mm', fill='#2b2119')
        # In derselben Reihenfolge alle schwarzen Umrisse in Originalgröße.
        bild(papier, person, 'ruhig', 50*n + 5, unten + 25, 1, silhouette=True)
    stift.line((20, unten + 9, 980, unten + 9), fill='#8a6a40')
    papier.save(ROOT / 'docs/art/gesichter-uebersicht.png')


if __name__ == '__main__':
    if len(sys.argv) > 1:
        vergleich(sys.argv[1])
    else:
        uebersicht()
