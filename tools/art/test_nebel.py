"""Prüft die Anschlussregeln direkt an den gebauten Kacheln."""
import unittest
from itertools import product
from PIL import Image
from pixel import PALETTE, ROOT, settings


def edges(name):
    folder = settings("kacheln-nebel", name)["ziel"]
    with Image.open(ROOT / folder / (name + ".png")) as im:
        im.load()
        assert im.size == (16, 16) and im.getchannel("A").getextrema() == (255, 255)
        return tuple(tuple(im.getpixel(pos(i)) for i in range(16)) for pos in (
            lambda i: (i, 0), lambda i: (15, i), lambda i: (i, 15), lambda i: (0, i)
        ))


class Anschluesse(unittest.TestCase):
    def check_pairs(self, rows):
        for (a, sides), (b, other) in product(rows, repeat=2):
            for i in (0, 1):
                if a[i] == b[i + 2]:
                    self.assertEqual(sides[i], other[i + 2], (a, b, i))

    def test_pfade(self):
        rows = []
        for i in range(16):
            bits = f"{i:04b}"
            sides = edges("pfad_" + bits)
            for bit, side in zip(bits, sides):
                width = sum(c in (PALETTE["b"], PALETTE["S"], PALETTE["T"]) for c in side)
                self.assertIn(width, (6, 7, 8) if bit == "1" else (0,))
            rows.append((bits, sides))
        self.check_pairs(rows)

    def test_ecken(self):
        rows = []
        for i in range(16):
            bits = f"{i:04b}"
            a, b, c, d = bits
            if i == 0:
                sides = ((PALETTE["m"],) * 16,) * 4
            else:
                sides = edges("nebel_01" if i == 15 else "ue-gras-nebel_" + bits)
            for bit, color in zip(bits, (sides[0][0], sides[0][-1], sides[2][0], sides[2][-1])):
                self.assertEqual(color, PALETTE["mn"[int(bit)]])
            rows.append(((a+b, b+d, c+d, a+c), sides))
        self.check_pairs(rows)

    def test_waende(self):
        for i in range(1, 5):
            front = edges(f"nebelwand_{i:02}")
            side = edges(f"nebelwand-seite_{i:02}")
            self.assertEqual(front[1], front[3])
            self.assertEqual(side[0], side[2])


if __name__ == "__main__":
    unittest.main()
