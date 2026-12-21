"""Abnahme anhand der unabhängigen TSV-Liste."""
import argparse
import csv
import json
from PIL import Image
from pixel import ART, ROOT, PALETTE, config, manifest, read_source


def check(im, cfg, seamless):
    w, h = im.size
    px = im.load()
    colors = {p for _, p in im.getcolors(w*h) if p[3]}
    if not colors:
        yield 'leer'
    # Soft masks (alpha: true) are pure white with any alpha; everything else uses opaque palette colours.
    allowed = {(255, 255, 255)} if cfg.get('alpha') else {p[:3] for p in PALETTE.values() if p[3]}
    if any(c[:3] not in allowed or (c[3] != 255 and not cfg.get('alpha')) for c in colors):
        yield 'Palette oder Alpha'
    if len({c[:3] for c in colors}) > cfg.get('farben', 5 if max(w, h) <= 16 else 8):
        yield f'{len(colors)} Farben'
    if cfg.get('deckend', seamless) and im.getchannel('A').getextrema()[0] != 255:
        yield 'nicht deckend'
    if seamless:
        if (sum(px[0,y] != px[w-1,y] for y in range(h)) > 3 or
                sum(px[x,0] != px[x,h-1] for x in range(w)) > 3):
            yield 'Naht'
    for y in range(h):
        for x in range(w):
            p = px[x,y]
            if not p[3]:
                continue
            if cfg['rand'] and (x in (0,w-1) or y in (0,h-1)):
                yield 'Rand'
                return
            if cfg['umriss'] and p not in (PALETTE['k'], PALETTE[cfg.get('kontur', 'k')]) and not (y >= h-3 and p == PALETTE['n']):
                if any(0 <= i < w and 0 <= j < h and not px[i,j][3]
                       for i,j in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]):
                    yield f'Umriss {x},{y}'
                    return


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('area')
    parser.add_argument('--ascii')
    args = parser.parse_args()
    area = args.area
    table = (ART / 'listen' / (area + '.tsv')).read_text().splitlines()
    rows = list(csv.reader(table, delimiter='\t'))
    if rows[0][0].lower() == 'datei':
        rows.pop(0)
    seen, errors = {}, []
    names = {r[0] for r in rows}
    entries = json.loads(manifest(area).read_text())
    if len(names) != len(rows) or sorted(names) != sorted(e['datei'] for e in entries):
        errors.append('Liste und Manifest abgleichen')
    if args.ascii and args.ascii not in names:
        parser.error('Datei fehlt in der Liste')
    for name, size, desc, *flags in rows:
        stem = name.removesuffix('.png')
        cfg = config(area, stem)
        try:
            im = Image.open(ROOT / cfg['ziel'] / name)
            if im.mode != 'RGBA' or im.size != tuple(map(int, size.replace('×','x').split('x'))):
                raise ValueError('Format oder Größe')
            if cfg.get('quelle') == 'licht.py':
                from licht import maske
                src = maske(stem, im.width)
            else:
                src = read_source(ART / 'quellen' / area / (stem + '.txt'))
            if src.size != im.size or src.tobytes() != im.tobytes():
                errors.append(name + ' stimmt nicht mit Quelle überein')
            key = im.size, im.tobytes()
            if key in seen:
                errors.append(name + ' identisch mit ' + seen[key])
            seen[key] = name
            errors.extend(name + ': ' + err for err in check(im, cfg, 'nahtlos' in flags))
            if args.ascii == name:
                for y in range(im.height):
                    print(''.join('#' if im.getpixel((x,y))[3] else '.' for x in range(im.width)))
        except (OSError, ValueError, KeyError) as err:
            errors.append(f'{name}: {err}')
    if errors:
        raise SystemExit('\n'.join(errors))
    print(len(names), 'Bilder geprüft, keine Fehler')


if __name__ == '__main__':
    main()
