"""Weiße Lichtmasken mit weichen, vollständig auslaufenden Rändern."""
from math import atan2, cos, hypot, sin
from PIL import Image


def maske(name, size):
    def intensity(x, y):
        r = hypot(x, y)
        if name == 'licht_fenster':
            r = max(0, abs(x) - .55, abs(y) - .28) / .42
        elif name == 'licht_kegel':
            t = (y + 1) / 2
            r = max(1 - t * 9, t ** 1.8, abs(x) / (.08 + .9 * t))
        elif name.startswith('licht_flackern'):
            phase = int(name[-1]) * 2.094
            angle = atan2(y, x)
            r /= .89 + .06 * sin(3 * angle + phase) + .04 * cos(angle - phase)
        r = min(1, max(0, (r - .05) / .95))
        return round(255 * (1 - r) ** 2 * (1 + 2 * r))

    axis = [2 * i / (size - 1) - 1 for i in range(size)]
    image = Image.new('RGBA', (size, size))
    image.putdata([(255, 255, 255, intensity(x, y)) for y in axis for x in axis])
    return image


if __name__ == '__main__':
    # Writes the light masks named in the effekte list, then rebuilds the manifest (which keeps them).
    import csv
    from pixel import ART, ROOT, build, config
    for row in csv.reader((ART / 'listen' / 'effekte.tsv').read_text().splitlines(), delimiter='\t'):
        stem = row[0].removesuffix('.png')
        if config('effekte', stem).get('quelle') == 'licht.py':
            w, h = map(int, row[1].replace('×', 'x').split('x'))
            maske(stem, w).save(ROOT / config('effekte', stem)['ziel'] / row[0])
    build('effekte')
