"""Pixeltexte und Lichtmasken bauen."""
import json
from pathlib import Path
import sys
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
CONFIG = json.loads((ART/'bereiche.json').read_text())
PALETTE = {key: (0, 0, 0, 0) if key == '.' else ImageColor.getcolor(value, 'RGBA')
           for key, value, *_ in map(str.split, (ART/'palette.txt').read_text().splitlines())}


def config(area, name):
    cfg = CONFIG[area].copy()
    for prefix, target in sorted(cfg.get('ziele', {}).items(), key=lambda p: len(p[0])):
        if name.startswith(prefix):
            cfg['ziel'] = target
    for prefix, opts in sorted(cfg.get('praefixe', {}).items(), key=lambda p: len(p[0])):
        if name.startswith(prefix):
            cfg.update(opts)
    return cfg


def sources(area):
    if area == 'effekte':
        from licht import masks
        yield from masks()
    for path in sorted((ART/'quellen'/area).glob('*.txt')):
        header, *rows = path.read_text().splitlines()
        w, h = map(int, header.split()[-1].split('x'))
        if header != f'# {path.stem} {w}x{h}' or len(rows) != h or any(len(r) != w for r in rows):
            raise ValueError(path)
        image = Image.new('RGBA', (w, h))
        image.putdata([PALETTE[c] for row in rows for c in row])
        yield path.stem, image


def save(cfg, name, image):
    folder = ROOT/cfg['ziel']
    folder.mkdir(parents=True, exist_ok=True)
    image.save(folder/(name+'.png'))


def build(area):
    manifest = []
    for name, image in sources(area):
        cfg = config(area, name)
        save(cfg, name, image)
        manifest.append(dict(datei=name+'.png', schluessel=name.replace('_', ':', 1),
                             b=image.width, h=image.height, ordner=cfg['ziel']))
    folder = ROOT/'public/art/manifest'
    folder.mkdir(parents=True, exist_ok=True)
    (folder/(area+'.json')).write_text(json.dumps(manifest, indent=2)+'\n')


if __name__ == '__main__':
    build(sys.argv[1])
