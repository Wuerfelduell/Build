"""Abnahme gegen Soll-Liste, Quellen und Bereichsregeln."""
import argparse
import json
from PIL import Image
from pixel import ART, ROOT, PALETTE, config, sources


def check(area, ascii_file):
    errors, seen = [], {}
    originals = dict(sources(area))
    files = set()
    for row in (ART/'listen'/(area+'.tsv')).read_text().splitlines():
        filename, size, description, *flags = row.split('\t')
        if filename == 'Datei':
            continue
        name = filename.removesuffix('.png')
        cfg = config(area, name)
        path = ROOT/cfg['ziel']/filename

        def require(ok, message):
            if not ok:
                errors.append(filename+' – '+message)

        require(name not in files, 'doppelter Listeneintrag')
        files.add(name)
        if not path.is_file():
            errors.append(str(path)+' fehlt')
            continue
        with Image.open(path) as im:
            require(im.format == 'PNG' and im.mode == 'RGBA' and path.read_bytes()[24] == 8, 'PNG RGBA8')
            im = im.convert('RGBA')
        w, h = im.size
        require(f'{w}x{h}' == size.replace('×', 'x'), 'Größe')
        require(name in originals and im.tobytes() == originals[name].tobytes(), 'Quelle')
        key = im.size, im.tobytes()
        require(key not in seen, 'identisch mit '+seen.get(key, ''))
        seen[key] = filename
        colors = {color for _, color in im.getcolors(w*h)}
        visible = {p for p in colors if p[3]}
        require(visible, 'leer')
        if cfg.get('alpha'):
            require(all(p[:3] == (255,)*3 for p in colors), 'Lichtmaske')
        else:
            require(colors <= set(PALETTE.values()), 'Palette')
            require(len(visible) <= cfg.get('farben', 5 if max(w,h) <= 16 else 8), 'Farben')
        if cfg.get('deckend'):
            require(all(p[3] == 255 for p in colors), 'Transparenz')
        if cfg.get('rand'):
            require(all(0 < a < b for a,b in zip(im.getbbox() or (0,)*4, (w,h,w,h))), 'Rand')

        def solid(x, y):
            return 0 <= x < w and 0 <= y < h and im.load()[x,y][3]

        if cfg.get('umriss'):
            for x in range(w):
                for y in range(h):
                    if solid(x,y) and not all(solid(x+i,y+j) for i,j in [(0,1),(1,0),(-1,0),(0,-1)]):
                        require(im.load()[x,y] == PALETTE['k'] or (y >= h-3 and im.load()[x,y] == PALETTE['n']),
                                f'Umriss {x},{y}')
        if 'nahtlos' in flags:
            require(sum(im.load()[0,y] != im.load()[w-1,y] for y in range(h)) <= 3, 'Naht links')
            require(sum(im.load()[x,0] != im.load()[x,h-1] for x in range(w)) <= 3, 'Naht oben')
        if ascii_file in (name, filename):
            for y in range(h):
                print(''.join('#' if solid(x,y) else '.' for x in range(w)))
    manifest = json.loads((ROOT/'public/art/manifest'/(area+'.json')).read_text())
    if set(originals) != files or len(manifest) != len(files) or {m['datei'][:-4] for m in manifest} != files:
        errors.append('Liste, Manifest und Quellen weichen voneinander ab')
    if errors:
        raise SystemExit('\n'.join(errors))
    print(f'{area} – {len(files)} Bilder geprüft, keine Fehler')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('bereich')
    parser.add_argument('--ascii')
    args = parser.parse_args()
    check(args.bereich, args.ascii)
