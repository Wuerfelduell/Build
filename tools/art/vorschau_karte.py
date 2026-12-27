"""Letzthof aus einer Bodenkarte (Eckpunkte) und den darüberliegenden Objekten."""
from functools import cache
from PIL import Image
from pixel import ROOT, ART, config

AREA = 'kacheln-dorf'
scene = Image.new('RGBA', (320, 192))


@cache
def tile(name):
    return Image.open(ROOT / config(AREA, name)['ziel'] / (name + '.png'))


def place(x, y, name):
    scene.alpha_composite(tile(name), (round(x*16), round(y*16)))


def panel(x, y, w, h, material):
    for j in range(h):
        for i in range(w):
            row = 'o' if j == 0 else 'u' if j == h-1 else ''
            col = 'l' if i == 0 else 'r' if i == w-1 else ''
            place(x+i, y+j, material + '_' + (row+col or 'm'))


def draw():
    land, fence, objects = (ART / 'dorf.txt').read_text().strip().split('\n\n')
    grid = land.splitlines()
    rails = fence.splitlines()
    assert len(grid) == 13 and all(len(r) == 21 for r in grid)
    assert len(rails) == 12 and all(len(r) == 20 for r in rails)
    for y in range(12):
        for x in range(20):
            corners = ''.join(row[x:x+2] for row in grid[y:y+2])
            material = 'wasser' if '~' in corners else 'weg'
            bits = ''.join('0' if c == '.' else '1' for c in corners)
            seed = (x*17 + y*31 + x*y*7) % 13
            if bits == '0000':
                name = 'gras_0' + '4314413241444'[seed]
            elif bits == '1111':
                name = material + '_0' + ('132'[seed % 3] if material == 'wasser' else '1111311141111'[seed])
            else:
                name = 'ue-gras-' + material + '_' + bits
            place(x, y, name)
    for y, row in enumerate(rails):
        for x, c in enumerate(row):
            if c != '#':
                continue
            bits = ''.join('1' if 0 <= i < 20 and 0 <= j < 12 and rails[j][i] == '#' else '0'
                           for i,j in [(x,y-1),(x+1,y),(x,y+1),(x-1,y)])
            place(x, y, 'zaun_' + bits)
    for line in objects.splitlines():
        x, y, name, *size = line.split()
        if size:
            panel(int(x), int(y), *map(int, size), name)
        else:
            place(float(x), float(y), name)
    target = ROOT / 'docs/art/dorf-vorschau.png'
    target.parent.mkdir(parents=True, exist_ok=True)
    scene.resize((960, 576), Image.Resampling.NEAREST).save(target)


if __name__ == '__main__':
    draw()
