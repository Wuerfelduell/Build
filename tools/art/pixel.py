"""Textquellen ohne Skalierung nach RGBA übersetzen."""
import argparse
import csv
import json
from pathlib import Path
from PIL import Image

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
PALETTE = {}
for line in (ART / 'palette.txt').read_text(encoding='utf8').splitlines():
    symbol, code, name = line.split(maxsplit=2)
    PALETTE[symbol] = tuple(bytes.fromhex(code.strip('#') + ('ff' if code.startswith('#') else '')))


def options(area, filename):
    config = json.loads((ART / 'bereiche.json').read_text(encoding='utf8'))[area]
    for prefix, target in config.get('ziele', {}).items():
        if filename.startswith(prefix):
            config['ziel'] = target
    for prefix, values in config.get('regeln', {}).items():
        if filename.startswith(prefix):
            config.update(values)
    return config


def entries(area):
    with (ART / 'listen' / (area + '.tsv')).open(encoding='utf8', newline='') as stream:
        for row in csv.reader(stream, delimiter='\t'):
            if row and row[0] != 'Datei':
                yield row[0], tuple(map(int, row[1].replace('×', 'x').split('x'))), 'nahtlos' in row[3:]


def render(path):
    header, *rows = path.read_text(encoding='utf8').splitlines()
    size = tuple(map(int, header.split()[-1].split('x')))
    width, height = size
    if header != f'# {path.stem} {width}x{height}' or len(rows) != height or any(len(r) != width for r in rows):
        raise ValueError(f'{path}: Kopf oder Rastergröße ungültig')
    image = Image.new('RGBA', size)
    image.putdata([PALETTE[c] for row in rows for c in row])
    return image


def build(area):
    manifest = []
    for path in sorted((ART / 'quellen' / area).glob('*.txt')):
        filename = path.stem + '.png'
        target = options(area, filename)['ziel']
        image = render(path)
        (ROOT / target).mkdir(parents=True, exist_ok=True)
        image.save(ROOT / target / filename)
        manifest.append(dict(datei=filename, schluessel=path.stem.replace('_', ':', 1),
                             b=image.width, h=image.height, ordner=target))
    if not manifest:
        raise ValueError('Keine Quellen')
    directory = ROOT / 'public/art/manifest'
    directory.mkdir(parents=True, exist_ok=True)
    (directory / (area + '.json')).write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('bereich')
    build(parser.parse_args().bereich)
