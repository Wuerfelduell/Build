import csv
import json
import sys
from pathlib import Path
from PIL import Image, ImageColor

ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
PALETTE = {key: (0, 0, 0, 0) if key == '.' else ImageColor.getrgb(color) + (255,)
           for key, color, _ in (line.split(maxsplit=2) for line in
                                 (ART / 'palette.txt').read_text().splitlines())}


def config(area, name):
    cfg = json.loads((ART / 'bereiche.json').read_text())[area]
    for prefix, target in cfg.get('ziele', {}).items():
        if name.startswith(prefix):
            cfg['ziel'] = target
    for prefix, opts in cfg.get('praefixe', {}).items():
        if name.startswith(prefix):
            cfg.update(opts)
    return cfg


def liste(area):
    with (ART / 'listen' / (area + '.tsv')).open() as f:
        for row in csv.DictReader(f, delimiter='\t'):
            yield row['Datei'], tuple(map(int, row['Größe'].split('x'))), row.get('nahtlos') == 'nahtlos'


def quelle(area, name, size):
    if area == 'effekte' and name.startswith('licht_'):
        from licht import maske
        return maske(name, size[0])
    header, *rows = (ART / 'quellen' / area / (name + '.txt')).read_text().splitlines()
    w, h = size
    if header != f'# {name} {w}x{h}' or len(rows) != h or any(len(r) != w for r in rows):
        raise ValueError(name)
    image = Image.new('RGBA', size)
    image.putdata([PALETTE[c] for r in rows for c in r])
    return image


def bauen(area):
    manifest = []
    for file, size, _ in liste(area):
        name = Path(file).stem
        folder = config(area, name)['ziel']
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
        quelle(area, name, size).save(ROOT / folder / file)
        manifest.append(dict(datei=file, schluessel=name.replace('_', ':', 1),
                             b=size[0], h=size[1], ordner=folder))
    path = ROOT / 'public/art/manifest' / (area + '.json')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    bauen(sys.argv[1])
