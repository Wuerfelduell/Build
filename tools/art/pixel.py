"""Textquellen ohne Skalierung nach RGBA übersetzen."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
PALETTE = {}
for line in (ART / 'palette.txt').read_text(encoding='utf8').splitlines():
    key, value, _ = line.split(maxsplit=2)
    PALETTE[key] = (0, 0, 0, 0) if key == '.' else ImageColor.getcolor(value, 'RGBA')


def config(area, name):
    settings = json.loads((ART / 'bereiche.json').read_text())[area].copy()
    for prefix, target in settings.get('ziele', {}).items():
        if name.startswith(prefix):
            settings['ziel'] = target
    for prefix, overrides in settings.get('praefixe', {}).items():
        if name.startswith(prefix):
            settings.update(overrides)
    return settings


def source(path):
    header, *rows = path.read_text(encoding='utf8').splitlines()
    tag, name, size = header.split()
    width, height = map(int, size.split('x'))
    if (tag != '#' or name != path.stem or len(rows) != height
            or any(len(row) != width for row in rows)):
        raise ValueError(f'{path}: Kopf oder Raster falsch')
    image = Image.new('RGBA', (width, height))
    image.putdata([PALETTE[c] for row in rows for c in row])
    return image


def build(area):
    entries = []
    for path in sorted((ART / 'quellen' / area).glob('*.txt')):
        image = source(path)
        folder = config(area, path.stem)['ziel']
        target = ROOT / folder / (path.stem + '.png')
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target)
        entries.append(dict(datei=target.name, schluessel=path.stem.replace('_', ':', 1),
                            b=image.width, h=image.height, ordner=folder))
    if not entries:
        raise ValueError('Keine Quellen')
    manifest = ROOT / 'public/art/manifest' / (area + '.json')
    manifest.parent.mkdir(parents=True, exist_ok=True)
    manifest.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    print(area, len(entries), 'PNG')


if __name__ == '__main__':
    build(sys.argv[1])
