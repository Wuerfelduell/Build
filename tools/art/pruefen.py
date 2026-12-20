"""Prüft die fertigen Bilder gegen die unabhängige TSV-Sollliste."""
import argparse
import csv
import json
from PIL import Image
from pixel import ART, ROOT, PALETTE, settings, read_source


def check(im, cfg, seamless):
    w, h = im.size
    colors = {color for count, color in im.getcolors(im.width * im.height)}
    visible = {p for p in colors if p[3]}
    if not visible:
        yield 'leer'
    allowed = set(PALETTE.values())
    if cfg.get('alpha'):
        if any(p[:3] not in {q[:3] for q in allowed} for p in visible):
            yield 'Fremdfarbe'
    elif colors - allowed:
        yield 'Palette oder Alpha'
    if len(visible) > cfg.get('farben', 5 if max(w, h) <= 16 else 8):
        yield f'{len(visible)} Farben'
    px = im.load()
    def solid(x, y):
        return 0 <= x < w and 0 <= y < h and px[x, y][3]
    for y in range(h):
        for x in range(w):
            if not solid(x, y):
                continue
            if cfg['rand'] and (x in (0, w-1) or y in (0, h-1)):
                yield 'Rand'
                return
            if cfg['umriss'] and not all(solid(a, b) for a, b in
                                         ((x-1,y),(x+1,y),(x,y-1),(x,y+1))):
                if px[x,y] != PALETTE['k'] and not (y >= h-3 and px[x,y] == PALETTE['n']):
                    yield f'Umriss bei {x},{y}'
                    return
    if seamless and (sum(px[0,y] != px[w-1,y] for y in range(h)) > 3 or
                     sum(px[x,0] != px[x,h-1] for x in range(w)) > 3):
        yield 'Naht'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('area')
    parser.add_argument('--ascii')
    args = parser.parse_args()
    area = args.area
    with (ART / 'listen' / (area+'.tsv')).open(encoding='utf8') as file:
        rows = list(csv.reader(file, delimiter='\t'))
    if rows[0][0].lower() == 'datei':
        rows.pop(0)
    manifest = json.loads((ROOT / 'public/art/manifest' / (area+'.json')).read_text('utf8'))
    names = {r[0] for r in rows}
    errors = []
    if len(names) != len(rows) or sorted(names) != sorted(m['datei'] for m in manifest):
        errors.append('Liste und Manifest abweichend oder doppelt')
    seen = {}
    for name, size, desc, *flags in rows:
        cfg = settings(area, name)
        try:
            im = Image.open(ROOT / cfg['ziel'] / name)
            if im.mode != 'RGBA' or size.replace('×','x') != f'{im.width}x{im.height}':
                errors.append(name + ': Format')
            im = im.convert('RGBA')
            source = ART / 'quellen' / area / (name[:-4]+'.txt')
            if im != read_source(source):
                errors.append(name + ': Quelle abweichend')
            key = im.size, im.tobytes()
            if key in seen:
                errors.append(name + ' identisch mit ' + seen[key])
            seen[key] = name
            errors.extend(name + ': ' + err for err in check(im, cfg, 'nahtlos' in flags))
            if args.ascii in (name, name[:-4]):
                for y in range(im.height):
                    print(''.join('#' if im.getpixel((x,y))[3] else '.' for x in range(im.width)))
        except (OSError, ValueError, KeyError) as err:
            errors.append(f'{name}: {err}')
    if args.ascii and args.ascii not in names and args.ascii+'.png' not in names:
        errors.append('Unbekannter Dateiname')
    if errors:
        raise SystemExit('\n'.join(errors))
    print(len(rows), 'Bilder geprüft, keine Fehler')


if __name__ == '__main__':
    main()
