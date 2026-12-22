"""Die Gebäude von Letzthof als ganze Bilder: Häuser in fünf Bauweisen, die Werkstatt, die Kapelle.

Früher setzte das Spiel jedes Haus aus denselben Dach- und Wandkacheln zusammen, alle sahen gleich aus. Hier wird
jedes Haus am Stück gezeichnet (Palette aus palette.txt, 1x, Licht von links oben) und als eigener Atlas abgelegt.

    python3 tools/art/bauten.py     (schreibt public/art/atlas/bauten.png + .json)

Namen: haus_<bauart>_<l|r>_<zustand>   l/r = Tür in der zweiten / dritten Kachel
       zustand: heil, frost, leer (vom Nebel geholt), kaputt (Dach offen)
       werkstatt_<heil|frost>, kapelle_<heil|frost>, und je Haus / Werkstatt / Kapelle ..._licht (nur die hellen Fenster)
"""
import json
import random
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PAL = {}
for zeile in (ROOT / "tools/art/palette.txt").read_text(encoding="utf8").splitlines():
    t = zeile.split()
    if len(t) >= 2 and len(t[0]) == 1 and t[1].startswith("#"):
        PAL[t[0]] = tuple(int(t[1][i:i + 2], 16) for i in (1, 3, 5)) + (255,)
LEER = (0, 0, 0, 0)
SCHNEE = [PAL["w"], (186, 204, 200, 255), PAL["F"]]


class Blatt:
    """Ein Bild mit Zeichenhilfen; Koordinaten außerhalb werden ignoriert."""

    def __init__(self, w, h, seed):
        self.im = Image.new("RGBA", (w, h), LEER)
        self.px = self.im.load()
        self.w, self.h = w, h
        self.r = random.Random(seed)
        self.dach = set()   # Dachpunkte (für Schnee und Löcher)

    def p(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = PAL[c] if isinstance(c, str) else c

    def da(self, x, y):
        return 0 <= x < self.w and 0 <= y < self.h and self.px[x, y][3] > 0

    def box(self, x0, y0, w, h, c):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.p(x, y, c)

    def umriss(self):
        """Ein Pixel Umriss außen herum, unten keiner (das Haus steht auf dem Boden)."""
        rand = [(x, y) for y in range(self.h) for x in range(self.w) if not self.da(x, y)
                and any(self.da(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
        for x, y in rand:
            if not (self.da(x, y - 1) and y >= self.h - 1):
                self.p(x, y, "k")


# ---------- Flächen ----------

def dachfarbe(b, art, x, y, u, v, schatten):
    """Farbe eines Dachpunkts. u läuft am First entlang, v vom First zur Traufe."""
    r = b.r.random()
    if art == "stroh":
        halm = (u * 7 + (u // 3) * 5) % 11
        reihe = v % 9
        c = "O" if halm in (0, 4) else "o" if halm in (1, 5, 6, 8) else "y" if halm in (2, 9) else "B"
        if reihe == 8 or (reihe == 7 and halm % 2):
            c = "b" if c in "Oo" else "e"
        if r < .025:
            c = "M"
        return {"O": "o", "o": "B", "y": "B", "B": "b", "b": "e", "M": "m"}.get(c, c) if schatten else c
    if art == "schindel":   # kleine Holzschindeln, grau verwittert
        reihe = v // 5
        k = (u + (reihe % 2) * 3) % 6
        c = "s" if v % 5 == 4 or k == 5 else "S" if (u // 6 * 7 + reihe * 3) % 5 else "T"
        if v % 5 == 0 and k < 5 and c == "S" and r < .4:
            c = "T"
        if r < .03:
            c = "m"
        return {"T": "S", "S": "s", "s": "e"}.get(c, c) if schatten else c
    if art == "ziegel":     # stumpfrote Pfannen
        reihe = v // 5
        k = (u + (reihe % 2) * 2) % 5
        t = (u // 5 * 3 + reihe * 7) % 7
        rost = (124, 54, 42, 255)
        c = "r" if v % 5 == 4 or k == 4 else "R" if t in (0, 3) else rost if t != 5 else "B"
        if r < .02:
            c = "m"
        return {"R": "r", rost: "r", "B": "r", "r": "e", "m": "l"}.get(c, c) if schatten else c
    if art == "moos":       # Grassodendach
        n = (u * 5 + v * 3 + (u // 4) * 7) % 13
        c = "M" if n in (0, 5) else "m"
        if v % 7 == 6 and n % 3:
            c = "l"
        if r < .012:
            c = "g"
        elif r < .018:
            c = "w"
        elif r < .15:
            c = "l"
        return {"g": "M", "M": "m", "m": "l", "l": "d", "w": "F"}.get(c, c) if schatten else c
    # schiefer: blaugrau, für Werkstatt und Kapelle
    reihe = v // 6
    k = (u + (reihe % 2) * 4) % 8
    c = "c" if v % 6 == 5 or k == 7 else "f" if (u // 8 * 5 + reihe * 3) % 4 else "S"
    if v % 6 == 0 and k < 6 and c == "f":
        c = "C" if r < .3 else "S" if r < .5 else "f"
    if r < .012:
        c = "m"
    return {"S": "f", "C": "f", "f": "s", "s": "c"}.get(c, c) if schatten else c


def traufdach(b, x0, y0, w, h, art, ein=7):
    """Dach mit First quer zum Betrachter: oben schmaler, unten mit Überstand."""
    for v in range(h):
        ende = round(ein * (1 - v / (h - 1)) ** 1.1)
        for x in range(x0 + ende, x0 + w - ende):
            rechts = x0 + w - ende - x
            c = dachfarbe(b, art, x, y0 + v, x - x0, v, rechts <= 5)
            if v <= 1:
                c = {"stroh": "O", "schindel": "T", "ziegel": "a", "moos": "M", "schiefer": "T"}[art] if v == 0 else {"stroh": "o", "schindel": "S", "ziegel": "R", "moos": "M", "schiefer": "S"}[art]
            if v == h - 1:
                c = "k"
            if v == h - 2:
                c = {"stroh": "b", "schindel": "s", "ziegel": "r", "moos": "d", "schiefer": "c"}[art]
            b.p(x, y0 + v, c)
            b.dach.add((x, y0 + v))
    if art in ("stroh", "moos"):   # ausgefranste Traufe
        for x in range(x0, x0 + w):
            if (x * 7) % 5 < 2:
                b.p(x, y0 + h, "B" if art == "stroh" else "m")
                b.p(x, y0 + h - 1, "b" if art == "stroh" else "l")


def giebeldach(b, x0, y0, w, tief, steil, art):
    """Dach mit First nach hinten: linke Fläche hell, rechte im Schatten, Giebel vorn (Dreieck bleibt frei)."""
    m = w // 2
    for x in range(w):
        d = min(x, w - 1 - x)
        kante = y0 + tief + steil - round(d * steil / (m - 1))
        for v in range(tief):
            y = kante - v
            c = dachfarbe(b, art, x, y, v, m - 1 - d, x >= m)
            if v <= 1:
                c = "b" if v == 0 else "o" if x < m else "B"
            if d >= m - 2:
                c = {"stroh": "O", "schindel": "T", "ziegel": "R", "moos": "M", "schiefer": "T"}[art]
            b.p(x0 + x, y, c)
            b.dach.add((x0 + x, y))
    return [y0 + tief + steil - round(min(x, w - 1 - x) * steil / (m - 1)) for x in range(w)]


def wand(b, x0, y0, w, h, art):
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            i, j = x - x0, y - y0
            r = b.r.random()
            if art == "bretter":
                brett = i // 6
                c = "e" if i % 6 == 5 else "b" if (brett * 5) % 3 == 0 else "B"
                if c == "B" and i % 6 == 0:
                    c = "o" if r < .5 else "B"
                if r < .04:
                    c = "e"
            elif art == "putz":    # Lehmputz, das Fachwerk kommt darüber
                c = "h" if r < .62 else "H" if r < .94 else "T"
                if j > h - 5 and r < .5:
                    c = "H"
            elif art == "bohlen":  # liegende Stämme
                c = ("o", "B", "B", "b", "e")[j % 5]
                if r < .06:
                    c = "b"
            else:                  # Bruchstein
                reihe = j // 5
                k = (i + (reihe % 2) * 4 + (reihe * 3) % 2) % 9
                stein = (i + (reihe % 2) * 4) // 9
                c = "s" if j % 5 == 4 or k == 8 else ("S", "S", "T", "H")[(stein * 7 + reihe * 5) % 4] if j % 5 == 0 or k == 0 else ("S", "S", "s", "S")[(stein * 7 + reihe * 5) % 4]
                if r < .03:
                    c = "m"
            if i >= w - 3:         # rechte Kante im Schatten
                c = {"o": "B", "B": "b", "b": "e", "h": "H", "H": "S", "T": "S", "S": "s"}.get(c, c)
            if j < 3:              # Schatten der Traufe
                c = {"o": "b", "B": "e", "b": "e", "h": "S", "H": "S", "T": "s", "S": "s", "s": "k"}.get(c, c)
            b.p(x, y, c)
    for x in range(x0, x0 + w):    # Sockel
        b.p(x, y0 + h - 1, "s" if (x * 5) % 7 else "S")


def balken(b, x0, y0, w, h, tuer):
    """Fachwerk über dem Putz: Ständer, Riegel, eine Strebe je Seite."""
    for x in (x0, x0 + 1, x0 + w - 2, x0 + w - 1, tuer - 8, tuer + 7, x0 + w // 2 if abs(x0 + w // 2 - tuer) > 10 else x0):
        for y in range(y0, y0 + h - 1):
            b.p(x, y, "b" if x < x0 + w - 2 else "e")
    for x in range(x0, x0 + w):
        b.p(x, y0 + 3, "b")
        b.p(x, y0 + 4, "e")
    for i in range(h - 7):
        b.p(x0 + 3 + i // 2, y0 + h - 3 - i, "b")
        b.p(x0 + w - 4 - i // 2, y0 + h - 3 - i, "e")


def tuer(b, m, unten, h=18, w=11, art="holz", offen=False):
    x0 = m - w // 2
    for j in range(h):
        y = unten - h + 1 + j
        ein = 2 if j == 0 else 1 if j == 1 else 0
        for i in range(-1 + ein, w + 1 - ein):
            x = x0 + i
            if i in (-1 + ein, w - ein) or j == 0:
                c = "k"
            elif offen:
                c = "k" if i > 2 else "n"
            else:
                c = "o" if i % 4 == 0 else "e" if i % 4 == 3 else "B"
                if j in (5, 13) and i < w - 2:
                    c = "s"
            b.p(x, y, c)
    if not offen:
        b.p(x0 + w - 3, unten - h // 2 + 1, "Y" if art == "kapelle" else "T")
    b.box(x0 - 1, unten, w + 2, 1, "S")


def fenster(b, x0, y0, w, h, licht, rahmen="e", laden=False, zu=False):
    """Fenster; die hellen Punkte kommen zusätzlich auf das Lichtblatt."""
    b.box(x0 - 1, y0 - 1, w + 2, h + 2, rahmen)
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            kreuz = x - x0 == w // 2 or y - y0 == h // 2
            if zu:
                b.p(x, y, "b" if (x - x0) % 3 else "e")
                continue
            b.p(x, y, rahmen if kreuz else "C" if (x - x0) + (y - y0) < 3 else "c")
            if licht is not None and not kreuz:
                licht.p(x, y, "Y" if (x - x0) + (y - y0) < 3 else "A")
    b.box(x0 - 1, y0 + h + 1, w + 2, 1, "o")
    if laden:
        for s in (x0 - 4, x0 + w + 1):
            for y in range(y0 - 1, y0 + h + 1):
                for i in range(3):
                    b.p(s + i, y, "m" if (y + i) % 3 else "l")


def kamin(b, x, y, h=11):
    for j in range(h):
        for i in range(7):
            c = "s" if j % 4 == 3 or (i + (j // 4) * 3) % 5 == 4 else "S" if i < 5 else "s"
            b.p(x + i, y + j, c)
    b.box(x - 1, y, 9, 2, "T")
    b.box(x + 1, y, 5, 1, "k")
    b.box(x + 6, y, 2, 2, "S")


# ---------- Zustände ----------

def flecken(seed, zelle=7):
    """Weiches Rauschen (0..1) auf einem Gitter: zusammenhängende Flecken statt Körnung."""
    def g(i, j):
        return random.Random(seed * 7919 + i * 131 + j * 17).random()

    def f(x, y):
        i, j, u, v = x // zelle, y // zelle, (x % zelle) / zelle, (y % zelle) / zelle
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
    return f


def schnee(b, seed):
    """Schnee liegt dick am First und bricht nach unten in Flecken auf; unter jedem Rand ein Schatten."""
    f = flecken(seed)
    oben, unten = {}, {}
    for x, y in b.dach:
        oben[x] = min(oben.get(x, 999), y)
        unten[x] = max(unten.get(x, 0), y)
    liegt = {(x, y) for x, y in b.dach if y - oben[x] < 4 or unten[x] - y < 2 + (x * 3) % 3
             or f(x, y) > .16 + .5 * (y - oben[x]) / max(1, unten[x] - oben[x])}
    for x, y in liegt:
        rand = (x, y + 1) not in liegt
        rechts = (x + 1, y) not in liegt
        b.p(x, y, SCHNEE[2] if rand else SCHNEE[1] if rechts or f(x + 40, y + 9) > .6 else SCHNEE[0])
    for y in range(b.h):       # Eiszapfen an der Traufe
        for x in range(b.w):
            if (x, y) in b.dach and (x, y + 1) not in b.dach and b.da(x, y + 1) and (x * 5) % 4 == 0:
                for j in range(1 + (x * 7) % 3):
                    b.p(x, y + 1 + j, "w" if j == 0 else "F")


def loch(b, cx, cy, rx, ry, seed):
    """Eingebrochenes Dach: ausgefranster Rand, darunter Sparren und Latten im Dunkeln."""
    f = flecken(seed + 5, 6)
    for x, y in list(b.dach):
        d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + (f(x, y) - .5) * 1.5
        if d < 1:
            sparren, latte = (x - cx + (y - cy) // 5) % 9 in (0, 1), (y - cy) % 8 == 0
            b.p(x, y, "B" if sparren and f(x + 9, y) > .3 else "b" if sparren or (latte and f(x, y + 30) > .45) else "k" if d < .75 else "e")
        elif d < 1.22:
            b.p(x, y, "b" if y < cy else "e")


def grau(b):
    """Vom Nebel geholt: die Farbe ist mitgegangen."""
    for y in range(b.h):
        for x in range(b.w):
            r, g, bl, a = b.px[x, y]
            if a:
                m = (r * 3 + g * 5 + bl * 2) // 10
                b.px[x, y] = ((r + m * 3) // 4 * 78 // 100, (g + m * 3) // 4 * 86 // 100, (bl + m * 3) // 4 * 84 // 100, a)


# ---------- Bauten ----------

BAUARTEN = {
    # Dach, Wand, Form, Kaminseite
    "stroh": ("stroh", "bretter", "traufe", 1),
    "schindel": ("schindel", "bohlen", "traufe", -1),
    "fachwerk": ("ziegel", "putz", "giebel", 1),
    "moos": ("moos", "stein", "traufe", 1),
    "ziegel": ("ziegel", "putz", "traufe", -1),
    "giebel": ("schindel", "bretter", "giebel", -1),
}
HW, HH = 74, 74   # die 64 Pixel der vier Kacheln sitzen mittig, Fuß unten


def haus(art, seite, zustand):
    dach, w_art, form, ks = BAUARTEN[art]
    seed = sum(map(ord, art)) * 7 + (3 if seite == "r" else 0)
    b, licht = Blatt(HW, HH, seed), Blatt(HW, HH, 1)
    x0, u = 5, HH - 1
    t = x0 + (24 if seite == "l" else 40)
    leer = zustand in ("leer", "kaputt")
    if form == "traufe":
        wand(b, x0 + 2, u - 22, 60, 23, w_art)
        if art == "ziegel":
            balken(b, x0 + 2, u - 22, 60, 23, t)
        kamin(b, x0 + (46 if ks > 0 else 12), u - 64, 14)
        traufdach(b, x0 - 3, u - 55, 70, 36, dach, 8 if dach != "moos" else 5)
        tuer(b, t, u, 17, offen=zustand == "leer")
        fx = [x0 + 47, x0 + 6] if seite == "l" else [x0 + 10, x0 + 50]
        for i, x in enumerate(fx):
            fenster(b, x, u - 14, 7 if i == 0 or seite == "r" else 6, 7, None if leer else licht, laden=art in ("ziegel", "moos") and i == 0, zu=leer and i == 0)
    else:
        kante = giebeldach(b, x0 - 3, u - 66, 70, 26, 24, dach)
        for i in range(3, 67):     # Giebelwand unter der Dachkante
            x = x0 - 3 + i
            oben = kante[i] + 1
            for y in range(oben, u - 21):
                j = y - oben
                n = b.r.random()
                if w_art == "putz":
                    c = "S" if j < 2 else "h" if n < .6 else "H"
                else:
                    c = "e" if (i % 6) == 5 or j < 2 else "b" if (i // 6 * 5) % 3 == 0 else "B"
                b.p(x, y, c)
        wand(b, x0, u - 21, 64, 22, w_art)
        for x in range(x0, x0 + 64):
            b.p(x, u - 22, "b"); b.p(x, u - 21, "e")
        if w_art == "putz":
            balken(b, x0, u - 22, 64, 23, t)
            for i in range(14):
                b.p(x0 + 31 - i, u - 36 + i, "b"); b.p(x0 + 32 + i, u - 36 + i, "b")
        # Dachkante noch einmal darüber, damit die Wand sauber endet
        for i, y in enumerate(kante):
            b.p(x0 - 3 + i, y, "e"); b.p(x0 - 3 + i, y - 1, "o" if i < 35 else "B")
        fenster(b, x0 + 29, u - 32, 5, 6, None if leer else licht)
        tuer(b, t, u, 17, offen=zustand == "leer")
        for x in ([x0 + 46] if seite == "l" else [x0 + 11]):
            fenster(b, x, u - 14, 7, 7, None if leer else licht, laden=True, zu=leer)
        kamin(b, x0 + (44 if ks > 0 else 12), u - 60, 12)
    if zustand == "frost":
        schnee(b, seed)
    if zustand == "kaputt":
        loch(b, x0 + (46 if seite == "l" else 18), u - 38, 15, 13, seed)
    if zustand == "leer":
        loch(b, x0 + (52 if seite == "l" else 14), u - 42, 6, 7, seed)
        grau(b)
    b.umriss()
    return b.im, licht.im


def werkstatt(zustand):
    """Sieben Kacheln breit, vier tief: Schieferdach mit zwei Gauben, schwerer Kamin, Bruchstein, ein Schild."""
    w, h = 124, 98
    b, licht = Blatt(w, h, 77), Blatt(w, h, 1)
    x0, u = 6, h - 1
    kamin(b, x0 + 88, 1, 26)
    b.box(x0 + 87, 12, 9, 1, "T")
    wand(b, x0 + 2, u - 27, 108, 28, "stein")
    traufdach(b, x0 - 4, 16, 120, 56, "schiefer", 13)
    for gx in (x0 + 18, x0 + 78):      # Gauben
        for i in range(20):
            d = min(i, 19 - i)
            for y in range(48 - d, 62):
                if y - (48 - d) < 3:
                    b.p(gx + i, y, "T" if y == 48 - d and i < 10 else "f" if i < 10 else "s")
                elif 2 <= i < 18:
                    b.p(gx + i, y, "b" if (i % 5) else "e")
        fenster(b, gx + 7, 50, 6, 8, licht)
        b.dach -= {(gx + i, y) for i in range(20) for y in range(48 - min(i, 19 - i) + 3, 62)}
    # Ranken an der linken Ecke
    r = random.Random(4)
    for _ in range(95):
        x, y = x0 + 1 + int(abs(r.gauss(0, 6))), u - r.randrange(30)
        b.p(x, y, r.choice("MmmlM"))
    m = x0 + 56
    # Portal: Steinbogen um die Tür, zwei Stufen
    for j in range(24):
        for i in range(-10, 11):
            if j < 4 and abs(i) > 6 + j:
                continue
            b.p(m + i, u - 23 + j, "T" if (i + j * 3) % 5 and j % 4 else "S")
    tuer(b, m, u, 20, 13)
    for x in (x0 + 16, x0 + 82):
        fenster(b, x, u - 16, 11, 10, licht, "e")
        b.box(x - 2, u - 4, 15, 1, "T")
    # Schild: ein Kolben am Eisenarm
    b.box(m + 13, u - 24, 9, 1, "k")
    b.box(m + 15, u - 23, 7, 8, "b"); b.box(m + 16, u - 22, 5, 6, "B")
    for dx, dy, c in ((2, 1, "T"), (2, 2, "T"), (1, 3, "g"), (2, 3, "g"), (3, 3, "g"), (1, 4, "M"), (2, 4, "g"), (3, 4, "M")):
        b.p(m + 16 + dx, u - 22 + dy, c)
    if zustand == "frost":
        schnee(b, 9)
    b.umriss()
    return b.im, licht.im


def kapelle(zustand):
    """Fünf Kacheln breit: Giebel zum Platz, hoher Turm mit offener Glockenstube, schmale Fenster."""
    w, h = 92, 128
    b, licht = Blatt(w, h, 5), Blatt(w, h, 1)
    x0, u = 6, h - 1
    kante = giebeldach(b, x0 - 3, u - 92, 86, 38, 32, "schiefer")
    for i in range(3, 83):
        x = x0 - 3 + i
        reihe0 = kante[i] + 1
        for y in range(reihe0, u + 1):
            j = u - y
            k = (i + (j // 6 % 2) * 5) % 10
            n = b.r.random()
            c = "s" if j % 6 == 5 or k == 9 else "T" if (j % 6 == 4 or k == 0) and n < .7 else "S"
            if y - reihe0 < 3:
                c = "s"
            if n < .02 or (j < 8 and n < .12):
                c = "m"
            b.p(x, y, c)
    for i, y in enumerate(kante):
        b.p(x0 - 3 + i, y, "k"); b.p(x0 - 3 + i, y - 1, "T" if i < 43 else "S")
    m = x0 + 40
    b.dach = {(x, y) for x, y in b.dach if not m - 12 <= x < m + 12}
    # Turm in der Mitte
    for y in range(26, u - 28):
        for x in range(m - 12, m + 12):
            j, i = y - 26, x - m + 12
            c = "s" if j % 6 == 5 or (i + (j // 6 % 2) * 4) % 9 == 8 else "T" if i < 3 else "S" if i < 19 else "s"
            b.p(x, y, c)
    for v in range(26):                # spitzer Helm
        half = round(v * 15 / 25)
        for x in range(m - half, m + half):
            c = dachfarbe(b, "schiefer", x, v, x - m + 40, v, x > m + 1)
            b.p(x, v + 2, "S" if x == m - half else c)
            b.dach.add((x, v + 2))
    b.box(m - 1, 0, 2, 4, "Y"); b.box(m - 2, 1, 4, 1, "Y")
    for y in range(32, 48):            # Glockenstube
        for x in range(m - 6, m + 6):
            if y < 35 and abs(x - m + .5) > (y - 31) * 1.8:
                continue
            b.p(x, y, "k")
    for y, half in ((36, 1), (37, 2), (38, 2), (39, 3), (40, 3), (41, 3), (42, 4)):
        for x in range(m - half, m + half):
            b.p(x, y, "Y" if x < m - half + 2 else "y")
    b.p(m, 43, "y"); b.p(m - 1, 43, "y")
    # Rose und zwei schmale Fenster
    for dy in range(-6, 7):
        for dx in range(-6, 7):
            d = dx * dx + dy * dy
            if d < 42:
                rahmen = d > 28 or dx == 0 or dy == 0 or abs(dx) == abs(dy)
                b.p(m + dx, u - 42 + dy, "s" if rahmen else "v" if (dx > 0) == (dy > 0) else "c")
                if not rahmen:
                    licht.p(m + dx, u - 42 + dy, "V" if (dx > 0) == (dy > 0) else "Y")
    for x in (m - 28, m + 22):
        for j in range(18):
            for i in range(7):
                if j < 2 and (i < 2 - j or i > 4 + j):
                    continue
                rahmen = i in (0, 3, 6) or j == 0 or j % 6 == 5
                b.p(x + i, u - 26 + j, "s" if rahmen else "C" if j < 6 else "c")
                if not rahmen:
                    licht.p(x + i, u - 26 + j, "Y" if j < 9 else "A")
    for j in range(26):                # Portal
        for i in range(-10, 11):
            if j < 6 and abs(i) > 4 + j:
                continue
            b.p(m + i, u - 25 + j, "T" if (i * 3 + j) % 7 else "S")
    tuer(b, m, u, 21, 13, "kapelle")
    b.box(m, u - 16, 1, 6, "Y"); b.box(m - 2, u - 14, 5, 1, "Y")
    if zustand == "frost":
        schnee(b, 11)
    b.umriss()
    return b.im, licht.im


def packen(bilder, name, breite=1024):
    x = y = reihe = 0
    frames = {}
    for n, im in sorted(bilder.items(), key=lambda t: (-t[1].height, t[0])):
        if x + im.width > breite:
            x, y, reihe = 0, y + reihe + 1, 0
        frames[n] = (x, y, im)
        x += im.width + 1
        reihe = max(reihe, im.height)
    blatt = Image.new("RGBA", (breite, y + reihe))
    daten = {}
    for n in sorted(frames):
        fx, fy, im = frames[n]
        blatt.paste(im, (fx, fy))
        w, h = im.size
        daten[n] = {"frame": {"x": fx, "y": fy, "w": w, "h": h}, "rotated": False, "trimmed": False,
                    "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h}, "sourceSize": {"w": w, "h": h}}
    ziel = ROOT / "public/art/atlas"
    blatt.save(ziel / f"{name}.png", optimize=True)
    meta = {"image": f"{name}.png", "size": {"w": breite, "h": blatt.height}, "scale": "1"}
    (ziel / f"{name}.json").write_text(json.dumps({"frames": daten, "meta": meta}, separators=(",", ":")) + "\n", encoding="utf8")
    print(f"{name}: {len(daten)} Bilder, {breite}x{blatt.height}")


def main():
    bilder = {}
    for art in BAUARTEN:
        for seite in "lr":
            for zustand in ("heil", "frost", "leer", "kaputt"):
                im, licht = haus(art, seite, zustand)
                bilder[f"haus_{art}_{seite}_{zustand}"] = im
                if zustand == "heil":
                    bilder[f"haus_{art}_{seite}_licht"] = licht
    for name, f in (("werkstatt", werkstatt), ("kapelle", kapelle)):
        for zustand in ("heil", "frost"):
            im, licht = f(zustand)
            bilder[f"{name}_{zustand}"] = im
        bilder[f"{name}_licht"] = licht
    packen(bilder, "bauten")


if __name__ == "__main__":
    main()
