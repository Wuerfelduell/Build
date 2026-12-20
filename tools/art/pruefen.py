import argparse
from PIL import Image
from pixel import PALETTE, ROOT, config, liste, quelle


def check(area, ascii_file):
    seen = {}
    errors = []
    for file, size, seamless in liste(area):
        cfg = config(area, file)
        try:
            image = Image.open(ROOT / cfg['ziel'] / file)
            pixels = image.load()
            w, h = size
            if image.mode != 'RGBA' or image.size != size:
                raise ValueError('RGBA oder Größe')
            colors = {p for _, p in image.getcolors(w*h)}
            visible = {p for p in colors if p[3]}
            if not visible or cfg.get('deckend') and any(p[3] != 255 for p in colors):
                raise ValueError('leer oder nicht deckend')
            if cfg['alpha']:
                if any(p[:3] != (255, 255, 255) for p in colors):
                    raise ValueError('Lichtfarbe')
            elif colors - set(PALETTE.values()) or len(visible) > cfg.get('farben', 5 if max(size) <= 16 else 8):
                raise ValueError(f'Palette oder Farbzahl ({len(visible)})')
            key = size, image.tobytes()
            if key in seen:
                raise ValueError('identisch mit ' + seen[key])
            seen[key] = file

            def solid(x, y):
                return 0 <= x < w and 0 <= y < h and pixels[x, y][3] > 0

            if ascii_file in (file, file[:-4]):
                for y in range(h):
                    print(''.join('#' if solid(x, y) else '.' for x in range(w)))
            if cfg['rand'] or cfg['umriss']:
                for x in range(w):
                    for y in range(h):
                        if not solid(x, y):
                            continue
                        if cfg['rand'] and (x in (0, w-1) or y in (0, h-1)):
                            raise ValueError('Rand')
                        if cfg['umriss'] and not all(solid(x+i, y+j) for i,j in [(0,1),(0,-1),(1,0),(-1,0)]):
                            if pixels[x,y] != PALETTE['k'] and not (y >= h-3 and pixels[x,y] == PALETTE['n']):
                                raise ValueError(f'Umriss {x},{y}')
            if seamless and max(sum(pixels[x,0] != pixels[x,h-1] for x in range(w)),
                                sum(pixels[0,y] != pixels[w-1,y] for y in range(h))) > 3:
                raise ValueError('Naht')
            if quelle(area, file[:-4], size).tobytes() != key[1]:
                raise ValueError('PNG weicht von Quelle ab')
        except (OSError, KeyError, ValueError) as err:
            errors.append(f'{file} {err}')
    if errors:
        raise SystemExit('\n'.join(errors))
    print(f'{len(seen)} Bilder geprüft')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('bereich')
    parser.add_argument('--ascii')
    args = parser.parse_args()
    check(args.bereich, args.ascii)
