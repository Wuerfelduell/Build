"""Prüft die Abnahmeliste unabhängig vom Build."""
import argparse
import csv
from PIL import Image
from pixel import ART, ROOT, PALETTE, config


def liste(area):
    with (ART / 'listen' / (area + '.tsv')).open(encoding='utf8') as file:
        for row in csv.reader(file, delimiter='\t'):
            if row and row[0] != 'Datei':
                yield row


def check(image, cfg, size, seamless):
    w, h = image.size
    if image.mode != 'RGBA' or size.replace('×', 'x') != f'{w}x{h}':
        yield 'Format oder Größe'
    pixels = image.convert('RGBA').load()
    colors = set()
    for x in range(w):
        for y in range(h):
            color = pixels[x, y]
            if not color[3]:
                continue
            colors.add(color[:3])
            if (*color[:3], 255) not in PALETTE.values() or (color[3] != 255 and not cfg.get('alpha')):
                yield f'Palette bei {x},{y}'
            if cfg.get('rand') and (x in (0, w-1) or y in (0, h-1)):
                yield f'Rand bei {x},{y}'
            if not cfg.get('umriss') or color == PALETTE['k']:
                continue
            if y >= h-3 and color == PALETTE['n']:
                continue
            for i, j in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
                if not (0 <= i < w and 0 <= j < h and pixels[i,j][3]):
                    yield f'Umriss bei {x},{y}'
                    break
    if not colors:
        yield 'leer'
    if len(colors) > cfg.get('farben', 5 if max(w,h) <= 16 else 8):
        yield f'{len(colors)} Farben'
    if seamless:
        if sum(pixels[0,y] != pixels[w-1,y] for y in range(h)) > 3:
            yield 'Naht links/rechts'
        if sum(pixels[x,0] != pixels[x,h-1] for x in range(w)) > 3:
            yield 'Naht oben/unten'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('bereich')
    parser.add_argument('--ascii')
    args = parser.parse_args()
    seen, names, errors = {}, set(), []
    for name, size, description, *flags in liste(args.bereich):
        cfg = config(args.bereich, name)
        if name in names:
            errors.append(name + ': doppelt gelistet')
        names.add(name)
        try:
            with Image.open(ROOT / cfg['ziel'] / name) as image:
                errors.extend(name + ': ' + msg for msg in check(
                    image, cfg, size, bool(flags and flags[0].lower() in ('nahtlos','ja','true','1'))))
                alpha = image.convert('RGBA').getchannel('A')
                if name.startswith('pfl_') and (not alpha.getbbox() or alpha.getbbox()[3] != 15):
                    errors.append(name + ': Grundlinie')
                key = (image.size, image.convert('RGBA').tobytes())
                if key in seen:
                    errors.append(name + ' identisch mit ' + seen[key])
                seen[key] = name
                if args.ascii == name:
                    for y in range(image.height):
                        print(''.join('#' if alpha.getpixel((x,y)) else '.' for x in range(image.width)))
        except OSError as exc:
            errors.append(f'{name}: {exc}')
    if args.ascii and args.ascii not in names:
        errors.append('Unbekannte Datei')
    if errors or not names:
        raise SystemExit('\n'.join(errors) or 'Liste leer')
    print(f'{len(names)} Bilder geprüft, keine Fehler')


if __name__ == '__main__':
    main()
