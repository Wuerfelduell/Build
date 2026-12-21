"""Pixel pieces for the grimoire UI skin (src/ui/grimoire.css): leather, paper, brass, wax.

Every image is drawn at 1x and shown at the raster scale (--u, 2-4 screen pixels per pixel).
Run: python3 tools/art/grimoire.py  (writes public/ui/grimoire/*.png)
"""
import random
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'public' / 'ui' / 'grimoire'
OUT.mkdir(parents=True, exist_ok=True)

LEDER = [(61, 31, 28), (52, 26, 24), (70, 36, 31), (92, 47, 40), (44, 22, 21)]
LEDER_DUNKEL = (26, 15, 14)
MESSING = {'h': (243, 217, 138), 'l': (211, 173, 85), 'm': (156, 122, 51), 'd': (90, 67, 24)}
PAPIER = [(233, 219, 184), (229, 214, 178), (223, 206, 166), (236, 224, 192)]
PAPIER_SCHATTEN = (208, 189, 146)
TINTE = (43, 29, 20)
WACHS = {'h': (214, 82, 60), 'm': (163, 41, 29), 'd': (94, 22, 16), 'k': (58, 12, 8)}


def neu(w, h, c=(0, 0, 0, 0)):
    return Image.new('RGBA', (w, h), c)


def leder_textur(im, x0, y0, w, h, seed):
    r = random.Random(seed)
    px = im.load()
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            v = r.random()
            px[x, y] = LEDER[0] + (255,) if v < .55 else LEDER[1] + (255,) if v < .78 else LEDER[2] + (255,) if v < .93 else LEDER[3] + (255,) if v < .97 else LEDER[4] + (255,)


def papier_textur(im, x0, y0, w, h, seed):
    r = random.Random(seed)
    px = im.load()
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            v = r.random()
            px[x, y] = PAPIER[0] + (255,) if v < .7 else PAPIER[1] + (255,) if v < .86 else PAPIER[2] + (255,) if v < .95 else PAPIER[3] + (255,)


def ecke(im, x, y, fx, fy):
    px = im.load()
    for i in range(6):
        for j in range(6 - i):
            c = MESSING['h'] if i + j < 2 else MESSING['l'] if i == 0 or j == 0 else MESSING['m']
            px[x + fx * i, y + fy * j] = c + (255,)
    px[x + fx * 5, y] = MESSING['d'] + (255,)
    px[x, y + fy * 5] = MESSING['d'] + (255,)


def rahmen_leder():
    """24x24 nine-slice (slice 8): dark rim, leather, brass corners, stitching; centre left transparent for the page."""
    w = 24
    im = neu(w, w)
    leder_textur(im, 0, 0, w, w, 1)
    px = im.load()
    for i in range(w):
        for (x, y) in [(i, 0), (i, w - 1), (0, i), (w - 1, i)]:
            px[x, y] = LEDER_DUNKEL + (255,)
    for i in range(1, w - 1):
        px[i, 1] = LEDER[3] + (255,)
    for i in range(3, w - 3, 2):
        for (x, y) in [(i, 3), (i, w - 4), (3, i), (w - 4, i)]:
            px[x, y] = MESSING['m'] + (255,)
    # inner shadow line where the page sits
    for i in range(7, w - 7):
        for (x, y) in [(i, 7), (7, i)]:
            px[x, y] = LEDER_DUNKEL + (255,)
    for y in range(8, w - 8):
        for x in range(8, w - 8):
            px[x, y] = (0, 0, 0, 0)
    ecke(im, 1, 1, 1, 1); ecke(im, w - 2, 1, -1, 1); ecke(im, 1, w - 2, 1, -1); ecke(im, w - 2, w - 2, -1, -1)
    im.save(OUT / 'rahmen-leder.png')


def riemen():
    """32x12 tile for the strap across the top: leather with stitching and a dark lower edge."""
    im = neu(32, 12)
    leder_textur(im, 0, 0, 32, 12, 2)
    px = im.load()
    for x in range(32):
        px[x, 0] = LEDER[3] + (255,)
        px[x, 11] = LEDER_DUNKEL + (255,)
        px[x, 10] = LEDER[4] + (255,)
        if x % 3 == 0:
            px[x, 2] = MESSING['m'] + (255,)
            px[x, 8] = MESSING['m'] + (255,)
    im.save(OUT / 'riemen.png')


def leder():
    im = neu(32, 32)
    leder_textur(im, 0, 0, 32, 32, 3)
    im.save(OUT / 'leder.png')


def papier():
    im = neu(32, 32)
    papier_textur(im, 0, 0, 32, 32, 4)
    im.save(OUT / 'papier.png')


def zettel():
    """12x12 nine-slice (slice 4): a paper slip with a shadow edge right and below."""
    im = neu(12, 12)
    papier_textur(im, 0, 0, 11, 11, 5)
    px = im.load()
    for i in range(1, 12):
        px[11, i] = (0, 0, 0, 90)
        px[i, 11] = (0, 0, 0, 90)
    for i in range(11):
        px[10, i] = PAPIER_SCHATTEN + (255,)
        px[i, 10] = PAPIER_SCHATTEN + (255,)
    im.save(OUT / 'zettel.png')


def tinte():
    """12x12 nine-slice (slice 4): an ink box on the page, lines overshooting at two corners like a drawn frame."""
    im = neu(12, 12)
    px = im.load()
    for i in range(1, 11):
        for (x, y) in [(i, 1), (i, 10), (1, i), (10, i)]:
            px[x, y] = TINTE + (255,)
    px[0, 1] = TINTE + (255,); px[1, 0] = TINTE + (255,); px[11, 10] = TINTE + (255,); px[10, 11] = TINTE + (255,)
    for y in range(2, 10):
        for x in range(2, 10):
            px[x, y] = (255, 250, 235, 70)
    im.save(OUT / 'tinte.png')


def tinte_rot():
    im = Image.open(OUT / 'tinte.png').copy()
    px = im.load()
    for y in range(12):
        for x in range(12):
            if px[x, y][:3] == TINTE:
                px[x, y] = (142, 42, 32, 255)
            elif px[x, y][3] == 70:
                px[x, y] = (200, 80, 50, 40)
    im.save(OUT / 'tinte-rot.png')


def knopf(name, fill, rim, shade, hi):
    """12x12 nine-slice (slice 4): a pressed paper tab with an ink rim and a darker foot."""
    im = neu(12, 12)
    px = im.load()
    for y in range(12):
        for x in range(12):
            corner = (x in (0, 11)) and (y in (0, 11))
            if corner:
                continue
            edge = x in (0, 11) or y in (0, 11)
            px[x, y] = (rim if edge else shade if y >= 9 else hi if y == 1 else fill) + (255,)
    im.save(OUT / f'{name}.png')


def siegel():
    """16x16 nine-slice (slice 6): red wax, rounded, a lighter rim at the top left."""
    im = neu(16, 16)
    px = im.load()
    for y in range(16):
        for x in range(16):
            dx = min(x, 15 - x); dy = min(y, 15 - y)
            if dx + dy < 3:
                continue
            outer = dx == 0 or dy == 0 or dx + dy == 3
            c = WACHS['k'] if outer else WACHS['d'] if (y >= 13 or x >= 13) else WACHS['h'] if (y <= 2 or x <= 2) else WACHS['m']
            px[x, y] = c + (255,)
    im.save(OUT / 'siegel.png')


def taste():
    """8x9 nine-slice (slice 3): a small key cap of bone."""
    im = neu(8, 9)
    px = im.load()
    for y in range(9):
        for x in range(8):
            if (x in (0, 7)) and (y in (0, 8)):
                continue
            edge = x in (0, 7) or y in (0, 8)
            px[x, y] = ((40, 28, 18) if edge else (190, 170, 128) if y >= 6 else (240, 228, 196)) + (255,)
    im.save(OUT / 'taste.png')


if __name__ == '__main__':
    rahmen_leder(); riemen(); leder(); papier(); zettel(); tinte(); tinte_rot(); siegel(); taste()
    knopf('knopf', (236, 224, 192), TINTE, (196, 176, 134), (250, 242, 220))
    knopf('knopf-hover', (246, 232, 190), (142, 42, 32), (205, 170, 120), (255, 248, 226))
    knopf('knopf-aus', (214, 202, 172), (140, 124, 98), (196, 182, 150), (220, 210, 184))
    knopf('reiter', (208, 189, 146), TINTE, (180, 160, 120), (226, 210, 172))
    knopf('reiter-an', (236, 224, 192), TINTE, (236, 224, 192), (250, 242, 220))
    print('ok', sorted(p.name for p in OUT.iterdir()))
