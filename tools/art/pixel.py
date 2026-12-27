"""Textquellen in RGBA-Bilder und ein Manifest übersetzen."""
import json
import sys
from fnmatch import fnmatch
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parent.parent
AREAS = json.loads((ART / 'bereiche.json').read_text())
PALETTE = {'.': (0, 0, 0, 0)}
for line in (ART / 'palette.txt').read_text().splitlines():
    key, value, name = line.split(maxsplit=2)
    if key != '.':
        PALETTE[key] = ImageColor.getcolor(value, 'RGBA')


def config(area, stem):
    cfg = AREAS[area].copy()
    for prefix, target in cfg.get('ziele', {}).items():
        if stem.startswith(prefix):
            cfg['ziel'] = target
    # Prefix rules: 'praefixe' (and the older spelling 'regeln'); a '*' in the key is a wildcard.
    for key in ('praefixe', 'regeln'):
        for prefix, options in AREAS[area].get(key, {}).items():
            if fnmatch(stem, prefix + '*') if '*' in prefix else stem.startswith(prefix):
                cfg.update(options)
    return cfg


def read_source(path):
    header, *rows = path.read_text().splitlines()
    marker, name, size = header.split()
    w, h = map(int, size.split('x'))
    if (marker, name) != ('#', path.stem) or len(rows) != h or any(len(r) != w for r in rows):
        raise ValueError(f'{path}: ungültiger Kopf oder Raster')
    image = Image.new('RGBA', (w, h))
    image.putdata([PALETTE[c] for row in rows for c in row])
    return image


def manifest(area):
    return ROOT / 'public/art/manifest' / (area + '.json')


def build(area):
    entries = []
    for path in sorted((ART / 'quellen' / area).glob('*.txt')):
        image = read_source(path)
        folder = config(area, path.stem)['ziel']
        dest = ROOT / folder / (path.stem + '.png')
        dest.parent.mkdir(parents=True, exist_ok=True)
        image.save(dest)
        entries.append(dict(datei=dest.name, schluessel=path.stem.replace('_', ':', 1),
                            b=image.width, h=image.height, ordner=folder))
    if not entries:
        raise ValueError('Keine Quellen')
    # Pictures without a text source (the light masks from licht.py) stay in the manifest
    if manifest(area).exists():
        made = {e['datei'] for e in entries}
        keep = [old for old in json.loads(manifest(area).read_text())
                if old['datei'] not in made and (ROOT / old['ordner'] / old['datei']).exists()]
        entries = keep + entries
    manifest(area).parent.mkdir(parents=True, exist_ok=True)
    manifest(area).write_text(json.dumps(entries, indent=2) + '\n')
    print(area, len(entries), 'Bilder')


if __name__ == '__main__':
    build(sys.argv[1])
