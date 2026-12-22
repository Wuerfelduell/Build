"""Direkt in Palettenzeichen schneiden. Beispiel: python3 tools/art/holzschnitte/proben.py"""
from pathlib import Path
import math
import sys
import tempfile
from PIL import Image, ImageDraw, ImageChops

ART = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ART))
from pixel import PALETTE, ROOT

blaetter = {}


def punkte(pts):
    if isinstance(pts, str):
        pts = list(map(float, pts.replace(',', ' ').split()))
    pts = list(pts)
    if isinstance(pts[0], (float, int)):
        pts = zip(pts[::2], pts[1::2], strict=True)
    return [(round(x), round(y)) for x, y in pts]


class Blatt:
    """Koordinaten in echten Pixeln, Punkt als Schnitt bis aufs Papier."""
    def __init__(self, kennung):
        self.id = kennung
        self.gross = kennung.startswith(('sieg-', 'nl-'))
        self.im = Image.new('L', (128, 80) if self.gross else (64, 48), ord('.'))
        self.d = ImageDraw.Draw(self.im)
        blaetter[kennung] = self

    def stiche(self):
        return self.l, self.p, self.o, self.r, self.a, self.q, self.h, self.k

    def l(self, pts, c='e', w=1):
        self.d.line(punkte(pts), ord(c), w, joint='curve')

    def k(self, pts, w=1):
        self.l(pts, '.', w)

    def p(self, pts, c='e', edge=None, w=1):
        self.d.polygon(punkte(pts), c and ord(c), edge and ord(edge), w)

    def r(self, x, y, X, Y, c='e', edge=None, w=1):
        self.d.rectangle(punkte([x,y,X,Y]), c and ord(c), edge and ord(edge), w)

    def o(self, x, y, rx, ry, c='e', edge=None, w=1):
        self.d.ellipse(punkte([x-rx,y-ry,x+rx,y+ry]), c and ord(c), edge and ord(edge), w)

    def a(self, x, y, rx, ry, start, end, c='e', w=1):
        self.d.arc(punkte([x-rx,y-ry,x+rx,y+ry]), start, end, ord(c), w)

    def q(self, pts, c='e', w=1):
        """Bézierbogen, auch als helle Kerbe möglich."""
        ps = punkte(pts)
        n = len(ps)-1
        def at(t):
            weights = [math.comb(n,i)*t**i*(1-t)**(n-i) for i in range(n+1)]
            return tuple(sum(f*v for f,v in zip(weights, axis)) for axis in zip(*ps))
        self.l([at(i/96) for i in range(97)], c, w)

    def h(self, pts, dx=1, dy=-2, gap=3, c='b', edge=None):
        """Parallelschnitt in geschlossener Kontur mit frei wählbarem Richtungsvektor."""
        pts = punkte(pts)
        mask = Image.new('1', self.im.size)
        ImageDraw.Draw(mask).polygon(pts, 1)
        lines = Image.new('1', self.im.size)
        pen = ImageDraw.Draw(lines)
        length = math.hypot(dx, dy)
        dx, dy = dx/length, dy/length
        reach = sum(self.im.size)
        for t in range(-reach,reach+1,gap):
            u,v = -dy*t, dx*t
            pen.line(punkte([u-dx*reach,v-dy*reach,u+dx*reach,v+dy*reach]), 1)
        mask = ImageChops.logical_and(mask, lines)
        self.im.paste(ord(c), (0,0,*self.im.size), mask)
        if edge:
            self.l(pts + pts[:1], edge)

    def spiegeln(self):
        self.im = self.im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        self.d = ImageDraw.Draw(self.im)

    def einsetzen(self, teil, x, y):
        self.im.paste(teil, (x,y), teil.point(lambda z: 0 if z == ord('.') else 255))

    def raster(self):
        bild = self.im.copy()
        d = ImageDraw.Draw(bild)
        if self.gross:
            # Kleine Versätze an beiden Kanten desselben Schnitts.
            seed = sum(map(ord, self.id))
            d.rectangle((0,0,127,79), outline=ord('.'), width=3)
            for seite in (0,1):
                for x in range(128):
                    sprung = (x+seed+8*seite)%37 < 9 or (x+seed)%61 < 4
                    y = 78*seite + int(sprung)*(1-2*seite)
                    d.line((x,y,x,y+1), ord('e'))
                for y in range(80):
                    x = 126*seite + int((y+seed+3*seite)%29 < 7)*(1-2*seite)
                    d.line((x,y,x+1,y), ord('e'))
        else:
            d.rectangle((0,0,63,47), outline=ord('.'), width=2)
        raw = bild.tobytes().decode('ascii')
        if self.id.startswith('traum-'):
            raw = raw.translate(str.maketrans('eb','cC'))
        return [raw[i:i+bild.width] for i in range(0,len(raw),bild.width)]

    def schreiben(self):
        ziel = ART/'quellen'/'holzschnitte'
        ziel.mkdir(parents=True, exist_ok=True)
        name = 'holz_'+self.id
        head = f'# {name} {self.im.width}x{self.im.height}'
        (ziel/(name+'.txt')).write_text('\n'.join([head,*self.raster()])+'\n')


def bogen(ziel=None, bilder=None, faktor=4, spalten=4):
    bilder = list(bilder or blaetter.values())
    w = max(b.im.width for b in bilder)*faktor + 16
    h = max(b.im.height for b in bilder)*faktor + 30
    blatt = Image.new('RGB', (w*spalten, h*math.ceil(len(bilder)/spalten)), '#e9dbb8')
    d = ImageDraw.Draw(blatt)
    for i, b in enumerate(bilder):
        raw = ''.join(b.raster())
        anteil = 100*(1-raw.count('.')/len(raw))
        print(b.id, round(anteil,1), ''.join(sorted(set(raw))))
        im = Image.new('RGBA', b.im.size)
        im.putdata([PALETTE[c] for c in raw])
        big = im.resize((im.width*faktor, im.height*faktor), Image.Resampling.NEAREST)
        x,y = i%spalten*w, i//spalten*h
        blatt.paste(big,(x+(w-big.width)//2,y+(h-18-big.height)//2),big)
        d.text((x+w//2,y+h-14),b.id,anchor='mt',fill='#4d4231')
    ziel = ziel or Path(tempfile.gettempdir())/(Path(sys.argv[0]).stem+'.png')
    blatt.save(ziel)
