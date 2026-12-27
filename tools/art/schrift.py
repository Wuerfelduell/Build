#!/usr/bin/env python3
"""Lesbare Ersatzzeichen für Pixelify Sans, auf demselben Raster gezeichnet.

Pixelify Sans verziert einige Buchstaben so, dass sie klein verwechselbar sind (B wie G, Z wie 2, f wie F, ß wie B).
Diese hier sind schlicht. pixelify-sans.css setzt sie über unicode-range vor die Originale.
Aufruf: pip install fonttools brotli && python3 tools/art/schrift.py
"""
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

ZIEL = Path(__file__).resolve().parents[2] / "public/fonts/pixelify-sans"
# Oberste Zeile = Versalhöhe (7 Zeilen), Zeile 8 und 9 liegen unter der Grundlinie. Kleinbuchstaben beginnen in Zeile 3.
ZEICHEN = {
    "B": "####. #...# #...# ####. #...# #...# ####.",
    "C": ".###. #...# #.... #.... #.... #...# .###.",
    "E": "##### #.... #.... ####. #.... #.... #####",
    "F": "##### #.... #.... ####. #.... #.... #....",
    "G": ".###. #...# #.... #.### #...# #...# .###.",
    "H": "#...# #...# #...# ##### #...# #...# #...#",
    "J": "..### ....# ....# ....# ....# #...# .###.",
    "L": "#.... #.... #.... #.... #.... #.... #####",
    "T": "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
    "Z": "##### ....# ...#. ..#.. .#... #.... #####",
    "e": "..... ..... .###. #...# ##### #.... .###.",
    "f": "..## .#.. #### .#.. .#.. .#.. .#..",
    "j": ".# .. .# .# .# .# .# .# #.",
    "t": ".#.. .#.. #### .#.. .#.. .#.. ..##",
    "ß": ".##.. #..#. #..#. #.#.. #..#. #..#. #.#..",
    "(": ".# #. #. #. #. #. .#",
    ")": "#. .# .# .# .# .# #.",
    "'": "# # . . . . .",
    "’": ".# .# #. .. .. .. ..",
    "0": ".###. #...# #...# #...# #...# #...# .###.",
    "1": "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.",
    "2": ".###. #...# ....# ...#. ..#.. .#... #####",
    "3": ".###. #...# ....# ..##. ....# #...# .###.",
    "4": "...#. ..##. .#.#. #..#. ##### ...#. ...#.",
    "5": "##### #.... ####. ....# ....# #...# .###.",
    "6": ".###. #.... #.... ####. #...# #...# .###.",
    "7": "##### ....# ...#. ...#. ..#.. ..#.. ..#..",
    "8": ".###. #...# #...# .###. #...# #...# .###.",
    "9": ".###. #...# #...# .#### ....# ....# .###.",
}
# Aus den Umrissen von Pixelify gemessen: linker Rand, Zellabstand, Zellgröße, Grundlinie, rechter Rand
SCHNITTE = {"400": (60, 90.7, 101, -12, 61), "700": (61, 88.3, 127, -11, 61)}


VERSAL = 645


def glyphe(muster: str, mass):
    links, schritt, zelle, grund, rechts = mass
    zeilen = muster.split()
    stift = TTGlyphPen(None)
    hoehe = (VERSAL - zelle) / 6

    def kasten(x, y, breit, hoch):
        x0, y0 = round(links + x * schritt), round(grund + (6 - y) * hoehe)
        x1, y1 = round(links + (x + breit - 1) * schritt + zelle), round(y0 + (hoch - 1) * hoehe + zelle)
        stift.moveTo((x0, y0)); stift.lineTo((x0, y1)); stift.lineTo((x1, y1)); stift.lineTo((x1, y0)); stift.closePath()

    for y, zeile in enumerate(zeilen):
        # Waagrechte Läufe, dazu senkrechte Paare: die Kästen überlappen, so bleibt keine Naht
        x = 0
        while x < len(zeile):
            if zeile[x] == "#":
                n = 1
                while x + n < len(zeile) and zeile[x + n] == "#":
                    n += 1
                kasten(x, y, n, 1)
                x += n
            else:
                x += 1
        if y:
            for x, z in enumerate(zeile):
                if z == "#" and zeilen[y - 1][x] == "#":
                    kasten(x, y, 1, 2)
    return stift.glyph(), round(links + (len(zeilen[0]) - 1) * schritt + zelle + rechts)


for gewicht, mass in SCHNITTE.items():
    namen = {z: f"u{ord(z):04X}" for z in ZEICHEN}
    formen = {z: glyphe(m, mass) for z, m in ZEICHEN.items()}
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder([".notdef", *namen.values()])
    fb.setupCharacterMap({ord(z): n for z, n in namen.items()})
    fb.setupGlyf({".notdef": TTGlyphPen(None).glyph(), **{namen[z]: f for z, (f, _) in formen.items()}})
    fb.setupHorizontalMetrics({".notdef": (500, 0), **{namen[z]: (b, fb.font["glyf"][namen[z]].xMin) for z, (_, b) in formen.items()}})
    fb.setupHorizontalHeader(ascent=920, descent=-280)
    fb.setupNameTable({"familyName": "Letzthof Klar", "styleName": "Regular" if gewicht == "400" else "Bold"})
    fb.setupOS2(sTypoAscender=920, sTypoDescender=-280, usWinAscent=922, usWinDescent=289, usWeightClass=int(gewicht))
    fb.setupPost()
    fb.font.flavor = "woff2"
    fb.save(ZIEL / f"klar-{gewicht}.woff2")
    print("klar", gewicht, len(ZEICHEN), "Zeichen")
