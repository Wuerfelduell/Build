"""Pixelquellen ohne Skalierung in RGBA und Manifest übersetzen."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
CONFIG = json.loads((ART / 'bereiche.json').read_text('utf8'))
PALETTE = {key: ImageColor.getcolor(color, 'RGBA')
           for key, color, *_ in (line.split() for line in
                                  (ART / 'palette.txt').read_text('utf8').splitlines())}


def settings(area, name):
    cfg = CONFIG[area].copy()
    for prefix, target in cfg.get('ziele', {}).items():
        if name.startswith(prefix):
            cfg['ziel'] = target
    for prefix, options in cfg.get('praefixe', {}).items():
        if name.startswith(prefix):
            cfg.update(options)
    return cfg


def read_source(path):
    header, *rows = path.read_text('utf8').splitlines()
    size = (len(rows[0]), len(rows))
    if header != f'# {path.stem} {size[0]}x{size[1]}' or any(len(row) != size[0] for row in rows):
        raise ValueError(f'{path}: Kopf oder Raster falsch')
    image = Image.new('RGBA', size)
    image.putdata([PALETTE[c] for row in rows for c in row])
    return image


def build(area):
    entries = []
    for path in sorted((ART / 'quellen' / area).glob('*.txt')):
        image = read_source(path)
        target = settings(area, path.stem)['ziel']
        folder = ROOT / target
        folder.mkdir(exist_ok=True, parents=True)
        name = path.stem + '.png'
        image.save(folder / name)
        entries.append(dict(datei=name, schluessel=path.stem.replace('_', ':', 1),
                            b=image.width, h=image.height, ordner=target))
    manifest = ROOT / 'public/art/manifest' / (area + '.json')
    manifest.parent.mkdir(exist_ok=True, parents=True)
    manifest.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + '\n', 'utf8')
    print(len(entries), 'Bilder erstellt')


if __name__ == '__main__':
    build(sys.argv[1])
