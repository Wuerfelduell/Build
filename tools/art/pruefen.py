"""Abnahme gegen die unabhängige TSV-Sollliste."""
import argparse
import csv
import json
from PIL import Image
from pixel import ART, ROOT, PALETTE, config, source


def checklist(area):
    with (ART / 'listen' / (area + '.tsv')).open(encoding='utf8') as file:
        return [r for r in csv.reader(file, delimiter='\t') if r and r[0] != 'Datei']


def inspect(image, cfg, seamless):
    w, h = image.size
    colors = {p for _, p in image.getcolors(image.width * image.height) if p[3]}
    if not colors:
        yield 'leer'
    if any(p not in PALETTE.values() and not (
            cfg.get('alpha') and (*p[:3], 255) in PALETTE.values()) for p in colors):
        yield 'Palette/Alpha'
    if len({p[:3] for p in colors}) > cfg.get('farben', 5 if max(w, h) <= 16 else 8):
        yield 'Farbzahl'
    pixels = image.load()

    def visible(x, y):
        return 0 <= x < w and 0 <= y < h and pixels[x, y][3]

    if cfg.get('rand') and any(visible(x, y) for x in range(w) for y in range(h)
                               if x in (0, w-1) or y in (0, h-1)):
        yield 'Rand'
    if seamless and (sum(pixels[0, y] != pixels[w-1, y] for y in range(h)) > 3 or
                     sum(pixels[x, 0] != pixels[x, h-1] for x in range(w)) > 3):
        yield 'Naht'
    if cfg.get('umriss'):
        for y in range(h):
            for x in range(w):
                if not visible(x, y) or pixels[x, y] == PALETTE['k']:
                    continue
                if y >= h-3 and pixels[x, y] == PALETTE['n']:
                    continue
                if not all(visible(x+dx, y+dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                    yield f'Umriss bei {x},{y}'
                    return


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('area')
    parser.add_argument('--ascii')
    args = parser.parse_args()
    area = args.area
    rows = checklist(area)
    names = [r[0] for r in rows]
    manifest = json.loads((ROOT / 'public/art/manifest' / (area + '.json')).read_text())
    errors = []
    if not names or len(set(names)) != len(names) or sorted(names) != sorted(m['datei'] for m in manifest):
        errors.append('Liste und Manifest prüfen')
    seen = {}
    for name, size, description, *flags in rows:
        cfg = config(area, name)
        try:
            with Image.open(ROOT / cfg['ziel'] / name) as im:
                if im.mode != 'RGBA' or im.format != 'PNG':
                    errors.append(name + ' PNG/RGBA')
                image = im.convert('RGBA')
            if args.ascii in (name, name[:-4]):
                for y in range(image.height):
                    print(''.join('#' if image.getpixel((x, y))[3] else '.' for x in range(image.width)))
            if image.size != tuple(map(int, size.replace('×', 'x').split('x'))):
                errors.append(name + ' Größe')
            if image != source(ART / 'quellen' / area / (name[:-4] + '.txt')):
                errors.append(name + ' Quelle')
            key = image.size, image.tobytes()
            if key in seen:
                errors.append(name + ' identisch mit ' + seen[key])
            seen[key] = name
            errors.extend(name + ' ' + e for e in inspect(image, cfg, 'nahtlos' in flags))
        except (OSError, KeyError, ValueError) as error:
            errors.append(f'{name} {error}')
    if errors:
        raise SystemExit('\n'.join(errors))
    print(area, len(rows), 'Bilder geprüft, 0 Fehler')


if __name__ == '__main__':
    main()
