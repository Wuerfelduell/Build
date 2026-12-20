"""Baut die Pixelquellen eines Bereichs. Aufruf mit python tools/art/pixel.py zutaten."""
import json
import re
import sys
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
PALETTE = {}
for line in (ART / 'palette.txt').read_text(encoding='utf8').splitlines():
    key, color, name = line.split(maxsplit=2)
    PALETTE[key] = (0, 0, 0, 0) if key == '.' else ImageColor.getcolor(color, 'RGBA')


def config(area, filename):
    cfg = json.loads((ART / 'bereiche.json').read_text(encoding='utf8'))[area]
    for group in ('ziele', 'praefixe', 'ausnahmen'):
        for prefix, value in sorted(cfg.get(group, {}).items(), key=lambda pair: len(pair[0])):
            if filename.startswith(prefix):
                cfg.update({'ziel': value} if group == 'ziele' else value)
    return cfg


def build(area):
    entries = []
    for path in sorted((ART / 'quellen' / area).glob('*.txt')):
        header, *rows = path.read_text(encoding='utf8').splitlines()
        match = re.fullmatch(r'# ' + re.escape(path.stem) + r' (\d+)x(\d+)', header)
        if not match:
            raise ValueError(f'{path}: falsche Kopfzeile')
        width, height = map(int, match.groups())
        if len(rows) != height or any(len(row) != width for row in rows):
            raise ValueError(f'{path}: falsches Raster')
        image = Image.new('RGBA', (width, height))
        image.putdata([PALETTE[c] for row in rows for c in row])
        filename = path.stem + '.png'
        folder = config(area, filename)['ziel']
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
        image.save(ROOT / folder / filename)
        entries.append(dict(datei=filename, schluessel=path.stem.replace('_', ':', 1),
                            b=width, h=height, ordner=folder))
    if not entries:
        raise ValueError('Keine Quellen')
    manifest = ROOT / 'public/art/manifest' / (area + '.json')
    manifest.parent.mkdir(parents=True, exist_ok=True)
    manifest.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    print(f'{len(entries)} Bilder gebaut')


if __name__ == '__main__':
    build(sys.argv[1])
