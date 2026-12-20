"""Prüft die gebauten Bilder gegen Liste und Textquellen."""
import argparse
from PIL import Image
from pixel import ART, ROOT, PALETTE, entries, options, render

NEAR = ((1, 0), (-1, 0), (0, 1), (0, -1))


def errors(area, filename, size, seamless, seen, show):
    cfg = options(area, filename)
    path = ROOT / cfg['ziel'] / filename
    with Image.open(path) as original:
        if original.mode != 'RGBA' or original.size != size or path.read_bytes()[24] != 8:
            yield 'Format oder Maße falsch'
            return
        im = original.copy()
    if im.tobytes() != render(ART / 'quellen' / area / (path.stem + '.txt')).tobytes():
        yield 'PNG weicht von Quelle ab'
    key = size, im.tobytes()
    if key in seen:
        yield 'identisch mit ' + seen[key]
    seen[key] = filename
    w, h = size
    pixels = {(x, y): im.getpixel((x, y)) for y in range(h) for x in range(w) if im.getpixel((x, y))[3]}
    if show:
        for y in range(h):
            print(''.join('#' if (x, y) in pixels else '.' for x in range(w)))
    if not pixels:
        yield 'leer'
        return
    colors = {(*c[:3], 255 if cfg.get('alpha') else c[3]) for c in pixels.values()}
    if colors - set(PALETTE.values()):
        yield 'Fremdfarbe oder Alpha'
    if len(colors) > cfg.get('farben', 5 if max(size) <= 16 else 8):
        yield f'{len(colors)} Farben'
    if cfg.get('rand') and any(x in (0, w-1) or y in (0, h-1) for x, y in pixels):
        yield 'Rand belegt'
    if cfg.get('umriss'):
        for (x, y), c in pixels.items():
            if c == PALETTE['k'] or (y >= h-3 and c == PALETTE['n']):
                continue
            if any((x+dx, y+dy) not in pixels for dx, dy in NEAR):
                yield f'Umriss offen bei {x},{y}'
                break
    if seamless:
        if (sum(im.getpixel((0,y)) != im.getpixel((w-1,y)) for y in range(h)) > 3 or
                sum(im.getpixel((x,0)) != im.getpixel((x,h-1)) for x in range(w)) > 3):
            yield 'Naht sichtbar'
    if area == 'dinge' and filename.startswith(('ves_', 'form_')):
        mask = {p for p, c in pixels.items() if c == PALETTE['F']}
        full = '_voll' in filename or filename.startswith('form_')
        if bool(mask) != full:
            yield 'F-Maske fehlt oder Gefäß nicht leer'
        if '_voll' in filename:
            with Image.open(path.with_name(filename.replace('_voll', ''))) as empty:
                if any((empty.getpixel((x,y)) != im.getpixel((x,y))) != ((x,y) in mask)
                       for y in range(h) for x in range(w)):
                    yield 'Gefäß außerhalb der Füllung verändert'
        if mask:
            stack = [mask.pop()]
            while stack:
                x, y = stack.pop()
                for dx, dy in NEAR:
                    p = x+dx, y+dy
                    if p in mask:
                        stack.append(p)
                        mask.remove(p)
            if mask:
                yield 'getrennte F-Flächen'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('bereich')
    parser.add_argument('--ascii')
    args = parser.parse_args()
    seen, names, issues = {}, set(), []
    for name, size, seamless in entries(args.bereich):
        if name in names:
            issues.append('Doppelter Eintrag ' + name)
        names.add(name)
        try:
            issues.extend(f'{name} {msg}' for msg in errors(args.bereich, name, size, seamless, seen, name == args.ascii))
        except (OSError, KeyError, ValueError) as exc:
            issues.append(f'{name} {exc}')
    sources = {p.stem + '.png' for p in (ART / 'quellen' / args.bereich).glob('*.txt')}
    if not names or names != sources or (args.ascii and args.ascii not in names):
        issues.append('Liste und Quellen prüfen')
    print(*issues, f'{len(names)} Bilder, {len(issues)} Fehler', sep='\n')
    return int(bool(issues))


if __name__ == '__main__':
    raise SystemExit(main())
